/**
 * Native auth client — shim for `@/lib/auth/client`.
 *
 * Same export names the web components use (authClient, signInDirect,
 * signOut, clearOAuthInflight, getBearerToken, isNativeShell,
 * authEnabled, GROK_PROVIDERS), backed by the live Better Auth at
 * https://pillarpath.vercel.app with a bearer token in localStorage
 * (the existing native pattern). No cookies, no /auth/app-cookie
 * transplant: the deep link returns the token, we store it, we go home.
 */
import { Capacitor } from "@capacitor/core";
import { clearAccountScope } from "@/lib/account-scope";
import { API_ORIGIN, getBearerToken, setBearerToken, openExternal } from "./api";
import type { SocialProviderInfo } from "@/lib/auth/social-providers-list";

export { getBearerToken };
export const authEnabled = true;
export const GROK_PROVIDERS: readonly { providerId: string; idp: string; label: string }[] = [];

export function isNativeShell(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export type SessionUser = {
  id: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
  role?: string | null;
};
export type SessionState = {
  user: SessionUser | null;
  isPending: boolean;
  /** Bumped on every auth transition so the state router re-decides. */
  epoch: number;
};

let state: SessionState = { user: null, isPending: true, epoch: 0 };
const listeners = new Set<() => void>();

export function getSessionState(): SessionState {
  return state;
}
export function subscribeSession(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function setState(patch: Partial<SessionState>) {
  state = { ...state, ...patch, epoch: state.epoch + 1 };
  listeners.forEach((fn) => fn());
}

type AuthResult<T> = { data: T | null; error: { message: string } | null };

async function authFetch<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<AuthResult<T>> {
  const token = getBearerToken();
  let res: Response;
  try {
    res = await fetch(`${API_ORIGIN}/api/auth${path}`, {
      method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
      headers: {
        ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    return { data: null, error: { message: "Couldn't reach PillarPath — check your connection." } };
  }
  // Better Auth's bearer plugin hands the session token back in this
  // header on sign-in/sign-up; it is the app's only credential.
  const issued = res.headers.get("set-auth-token");
  if (issued) setBearerToken(issued);
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON */
  }
  if (!res.ok) {
    const b = (json ?? {}) as Record<string, unknown>;
    const message =
      (typeof b.message === "string" && b.message) ||
      (typeof b.code === "string" && b.code) ||
      `Sign-in failed (${res.status})`;
    return { data: null, error: { message } };
  }
  // Some flows also carry the token in the body.
  const bodyToken = (json as { token?: unknown } | null)?.token;
  if (typeof bodyToken === "string" && bodyToken) setBearerToken(bodyToken);
  return { data: json as T, error: null };
}

/** Refresh the session store from the server (bearer-authenticated). */
export async function refreshSession(): Promise<SessionUser | null> {
  if (!getBearerToken()) {
    setState({ user: null, isPending: false });
    return null;
  }
  const { data } = await authFetch<{ user: SessionUser; session: unknown } | null>(
    "/get-session",
  );
  const user = data?.user ?? null;
  if (!user) setBearerToken(null); // dead token — don't keep presenting it
  setState({ user, isPending: false });
  return user;
}

/** Adopt a token handed back by the pillarpath://auth deep link. */
export async function adoptDeepLinkToken(token: string): Promise<boolean> {
  setBearerToken(token);
  clearOAuthInflight();
  const user = await refreshSession();
  return user !== null;
}

export const authClient = {
  signIn: {
    email: async (input: { email: string; password: string }) => {
      const r = await authFetch("/sign-in/email", { body: input });
      if (!r.error) await refreshSession();
      return r;
    },
  },
  signUp: {
    email: async (input: { name: string; email: string; password: string }) => {
      const r = await authFetch("/sign-up/email", { body: input });
      if (!r.error) await refreshSession();
      return r;
    },
  },
  requestPasswordReset: async (input: { email: string; redirectTo?: string }) =>
    authFetch("/request-password-reset", {
      body: {
        email: input.email,
        // The reset link lands on the web reset page (acceptable v1).
        redirectTo: input.redirectTo ?? `${API_ORIGIN}/reset-password`,
      },
    }),
  changePassword: async (input: {
    currentPassword: string;
    newPassword: string;
    revokeOtherSessions?: boolean;
  }) => authFetch("/change-password", { body: input }),
  getSession: async (): Promise<
    AuthResult<{ user: SessionUser; session: unknown }>
  > => {
    const user = await refreshSession();
    return {
      data: user ? { user, session: null } : null,
      error: null,
    };
  },
  signOut: async () => authFetch("/sign-out", { body: {} }),
};

/** Sign out truly ends the session: server first, then local state. */
export async function signOut(): Promise<void> {
  clearOAuthInflight();
  clearAccountScope();
  try {
    await authClient.signOut();
  } catch {
    /* local clear below still ends this device's session */
  }
  setBearerToken(null);
  setState({ user: null, isPending: false });
}

// ── OAuth in-flight guard (same marker/TTL as the web client) ────────
const OAUTH_INFLIGHT_KEY = "pillarpath.oauth-inflight";
export function clearOAuthInflight(): void {
  try {
    window.localStorage.removeItem(OAUTH_INFLIGHT_KEY);
  } catch {
    /* ignore */
  }
}
function claimOAuthInflight(): void {
  try {
    window.localStorage.setItem(OAUTH_INFLIGHT_KEY, String(Date.now()));
  } catch {
    /* proceed without the guard */
  }
}

/**
 * Social sign-in (Google et al.): the flow runs in the system browser
 * via the live /auth/app-start bridge and returns through the
 * pillarpath://auth deep link with the session token. In a desktop
 * preview of the bundle there is no deep link, so this opens the same
 * bridge in a new tab (sign-in completes on the web; the bundle stays
 * signed out — email sign-in is the preview road).
 */
export async function signInDirect(
  provider: SocialProviderInfo,
  opts: { callbackURL?: string; errorCallbackURL?: string } = {},
): Promise<void> {
  claimOAuthInflight();
  const dest = opts.callbackURL ?? "/";
  const start = `${API_ORIGIN}/auth/app-start?provider=${encodeURIComponent(provider.id)}&dest=${encodeURIComponent(dest)}`;
  try {
    await openExternal(start);
  } catch (e) {
    clearOAuthInflight();
    if (e instanceof Error && /not implemented/i.test(e.message)) {
      throw new Error(
        "This copy of the app is out of date. Please delete it and install the newest PillarPath app file, then sign in again.",
      );
    }
    throw e;
  }
}

/** Legacy broker sign-in — not offered in the standalone app. */
export async function signIn(): Promise<void> {
  throw new Error("Use Google or email sign-in below.");
}

/** Deep-link completion lives in App.tsx (state router); kept for parity. */
export async function completeAppAuthDeepLink(): Promise<boolean> {
  return false;
}
