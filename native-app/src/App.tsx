/**
 * Tiny state router replacing TanStack Router.
 *
 * boot (session resolving) → signed-out: Login · signed-in: RoleGate
 * (role picker on first sign-in) → PillarpathApp shell verbatim
 * (parent dock, admin workspace switcher, consent gate, kids splash,
 * launch splash once per launch — all inside the shell).
 *
 * `entered` separates "a session exists" from "the login ceremony
 * finished": email sign-in creates the session before its 4-digit OTP
 * step, so the shell must wait for Login's onSignedIn. A returning
 * session (token already stored at boot) and the Google deep link
 * enter directly; RoleGate still routes an owed OTP back to Login.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PillarpathApp } from "@/components/pillarpath-app";
import { PillarMark } from "@/components/kiddo/mark";
import {
  adoptDeepLinkToken,
  getSessionState,
  refreshSession,
  subscribeSession,
} from "./lib/auth-client";
import { getBearerToken } from "./lib/api";
import { LoginPage } from "./lib/Login";
import { RoleGate } from "./lib/RoleGate";

function BootScreen() {
  return (
    <div className="grid min-h-dvh place-items-center bg-bg text-ink">
      <div className="text-center">
        <div className="mx-auto mb-4">
          <PillarMark className="size-14" />
        </div>
        <p className="font-display text-2xl font-semibold">Pillarpath</p>
        <p className="mt-1 text-sm text-muted">Preparing your family workspace…</p>
      </div>
    </div>
  );
}

const handledLinks = new Map<string, number>();

export default function App() {
  const session = useSyncExternalStore(
    subscribeSession,
    getSessionState,
    getSessionState,
  );
  const [entered, setEntered] = useState<boolean>(() => getBearerToken() !== null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [resumeOtp, setResumeOtp] = useState(false);
  const [gateKey, setGateKey] = useState(0);
  const enteredRef = useRef(entered);
  enteredRef.current = entered;

  // Resolve the stored session once at boot.
  useEffect(() => {
    void refreshSession();
  }, []);

  // Sign-out (or a dead token) drops back to Login.
  useEffect(() => {
    if (!session.isPending && !session.user && enteredRef.current) {
      setEntered(false);
      setResumeOtp(false);
    }
  }, [session.isPending, session.user]);

  const handleDeepLink = useCallback(async (rawUrl: string) => {
    let u: URL;
    try {
      u = new URL(rawUrl);
    } catch {
      return;
    }
    if (u.protocol !== "pillarpath:" || u.host !== "auth") return;
    const at = handledLinks.get(rawUrl);
    if (at && Date.now() - at < 15_000) return; // warm + launch double-fire
    handledLinks.set(rawUrl, Date.now());
    const token = u.searchParams.get("token");
    if (!token) {
      setLoginError(u.searchParams.get("error") ?? "app_handoff_failed");
      setEntered(false);
      return;
    }
    // Store bearer, go home. No /auth/app-cookie transplant.
    const ok = await adoptDeepLinkToken(token);
    if (ok) {
      setLoginError(null);
      setResumeOtp(false);
      setEntered(true);
    } else {
      setLoginError("app_handoff_session_invalid");
      setEntered(false);
    }
  }, []);

  // pillarpath://auth deep links (warm opens + cold-start launch URL).
  useEffect(() => {
    let remove: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      try {
        const { Capacitor } = await import("@capacitor/core");
        if (!Capacitor.isNativePlatform()) return;
        const { App: CapApp } = await import("@capacitor/app");
        const handle = await CapApp.addListener("appUrlOpen", (e) => {
          void handleDeepLink(e.url);
        });
        if (cancelled) {
          void handle.remove();
          return;
        }
        remove = () => void handle.remove();
        const launch = await CapApp.getLaunchUrl().catch(() => null);
        if (launch?.url) void handleDeepLink(launch.url);
      } catch {
        /* not in the native shell — email/Google-web roads still work */
      }
    })();
    return () => {
      cancelled = true;
      remove?.();
    };
  }, [handleDeepLink]);

  if (session.isPending && !session.user) return <BootScreen />;

  if (!session.user || !entered) {
    return (
      <LoginPage
        initialError={loginError}
        resumeOtp={resumeOtp && session.user !== null}
        onSignedIn={() => {
          setLoginError(null);
          setResumeOtp(false);
          setEntered(true);
        }}
      />
    );
  }

  return (
    <RoleGate
      key={gateKey}
      onOtpRequired={() => {
        setResumeOtp(true);
        setEntered(false);
      }}
      onRoleChosen={() => setGateKey((k) => k + 1)}
    >
      <PillarpathApp />
    </RoleGate>
  );
}
