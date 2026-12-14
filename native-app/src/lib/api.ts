/**
 * Native API seam (Lane 2).
 *
 * Every server-function shim talks to the Lane 1 REST API under
 * `${API_ORIGIN}/api/native/*` with `Authorization: Bearer <token>`.
 * Inside the Capacitor app the Origin is https://localhost; the server
 * side owns CORS/trusted-origin handling for that origin.
 *
 * The bearer token lives in localStorage under the SAME key the web
 * native shell already used (`grok-auth.bearer-token`), so an upgraded
 * install keeps its session.
 */
export const API_ORIGIN: string =
  (import.meta.env.VITE_PP_API_ORIGIN as string | undefined) ??
  "https://pillarpath.vercel.app";

const BEARER_KEY = "grok-auth.bearer-token";

export function getBearerToken(): string | null {
  try {
    return window.localStorage.getItem(BEARER_KEY);
  } catch {
    return null;
  }
}

export function setBearerToken(token: string | null): void {
  try {
    if (token) window.localStorage.setItem(BEARER_KEY, token);
    else window.localStorage.removeItem(BEARER_KEY);
  } catch {
    /* storage unavailable — session simply won't persist */
  }
}

/** Server functions are called as fn() or fn({ data }); normalize. */
export type FnArgs<T = Record<string, unknown>> = { data?: T } | undefined;
export function dataOf<T>(args: FnArgs<T>): T {
  return (args?.data ?? {}) as T;
}

function errorMessage(body: unknown, status: number): string {
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    const err = b.error;
    if (typeof err === "string" && err) return err;
    if (err && typeof err === "object") {
      const e = err as Record<string, unknown>;
      if (typeof e.message === "string" && e.message) return e.message;
      if (typeof e.code === "string" && e.code) return e.code;
    }
    if (typeof b.message === "string" && b.message) return b.message;
    if (typeof b.code === "string" && b.code) return b.code;
  }
  return `Request failed (${status})`;
}

/**
 * One REST call against /api/native. Returns the JSON body, unwrapping a
 * lone `{ data: ... }` envelope if Lane 1 uses one. Throws Error with
 * the server's message (codes like OTP_REQUIRED survive in the message,
 * which the role gate keys off — same as the web server functions).
 */
export async function api<T = unknown>(
  method: "GET" | "POST" | "PUT",
  path: string,
  body?: unknown,
): Promise<T> {
  const token = getBearerToken();
  let res: Response;
  try {
    res = await fetch(`${API_ORIGIN}/api/native/${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Couldn't reach PillarPath — check your connection and try again.");
  }
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON body */
  }
  if (!res.ok) throw new Error(errorMessage(json, res.status));
  if (
    json &&
    typeof json === "object" &&
    !Array.isArray(json) &&
    Object.keys(json as object).length === 1 &&
    "data" in (json as Record<string, unknown>)
  ) {
    return (json as { data: T }).data;
  }
  return json as T;
}

/**
 * Honest deferred state: a server function with no Lane 1 endpoint yet.
 * Writes throw this (the UI toasts it); reads that the UI already
 * degrades on return empty shapes instead — see each shim. Never fake
 * data.
 */
export function deferred(feature: string): never {
  throw new Error(
    `${feature} isn't available in the app yet — please use pillarpath.vercel.app for this.`,
  );
}

/**
 * Open a URL outside the bundle (Stripe checkout, Society Network,
 * teacher-library files): Capacitor Browser in the app, a new tab when
 * previewing the bundle in a desktop browser. The bundled screens are
 * never navigated away.
 */
export async function openExternal(url: string): Promise<void> {
  if (!url) return;
  const absolute = url.startsWith("/") ? `${API_ORIGIN}${url}` : url;
  try {
    const { Capacitor } = await import("@capacitor/core");
    if (Capacitor.isNativePlatform()) {
      const { Browser } = await import("@capacitor/browser");
      await Browser.open({ url: absolute });
      return;
    }
  } catch {
    /* fall through to window.open */
  }
  window.open(absolute, "_blank", "noopener,noreferrer");
}

declare global {
  // eslint-disable-next-line no-var
  var __ppOpenExternal: ((url: string) => void) | undefined;
}
