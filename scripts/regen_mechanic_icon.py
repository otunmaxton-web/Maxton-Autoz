"""Regenerate ONLY the mechanic service icon to show a Black man in mechanic gear."""
import asyncio, base64, os
from dotenv import load_dotenv
from emergentintegrations.llm.chat import LlmChat, UserMessage
load_dotenv("/app/backend/.env")

OUT = "/app/frontend/assets/images/services/mechanic.jpg"

PROMPT = (
    "Square 1:1 modern flat illustration with subtle 3D depth. "
    "Solid dark navy background (#0A0A0C). "
    "Vibrant accent color: electric blue (#3B82F6). "
    "Centered subject, generous padding, no text, no labels. "
    "Clean, premium, app-icon quality. "
    "Subject: A confident Black African / Nigerian male mobile mechanic "
    "with rich dark skin tone and a short fade haircut, wearing branded "
    "navy-blue mechanic coveralls / overalls with rolled-up sleeves, "
    "holding a chrome socket wrench in one hand. Friendly determined "
    "expression, looking slightly forward. Strong shoulders, head and "
    "torso visible, clearly recognizable face. Premium illustration "
    "style consistent with other app icons. No text, no logo, no watermark."
)

async def main():
    api_key = os.getenv("EMERGENT_LLM_KEY")
    chat = LlmChat(api_key=api_key, session_id="maxton-icon-mechanic-v2-black",
                   system_message="You are an icon illustrator."
                   ).with_model("gemini", "gemini-3.1-flash-image-preview"
                   ).with_params(modalities=["image", "text"])
    _, images = await chat.send_message_multimodal_response(UserMessage(text=PROMPT))
    if not images:
        raise RuntimeError("No image returned")
    # Save as JPG (drop alpha, resize 512x512 like other icons)
    from PIL import Image
    import io
    png_bytes = base64.b64decode(images[0]["data"])
    img = Image.open(io.BytesIO(png_bytes)).convert("RGB")
    img = img.resize((512, 512), Image.LANCZOS)
    img.save(OUT, format="JPEG", quality=88, optimize=True, progressive=True)
    print(f"✅ Saved: {OUT} ({os.path.getsize(OUT)//1024} KB)")

asyncio.run(main())
