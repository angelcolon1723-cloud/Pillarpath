/**
 * Scoped CORS for the standalone native app (Capacitor WebView).
 *
 * The native app runs on origin `https://localhost` (Capacitor's default
 * Android scheme/host) and calls this server cross-origin with a bearer
 * token — never cookies. So CORS is reflected for that ONE exact origin
 * only, with no `Access-Control-Allow-Credentials`: a bearer token is not
 * ambient authority, and no other website can claim the `https://localhost`
 * origin in a browser (the browser sets `Origin` itself).
 *
 * Every other origin gets no CORS headers at all — unchanged behavior.
 * Used by `/api/auth/$` (sign-in etc.) and `/api/native/$` (data API).
 * The server-fn RPC surface is NOT opened up: its CSRF + isolation
 * middleware stay exactly as they are.
 */
export const NATIVE_APP_ORIGIN = "https://localhost";

const ALLOW_METHODS = "GET, POST, PUT, OPTIONS";
const ALLOW_HEADERS = "authorization, content-type";
const EXPOSE_HEADERS = "set-auth-token";

export function isNativeAppOrigin(request: Request): boolean {
  return request.headers.get("origin") === NATIVE_APP_ORIGIN;
}

/**
 * Answer a CORS preflight from the native app directly (204), or return
 * null when the origin is not the native app (caller decides — typically
 * 405, which is what these routes did before native support).
 */
export function nativePreflightResponse(request: Request): Response | null {
  if (!isNativeAppOrigin(request)) return null;
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": NATIVE_APP_ORIGIN,
      "Access-Control-Allow-Methods": ALLOW_METHODS,
      "Access-Control-Allow-Headers": ALLOW_HEADERS,
      "Access-Control-Expose-Headers": EXPOSE_HEADERS,
      Vary: "Origin",
    },
  });
}

/**
 * Add native-app CORS headers to an actual response. Non-native origins
 * return the original response untouched. `set-auth-token` is exposed so
 * the app can read the bearer token Better Auth returns on sign-in.
 */
export function withNativeCors(request: Request, response: Response): Response {
  if (!isNativeAppOrigin(request)) return response;
  const nullBodyStatus =
    response.status === 204 || response.status === 205 || response.status === 304;
  const decorated = new Response(nullBodyStatus ? null : response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
  decorated.headers.set("Access-Control-Allow-Origin", NATIVE_APP_ORIGIN);
  decorated.headers.set("Access-Control-Expose-Headers", EXPOSE_HEADERS);
  const vary = decorated.headers.get("vary");
  if (!vary) {
    decorated.headers.set("Vary", "Origin");
  } else if (
    !vary
      .toLowerCase()
      .split(",")
      .map((v) => v.trim())
      .includes("origin")
  ) {
    decorated.headers.set("Vary", `${vary}, Origin`);
  }
  return decorated;
}
