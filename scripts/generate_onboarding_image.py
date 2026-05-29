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
    "Photorealistic, ultra-high-definition cinematic action shot of a "
    "professional African mobile auto mechanic in a clean branded blue "
    "uniform DEEP IN THE ENGINE BAY of a broken-down sedan — hood fully "
    "open and propped up, mechanic leaning aggressively over the engine, "
    "one hand gripping a chrome socket wrench mid-turn on a bolt, the "
    "other hand bracing on the engine block, sweat on his forehead, "
    "intense focused expression like he's racing against the clock. "
    "Faint heat-shimmer / wisps of steam rising from the engine to "
    "emphasize a real breakdown. Beside the car a yellow recovery tow "
    "truck with flashing amber strobe lights has just arrived, slightly "
    "out of focus in the background. Setting: warm midday sun on a busy "
    "Lagos arterial road with palm trees and a few honking cars passing "
    "by. Motion blur on background traffic. Premium magazine-quality "
    "automotive photojournalism — National Geographic / Top Gear "
    "aesthetic. Strong rim-lighting on the mechanic, shallow depth of "
    "field, vibrant color, dynamic 9:19 vertical composition with the "
    "action in the upper two-thirds and clean ground/road in the bottom "
    "third for text overlay. Absolutely no text, no logos, no watermarks."
)

OUT_PATH = "/app/frontend/assets/images/onboarding-bg.png"


async def main():
    api_key = os.getenv("EMERGENT_LLM_KEY")
    if not api_key:
        raise RuntimeError("EMERGENT_LLM_KEY missing from /app/backend/.env")

    chat = LlmChat(
        api_key=api_key,
        session_id="maxton-onboarding-bg-action-v2",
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
