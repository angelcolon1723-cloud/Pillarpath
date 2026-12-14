import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Gift,
  GraduationCap,
  Home,
  LayoutDashboard,
  LineChart,
  Mail,
  MoreHorizontal,
  PackageCheck,
  Settings,
  ShoppingBag,
  Sparkles,
  Store,
  Target,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { UserButton } from "@/lib/auth/gates";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import { activateAccountScope } from "@/lib/account-scope";
import {
  createCheckout,
  getPillarpathData,
  setCartQuantity,
} from "@/lib/pillarpath-server";
import { getSocietyStatus } from "@/lib/society-server";
import { getMyUnreadMessageCount } from "@/lib/teacher-server";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PillarMark } from "@/components/kiddo/mark";
import { SplashScreen } from "@/components/splash-screen";
import {
  ParentAward,
  ParentHistory,
  ParentHome,
  ParentLoad,
  ParentVault,
} from "@/components/kiddo/parent-views";
import { ParentStore } from "@/components/kiddo/parent-store";
import {
  ChildChores,
  ChildConfirm,
  ChildGoals,
  ChildHome,
  ChildLearn,
  ChildMarket,
  ChildVault,
} from "@/components/kiddo/child-views";
import { ParentChores, ParentClassroom } from "@/components/kiddo/parent-views";
import { StudioScreen } from "@/components/kiddo/studio";
import { WisdomRoom3D } from "@/components/kiddo/world/WisdomRoom3D";
import { PillarPlaza3D } from "@/components/kiddo/game/PillarPlaza3D";
import { societyScore } from "@/components/kiddo/world/WorldMap";
import { FutureUnitsMarket } from "@/components/kiddo/future-market";
import { UnitMarketView } from "@/components/kiddo/unit-market";
import {
  ChildClassroom,
  ParentTeachers,
  TeacherWorkspace,
  teacherNavIcons,
  teacherNavLabels,
  type TeacherSection,
} from "@/components/kiddo/teacher-views";
import { ChildGallery, ParentShowcase } from "@/components/kiddo/showcase";
import { SavingsGoals } from "@/components/kiddo/savings-goals";
import { ChildGive, ParentGive } from "@/components/kiddo/give";
import { useTeacher } from "@/store/teacher";
import { useSocial } from "@/store/social";
import { useLedger, type Screen } from "@/store/ledger";
import {
  Dashboard,
  EmptyState,
  FamilyProfiles,
  OrdersView,
  ProductArt,
  SectionIntro,
  SettingsView,
  money,
  type AppData,
  type ParentSection,
  type Product,
} from "@/components/commerce";
import { cn } from "@/lib/utils";

const parentNav: Array<[ParentSection, string, typeof Home]> = [
  ["dashboard", "Overview", LayoutDashboard],
  ["store", "Store", Store],
  ["orders", "Orders", PackageCheck],
  ["family", "Family", Users],
  ["goals", "Goals", Target],
  ["teachers", "Teachers", GraduationCap],
  ["future-units", "Future Units", BarChart3],
  ["unit-market", "Unit Market", LineChart],
  ["settings", "Settings", Settings],
];

const childNav: Array<[Screen, string, typeof Home]> = [
  ["home", "Home", Home],
  ["market", "Shop", ShoppingBag],
  ["vault", "Vault", Gift],
  ["studio", "Studio", Sparkles],
  ["classroom", "Class", GraduationCap],
];

const teacherNav: Array<[TeacherSection, string, typeof Home]> = (
  Object.keys(teacherNavLabels) as TeacherSection[]
).map((id) => [id, teacherNavLabels[id], teacherNavIcons[id]]);

type Role = "parent" | "child" | "teacher";

/**
 * Launch intro plays ONCE per app launch. It must never replay when the
 * shell remounts (session refetch) or the WebView reloads mid-session —
 * King's 2026-12-13 recording showed Loading -> splash -> intro video
 * interrupting the dashboard. A module flag covers remounts in this JS
 * lifetime; a timestamped sessionStorage marker covers full reloads.
 * The marker expires so a genuinely later launch still gets its intro.
 */
let launchSplashShown = false;
const LAUNCH_SPLASH_KEY = "pp:launch-splash-shown-at";
const LAUNCH_SPLASH_TTL_MS = 30 * 60 * 1000;
function launchSplashAlreadyShown(): boolean {
  if (launchSplashShown) return true;
  if (typeof window === "undefined") return false;
  try {
    const at = Number(window.sessionStorage.getItem(LAUNCH_SPLASH_KEY) ?? 0);
    if (at && Date.now() - at < LAUNCH_SPLASH_TTL_MS) {
      launchSplashShown = true;
      return true;
    }
  } catch {
    /* storage unavailable — module flag still guards remounts */
  }
  return false;
}
function markLaunchSplashShown() {
  launchSplashShown = true;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(LAUNCH_SPLASH_KEY, String(Date.now()));
  } catch {
    /* ignore */
  }
}

