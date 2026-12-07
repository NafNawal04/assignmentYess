"""
AssignmentYess API — FastAPI + Supabase

Endpoints
  GET  /api/health                 -> {"ok": true, "supabase": bool}
  POST /api/orders                 -> create an order (multipart form with files)
  GET  /api/orders/{code}?last4=   -> order status for the tracker

Order status is updated by you in the Supabase dashboard (Table editor -> orders):
  received -> verified -> in_progress -> preview_ready -> paid -> completed   (or cancelled)
Upload the preview / final report into the storage bucket and put their paths in
preview_path / final_path. The final file is only served once status is paid/completed.
"""
from __future__ import annotations

import hashlib
import hmac
import os
import re
import secrets
import time
from datetime import date
from pathlib import Path
from typing import List, Optional

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL", "")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
BUCKET = os.getenv("SUPABASE_BUCKET", "order-files")
PAYMENT_LINK = os.getenv("PAYMENT_LINK", "")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "")
ADMIN_SECRET = os.getenv("ADMIN_SECRET") or hashlib.sha256(f"ay|{ADMIN_PASSWORD}|{SUPABASE_KEY}".encode()).hexdigest()
STATUSES = ("received", "verified", "in_progress", "preview_ready", "paid", "completed", "cancelled")  # optional, e.g. a Stripe/bKash/PayPal payment page
ALLOWED_ORIGINS = [o.strip() for o in os.getenv(
    "ALLOWED_ORIGINS", "http://localhost:8000,http://127.0.0.1:8000"
).split(",") if o.strip()]

MAX_FILES = 10
MAX_FILE_MB = int(os.getenv("MAX_FILE_MB", "20"))
SERVICES = {"proofreading": 10, "webapp": 25, "thesis": 25}
ALLOWED_EXT = {".pdf", ".doc", ".docx", ".ppt", ".pptx", ".txt", ".rtf", ".odt", ".zip",
               ".png", ".jpg", ".jpeg", ".md"}
CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O/1/I confusion

app = FastAPI(title="AssignmentYess API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["*"],
)

_client = None


def sb():
    """Lazily create the Supabase client so the app still boots without keys."""
    global _client
    if _client is None:
        if not SUPABASE_URL or not SUPABASE_KEY:
            raise HTTPException(503, "Server is not configured yet (missing Supabase keys).")
        from supabase import create_client
        _client = create_client(SUPABASE_URL, SUPABASE_KEY)
    return _client


def new_code() -> str:
    for _ in range(8):
        code = "AY-" + "".join(secrets.choice(CODE_ALPHABET) for _ in range(6))
        exists = sb().table("orders").select("id").eq("code", code).limit(1).execute()
        if not exists.data:
            return code
    raise HTTPException(500, "Could not generate an order code, please retry.")


def safe_name(name: str) -> str:
    stem = Path(name).name
    stem = re.sub(r"[^A-Za-z0-9._-]+", "_", stem).strip("._") or "file"
    return stem[-90:]


def signed_url(path: Optional[str], seconds: int = 3600) -> Optional[str]:
    if not path:
        return None
    try:
        res = sb().storage.from_(BUCKET).create_signed_url(path, seconds)
    except Exception:
        return None
    if isinstance(res, dict):
        return res.get("signedURL") or res.get("signedUrl") or res.get("signed_url")
    return getattr(res, "signed_url", None)


@app.get("/api/health")
def health():
    return {"ok": True, "supabase": bool(SUPABASE_URL and SUPABASE_KEY)}


