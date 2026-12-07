/*
  AssignmentYess front-end settings.

  API_BASE
    - Leave empty ("") while you have no backend: the site runs in DEMO mode (forms animate but nothing is saved).
    - Running locally with `uvicorn main:app` it is detected automatically.
    - After deploying the FastAPI backend (e.g. on Render), paste its URL here, e.g. "https://assignmentyess-api.onrender.com".

  BUSINESS_WHATSAPP
    - Your business WhatsApp number in international format, digits only (e.g. "8801XXXXXXXXX").
      Used for the "Pay now" fallback and the tip bubble. Leave empty to hide WhatsApp links.
*/
window.AY_CONFIG = {
  API_BASE: "",
  BUSINESS_WHATSAPP: "",
  DEFAULT_COUNTRY: "+880",
};
