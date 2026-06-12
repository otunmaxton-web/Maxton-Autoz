"""Generate 7 service-icon illustrations via Gemini Nano Banana.
Saves to /app/frontend/assets/images/services/{slug}.png
"""
import asyncio, base64, os
from dotenv import load_dotenv
from emergentintegrations.llm.chat import LlmChat, UserMessage
load_dotenv("/app/backend/.env")

OUT = "/app/frontend/assets/images/services"
os.makedirs(OUT, exist_ok=True)

STYLE = (
    "Square 1:1 modern flat illustration with subtle 3D depth. "
    "Solid dark navy background (#0A0A0C). "
    "Vibrant accent color: electric blue (#3B82F6). "
    "Centered subject, generous padding, no text, no labels. "
    "Clean, premium, app-icon quality. "
)

ICONS = {
    "mechanic":     "A friendly automotive mechanic wearing navy-blue overalls holding a chrome wrench in one hand. Strong shoulders, confident pose, head and torso visible.",
    "tow_light":    "A modern light-duty tow truck (flat-bed) viewed from a 3/4 front angle, with amber strobe lights glowing on its roof bar. Clean, minimal.",
    "tow_heavy":    "A heavy-duty wrecker tow truck with crane boom and large wheels, viewed from a 3/4 front angle. Industrial, powerful, with amber strobes.",
    "tire_change":  "A pristine car tire/wheel with chrome rim, plus a lug wrench crossed behind it. Centered, photogenic.",
    "battery_boost":"A car battery with bright electric blue lightning bolts radiating from its terminals. Energetic, vivid.",
    "car_rental":   "A clean modern silver SUV (3/4 front angle) with key fob floating beside it. Premium rental look.",
    "lockout":      "A car key fob with a small floating padlock icon glowing electric blue. Clean composition.",
}

async def gen(slug: str, prompt: str):
    api_key = os.getenv("EMERGENT_LLM_KEY")
    chat = LlmChat(api_key=api_key, session_id=f"maxton-icon-{slug}-v1",
                   system_message="You are an icon illustrator."
                   ).with_model("gemini", "gemini-3.1-flash-image-preview"
                   ).with_params(modalities=["image", "text"])
    full = STYLE + " Subject: " + prompt
    _, images = await chat.send_message_multimodal_response(UserMessage(text=full))
    if not images:
        print(f"❌ {slug}: no image returned")
        return
    p = f"{OUT}/{slug}.png"
    with open(p, "wb") as f:
        f.write(base64.b64decode(images[0]["data"]))
    print(f"✅ {slug}: {os.path.getsize(p)//1024} KB")

async def main():
    for slug, prompt in ICONS.items():
        try:
            await gen(slug, prompt)
        except Exception as e:
            print(f"❌ {slug}: {e}")

asyncio.run(main())