export function PillarpathApp({ initialRole }: { initialRole?: "parent" | "teacher" | "admin" }) {
  const user = useCurrentUser();
  const [data, setData] = useState<AppData | null>(null);
  const [, setLoading] = useState(true);
  // Workspace role comes from the DB-fresh `initialRole` handed down by
  // RoleGate — never a hardcoded default. ("admin" has no separate app
  // shell; admins land in the parent workspace.)
  //
  // ROLE LOCK (King's rule, 2026-10-08): every account gets its OWN
  // independent dashboard and that's it. A teacher account can never
  // open the parent or child dashboards, a parent can never open the
  // teacher dashboard, and the child view offers no route into either.
  // The workspace switcher therefore renders ONLY for admin (the
  // company master key, same pattern as the Society doorway); for
  // everyone else `role` is fixed at mount and no UI can change it.
  const isAdmin = initialRole === "admin";
  const [role, setRole] = useState<Role>(initialRole === "teacher" ? "teacher" : "parent");
  const [parentSection, setParentSection] = useState<ParentSection>("dashboard");
  const [teacherSection, setTeacherSection] = useState<TeacherSection>("dashboard");
  const [familyTab, setFamilyTab] = useState<"profiles" | "ledger">("profiles");
  const [basketOpen, setBasketOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  /** Fresh server-side admin check (DB truth, never the possibly-stale session). */
  const [societyAdmin, setSocietyAdmin] = useState<boolean | null>(null);
  /** Branded splashes: cinematic pillar on launch, World tour on kids' entrance. */
  const [splash, setSplash] = useState<"launch" | "kids" | null>(() =>
    launchSplashAlreadyShown() ? null : "launch",
  );

  useEffect(() => {
    if (splash === "launch") markLaunchSplashShown();
  }, [splash]);

  useEffect(() => {
    if (!moreOpen || societyAdmin !== null || !user || user.isDevFallback) return;
    let cancelled = false;
    getSocietyStatus()
      .then((s) => {
        if (!cancelled) setSocietyAdmin(s.isAdmin);
      })
      .catch(() => {
        if (!cancelled) setSocietyAdmin(false);
      });
    return () => {
      cancelled = true;
    };
  }, [moreOpen, societyAdmin, user]);

  const consent = useLedger((s) => s.consent);
  const ledgerScreen = useLedger((s) => s.screen);
  const setLedgerRole = useLedger((s) => s.setRole);
  const setLedgerScreen = useLedger((s) => s.setScreen);

  // Per-account on-device data (see @/lib/account-scope): once the
  // session user is known, point every local store at THIS account's
  // scope. If the scope moved (a different account signed in on this
  // device), reset the stores to their fresh state first so nothing
  // from the previous account survives in memory, then rehydrate from
  // this account's own slice of storage.
  const scopedUserId = user?.id ?? null;
  const scopedUserRole = user?.role ?? null;
  useEffect(() => {
    if (!scopedUserId || !scopedUserRole) return;
    if (activateAccountScope(scopedUserId, scopedUserRole) === "changed") {
      useLedger.getState().resetDemo();
      useTeacher.getState().resetDemo();
      useSocial.getState().resetDemo();
    }
    void Promise.resolve(useLedger.persist.rehydrate());
    void Promise.resolve(useTeacher.persist.rehydrate());
    void Promise.resolve(useSocial.persist.rehydrate());
  }, [scopedUserId, scopedUserRole]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setData(await getPillarpathData());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load Pillarpath");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const cartMap = useMemo(
    () => new Map((data?.cart ?? []).map((item) => [item.productId, item.quantity])),
    [data],
  );
  const cartLines = useMemo(
    () =>
      (data?.products ?? [])
        .filter((product) => cartMap.has(product.id))
        .map((product) => ({
          product,
          quantity: cartMap.get(product.id) ?? 0,
        })),
    [data, cartMap],
  );
  const cartTotal = cartLines.reduce(
    (sum, line) => sum + line.product.retail_price_cents * line.quantity,
    0,
  );

  // ---- In-app Back / Forward history (King's ask, 2026-10-08) --------
  // Browser-style navigation for the whole app: every workspace, tab,
  // and screen change is recorded as a location snapshot, and the
  // header's ‹ › buttons walk the stack. Snapshots are role-scoped —
  // the kid screen only counts in the child workspace, the family tab
  // only in the parent's — so background state changes in inactive
  // workspaces never pollute the trail.
  const navHistoryRef = useRef<string[]>([]);
  const navIndexRef = useRef(-1);
  const navApplyingRef = useRef<string | null>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [canGoForward, setCanGoForward] = useState(false);
  const locationKey =
    role === "child"
      ? `child|${ledgerScreen}`
      : role === "parent"
        ? `parent|${parentSection}|${familyTab}`
        : `teacher|${teacherSection}`;

  useEffect(() => {
    const sync = () => {
      setCanGoBack(navIndexRef.current > 0);
      setCanGoForward(navIndexRef.current < navHistoryRef.current.length - 1);
    };
    if (navApplyingRef.current) {
      // A back/forward jump is being applied — don't record the
      // intermediate renders as new history.
      if (navApplyingRef.current === locationKey) navApplyingRef.current = null;
      sync();
      return;
    }
    const h = navHistoryRef.current;
    if (h[navIndexRef.current] === locationKey) {
      sync();
      return;
    }
    navHistoryRef.current = h.slice(0, navIndexRef.current + 1);
    navHistoryRef.current.push(locationKey);
    if (navHistoryRef.current.length > 60) navHistoryRef.current.shift();
    navIndexRef.current = navHistoryRef.current.length - 1;
    sync();
  }, [locationKey]);

  // ---- Header mail badge (King's ask, 2026-10-08) ---------------------
  // Unread family-message count for the mail icon in the header of the
  // parent and teacher dashboards. Polls on navigation + every minute;
  // opening a thread dispatches "pp:unread-refresh" for an instant drop.
  const [unreadMsgs, setUnreadMsgs] = useState(0);
  useEffect(() => {
    if (!user || user.isDevFallback) return;
    let cancelled = false;
    const load = () => {
      getMyUnreadMessageCount()
        .then((r) => {
          if (!cancelled) setUnreadMsgs(r.count);
        })
        .catch(() => {});
    };
    load();
    const iv = setInterval(load, 60000);
    window.addEventListener("pp:unread-refresh", load);
    return () => {
      cancelled = true;
      clearInterval(iv);
      window.removeEventListener("pp:unread-refresh", load);
    };
  }, [user, locationKey]);

  // Full-screen Loading is for the FIRST load only. A later refresh()
  // (cart, settings, orders…) keeps the dashboard on screen — blanking
  // it read as the app restarting mid-session.
  if (!data || !user) {
    return (
      <div className="grid min-h-dvh place-items-center bg-bg text-ink">
        <div className="text-center">
          <div className="mx-auto mb-4">
            <PillarMark className="size-14" />
          </div>
          <p className="font-display text-2xl font-semibold">Loading Pillarpath</p>
          <p className="mt-1 text-sm text-muted">Preparing your family workspace…</p>
        </div>
      </div>
    );
  }

  async function qty(productId: string, quantity: number) {
    try {
      await setCartQuantity({ data: { productId, quantity } });
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update basket");
    }
  }

  function pickRole(next: Role) {
    // Role lock (defense in depth — the switcher UI is admin-only, and
    // a non-admin call that tries to leave the account's own dashboard
    // is refused outright).
    if (!isAdmin) {
      const home = initialRole === "teacher" ? "teacher" : "parent";
      if (next !== home) return;
    }
    if (next === "child" && !consent) {
      toast.message("Verify parental consent in Family before opening the child view");
      setRole("parent");
      setParentSection("family");
      setFamilyTab("ledger");
      setLedgerRole("parent");
      setLedgerScreen("home");
      return;
    }
    setRole(next);
    setLedgerRole(next === "teacher" ? "parent" : next);
    setLedgerScreen("home");
    setMoreOpen(false);
    // Entering the kids' world gets the full cinematic intro.
    if (next === "child") setSplash("kids");
  }

  const activeNav: Array<[string, string, typeof Home]> =
    role === "parent" ? parentNav : role === "child" ? childNav : teacherNav;
  const activeSection =
    role === "parent" ? parentSection : role === "child" ? ledgerScreen : teacherSection;

  function navigate(id: string) {
    if (role === "parent") {
      if (id === "family-ledger") {
        setParentSection("family");
        setFamilyTab("ledger");
      } else {
        setParentSection(id as ParentSection);
      }
    }
    else if (role === "child") setLedgerScreen(id as Screen);
    else setTeacherSection(id as TeacherSection);
  }

  /** Restore a recorded location snapshot (Back/Forward jumps). Uses the
   * raw setters on purpose: no splash replay, no consent re-gate — the
   * user already legitimately visited this location in this session. */
  function applyLocation(key: string) {
    const [r, a, b] = key.split("|");
    navApplyingRef.current = key;
    // Safety: if a setter no-ops and the target key never renders, don't
    // let the applying flag wedge the history recorder.
    setTimeout(() => {
      if (navApplyingRef.current === key) navApplyingRef.current = null;
    }, 900);
    if (r === "child") {
      setRole("child");
      setLedgerRole("child");
      setLedgerScreen(a as Screen);
    } else if (r === "parent") {
      setRole("parent");
      setLedgerRole("parent");
      setParentSection(a as ParentSection);
      setFamilyTab(b === "ledger" ? "ledger" : "profiles");
    } else {
      setRole("teacher");
      setLedgerRole("parent");
      setTeacherSection(a as TeacherSection);
    }
    setMoreOpen(false);
  }

  function goBack() {
    if (navIndexRef.current <= 0) return;
    navIndexRef.current -= 1;
    applyLocation(navHistoryRef.current[navIndexRef.current]);
    setCanGoBack(navIndexRef.current > 0);
    setCanGoForward(true);
  }

  function goForward() {
    if (navIndexRef.current >= navHistoryRef.current.length - 1) return;
    navIndexRef.current += 1;
    applyLocation(navHistoryRef.current[navIndexRef.current]);
    setCanGoBack(true);
    setCanGoForward(navIndexRef.current < navHistoryRef.current.length - 1);
  }

  const title =
    role === "parent"
      ? parentNav.find((item) => item[0] === parentSection)?.[1]
      : role === "child"
        ? childNav.find((item) => item[0] === ledgerScreen)?.[1] ?? "Home"
        : teacherNavLabels[teacherSection];

  return (
    <div className={cn("min-h-dvh max-w-full overflow-x-clip bg-bg text-ink", role === "child" ? "theme-child" : role === "teacher" ? "theme-teacher" : "theme-parent")}>
      {splash && (
        <SplashScreen
          key={splash}
          src={splash === "launch" ? "/splash-launch.mp4" : "/splash-kids.mp4"}
          onDone={() => {
            if (splash === "launch") markLaunchSplashShown();
            setSplash(null);
          }}
        />
      )}
      <div className="mx-auto min-h-dvh w-full max-w-[1500px] lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="hidden border-r border-border bg-surface/80 p-4 lg:flex lg:flex-col">
          <div className="mb-8 flex items-center gap-3 px-2">
            <PillarMark />
            <div>
              <p className="font-display text-xl font-semibold">Pillarpath</p>
              <p className="text-xs text-muted">Family commerce</p>
            </div>
          </div>
          {isAdmin ? (
            <div className="mb-5 rounded-2xl border border-border bg-surface-2 p-2">
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => pickRole("parent")}
                  className={cn(
                    "min-h-11 rounded-xl px-2 py-2 text-xs font-semibold",
                    role === "parent" ? "bg-bg text-ink" : "text-muted",
                  )}
                >
                  Parent
                </button>
                <button
                  type="button"
                  onClick={() => pickRole("child")}
                  className={cn(
                    "min-h-11 rounded-xl px-2 py-2 text-xs font-semibold",
                    role === "child" ? "bg-accent text-accent-foreground" : "text-muted",
                  )}
                >
                  Child
                </button>
                <button
                  type="button"
                  onClick={() => pickRole("teacher")}
                  className={cn(
                    "min-h-11 rounded-xl px-2 py-2 text-xs font-semibold",
                    role === "teacher" ? "bg-bg text-ink" : "text-muted",
                  )}
                >
                  Teacher
                </button>
              </div>
            </div>
          ) : null}
          <nav className="space-y-1">
            {activeNav.map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => navigate(id)}
                className={cn(
                  "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition-colors duration-150",
                  activeSection === id
                    ? "bg-accent-soft text-accent"
                    : "text-muted hover:bg-surface-2 hover:text-ink",
                )}
              >
                <Icon className="size-4" />
                {label}
                {label === "Shop" && cartLines.length > 0 ? (
                  <span className="ml-auto rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground">
                    {cartLines.length}
                  </span>
                ) : null}
              </button>
            ))}
          </nav>
          <div className="mt-auto rounded-2xl border border-border bg-bg p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-subtle">
              Commerce stack
            </p>
            <div className="mt-3 space-y-2 text-xs text-muted">
              <p className="flex items-center gap-2">
                <CreditCard className="size-3.5" /> Stripe Checkout ready
              </p>
            </div>
          </div>
        </aside>

        <div className="min-w-0">
          <header className="sticky top-0 z-30 max-w-full border-b border-border bg-bg/90 px-3 py-3 backdrop-blur-xl sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <div className="flex min-w-0 shrink-0 items-center gap-2 lg:hidden">
                <PillarMark />
                <span className="hidden font-display text-xl font-semibold min-[430px]:inline">Pillarpath</span>
              </div>
              <div className="hidden lg:block">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                  {role === "parent"
                    ? "Parent workspace"
                    : role === "child"
                      ? "Child space"
                      : "Teacher workspace"}
                </p>
                <h1 className="font-display text-xl font-semibold">{title}</h1>
              </div>
              <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1.5 sm:gap-2">
                {role !== "child" && (
                  <button
                    type="button"
                    onClick={() => navigate(role === "teacher" ? "messages" : "teachers")}
                    aria-label="Messages inbox"
                    className={cn(
                      "relative grid size-10 shrink-0 place-items-center rounded-xl border border-border bg-surface sm:size-11",
                      unreadMsgs > 0 ? "text-accent" : "text-muted hover:text-ink",
                    )}
                  >
                    <Mail className="size-5" />
                    {unreadMsgs > 0 && (
                      <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground shadow-[0_0_14px_rgba(34,211,238,0.55)]">
                        {unreadMsgs > 99 ? "99+" : unreadMsgs}
                      </span>
                    )}
                  </button>
                )}
                <div className="flex shrink-0 items-center gap-0.5 rounded-xl border border-border bg-surface p-1">
                  <button
                    type="button"
                    onClick={goBack}
                    disabled={!canGoBack}
                    aria-label="Go back"
                    className="grid size-8 shrink-0 place-items-center rounded-lg text-muted transition hover:text-ink disabled:opacity-30 sm:size-9"
                  >
                    <ChevronLeft className="size-5" />
                  </button>
                  <button
                    type="button"
                    onClick={goForward}
                    disabled={!canGoForward}
                    aria-label="Go forward"
                    className="grid size-8 shrink-0 place-items-center rounded-lg text-muted transition hover:text-ink disabled:opacity-30 sm:size-9"
                  >
                    <ChevronRight className="size-5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setBasketOpen(true)}
                  className="relative grid size-10 shrink-0 place-items-center rounded-xl border border-border bg-surface text-muted hover:text-ink sm:size-11"
                  aria-label="Open basket"
                >
                  <ShoppingBag className="size-5" />
                  {cartLines.length ? (
                    <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground">
                      {cartLines.length}
                    </span>
                  ) : null}
                </button>
                <div className="min-w-0 rounded-xl border border-border bg-surface px-2.5 py-2 sm:px-3">
                  <UserButton />
                </div>
              </div>
            </div>
          </header>

          <main className="w-full min-w-0 max-w-full overflow-x-clip px-3 py-5 pb-28 sm:px-6 lg:px-8 lg:py-8">
            {role === "parent" ? (
              <ParentWorkspace
                data={data}
                section={parentSection}
                familyTab={familyTab}
                onFamilyTab={setFamilyTab}
                onNavigate={navigate}
                onRefresh={refresh}
              />
            ) : role === "child" ? (
              <ChildWorkspace />
            ) : (
              <TeacherWorkspace section={teacherSection} onNavigateSection={setTeacherSection} />
            )}
          </main>
        </div>
      </div>

      <div className="child-dock fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl lg:hidden">
        <div className="mx-auto grid max-w-3xl grid-cols-5 gap-1">
          {(role === "parent"
            ? parentNav.slice(0, 4)
            : role === "child"
              ? childNav
              : teacherNav.slice(0, 4)
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => navigate(id)}
              className={cn(
                "flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-0.5 text-center text-[10px] font-semibold leading-tight",
                activeSection === id ? "bg-accent-soft text-accent" : "text-muted",
              )}
            >
              <Icon className="size-4" />
              {label}
            </button>
          ))}
          {role !== "child" ? (
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className={cn(
                "flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-0.5 text-center text-[10px] font-semibold leading-tight",
                moreOpen ||
                  (role === "parent"
                    ? (
                        [
                          "teachers",
                          "future-units",
                          "unit-market",
                          "settings",
                        ] as string[]
                      ).includes(parentSection)
                    : teacherNav
                        .slice(4)
                        .some(([id]) => id === teacherSection))
                  ? "bg-accent-soft text-accent"
                  : "text-muted",
              )}
            >
              <MoreHorizontal className="size-4" />
              More
            </button>
          ) : null}
        </div>
      </div>

      {moreOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-bg">
            <div className="mx-auto flex h-full w-full max-w-[520px] flex-col">
              <div className="flex items-center justify-between border-b border-border px-5 py-4">
                <h2 className="font-display text-xl font-semibold">Menu</h2>
                <button
                  type="button"
                  onClick={() => setMoreOpen(false)}
                  aria-label="Close menu"
                  className="grid size-11 place-items-center rounded-xl border border-border"
                >
                  <X className="size-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-5 py-5">
                {/* Workspace switcher — admin only (role lock: every
                    account lives in its own dashboard; see isAdmin). */}
                {isAdmin ? (
                  <>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted">
                      Workspace
                    </p>
                    <div className="grid grid-cols-3 gap-2 rounded-2xl border border-border bg-surface p-2">
                      {(["parent", "child", "teacher"] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => {
                            pickRole(r);
                            setMoreOpen(false);
                          }}
                          className={cn(
                            "min-h-12 rounded-xl px-2 text-sm font-semibold capitalize",
                            role === r
                              ? "bg-accent text-accent-foreground"
                              : "text-muted",
                          )}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </>
                ) : null}

                {/* Sections */}
                <p className="mb-2 mt-6 text-xs font-semibold uppercase tracking-widest text-muted">
                  {role === "parent" ? "Parent" : "Teacher"} sections
                </p>
                <div className="overflow-hidden rounded-2xl border border-border bg-surface">
                  {(role === "parent" ? parentNav.slice(4) : teacherNav.slice(4)).map(
                    ([id, label, Icon], i, arr) => {
                      const isActive = activeSection === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          aria-current={isActive ? "page" : undefined}
                          onClick={() => {
                            navigate(id);
                            setMoreOpen(false);
                          }}
                          className={cn(
                            "flex w-full items-center gap-3 px-4 py-4 text-left text-sm font-semibold",
                            i > 0 && "border-t border-border",
                            isActive ? "bg-accent-soft text-accent" : "text-ink",
                          )}
                        >
                          <Icon className="size-5 shrink-0 text-accent" />
                          <span className="flex-1">{label}</span>
                          <ChevronRight className="size-4 text-muted" />
                        </button>
                      );
                    },
                  )}
                </div>

                {societyAdmin ? (
                  <>
                    <p className="mb-2 mt-6 text-xs font-semibold uppercase tracking-widest text-muted">
                      Company
                    </p>
                    <a
                      href="/society"
                      onClick={() => setMoreOpen(false)}
                      className="flex w-full items-center gap-3 rounded-2xl border border-accent/40 bg-accent-soft px-4 py-4 text-left text-sm font-semibold text-accent"
                    >
                      <LayoutDashboard className="size-5 shrink-0" />
                      <span className="flex-1">Society Network</span>
                      <ChevronRight className="size-4" />
                    </a>
                  </>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {basketOpen ? (
        <BasketPanel
          lines={cartLines}
          total={cartTotal}
          onClose={() => setBasketOpen(false)}
          onQty={qty}
          onCheckout={() => {
            if (role === "child") {
              setBasketOpen(false);
              toast.message("Your parent reviews purchases before checkout");
              return;
            }
            setBasketOpen(false);
            setCheckoutOpen(true);
          }}
        />
      ) : null}

      {checkoutOpen ? (
        <CheckoutPanel
          email={user.primaryEmail ?? ""}
          total={cartTotal}
          onClose={() => setCheckoutOpen(false)}
          onSuccess={async (url) => {
            if (url) window.location.href = url;
            else {
              setCheckoutOpen(false);
              await refresh();
              toast.success("Preview order created");
            }
          }}
        />
      ) : null}
    </div>
  );
}

function ParentWorkspace({
  data,
  section,
  familyTab,
  onFamilyTab,
  onNavigate,
  onRefresh,
}: {
  data: AppData;
  section: ParentSection;
  familyTab: "profiles" | "ledger";
  onFamilyTab: (tab: "profiles" | "ledger") => void;
  onNavigate: (s: ParentSection) => void;
  onRefresh: () => Promise<void>;
}) {
  const ledgerScreen = useLedger((s) => s.screen);

  if (section === "store") return <ParentStore />;
  if (section === "orders") return <OrdersView data={data} />;
  if (section === "settings") return <SettingsView data={data} onRefresh={onRefresh} />;
  if (section === "future-units") return <FutureUnitsMarket data={data} onRefresh={onRefresh} />;
  if (section === "unit-market") return <UnitMarketView data={data} onRefresh={onRefresh} />;
  if (section === "teachers") {
    return (
      <section className="mx-auto max-w-3xl">
        <ParentClassroom />
      </section>
    );
  }
  if (section === "goals") {
    return (
      <section className="mx-auto max-w-3xl space-y-5">
        <SectionIntro
          eyebrow="Savings goals"
          title="Save toward something big"
          text="Set a goal with your kid, save Units together, and celebrate when you get there."
        />
        <SavingsGoals kids={data.children.map((c) => ({ id: c.id, name: c.name, units: c.units }))} />
      </section>
    );
  }
  if (section === "family") {
    return (
      <section className="space-y-5">
        <SectionIntro
          eyebrow="Family"
          title="Profiles and Units ledger"
          text="Keep each child's earning, saving, and store experience supervised."
        />
        <div
          role="tablist"
          className="grid max-w-md grid-cols-2 rounded-2xl bg-surface-2 p-1 shadow-[var(--shadow-float)]"
        >
          {(
            [
              ["profiles", "Profiles"],
              ["ledger", "Units ledger"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={familyTab === id}
              onClick={() => onFamilyTab(id)}
              className={cn(
                "min-h-11 rounded-xl text-sm font-semibold transition-all duration-150 active:scale-95",
                familyTab === id ? "bg-surface text-ink shadow-[var(--shadow-float)]" : "text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {familyTab === "profiles" ? (
          <FamilyProfiles data={data} onRefresh={onRefresh} />
        ) : ledgerScreen === "chores" ? (
          <ParentChores />
        ) : (
          <div className="max-w-xl">
            {ledgerScreen === "load" ? (
              <ParentLoad />
            ) : ledgerScreen === "award" ? (
              <ParentAward />
            ) : ledgerScreen === "vault" ? (
              <ParentVault />
            ) : ledgerScreen === "history" ? (
              <ParentHistory />
            ) : ledgerScreen === "give" ? (
              <ParentGive />
            ) : ledgerScreen === "showcase" ? (
              <ParentShowcase />
            ) : (
              <ParentHome />
            )}
          </div>
        )}
      </section>
    );
  }
  return <Dashboard data={data} onNavigate={onNavigate} />;
}

function ChildWorkspace() {
  const screen = useLedger((s) => s.screen);
  const setScreen = useLedger((s) => s.setScreen);
  if (screen === "market") return <ChildMarket />;
  if (screen === "confirm") return <ChildConfirm />;
  if (screen === "vault") return <ChildVault />;
  if (screen === "studio") return <StudioScreen />;
  if (screen === "learn") return <ChildLearn />;
  if (screen === "classroom") return <ChildClassroom />;
  if (screen === "gallery") return <ChildGallery />;
  if (screen === "give") return <ChildGive />;
  if (screen === "chores") return <ChildChores />;
  if (screen === "goals") return <ChildGoals />;
  if (screen === "wisdom") return <WisdomRoomWithScore />;
  if (screen === "game") return <PillarPlaza3D onExit={() => setScreen("home")} />;
  return <ChildHome />;
}

function WisdomRoomWithScore() {
  const completedChoreIds = useLedger((s) => s.completedChoreIds);
  const vault = useLedger((s) => s.vault);
  const vaultTarget = useLedger((s) => s.vaultTarget);
  const score = societyScore({
    choresDone: completedChoreIds.length,
    vaultPct: vaultTarget > 0 ? Math.min(1, vault / vaultTarget) : 0,
    studioPct: 0,
  });
  return <WisdomRoom3D score={score} />;
}

function BasketPanel({
  lines,
  total,
  onClose,
  onQty,
  onCheckout,
}: {
  lines: Array<{ product: Product; quantity: number }>;
  total: number;
  onClose: () => void;
  onQty: (id: string, q: number) => Promise<void>;
  onCheckout: () => void;
}) {
  const shipping = total >= 7500 ? 0 : 799;
  return (
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        aria-label="Close basket"
        className="absolute inset-0 bg-black/70"
        onClick={onClose}
      />
      <aside className="absolute right-0 top-0 h-full w-full max-w-md overflow-y-auto border-l border-border bg-surface p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              Basket
            </p>
            <h2 className="font-display text-2xl font-semibold">Your order</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-11 place-items-center rounded-xl border border-border"
          >
            <X className="size-5" />
          </button>
        </div>
        {lines.length ? (
          <>
            <div className="mt-6 divide-y divide-border">
              {lines.map(({ product, quantity }) => (
                <div key={product.id} className="flex gap-3 py-4">
                  <div className="size-12 shrink-0 overflow-hidden rounded-xl">
                    <ProductArt productId={product.id} className="aspect-square size-12" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{product.name}</p>
                    <p className="text-sm text-muted">{money(product.retail_price_cents)}</p>
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void onQty(product.id, quantity - 1)}
                        className="grid size-8 place-items-center rounded-lg border border-border"
                      >
                        −
                      </button>
                      <span className="w-5 text-center text-sm tabular-nums">{quantity}</span>
                      <button
                        type="button"
                        onClick={() => void onQty(product.id, quantity + 1)}
                        className="grid size-8 place-items-center rounded-lg border border-border"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <p className="font-semibold tabular-nums">
                    {money(product.retail_price_cents * quantity)}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-6 rounded-2xl bg-bg p-4">
              <div className="flex justify-between text-sm">
                <span className="text-muted">Subtotal</span>
                <span className="tabular-nums">{money(total)}</span>
              </div>
              <div className="mt-2 flex justify-between text-sm">
                <span className="text-muted">Shipping</span>
                <span>{shipping === 0 ? "Free" : money(shipping)}</span>
              </div>
              <div className="mt-4 flex justify-between border-t border-border pt-4 font-semibold">
                <span>Total</span>
                <span className="tabular-nums">{money(total + shipping)}</span>
              </div>
              <Button className="mt-4 h-12 w-full" onClick={onCheckout}>
                Secure checkout <CreditCard className="size-4" />
              </Button>
              <p className="mt-3 text-center text-xs text-subtle">
                Card and wallet payments are collected by Stripe Checkout when connected.
              </p>
            </div>
          </>
        ) : (
          <EmptyState
            icon={ShoppingBag}
            title="Basket is empty"
            text="Add something from the store."
          />
        )}
      </aside>
    </div>
  );
}

function CheckoutPanel({
  email,
  total,
  onClose,
  onSuccess,
}: {
  email: string;
  total: number;
  onClose: () => void;
  onSuccess: (url: string | null) => Promise<void>;
}) {
  const [shippingName, setShippingName] = useState("");
  const [checkoutEmail, setCheckoutEmail] = useState(email);
  const [line1, setLine1] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [busy, setBusy] = useState(false);
  const shipping = total >= 7500 ? 0 : 799;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4">
      <div className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-[2rem] border border-border bg-surface p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              Secure checkout
            </p>
            <h2 className="font-display text-2xl font-semibold">Delivery details</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-11 place-items-center rounded-xl border border-border"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="mt-5 grid gap-3">
          <Input
            placeholder="Full name"
            value={shippingName}
            onChange={(e) => setShippingName(e.target.value)}
          />
          <Input
            placeholder="Email"
            type="email"
            value={checkoutEmail}
            onChange={(e) => setCheckoutEmail(e.target.value)}
          />
          <Input
            placeholder="Street address"
            value={line1}
            onChange={(e) => setLine1(e.target.value)}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <Input placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} />
            <Input placeholder="State" value={state} onChange={(e) => setState(e.target.value)} />
            <Input
              placeholder="ZIP"
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
            />
          </div>
        </div>
        <div className="mt-5 rounded-2xl bg-surface-2 p-4">
          <div className="flex items-center gap-3">
            <CreditCard className="size-5 text-accent" />
            <div>
              <p className="font-semibold">Payment methods</p>
              <p className="text-xs text-muted">Cards · Apple Pay · Google Pay · Stripe Link</p>
            </div>
          </div>
        </div>
        <Button
          className="mt-5 h-12 w-full"
          disabled={
            busy ||
            !shippingName ||
            !checkoutEmail ||
            !line1 ||
            !city ||
            !state ||
            !postalCode
          }
          onClick={async () => {
            setBusy(true);
            try {
              const result = await createCheckout({
                data: {
                  email: checkoutEmail,
                  shippingName,
                  shippingAddress: { line1, city, state, postalCode },
                },
              });
              await onSuccess(result.checkoutUrl);
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "Checkout failed");
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy
            ? "Creating secure checkout…"
            : `Continue to payment · ${money(total + shipping)}`}
        </Button>
        <p className="mt-3 text-center text-xs leading-5 text-subtle">
          Pillarpath does not collect or store raw card information.
        </p>
      </div>
    </div>
  );
}
