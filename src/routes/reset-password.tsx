import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth/client";
import { PillarMark } from "@/components/kiddo/mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/reset-password")({
  component: ResetPasswordPage,
});

/**
 * Set a new password from the emailed reset link.
 *
 * Better Auth emails a link to /api/auth/reset-password/:token, which
 * validates the token and redirects here with ?token=… (or
 * ?error=INVALID_TOKEN when expired/used). Posting the new password to
 * authClient.resetPassword creates a credential account when the user
 * has none yet — so Google-only accounts can set a password here too.
 */
function ResetPasswordPage() {
  const navigate = useNavigate();
  const [token, setToken] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const t = q.get("token");
    if (t) setToken(t);
    else setInvalid(true);
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!token) return;
    if (password !== confirmPassword) {
      toast.error("Passwords don't match — please retype them.");
      return;
    }
    setBusy(true);
    try {
      const result = await authClient.resetPassword({
        newPassword: password,
        token,
      });
      if (result.error) throw new Error(result.error.message);
      setDone(true);
      toast.success("Password set — sign in with your new password.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't set the password — the link may have expired.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="theme-landing min-h-dvh bg-bg px-5 py-8 text-ink">
      <div className="mx-auto grid min-h-[calc(100dvh-4rem)] max-w-6xl items-center gap-10">
        <section className="mx-auto w-full max-w-md rounded-[2rem] border border-border bg-surface p-6 shadow-[var(--shadow-border-hover)] sm:p-8">
          <div className="mb-6">
            <div className="mb-4 flex items-center gap-3">
              <PillarMark />
              <span className="font-display text-2xl font-semibold">Pillarpath</span>
            </div>
            <div className="mb-2 flex items-center gap-2 text-accent">
              <LockKeyhole className="size-4" />
              <span className="text-sm font-semibold">Secure family account</span>
            </div>
            <h2 className="font-display text-3xl font-semibold">
              Set a new password
            </h2>
            <p className="mt-1 text-sm text-muted">
              Choose a password for your PillarPath account. You'll use it
              with your email to sign in, including in the app.
            </p>
          </div>

          {done ? (
            <div>
              <p className="rounded-2xl border border-border bg-bg p-4 text-sm text-muted" role="status">
                Your password is set. Sign in with your email and the new
                password — in the app, use the regular email sign-in.
              </p>
              <Button
                className="mt-4 h-12 w-full"
                onClick={() => void navigate({ to: "/login" })}
              >
                Go to sign in
                <ArrowRight className="size-4" />
              </Button>
            </div>
          ) : invalid ? (
            <div>
              <p className="rounded-2xl border border-danger/40 bg-danger-soft p-4 text-sm" role="alert">
                <span className="font-semibold text-danger">
                  This reset link is invalid or has expired.
                </span>{" "}
                <span className="text-muted">
                  Request a fresh link from the sign-in page — links expire
                  after 1 hour and work once.
                </span>
              </p>
              <Button
                className="mt-4 h-12 w-full"
                onClick={() => void navigate({ to: "/login" })}
              >
                Back to sign in
                <ArrowRight className="size-4" />
              </Button>
            </div>
          ) : (
            <form className="space-y-3" onSubmit={submit}>
              <Input
                type="password"
                placeholder="New password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                required
              />
              <Input
                type="password"
                placeholder="Confirm new password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                minLength={8}
                required
              />
              <Button className="h-12 w-full" disabled={busy || !token}>
                {busy ? "Working…" : "Set password"}
                <ArrowRight className="size-4" />
              </Button>
            </form>
          )}

          <p className="mt-5 text-center text-sm text-muted">
            <Link to="/login" className="underline-offset-4 hover:text-ink hover:underline">
              Back to sign in
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
