"""
One-off image generation for Maxton Autoz hero / gallery using Gemini Nano Banana.

Run:  EMERGENT_LLM_KEY=sk-... python /app/scripts/gen_hero_images.py

Saves: /app/website-netlify/public/maxton/<slug>.png
"""
import asyncio
import base64
import os
from pathlib import Path
from dotenv import load_dotenv
from emergentintegrations.llm.chat import LlmChat, UserMessage

load_dotenv()
API_KEY = os.getenv("EMERGENT_LLM_KEY")
OUT_DIR = Path("/app/website-netlify/public/maxton")
OUT_DIR.mkdir(parents=True, exist_ok=True)

MODEL = "gemini-3.1-flash-image-preview"

BRAND = (
    "Brand identity: 'MAXTON AUTOZ' visible as a wordmark on the technician's reflective vest "
    "and on the side of the white service van. Brand colours are deep navy #0A2540 and gold #E0B96A. "
    "Vehicles realistic for Nigerian roads: white Toyota Camry, silver Honda Accord, or a black Lexus RX. "
    "Photography style: premium commercial automotive photography, ultra-realistic, 35mm lens, golden-hour "
    "natural lighting, sharp focus on the technician, slight depth-of-field blur on the street background, "
    "high resolution, clean modern composition, trustworthy and professional tone. "
    "Setting: a Lagos urban street (Lekki, Victoria Island, or Ikeja vibe) — modern paved road, palm trees "
    "or low-rise commercial buildings in the soft-focus background. "
    "The technician is a confident young Nigerian man (visibly Black African, full face visible, friendly "
    "expression) wearing: navy-and-gold MAXTON AUTOZ branded coveralls, hi-vis reflective safety vest with "
    "MAXTON wordmark across the chest, branded safety cap or hard hat, work gloves, sturdy safety boots."
)

SHOTS = [
    (
        "hero",
        "Hero photograph: full-body wide shot of the technician standing beside a branded white MAXTON AUTOZ "
        "service van (parked at a slight angle, side panel reads MAXTON AUTOZ in gold) on a Lagos street. "
        "Behind him, a stranded customer sits inside a white Toyota Camry with the bonnet open. "
        "The technician faces the camera with a confident, helpful smile, holding a toolbox in one hand. "
        "Composition: rule-of-thirds, technician on the right third, van filling the left two thirds. "
        "Empty space at top for a dark navy gradient overlay (so the headline reads cleanly when overlaid)."
    ),
    (
        "roadside-help",
        "Action photograph: same Nigerian MAXTON AUTOZ technician kneeling next to the front-left wheel of a "
        "silver Honda Accord on the shoulder of a Lekki road, replacing a flat tire with a torque wrench. "
        "The branded white service van is parked behind with hazard lights on. The customer (Nigerian "
        "professional in business casual) stands nearby looking relieved. Mid-day natural light, hi-vis vest "
        "clearly visible."
    ),
    (
        "battery-boost",
        "Close-up photograph: the same technician giving a jump-start / battery boost to a stranded black Lexus "
        "RX on a Victoria Island business-district street, connecting red and black jumper cables to the car "
        "battery. The MAXTON wordmark on his vest is clearly readable. His expression is focused but calm. "
        "Branded service van visible in the background."
    ),
    (
        "tow-load",
        "Wide photograph: the same technician operating the controls of a branded MAXTON AUTOZ flatbed tow truck "
        "(white with gold MAXTON wordmark, side livery visible) loading a Toyota Highlander onto the bed on a "
        "modern Nigerian highway shoulder. Reflective vest clearly catches the late-afternoon sun. Realistic, "
        "premium commercial framing."
    ),
]

PROMPT_PREFIX = (
    "Generate ONE photorealistic landscape photograph (1600x1200, 4:3) for a Nigerian automotive services "
    "company called Maxton Autoz. Output ONLY the image, no text overlays. "
)


async def generate_one(slug: str, scene: str) -> None:
    out_path = OUT_DIR / f"{slug}.png"
    if out_path.exists():
        print(f"[skip] {slug} already exists")
        return
    chat = (
        LlmChat(
            api_key=API_KEY,
            session_id=f"maxton-img-{slug}",
            system_message="You are a premium commercial automotive photographer for a Nigerian car service brand.",
        )
        .with_model("gemini", MODEL)
        .with_params(modalities=["image", "text"])
    )
    prompt = f"{PROMPT_PREFIX}\n\nScene: {scene}\n\n{BRAND}"
    print(f"[gen ] {slug} ...")
    _text, images = await chat.send_message_multimodal_response(UserMessage(text=prompt))
    if not images:
        print(f"[fail] {slug}: no image returned")
        return
    img_bytes = base64.b64decode(images[0]["data"])
    out_path.write_bytes(img_bytes)
    print(f"[ok  ] {slug} -> {out_path}  ({len(img_bytes) // 1024} KB)")


async def main() -> None:
    if not API_KEY:
        raise SystemExit("EMERGENT_LLM_KEY not set")
    for slug, scene in SHOTS:
        try:
            await generate_one(slug, scene)
        except Exception as exc:
            print(f"[err ] {slug}: {exc}")


if __name__ == "__main__":
    asyncio.run(main())
