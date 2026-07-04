/**
 * Thin SendGrid wrapper. Mirrors the pattern already used by
 * booking.mts and contact.mts:
 *   - If SENDGRID_API_KEY + SENDGRID_FROM_EMAIL are set → real send
 *   - Otherwise → structured console log (dev-friendly, non-fatal)
 *
 * Errors never bubble to the caller. This is transactional email —
 * missing an email must not block a user-facing operation.
 */

export type EmailPayload = {
  to: string | string[];
  subject: string;
  /** Plain-text body. Required. */
  text: string;
  /** Optional HTML body. Falls back to text if omitted. */
  html?: string;
};

function toArray(v: string | string[]): string[] {
  return Array.isArray(v) ? v : [v];
}

export async function sendEmail(payload: EmailPayload): Promise<{ sent: boolean; provider: "sendgrid" | "console"; error?: string }> {
  const apiKey = process.env.SENDGRID_API_KEY;
  const sender = process.env.SENDGRID_FROM_EMAIL;

  const tos = toArray(payload.to).filter(Boolean);
  if (tos.length === 0) return { sent: false, provider: "console", error: "no_recipient" };

  if (!apiKey || !sender) {
    // Dev mode / secrets not yet wired — log everything so it can be inspected
    // via `netlify logs` or `docker logs` and never block the caller.
    console.info("[email:console]", {
      to: tos,
      subject: payload.subject,
      preview: payload.text.slice(0, 240),
    });
    return { sent: false, provider: "console" };
  }

  try {
    const res = await fetch("https://api.sendgrid.com/v3/mail/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        personalizations: [{ to: tos.map((email) => ({ email })) }],
        from: { email: sender, name: "Maxton Autoz" },
        subject: payload.subject,
        content: [
          { type: "text/plain", value: payload.text },
          { type: "text/html", value: payload.html || payload.text.replace(/\n/g, "<br/>") },
        ],
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.warn("[email:sendgrid] non-2xx", res.status, body.slice(0, 200));
      return { sent: false, provider: "sendgrid", error: `sendgrid_${res.status}` };
    }

    return { sent: true, provider: "sendgrid" };
  } catch (err: any) {
    console.warn("[email:sendgrid] error", err?.message || err);
    return { sent: false, provider: "sendgrid", error: String(err?.message || err) };
  }
}

export const SUPPORT_EMAIL_TO = process.env.SUPPORT_EMAIL || "support@maxtonautoz.com";
