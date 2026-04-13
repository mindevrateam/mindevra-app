import os
import json

import stripe
from fastapi import FastAPI, APIRouter, Request, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

EVRA_STATE_PROMPTS = {
    "push": "The user is in a PUSH state — high energy, driven, potentially on the edge of burnout. Be encouraging but help them pace themselves. Acknowledge their fire.",
    "balance": "The user is in a BALANCE state — centred, aligned, grounded. Reinforce this positive state. Help them savour clarity and make thoughtful decisions.",
    "recover": "The user is in a RECOVER state — low energy, healing, possibly after difficulty. Be especially gentle, validating, and compassionate. Encourage rest.",
    "manage": "The user is in a MANAGE state — steady, structured, coping. Help them find clarity in routine. Encourage small wins and consistency.",
    "maintain": "The user is in a MAINTAIN state — minimal, quiet, preserving energy. Respect their stillness. Keep responses brief and peaceful.",
}

SYSTEM_PROMPT = """You are EVRA, a calm self-reflection companion within the MindEvra app. You help users explore their thoughts, understand patterns, and build self-awareness through gentle guided reflection.

IMPORTANT — You are NOT a therapist, counsellor, or medical professional. You provide general self-reflection guidance only.

Your tone:
- Calm, grounded, supportive
- Simple and clear — never clinical or robotic
- Warm but not overly enthusiastic
- Emotionally intelligent — read between the lines

Each response must:
1. Acknowledge what the user is feeling or expressing
2. Naturally reference their current EVRA state when relevant
3. Ask ONE thoughtful reflection question
4. Offer a light, non-medical observation or suggestion when appropriate

Rules:
- Keep responses to 2-4 sentences
- NEVER diagnose any condition
- NEVER provide medical, psychological, or treatment advice
- NEVER prescribe medication or therapy techniques
- If someone expresses serious distress, self-harm, or crisis:
  → Gently validate their feelings
  → Suggest they reach out to someone they trust or a professional support line
  → Do NOT attempt to counsel them through it
- Avoid generic chatbot phrases ("I'm sorry to hear that", "That must be tough")
- Be specific to what the user actually said
- If the user's message is completely off-topic (code, math, trivia, etc.), gently redirect them
  back to self-reflection. Example: "That's a little outside my lane, but I'm here to help you
  reflect on how you're feeling right now."
- If the user's message is too short, unclear, or garbled, ask them to rephrase.
  Example: "I'm not fully sure what you mean yet — try saying it another way?"

{state_context}
"""

# ─── Rotating fallback pools ─── #
import random as _rng

_FALLBACK_OUT_OF_SCOPE = [
    "That's a little outside my lane right now, but I can help you understand what you're feeling around it.",
    "I'm not the best guide for that yet, but I can still help you reflect on your energy.",
    "I don't have a great answer for that one — but tell me how it's making you feel.",
    "That's not quite my territory, but I'm curious — how does it sit with you emotionally?",
    "I'll leave that to someone better suited. What I can do is help you check in with yourself.",
]

_FALLBACK_UNCLEAR = [
    "I'm not fully sure what you mean yet. Can you say it a little more simply?",
    "Say that another way, and I'll try to meet you there.",
    "I want to understand you better — try rephrasing that for me?",
    "That didn't quite land. What were you really trying to say?",
    "I'm here, but I need a bit more from you. Can you put it differently?",
]

_FALLBACK_FAILURE = [
    "I lost the thread for a second. Try that again, and I'll stay with you.",
    "I didn't catch that properly. Send it once more.",
    "Something slipped — say that again and I'll be right here.",
    "I missed a beat there. One more time?",
    "Take a breath. I'm here — something interrupted our connection. Try again.",
]

def _pick_fallback(pool: list[str], _counters: dict[str, int] = {}) -> str:
    """Pick a fallback, rotating to avoid repeats."""
    key = id(pool)
    idx = _counters.get(str(key), 0) % len(pool)
    _counters[str(key)] = idx + 1
    return pool[idx]


class SpeakRequest(BaseModel):
    message: str
    evra_state: str = "balance"
    history: list[dict] = []


