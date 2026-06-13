"""Regenerate all 7 service icons in PHOTOREALISTIC style (real-life characters / objects)."""
import asyncio, base64, io, os
from dotenv import load_dotenv
from PIL import Image
from emergentintegrations.llm.chat import LlmChat, UserMessage
load_dotenv("/app/backend/.env")

OUT = "/app/frontend/assets/images/services"
os.makedirs(OUT, exist_ok=True)

STYLE = (
    "Photorealistic, ultra high-detail product photography shot on a Canon "
    "EOS R5 with 85mm f/1.4 lens. Square 1:1 framing. Subject is sharply "
    "lit in the center with soft studio lighting and a deep dark navy "
    "background (almost black, #0A0A0C) for premium app-icon use. Subtle "
    "blue rim-light accent. Real human skin texture, real fabric weave, "
    "real metal reflections. No text, no logos, no watermarks. Cinematic, "
    "magazine-cover quality."
)

ICONS = {
    "mechanic": (
        "A confident Black African / Nigerian male mobile mechanic, "
        "early 30s, rich dark-brown skin tone, short fade haircut, wearing "
        "navy-blue mechanic coveralls with rolled-up sleeves, holding a "
        "chrome socket wrench in his right hand at chest height. Friendly "
        "determined expression, looking slightly forward. Head and torso "
        "visible. Professional, modern, premium."
    ),
    "tow_light": (
        "A real modern light-duty flatbed tow truck (white cab) photographed "
        "at a 3/4 front angle. Amber strobe light bar on the roof glowing. "
        "Headlights softly lit. The flat-bed deck partially tilted down ready "
        "to load. Studio-style isolated product shot, clean composition."
    ),
    "tow_heavy": (
        "A real heavy-duty wrecker tow truck with crane boom and integrated "
        "winch, photographed at a 3/4 front angle. Yellow industrial body, "
        "amber strobe bar on roof, large rugged wheels. Studio-style isolated "
        "product shot, premium magazine-quality."
    ),
    "tire_change": (
        "Photorealistic close-up of a Black African / Nigerian male roadside "
        "tire technician kneeling beside a car wheel, in the middle of "
        "loosening a lug nut with a chrome impact wrench. Hands in focus, "
        "tyre and chrome rim sharp, navy work uniform. Action shot, dramatic "
        "rim lighting, premium automotive photography."
    ),
    "battery_boost": (
        "A real automotive 12V car battery with red and black terminal caps, "
        "photographed at a slight angle. Bright blue/white electrical spark "
        "or lightning arc visible between the terminals to convey jump-start. "
        "Studio isolated product shot, dramatic lighting, very crisp."
    ),
    "car_rental": (
        "A real modern silver SUV (Toyota RAV4 or similar) photographed at "
        "a 3/4 front angle, glossy paint catching studio lights. A black "
        "smart key fob with the Maxton-style logo floating cleanly to the "
        "side. Premium dealership look, magazine-cover quality."
    ),
    "lockout": (
        "Photorealistic close-up of a hand holding a small chrome locksmith "
        "pick tool, gently unlocking a real modern car door (silver paint, "
        "chrome handle visible). Cinematic shallow depth of field, dramatic "
        "side lighting, premium automotive service photography."
    ),
}

async def gen(slug: str, prompt: str):
    api_key = os.getenv("EMERGENT_LLM_KEY")
    chat = LlmChat(
        api_key=api_key,
        session_id=f"maxton-icon-photo-{slug}-v3",
        system_message="You are a premium automotive photographer."
    ).with_model("gemini", "gemini-3.1-flash-image-preview"
    ).with_params(modalities=["image", "text"])
    full = STYLE + " Subject: " + prompt
    try:
        _, images = await chat.send_message_multimodal_response(UserMessage(text=full))
        if not images:
            print(f"❌ {slug}: no image returned")
            return
        png_bytes = base64.b64decode(images[0]["data"])
        img = Image.open(io.BytesIO(png_bytes)).convert("RGB").resize((512, 512), Image.LANCZOS)
        out = f"{OUT}/{slug}.jpg"
        img.save(out, format="JPEG", quality=88, optimize=True, progressive=True)
        print(f"✅ {slug}: {os.path.getsize(out)//1024} KB")
    except Exception as e:
        print(f"❌ {slug}: {e}")

async def main():
    for slug, prompt in ICONS.items():
        await gen(slug, prompt)

asyncio.run(main())
