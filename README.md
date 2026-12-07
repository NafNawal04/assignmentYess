# AssignmentYess

Proofreading, feedback & research-help ordering site with **Pip** the robot helper.

```
docs/        -> the website (static HTML/CSS/JS), served by GitHub Pages
backend/     -> FastAPI API that saves orders + files to Supabase
render.yaml  -> one-click deploy of the API on Render (free tier)
```

## 1. Run locally
```bash
python -m venv .venv
.venv\Scripts\activate            # Windows  (macOS/Linux: source .venv/bin/activate)
pip install -r backend/requirements.txt
cd backend
uvicorn main:app --reload --port 8000
```
Open http://localhost:8000. Without Supabase keys, submitting a form shows an "Oops, server not configured" popup. That's expected.

## 2. Set up Supabase (free)
1. Create a project at https://supabase.com.
2. **SQL Editor → New query** → paste `backend/schema.sql` → **Run**. This creates the `orders` table and a private `order-files` storage bucket.
3. **Project Settings → API**: copy the *Project URL* and the *service_role* key.
4. Copy `backend/.env.example` to `backend/.env` and paste them in. **Never commit `.env`** (it's in `.gitignore`).

## 3. Put it on GitHub + GitHub Pages
```bash
git init && git add . && git commit -m "AssignmentYess site"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/assignmentyess.git
git push -u origin main
```
On GitHub, go to **Settings → Pages → Source: Deploy from a branch → `main` / `/docs`**. The site appears at `https://YOUR-USERNAME.github.io/assignmentyess/`.

> GitHub Pages only hosts static files. It can't run Python, so the FastAPI backend needs its own host (step 4). Until then the site runs in **demo mode**: everything animates, but nothing is saved.

## 4. Deploy the API (Render, free)
1. https://render.com → **New → Blueprint** → pick your repo. Render reads `render.yaml`.
2. Fill in the env vars: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGINS=https://YOUR-USERNAME.github.io`, and optionally `PAYMENT_LINK` (your payment page).
3. Once it's live, put its URL (e.g. `https://assignmentyess-api.onrender.com`) into `docs/js/config.js` → `API_BASE`. Also set `BUSINESS_WHATSAPP`. Commit and push.

Free Render services sleep when idle, so the first upload after a quiet spell can take ~30 s.

## 5. Admin dashboard (/admin)
Add `ADMIN_PASSWORD=some-long-password` to `backend/.env` (and to Render's env vars), then restart the server.

- Local: http://localhost:8000/admin/
- Live: `https://YOUR-USERNAME.github.io/assignmentyess/admin/`

From the dashboard you can:
- see stat tiles: New, In progress, Due in 24h, Overdue, Awaiting payment, Earned (click a tile to filter)
- watch a live countdown to each deadline (green > 3 days, amber < 3 days, red < 24 h or overdue)
- message students on WhatsApp in one click
- change an order's status
- open the student's files
- upload the **preview** (moves the order to "Preview sent") and the **full report** (students can download it once you mark the order Paid or Completed)

The list refreshes every 60 s and a popup tells you when new orders arrive. Logins last 12 h, and 5 wrong passwords lock that IP out for 10 minutes.

## Customise
- Prices: `SERVICES` in `backend/main.py` and `docs/js/app.js`, plus the `$` stickers in `docs/index.html`.
- Colours and fonts: the top of `docs/css/styles.css`.
- Pip poses: `docs/js/pip.js` (`idle, hello, thinking, celebrate, oops, sleeping, pointing, love`).
