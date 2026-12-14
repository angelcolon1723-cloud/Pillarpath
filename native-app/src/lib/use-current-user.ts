/**
 * Native current-user — shim for `@/lib/auth/use-current-user`.
 * Same AppUser shape; backed by the bearer session store.
 */
import { useSyncExternalStore } from "react";
import { getSessionState, subscribeSession } from "./auth-client";

export type AppUser = {
  id: string;
  displayName: string | null;
  primaryEmail: string | null;
  profileImageUrl: string | null;
  isDevFallback: boolean;
  role: "parent" | "teacher" | "admin";
};

export type CurrentUserState = {
  user: AppUser | null;
  isPending: boolean;
};

export function useCurrentUserState(): CurrentUserState {
  const s = useSyncExternalStore(subscribeSession, getSessionState, getSessionState);
  const u = s.user;
  return {
    user: u
      ? {
          id: u.id,
          displayName: u.name ?? null,
          primaryEmail: u.email ?? null,
          profileImageUrl: u.image ?? null,
          isDevFallback: false,
          role: u.role === "teacher" || u.role === "admin" ? u.role : "parent",
        }
      : null,
    isPending: s.isPending,
  };
}

export function useCurrentUser(): AppUser | null {
  return useCurrentUserState().user;
}
