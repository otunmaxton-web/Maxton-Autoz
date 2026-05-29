"""One-shot script: generate the Maxton Autoz onboarding hero image
using Gemini Nano Banana (gemini-3.1-flash-image-preview) and save it
to /app/frontend/assets/images/onboarding-bg.png so the Expo app can
require() it as a local asset.

Run with:  python /app/scripts/generate_onboarding_image.py
"""
import asyncio
import base64
import os
from dotenv import load_dotenv
from emergentintegrations.llm.chat import LlmChat, UserMessage

load_dotenv("/app/backend/.env")

PROMPT = (
    "Ultra-photorealistic, magazine-cover automotive photograph (shot on "
    "a Canon EOS R5, 85mm f/1.4 lens). A real Nigerian male mobile auto "
    "mechanic in his early 30s, clean navy-blue mechanic coveralls, "
    "leaning over the open engine bay of a modern silver Toyota Camry "
    "sedan parked at the side of a quiet suburban Lagos road. The hood "
    "is fully open and propped up. The mechanic is mid-action, holding a "
    "real chrome socket wrench, tightening a bolt on the engine — focused "
    "expression, slight sweat. A red toolbox sits open at his feet. "
    "Realistic car details: visible engine block, alternator, hoses, "
    "Toyota badge, real reflections on the silver paint, real tyres. "
    "Clean and minimal background — soft-focus tree line and clear blue "
    "Lagos sky, no traffic, no crowds, no signs, no logos. Bright, "
    "natural midday sunlight with soft shadows. Shallow depth of field, "
    "subject tack-sharp, background gently blurred (bokeh). Hyper-realistic "
    "skin texture, fabric weave, metal reflections — like a National "
    "Geographic / Top Gear cover photo. Vertical 9:19 portrait. Action "
    "is in the upper two-thirds; the lower third is calm empty asphalt "
    "and grass for text overlay. Absolutely NO text, NO logos, NO "
    "watermarks, NO illustrations — photorealism only."
)

OUT_PATH = "/app/frontend/assets/images/onboarding-bg.png"


async def main():
    api_key = os.getenv("EMERGENT_LLM_KEY")
    if not api_key:
        raise RuntimeError("EMERGENT_LLM_KEY missing from /app/backend/.env")

    chat = LlmChat(
        api_key=api_key,
        session_id="maxton-onboarding-bg-clean-v3",
        system_message="You are an automotive photography image generator.",
    ).with_model("gemini", "gemini-3.1-flash-image-preview").with_params(
        modalities=["image", "text"]
    )

    msg = UserMessage(text=PROMPT)
    text, images = await chat.send_message_multimodal_response(msg)
    print("Reply text (first 120 chars):", (text or "")[:120])

    if not images:
        raise RuntimeError("No images returned from Gemini.")

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    img = images[0]
    image_bytes = base64.b64decode(img["data"])
    with open(OUT_PATH, "wb") as f:
        f.write(image_bytes)
    print(f"Saved {len(image_bytes)} bytes to {OUT_PATH}")


if __name__ == "__main__":
    asyncio.run(main())