@app.post("/api/orders", status_code=201)
async def create_order(
    service: str = Form(...),
    whatsapp_country: str = Form("+880"),
    whatsapp: str = Form(...),
    deadline: str = Form(...),
    notes: str = Form(""),
    files: List[UploadFile] = File(...),
):
    if service not in SERVICES:
        raise HTTPException(422, "Unknown service.")

    cc = re.sub(r"\D", "", whatsapp_country)
    digits = re.sub(r"\D", "", whatsapp)
    if not (1 <= len(cc) <= 4) or not (6 <= len(digits) <= 15):
        raise HTTPException(422, "Please enter a valid WhatsApp number.")

    try:
        due = date.fromisoformat(deadline)
    except ValueError:
        raise HTTPException(422, "Deadline must be a valid date.")
    if due < date.today():
        raise HTTPException(422, "Deadline can't be in the past.")

    if not files or len(files) > MAX_FILES:
        raise HTTPException(422, f"Upload between 1 and {MAX_FILES} files.")

    # read + validate everything before writing anything
    payloads = []
    for f in files:
        ext = Path(f.filename or "").suffix.lower()
        if ext not in ALLOWED_EXT:
            raise HTTPException(422, f"{f.filename}: file type not allowed.")
        data = await f.read()
        if len(data) > MAX_FILE_MB * 1024 * 1024:
            raise HTTPException(413, f"{f.filename} is larger than {MAX_FILE_MB} MB.")
        if not data:
            raise HTTPException(422, f"{f.filename} is empty.")
        payloads.append((safe_name(f.filename or "file" + ext), f.content_type or "application/octet-stream", data))

    code = new_code()
    stored = []
    bucket = sb().storage.from_(BUCKET)
    for i, (name, ctype, data) in enumerate(payloads, 1):
        path = f"{code}/uploads/{i:02d}-{name}"
        try:
            bucket.upload(path, data, {"content-type": ctype, "upsert": "false"})
        except Exception as exc:
            raise HTTPException(502, f"Upload failed, please try again. ({type(exc).__name__})")
        stored.append({"name": name, "path": path, "size": len(data), "type": ctype})

    row = {
        "code": code,
        "service": service,
        "price_usd": SERVICES[service],
        "whatsapp": f"+{cc}{digits.lstrip('0') if cc else digits}",
        "deadline": due.isoformat(),
        "notes": notes.strip()[:1000] or None,
        "files": stored,
        "status": "received",
    }
    sb().table("orders").insert(row).execute()
    return {"code": code, "service": service, "price_usd": SERVICES[service], "status": "received"}


@app.get("/api/orders/{code}")
def get_order(code: str, last4: str = Query(..., min_length=4, max_length=4)):
    code = code.strip().upper()
    if not re.fullmatch(r"AY-[A-Z0-9]{6}", code) or not last4.isdigit():
        raise HTTPException(404, "Order not found. Check the code and digits.")
    res = sb().table("orders").select(
        "code,service,price_usd,whatsapp,deadline,status,preview_path,final_path"
    ).eq("code", code).limit(1).execute()
    if not res.data or not res.data[0]["whatsapp"].endswith(last4):
        raise HTTPException(404, "Order not found. Check the code and digits.")
    o = res.data[0]
    unlocked = o["status"] in ("paid", "completed")
    return {
        "code": o["code"],
        "service": o["service"],
        "price_usd": float(o["price_usd"]),
        "deadline": o["deadline"],
        "status": o["status"],
        "preview_url": signed_url(o.get("preview_path")) if o["status"] in ("preview_ready", "paid", "completed") else None,
        "final_url": signed_url(o.get("final_path")) if unlocked else None,
        "payment_link": PAYMENT_LINK or None,
    }


# ======================= ADMIN =======================
TOKEN_HOURS = 12
_fails: dict[str, list[float]] = {}


def _sign(exp: str) -> str:
    return hmac.new(ADMIN_SECRET.encode(), exp.encode(), hashlib.sha256).hexdigest()


def require_admin(authorization: str = Header("")) -> None:
    token = authorization.removeprefix("Bearer ").strip()
    exp, _, sig = token.partition(".")
    if not ADMIN_PASSWORD or not exp.isdigit() or int(exp) < time.time()             or not hmac.compare_digest(sig, _sign(exp)):
        raise HTTPException(401, "Please log in again.")


