import { Practice } from "./Practice";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import App from "./App";
import { API_ORIGIN, openExternal } from "./lib/api";
import "./native.css";

// Checkout / file URLs from verbatim web components open outside the
// bundle (Capacitor Browser) — see the transform in vite.config.ts.
globalThis.__ppOpenExternal = (url: string) => {
  void openExternal(url);
};

// The Society Network doorway is a plain <a href="/society"> in the
// shell; in the bundle it must open the live site in the system
// browser, never navigate the bundled screens away.
document.addEventListener("click", (e) => {
  const anchor = (e.target as HTMLElement).closest?.("a[href='/society']");
  if (anchor) {
    e.preventDefault();
    void openExternal(`${API_ORIGIN}/society`);
  }
});

// Dismiss the native launch splash once the bundle has painted.
void (async () => {
  try {
    const { Capacitor } = await import("@capacitor/core");
    if (!Capacitor.isNativePlatform()) return;
    const { SplashScreen } = await import("@capacitor/splash-screen");
    await SplashScreen.hide().catch(() => {});
  } catch {
    /* browser preview */
  }
})();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {import.meta.env.MODE === "practice" ? <Practice /> : <App />}
    <Toaster
      position="bottom-center"
      theme="dark"
      offset={96}
      toastOptions={{
        className:
          "!bg-ink !text-bg !border-0 !shadow-[var(--shadow-border)] !rounded-lg !font-sans",
      }}
    />
  </StrictMode>,
);
