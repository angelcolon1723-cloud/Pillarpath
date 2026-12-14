/**
 * Outbound email for PillarPath (server-only).
 *
 * Sends via the Resend API using `RESEND_API_KEY` (Vercel production env var,
 * sensitive). When the key is absent (local dev, preview) sending is disabled
 * and callers must degrade gracefully — never crash the auth flow.
 *
 * Free-tier note: until a sending domain is verified in Resend, mail must go
 * out from `onboarding@resend.dev`.
 */

const RESEND_URL = "https://api.resend.com/emails";
const FROM = "PillarPath <onboarding@resend.dev>";

/** True when the app can actually send email right now. */
export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

/** Thrown when a code email is requested but no provider is configured. */
export class EmailNotConfiguredError extends Error {
  constructor() {
    super("EMAIL_NOT_CONFIGURED");
    this.name = "EmailNotConfiguredError";
  }
}

async function sendEmail(to: string, subject: string, text: string): Promise<void> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) throw new EmailNotConfiguredError();
  const res = await fetch(RESEND_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: FROM, to, subject, text }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error("[email] Resend send failed", {
      status: res.status,
      body: body.slice(0, 300),
    });
    throw new Error(`Email send failed (${res.status})`);
  }
}

export async function sendLoginCodeEmail(
  to: string,
  code: string,
): Promise<void> {
  await sendEmail(
    to,
    `Your PillarPath code: ${code}`,
    `Your PillarPath verification code is ${code}.\n\n` +
      `It expires in 10 minutes. If you didn't try to sign in, you can ignore this email.`,
  );
}

/**
 * Password-reset / set-password email. The URL is Better Auth's one-time
 * reset link (1-hour token). Until a sending domain is verified, Resend's
 * sandbox sender can only deliver to the Resend account owner's inbox —
 * other recipients fail at Resend, the error is logged by sendEmail, and
 * the caller (auth server) rethrows so it lands in runtime logs. It must
 * never fail silently.
 */
export async function sendPasswordResetEmail(
  to: string,
  url: string,
): Promise<void> {
  await sendEmail(
    to,
    "Reset your PillarPath password",
    `We received a request to reset (or set) the password for your PillarPath account.\n\n` +
      `Open this link to choose a new password:\n${url}\n\n` +
      `The link expires in 1 hour and can be used once. ` +
      `If you didn't request this, you can ignore this email — your password won't change.`,
  );
}