class Login(BaseModel):
    password: str


@app.post("/api/admin/login")
def admin_login(body: Login, request: Request):
    if not ADMIN_PASSWORD:
        raise HTTPException(503, "Set ADMIN_PASSWORD in backend/.env first.")
    ip = request.client.host if request.client else "?"
    recent = [t for t in _fails.get(ip, []) if t > time.time() - 600]
    if len(recent) >= 5:
        raise HTTPException(429, "Too many attempts. Try again in 10 minutes.")
    if not hmac.compare_digest(body.password.encode(), ADMIN_PASSWORD.encode()):
        _fails[ip] = recent + [time.time()]
        time.sleep(0.6)
        raise HTTPException(401, "Wrong password.")
    _fails.pop(ip, None)
    exp = str(int(time.time()) + TOKEN_HOURS * 3600)
    return {"token": f"{exp}.{_sign(exp)}", "expires": int(exp)}


@app.get("/api/admin/orders", dependencies=[Depends(require_admin)])
def admin_orders():
    res = sb().table("orders").select(
        "code,service,price_usd,whatsapp,deadline,notes,files,status,preview_path,final_path,created_at,updated_at"
    ).order("deadline").limit(1000).execute()
    return {"orders": res.data, "server_time": time.time()}


class StatusUpdate(BaseModel):
    status: str


@app.patch("/api/admin/orders/{code}", dependencies=[Depends(require_admin)])
def admin_set_status(code: str, body: StatusUpdate):
    if body.status not in STATUSES:
        raise HTTPException(422, "Unknown status.")
    res = sb().table("orders").update({"status": body.status}).eq("code", code.upper()).execute()
    if not res.data:
        raise HTTPException(404, "Order not found.")
    return res.data[0]


@app.get("/api/admin/orders/{code}/files", dependencies=[Depends(require_admin)])
def admin_files(code: str):
    res = sb().table("orders").select("files,preview_path,final_path").eq("code", code.upper()).limit(1).execute()
    if not res.data:
        raise HTTPException(404, "Order not found.")
    o = res.data[0]
    files = [{**f, "url": signed_url(f.get("path"), 900)} for f in (o.get("files") or [])]
    return {
        "files": files,
        "preview": {"path": o.get("preview_path"), "url": signed_url(o.get("preview_path"), 900)} if o.get("preview_path") else None,
        "final": {"path": o.get("final_path"), "url": signed_url(o.get("final_path"), 900)} if o.get("final_path") else None,
    }


@app.post("/api/admin/orders/{code}/report", dependencies=[Depends(require_admin)])
async def admin_upload_report(code: str, kind: str = Form(...), file: UploadFile = File(...)):
    code = code.upper()
    if kind not in ("preview", "final"):
        raise HTTPException(422, "kind must be preview or final.")
    res = sb().table("orders").select("status").eq("code", code).limit(1).execute()
    if not res.data:
        raise HTTPException(404, "Order not found.")
    data = await file.read()
    if not data or len(data) > 50 * 1024 * 1024:
        raise HTTPException(422, "File is empty or over 50 MB.")
    path = f"{code}/{kind}-{safe_name(file.filename or kind + '.pdf')}"
    try:
        sb().storage.from_(BUCKET).upload(path, data, {"content-type": file.content_type or "application/octet-stream", "upsert": "true"})
    except Exception as exc:
        raise HTTPException(502, f"Upload failed ({type(exc).__name__}).")
    patch = {f"{kind}_path": path}
    if kind == "preview" and res.data[0]["status"] in ("received", "verified", "in_progress"):
        patch["status"] = "preview_ready"
    updated = sb().table("orders").update(patch).eq("code", code).execute()
    return updated.data[0]


# Serve the website too when running locally (http://localhost:8000)
DOCS = Path(__file__).resolve().parent.parent / "docs"
if DOCS.is_dir():
    app.mount("/", StaticFiles(directory=DOCS, html=True), name="site")