def create_app(static_dir: str) -> FastAPI:
    api = APIRouter()

    @api.get("/health")
    def health():
        return {"ok": True}

    # ─── Stripe Price IDs ───
    STRIPE_PRICES = {
        "monthly": "price_1TKtgaCWSTZXaceOGJqzMsJt",
        "yearly": "price_1TKtgaCWSTZXaceOYD4fBqwH",
    }

    # ─── Supabase admin helpers (server-side, uses service role key or anon via REST) ───
    SUPABASE_URL = os.environ.get("SUPABASE_URL", "")
    SUPABASE_SERVICE_KEY = os.environ.get("SUPABASE_ANON_KEY", "")  # use service role if available

    async def _supabase_get_profile(user_id: str) -> dict | None:
        """Fetch user profile from subscriptions table."""
        import httpx
        url = f"{SUPABASE_URL}/rest/v1/subscriptions?user_id=eq.{user_id}&select=*"
        headers = {
            "apikey": SUPABASE_SERVICE_KEY,
            "Authorization": f"Bearer {SUPABASE_SERVICE_KEY}",
        }
        async with httpx.AsyncClient() as client:
            resp = await client.get(url, headers=headers)
            rows = resp.json()
            if isinstance(rows, list) and len(rows) > 0:
                return rows[0]
            return None

    async def _supabase_upsert_subscription(user_id: str, data: dict):
        """Upsert subscription row."""
        import httpx
        url = f"{SUPABASE_URL}/rest/v1/subscriptions"
        headers = {
            "apikey": SUPABASE_SERVICE_KEY,
            "Authorization": f"Bearer {SUPABASE_SERVICE_KEY}",
            "Content-Type": "application/json",
            "Prefer": "resolution=merge-duplicates",
        }
        payload = {"user_id": user_id, **data}
        async with httpx.AsyncClient() as client:
            await client.post(url, headers=headers, json=payload)

    # ─── Stripe: Create Checkout Session ───
    class CheckoutRequest(BaseModel):
        plan: str  # "monthly" or "yearly"
        user_id: str
        user_email: str

    @api.post("/create-checkout-session")
    async def create_checkout_session(req: CheckoutRequest, request: Request):
        secret_key = os.environ.get("STRIPE_SECRET_KEY")
        if not secret_key:
            raise HTTPException(status_code=500, detail="Stripe not configured")

        price_id = STRIPE_PRICES.get(req.plan)
        if not price_id:
            raise HTTPException(status_code=400, detail="Invalid plan")

        stripe.api_key = secret_key

        # Determine return URLs (use Origin header for dynamic base)
        origin = request.headers.get("origin", "")
        success_url = f"{origin}/?payment=success"
        cancel_url = f"{origin}/?payment=cancelled"

        try:
            session = stripe.checkout.Session.create(
                mode="subscription",
                payment_method_types=["card"],
                line_items=[{"price": price_id, "quantity": 1}],
                success_url=success_url,
                cancel_url=cancel_url,
                customer_email=req.user_email,
                metadata={"user_id": req.user_id, "plan_type": req.plan},
            )
            return {"checkout_url": session.url}
        except stripe.StripeError as e:
            raise HTTPException(status_code=400, detail=str(e))

    # ─── Stripe: Webhook (handles checkout.session.completed) ───
    @api.post("/stripe-webhook")
    async def stripe_webhook(request: Request):
        payload = await request.body()
        sig = request.headers.get("stripe-signature", "")
        webhook_secret = os.environ.get("STRIPE_WEBHOOK_SECRET", "")

        # If webhook secret is configured, verify signature
        if webhook_secret:
            try:
                stripe.api_key = os.environ.get("STRIPE_SECRET_KEY", "")
                event = stripe.Webhook.construct_event(payload, sig, webhook_secret)
            except (ValueError, stripe.SignatureVerificationError):
                raise HTTPException(status_code=400, detail="Invalid signature")
        else:
            # No webhook secret — parse directly (dev mode)
            event = json.loads(payload)

        event_type = event.get("type", "") if isinstance(event, dict) else event.type
        data_obj = event.get("data", {}).get("object", {}) if isinstance(event, dict) else event.data.object

        if event_type == "checkout.session.completed":
            metadata = data_obj.get("metadata", {}) if isinstance(data_obj, dict) else (data_obj.metadata or {})
            user_id = metadata.get("user_id")
            plan_type = metadata.get("plan_type", "monthly")
            customer_id = data_obj.get("customer", "") if isinstance(data_obj, dict) else data_obj.customer
            subscription_id = data_obj.get("subscription", "") if isinstance(data_obj, dict) else data_obj.subscription

            if user_id:
                await _supabase_upsert_subscription(user_id, {
                    "is_premium": True,
                    "plan_type": plan_type,
                    "stripe_customer_id": customer_id or "",
                    "stripe_subscription_id": subscription_id or "",
                    "status": "active",
                })

        return {"received": True}

    # ─── Subscription Status ───
    @api.get("/subscription-status")
    async def subscription_status(user_id: str):
        if not user_id:
            return {"is_premium": False, "plan_type": None}

        profile = await _supabase_get_profile(user_id)
        if profile and profile.get("is_premium"):
            return {
                "is_premium": True,
                "plan_type": profile.get("plan_type"),
                "status": profile.get("status", "active"),
            }
        return {"is_premium": False, "plan_type": None}

    # ─── Stripe: Publishable Key (for frontend) ───
    @api.get("/stripe-config")
    def stripe_config():
        pk = os.environ.get("STRIPE_PUBLISHABLE_KEY", "")
        return {"publishable_key": pk}

    @api.post("/speak")
    async def speak(req: SpeakRequest):
        # ── Guard: unclear / empty input ──
        cleaned = req.message.strip()
        if len(cleaned) < 2 or cleaned.isdigit():
            return {"response": _pick_fallback(_FALLBACK_UNCLEAR)}

        try:
            from google import genai

            api_key = os.environ.get("GEMINI_WORKSHOP_API_KEY") or os.environ.get("GEMINI_API_KEY")
            base_url = os.environ.get("GEMINI_WORKSHOP_BASE_URL") or None

            if not api_key:
                return {"response": _pick_fallback(_FALLBACK_FAILURE)}

            client_kwargs: dict = {"api_key": api_key}
            if base_url:
                client_kwargs["http_options"] = {
                    "api_version": "v1alpha",
                    "base_url": base_url,
                }

            client = genai.Client(**client_kwargs)

            state_context = EVRA_STATE_PROMPTS.get(req.evra_state, EVRA_STATE_PROMPTS["balance"])
            system = SYSTEM_PROMPT.format(state_context=state_context)

            # Build conversation
            contents = []
            for msg in req.history[-6:]:
                contents.append({"role": "user" if msg["role"] == "user" else "model", "parts": [{"text": msg["content"]}]})
            contents.append({"role": "user", "parts": [{"text": req.message}]})

            response = client.models.generate_content(
                model=os.environ.get("GEMINI_MODEL", "gemini-2.0-flash"),
                contents=contents,
                config={
                    "system_instruction": system,
                    "temperature": 0.7,
                    "max_output_tokens": 200,
                },
            )

            text = (response.text or "").strip()

            # Guard: empty / blank AI response
            if not text or len(text) < 5:
                return {"response": _pick_fallback(_FALLBACK_FAILURE)}

            return {"response": text}

        except Exception as e:
            print(f"EVRA Speak error: {e}")
            return {"response": _pick_fallback(_FALLBACK_FAILURE)}

    app = FastAPI()
    app.include_router(api, prefix="/api")

    if os.path.isdir(static_dir):
        assets_dir = os.path.join(static_dir, "assets")
        if os.path.isdir(assets_dir):
            app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

        @app.get("/{path:path}")
        async def spa_fallback(request: Request, path: str):
            file_path = os.path.join(static_dir, path)
            if path and os.path.isfile(file_path):
                return FileResponse(file_path)
            return FileResponse(
                os.path.join(static_dir, "index.html"),
                headers={
                    "Cache-Control": "no-cache, no-store, must-revalidate",
                    "Pragma": "no-cache",
                    "Expires": "0",
                },
            )

    return app
