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
    "Photorealistic, ultra-high-definition cinematic shot of a professional "
    "African mobile auto mechanic in a clean branded blue uniform working on "
    "a vehicle engine, hood fully open, leaning over the engine bay with hand "
    "tools (wrench, socket) visible. The car is broken down on the side of a "
    "warm sunlit Lagos road (urban Nigerian setting with palm trees in the "
    "distance). The mechanic looks focused and confident. A modern silver "
    "sedan with hazard lights softly glowing. Bright midday natural lighting, "
    "shallow depth of field, slight golden-hour warmth, premium magazine-"
    "quality automotive photography. Vertical 9:19 portrait composition with "
    "the action centered in the upper two-thirds and clean simple ground at "
    "the bottom for text overlay. No text, no logos, no watermarks."
)

OUT_PATH = "/app/frontend/assets/images/onboarding-bg.png"


async def main():
    api_key = os.getenv("EMERGENT_LLM_KEY")
    if not api_key:
        raise RuntimeError("EMERGENT_LLM_KEY missing from /app/backend/.env")

    chat = LlmChat(
        api_key=api_key,
        session_id="maxton-onboarding-bg-1",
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
