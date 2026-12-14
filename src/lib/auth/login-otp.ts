/**
 * Password-login two-step verification (4-digit email code).
 *
 * Ceremony:
 *   1. Client signs in with email+password (better-auth, session created).
 *   2. Client calls `requestLoginOtp()` -> server generates a 4-digit code,
 *      stores its SHA-256 in the `verification` table
 *      (`login-otp:<userId>`, 10-min expiry), marks the ceremony pending
 *      (`login-otp-required:<userId>`, 24h expiry), and emails the code.
 *   3. Client calls `verifyLoginOtp({ code })` -> on success both rows are
 *      deleted and the session is fully usable.
 *
 * Enforcement is server-side: `requireUserId` (verify.server.ts) throws
 * `OtpRequiredError` while the pending marker exists, so every data server
 * function stays closed until the code is verified. OAuth sessions never get
 * the marker, so Google/Apple/etc. logins are unaffected.
 *
 * When no email provider is configured (RESEND_API_KEY absent — local dev,
 * preview), the whole ceremony is inert: `requestLoginOtp` returns
 * `{ sent: false }` and `requireUserId` skips the check.
 */
import { createMiddleware, createServerFn } from "@tanstack/react-start";
import {
  getLoginOtpStateForUser,
  requestLoginOtpForUser,
  verifyLoginOtpForUser,
} from "@/lib/auth/login-otp.service.server";

/** Same as authMiddleware, but skips the OTP enforcement (these ARE the ceremony). */
const otpBypassMiddleware = createMiddleware({ type: "function" })
  .client(async ({ next }) => {
    const { getBearerToken } = await import("@/lib/auth/client");
    return next({ sendContext: { bearerToken: getBearerToken() ?? undefined } });
  })
  .server(async ({ next, context }) => {
    const { assertSameSiteRequest } = await import(
      "@/lib/auth/isolation.server"
    );
    const { requireUserId } = await import("@/lib/auth/verify.server");
    assertSameSiteRequest();
    const userId = await requireUserId(context.bearerToken, {
      skipOtpCheck: true,
    });
    return next({ context: { userId } });
  });

/**
 * Generate and email a fresh 4-digit login code. Replaces any previous code.
 * Returns `{ sent: false }` when email isn't configured (ceremony inert).
 */
export const requestLoginOtp = createServerFn({ method: "POST" })
  .middleware([otpBypassMiddleware])
  .handler(async ({ context }) => requestLoginOtpForUser(context.userId));

/** Verify the 4-digit code. On success the ceremony completes. */
export const verifyLoginOtp = createServerFn({ method: "POST" })
  .middleware([otpBypassMiddleware])
  .validator((input: { code: string }) => {
    if (!/^\d{4}$/.test(input.code)) {
      throw new Error("Enter the 4-digit code from your email.");
    }
    return input;
  })
  .handler(async ({ context, data }) => verifyLoginOtpForUser(context.userId, data));

/** Does the current session still owe the login code? (safety net for resumed sessions) */
export const getLoginOtpState = createServerFn({ method: "GET" })
  .middleware([otpBypassMiddleware])
  .handler(async ({ context }) => getLoginOtpStateForUser(context.userId));
