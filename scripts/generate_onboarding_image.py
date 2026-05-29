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
    "a Canon EOS R5, 85mm f/1.4 lens). FOREGROUND (sharp focus): a real "
    "Nigerian male mobile auto mechanic in his early 30s, clean navy-blue "
    "mechanic coveralls, leaning over the open engine bay of a modern "
    "silver Toyota Camry sedan. The hood is fully open and propped up. "
    "The mechanic is mid-action, holding a real chrome socket wrench, "
    "tightening a bolt — focused, slight sweat. A red toolbox sits open "
    "at his feet. Realistic engine details visible: engine block, "
    "alternator, hoses, Toyota badge, real reflections on silver paint, "
    "real tyres. BACKGROUND (soft-focus bokeh, less prominent): a clean "
    "WHITE flatbed tow truck has just arrived behind the sedan — modern, "
    "spotless, with amber strobe lights gently glowing on its roof bar "
    "and the flatbed deck already tilting down to load the car. The tow "
    "truck driver in matching navy uniform is stepping out of the cab. "
    "Setting: quiet suburban Lagos road, soft-focus palm trees and clear "
    "blue sky, NO traffic, NO crowds, NO billboards, NO logos. Bright "
    "natural midday sunlight, soft shadows, hyper-realistic skin and "
    "metal texture — National Geographic / Top Gear cover quality. "
    "Vertical 9:19 portrait composition; action in the upper two-thirds, "
    "calm asphalt/grass in the lower third for text overlay. Absolutely "
    "NO text, NO logos, NO watermarks — pure photorealism."
)

OUT_PATH = "/app/frontend/assets/images/onboarding-bg.png"


async def main():
    api_key = os.getenv("EMERGENT_LLM_KEY")
    if not api_key:
        raise RuntimeError("EMERGENT_LLM_KEY missing from /app/backend/.env")

    chat = LlmChat(
        api_key=api_key,
        session_id="maxton-onboarding-bg-tow-v4",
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
