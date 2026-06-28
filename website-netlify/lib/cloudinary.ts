/**
 * Cloudinary unsigned upload helper.
 *
 * Used by the admin Services CMS (and any future client-side upload UI) to
 * push an image directly to Cloudinary and get back a CDN URL. We never
 * touch `api_secret` here -- only the unsigned upload preset name +
 * cloud name (both safe to expose to the browser).
 *
 * Required Netlify env (already public via NEXT_PUBLIC_ prefix):
 *   NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME      e.g. "maxton-autoz"
 *   NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET   e.g. "services_unsigned"
 *
 * Cloudinary preset hardening (configure in Cloudinary Console):
 *   - Unsigned = ON
 *   - Folder = "services"
 *   - Allowed formats = jpg,png,webp
 *   - Max file size = 5 MB
 *   - Disallow public_id = true
 *
 * Returns secure_url, public_id, width, height, format. Throws on failure.
 */
export type CloudinaryUploadResult = {
  secure_url: string;
  public_id: string;
  width: number;
  height: number;
  format: string;
};

export async function uploadToCloudinary(file: File | Blob): Promise<CloudinaryUploadResult> {
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const preset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;
  if (!cloudName || !preset) {
    throw new Error("Cloudinary env vars missing (NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME, NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET)");
  }

  const form = new FormData();
  form.append("file", file);
  form.append("upload_preset", preset);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
    method: "POST",
    body: form,
    // IMPORTANT: do NOT set Content-Type manually -- let fetch build the
    // multipart boundary or the upload will silently fail.
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Cloudinary upload failed (${res.status})`);
  }
  if (typeof data.secure_url !== "string" || !data.secure_url.startsWith("https://res.cloudinary.com/")) {
    throw new Error("Cloudinary returned an unexpected URL shape");
  }
  return {
    secure_url: data.secure_url,
    public_id: String(data.public_id || ""),
    width: Number(data.width || 0),
    height: Number(data.height || 0),
    format: String(data.format || ""),
  };
}

/**
 * Build a delivery URL with on-the-fly transformations. Pass `c_fill,g_auto,w_160,h_100,f_auto,q_auto`
 * for thumbnails, or `c_fill,g_auto,w_1200,h_675,f_auto,q_auto` for hero images.
 *
 * If the input URL isn't a Cloudinary `res.cloudinary.com/.../image/upload/...` URL
 * (e.g. an admin pasted a generic CDN link), we return it unchanged.
 */
export function cloudinaryTransform(url: string, transform: string): string {
  if (!url) return url;
  const marker = "/image/upload/";
  const idx = url.indexOf(marker);
  if (idx < 0 || !url.includes("res.cloudinary.com")) return url;
  return url.slice(0, idx + marker.length) + transform + "/" + url.slice(idx + marker.length);
}
