/** Shim for `@/lib/auth/login-otp` — 4-digit email code ceremony. */
import { api, dataOf, type FnArgs } from "../lib/api";

export const requestLoginOtp = () =>
  api<{ sent: boolean; deliveryFailed?: boolean }>(
    "POST",
    "auth/login-otp/request",
    {},
  );
export const verifyLoginOtp = (args: FnArgs<{ code: string }>) =>
  api<{ ok: true }>("POST", "auth/login-otp/verify", dataOf(args));
export const getLoginOtpState = () =>
  api<{ required: boolean; emailConfigured: boolean }>("GET", "auth/login-otp/state");
