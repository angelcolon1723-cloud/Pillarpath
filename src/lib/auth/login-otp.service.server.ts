/**
 * Login-OTP ceremony services (server-only) — shared by the web server
 * functions (`@/lib/auth/login-otp`) and the native API. Bodies extracted
 * verbatim from the handlers (see the `context` shim). Callers MUST pass
 * a server-verified userId resolved with `skipOtpCheck: true` — these
 * endpoints ARE the ceremony.
 */
import { createHash, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { getSql } from "@/lib/db";
import { EmailNotConfiguredError, isEmailConfigured, sendLoginCodeEmail } from "@/lib/email.server";

const OTP_TTL_MS = 10 * 60 * 1000;
const REQUIRED_MARKER_TTL_MS = 24 * 60 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

const otpIdentifier = (userId: string) => `login-otp:${userId}`;
const requiredIdentifier = (userId: string) => `login-otp-required:${userId}`;

type OtpRow = {
  identifier: string;
  value: string;
  expiresAt: string;
  createdAt: string;
};

async function getOtpRow(identifier: string): Promise<OtpRow | null> {
  const sql = await getSql();
  const rows = await sql<OtpRow>`
    select identifier, value, "expiresAt", "createdAt"
    from verification where identifier = ${identifier} limit 1`;
  return rows[0] ?? null;
}

async function deleteRows(identifiers: string[]): Promise<void> {
  if (identifiers.length === 0) return;
  const sql = await getSql();
  await sql`delete from verification where identifier = any(${identifiers})`;
}

function hashCode(code: string): string {
  return createHash("sha256").update(code, "utf8").digest("hex");
}

function codesEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

async function getUserEmail(userId: string): Promise<string | null> {
  const sql = await getSql();
  const rows = await sql<{ email: string | null }>`
    select email from "user" where id = ${userId} limit 1`;
  return rows[0]?.email ?? null;
}

export async function requestLoginOtpForUser(
  userId: string,
): Promise<{ sent: boolean; deliveryFailed?: boolean }> {
  const context = { userId };
  if (!isEmailConfigured()) return { sent: false };

  const email = await getUserEmail(userId);
  if (!email) throw new Error("No email address on this account.");

  const existing = await getOtpRow(otpIdentifier(userId));
  if (existing) {
    const ageMs = Date.now() - new Date(existing.createdAt).getTime();
    const expired = new Date(existing.expiresAt).getTime() <= Date.now();
    if (!expired && ageMs < RESEND_COOLDOWN_MS) {
      throw new Error("A code was just sent — please wait a minute before requesting another.");
    }
  }

  const code = String(randomInt(1000, 10000)); // always 4 digits
  const now = new Date();
  const sql = await getSql();
  await deleteRows([otpIdentifier(userId)]);
  await sql`
    insert into verification (id, identifier, value, "expiresAt")
    values (${randomUUID()}, ${otpIdentifier(userId)},
            ${JSON.stringify({ hash: hashCode(code), attempts: 0 })},
            ${new Date(now.getTime() + OTP_TTL_MS)})`;
  await deleteRows([requiredIdentifier(userId)]);
  await sql`
    insert into verification (id, identifier, value, "expiresAt")
    values (${randomUUID()}, ${requiredIdentifier(userId)}, '1',
            ${new Date(now.getTime() + REQUIRED_MARKER_TTL_MS)})`;

  try {
    await sendLoginCodeEmail(email, code);
  } catch (err) {
    if (err instanceof EmailNotConfiguredError) return { sent: false };
    // The code could not be delivered (e.g. the sandbox sending domain
    // can only reach the account owner's inbox). Never leave the
    // account locked behind a code that isn't coming: clear the whole
    // ceremony so the session is usable, and report the failure so
    // the client can sign the user in without the extra step — with
    // a visible notice, never silently.
    await deleteRows([otpIdentifier(userId), requiredIdentifier(userId)]);
    return { sent: false, deliveryFailed: true };
  }
  return { sent: true };
}

export async function verifyLoginOtpForUser(
  userId: string,
  data: { code: string },
): Promise<{ ok: true }> {
  const context = { userId };
  const row = await getOtpRow(otpIdentifier(userId));
  if (!row || new Date(row.expiresAt).getTime() <= Date.now()) {
    await deleteRows([otpIdentifier(userId)]);
    throw new Error("That code expired — request a new one.");
  }
  let parsed: { hash: string; attempts: number };
  try {
    parsed = JSON.parse(row.value) as { hash: string; attempts: number };
  } catch {
    await deleteRows([otpIdentifier(userId)]);
    throw new Error("That code is no longer valid — request a new one.");
  }
  if (parsed.attempts >= MAX_ATTEMPTS) {
    await deleteRows([otpIdentifier(userId)]);
    throw new Error("Too many wrong attempts — request a new code.");
  }
  if (!codesEqual(hashCode(data.code), parsed.hash)) {
    const sql = await getSql();
    await sql`
      update verification set value = ${JSON.stringify({ hash: parsed.hash, attempts: parsed.attempts + 1 })}
      where identifier = ${otpIdentifier(userId)}`;
    const remaining = MAX_ATTEMPTS - parsed.attempts - 1;
    throw new Error(
      remaining > 0
        ? `Incorrect code — ${remaining} ${remaining === 1 ? "try" : "tries"} left.`
        : "Incorrect code — request a new one.",
    );
  }
  await deleteRows([otpIdentifier(userId), requiredIdentifier(userId)]);
  return { ok: true };
}

export async function getLoginOtpStateForUser(
  userId: string,
): Promise<{ required: boolean; emailConfigured: boolean }> {
  const context = { userId };
  const emailConfigured = isEmailConfigured();
  if (!emailConfigured) return { required: false, emailConfigured };
  const row = await getOtpRow(requiredIdentifier(userId));
  const required = !!row && new Date(row.expiresAt).getTime() > Date.now();
  return { required, emailConfigured };
}
