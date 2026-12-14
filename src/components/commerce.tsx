import { useCallback, useEffect, useState } from "react";
import {
  ArrowDownToLine,
  BarChart3,
  Boxes,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  CreditCard,
  Gift,
  GraduationCap,
  HeartHandshake,
  Landmark,
  Megaphone,
  MessagesSquare,
  PackageCheck,
  PiggyBank,
  Plus,
  Settings,
  ShoppingBag,
  Smartphone,
  Star,
  Store,
  Target,
  Truck,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AccountSettingsCard } from "@/components/account-settings";
import {
  addToCart,
  createCampaign,
  createFamilyInvite,
  listFamilyInvites,
  cancelFamilyInvite,
  approveDeviceLink,
  denyDeviceLink,
  redeemFamilyInvite,
  type FamilyInvite,
  createPromoCode,
  saveProfile,
  getPlazaEvents,
  getPlazaSocial,
  createPlazaFriendInvite,
  redeemPlazaFriendInvite,
  respondPlazaFriend,
  removePlazaFriend,
  setPlazaLiveEnabled,
} from "@/lib/pillarpath-server";
import {
  createPlazaDevicePass,
  listPlazaDevicePasses,
  revokePlazaDevicePass,
} from "@/lib/plaza-pass-server";
import { Button } from "@/components/ui/button";
import { Card, CardHint, CardTitle } from "@/components/ui/card";
import { Input, FieldLabel, NativeSelect } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ProductIcon } from "@/components/kiddo/product-icon";
import { SpendingInsightsPanel } from "@/components/kiddo/spending-insights";
import { MoneyMomentsPanel } from "@/components/kiddo/money-moments";
import { GiftModePanel } from "@/components/kiddo/gift-mode";
import type { ProductIcon as ProductIconId } from "@/lib/products";
import { bandForAge } from "@/lib/studio-path";
import { cn } from "@/lib/utils";
import { useLedger } from "@/store/ledger";

export type AppData = Awaited<
  ReturnType<typeof import("@/lib/pillarpath-server").getPillarpathData>
>;
export type Product = AppData["products"][number];
export type ParentSection =
  | "dashboard"
  | "store"
  | "orders"
  | "marketing"
  | "fulfillment"
  | "family"
  | "family-ledger"
  | "goals"
  | "teachers"
  | "future-units"
  | "unit-market"
  | "settings";

export function money(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

const PRODUCT_ICONS: Record<string, ProductIconId> = {
  "pp-backpack": "backpack",
  "pp-art-kit": "art",
  "pp-science": "science",
  "pp-blocks": "blocks",
  "pp-story-pack": "book",
  "pp-sports-ball": "ball",
};

export function productIcon(id: string): ProductIconId {
  return PRODUCT_ICONS[id] ?? "blocks";
}

export function SectionIntro({
  eyebrow,
  title,
  text,
}: {
  eyebrow: string;
  title: string;
  text: string;
}) {
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-accent">
        {eyebrow}
      </p>
      <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
        {title}
      </h2>
      <p className="mt-2 max-w-2xl text-sm text-muted">{text}</p>
    </div>
  );
}

export function Metric({
  title,
  value,
  delta,
  icon: Icon,
}: {
  title: string;
  value: string;
  delta?: string;
  icon: typeof Store;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-subtle">
            {title}
          </p>
          <p className="mt-2 font-display text-3xl font-semibold tracking-tight tabular-nums">
            {value}
          </p>
          {delta ? <p className="mt-1 text-xs text-muted">{delta}</p> : null}
        </div>
        <div className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent">
          <Icon className="size-5" />
        </div>
      </div>
    </Card>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  text,
}: {
  icon: typeof Store;
  title: string;
  text: string;
}) {
  return (
    <div className="grid min-h-48 place-items-center p-8 text-center">
      <Icon className="size-8 text-accent" />
      <h3 className="mt-3 font-display text-xl font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>
    </div>
  );
}

export function ProductArt({
  productId,
  className,
}: {
  productId: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid aspect-[1.4] place-items-center bg-surface-2 text-accent",
        className,
      )}
    >
      <ProductIcon name={productIcon(productId)} className="size-12" />
    </div>
  );
}

function timeAgo(iso: string): string {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "yesterday" : `${d}d ago`;
}

/** The game, alive in the app: curated plaza milestones for parents. */
function PlazaActivityCard({ childId }: { childId: number }) {
  const [events, setEvents] = useState<
    Array<{ icon: string; headline: string; detail: string; created_at: string }> | null
  >(null);
  useEffect(() => {
    let live = true;
    getPlazaEvents({ data: { childId, limit: 6 } })
      .then((rows) => {
        if (live) setEvents(rows);
      })
      .catch(() => {
        if (live) setEvents([]);
      });
    return () => {
      live = false;
    };
  }, [childId]);
  if (!events || events.length === 0) return null;
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <div>
          <CardTitle className="text-base">🏙️ Plaza activity</CardTitle>
          <CardHint className="mt-0.5">The game, alive in your app</CardHint>
        </div>
      </div>
      <div className="mt-3 divide-y divide-border">
        {events.map((e, i) => (
          <div key={i} className="flex items-start gap-3 py-2.5 first:pt-1 last:pb-0">
            <span className="text-xl leading-none">{e.icon}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-snug">{e.headline}</p>
              {e.detail ? <p className="mt-0.5 text-xs leading-snug text-muted">{e.detail}</p> : null}
            </div>
            <span className="shrink-0 text-[11px] text-muted">{timeAgo(e.created_at)}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

interface PlazaFriendEntry {
  friendshipId: number;
  childId: number;
  name: string;
  avatar: string;
  live: boolean;
}
interface PlazaSocialState {
  liveEnabled: boolean;
  friends: PlazaFriendEntry[];
  incoming: PlazaFriendEntry[];
  outgoing: PlazaFriendEntry[];
}
interface DevicePassEntry {
  id: number;
  label: string;
  createdAt: string;
  lastUsedAt: string | null;
  active: boolean;
}

/**
 * Plaza friends & Live — the parent-approved contacts list for the game.
 * A friendship exists only when BOTH parents approve: one shares a friend
 * code, the other redeems it, the first confirms. Parents also hold the
 * per-child Live switch here.
 */
function PlazaFriendsCard({ childId, childName }: { childId: number; childName: string }) {
  const [social, setSocial] = useState<PlazaSocialState | null>(null);
  const [friendCode, setFriendCode] = useState<string | null>(null);
  const [redeemValue, setRedeemValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const load = useCallback(() => {
    getPlazaSocial({ data: { childId } })
      .then((s) => setSocial(s as PlazaSocialState))
      .catch(() => setSocial(null));
  }, [childId]);
  useEffect(load, [load]);

  const [passes, setPasses] = useState<DevicePassEntry[] | null>(null);
  const [newPassToken, setNewPassToken] = useState<string | null>(null);
  const loadPasses = useCallback(() => {
    listPlazaDevicePasses({ data: { childId } })
      .then((rows) => setPasses(rows as DevicePassEntry[]))
      .catch(() => setPasses([]));
  }, [childId]);
  useEffect(loadPasses, [loadPasses]);
  const makePass = async () => {
    setBusy(true);
    try {
      const r = await createPlazaDevicePass({ data: { childId, label: `${childName}'s device` } });
      setNewPassToken(r.token);
      loadPasses();
    } catch {
      setMsg("Couldn't create a pass — try again.");
    }
    setBusy(false);
  };

  if (!social) return null;

  const makeCode = async () => {
    setBusy(true);
    try {
      const r = await createPlazaFriendInvite({ data: { childId } });
      setFriendCode(r.code);
      setMsg("");
    } catch {
      setMsg("Couldn't create a code — try again.");
    }
    setBusy(false);
  };
  const redeem = async () => {
    setBusy(true);
    const r = await redeemPlazaFriendInvite({ data: { childId, code: redeemValue.trim() } }).catch(() => null);
    if (r?.ok) {
      setMsg(`Request sent! ${r.friendName ?? "Their"} parent confirms, then ${childName} and ${r.friendName ?? "they"} are plaza friends.`);
      setRedeemValue("");
    } else {
      const reasons: Record<string, string> = {
        invalid: "That code doesn't look right — check it and try again.",
        expired: "That code expired. Ask for a fresh one.",
        "own-family": "That code is from your own family — it's for sharing with another family.",
        exists: "Already friends, or a request is already waiting.",
      };
      setMsg(reasons[r?.reason ?? ""] ?? "Something went wrong — try again.");
    }
    setBusy(false);
    load();
  };
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    await fn().catch(() => null);
    setBusy(false);
    load();
  };

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <CardTitle className="text-base leading-snug">👥 Plaza friends &amp; Live</CardTitle>
          <CardHint className="mt-0.5">
            {childName}&apos;s approved contacts for the game — family, approved friends, approved classmates. Nobody else can ever appear in their plaza.
          </CardHint>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => act(() => setPlazaLiveEnabled({ data: { childId, enabled: !social.liveEnabled } }))}
          className={cn(
            "shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-extrabold",
            social.liveEnabled ? "bg-emerald-500/20 text-emerald-300" : "bg-white/10 text-muted",
          )}
        >
          {social.liveEnabled ? "🟢 Live ON" : "⚪ Live OFF"}
        </button>
      </div>

      {social.incoming.length > 0 ? (
        <div className="mt-3 space-y-2">
          {social.incoming.map((f) => (
            <div key={f.friendshipId} className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-2/70 px-3 py-2.5">
              <span className="text-xl">{f.avatar}</span>
              <p className="min-w-0 flex-1 text-sm">
                <b>{f.name}</b> wants to be {childName}&apos;s plaza friend.
                <span className="block text-xs text-muted">Their parent already approved. Your confirmation makes it final.</span>
              </p>
              <Button size="sm" disabled={busy} onClick={() => act(() => respondPlazaFriend({ data: { friendshipId: f.friendshipId, approve: true } }))}>
                Approve
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => act(() => respondPlazaFriend({ data: { friendshipId: f.friendshipId, approve: false } }))}>
                Deny
              </Button>
            </div>
          ))}
        </div>
      ) : null}

      {social.friends.length > 0 ? (
        <div className="mt-3 divide-y divide-border">
          {social.friends.map((f) => (
            <div key={f.friendshipId} className="flex items-center gap-3 py-2.5 first:pt-1 last:pb-0">
              <span className="text-xl leading-none">{f.avatar}</span>
              <p className="min-w-0 flex-1 text-sm font-semibold">
                {f.name}
                {f.live ? <span className="ml-2 text-xs font-bold text-emerald-400">🟢 in the plaza now</span> : null}
              </p>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => act(() => removePlazaFriend({ data: { friendshipId: f.friendshipId } }))}>
                Remove
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted">No plaza friends yet. Share a friend code with another parent to connect their kids.</p>
      )}
      {social.outgoing.length > 0 ? (
        <p className="mt-2 text-xs text-muted">
          Waiting for the other parent to confirm: {social.outgoing.map((f) => f.name).join(", ")}
        </p>
      ) : null}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-surface-2/70 p-3">
          <p className="text-xs font-extrabold uppercase tracking-wide text-muted">Share {childName}&apos;s code</p>
          {friendCode ? (
            <p className="mt-1.5 font-mono text-2xl font-extrabold tracking-[0.3em]">{friendCode}</p>
          ) : (
            <Button size="sm" className="mt-2" disabled={busy} onClick={makeCode}>
              Create friend code
            </Button>
          )}
          <p className="mt-1.5 text-xs text-muted">Give it to the other parent. It works once, for 48 hours.</p>
        </div>
        <div className="rounded-xl bg-surface-2/70 p-3">
          <p className="text-xs font-extrabold uppercase tracking-wide text-muted">Got a code from another parent?</p>
          <div className="mt-2 flex gap-2">
            <Input
              value={redeemValue}
              onChange={(e) => setRedeemValue(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="6-digit code"
              inputMode="numeric"
              className="min-w-0 flex-1"
            />
            <Button size="sm" disabled={busy || redeemValue.length !== 6} onClick={redeem}>
              Connect
            </Button>
          </div>
          <p className="mt-1.5 text-xs text-muted">Connecting sends a request — the other parent confirms before the kids are friends.</p>
        </div>
      </div>

      <div className="mt-3 rounded-xl bg-surface-2/70 p-3">
        <p className="text-xs font-extrabold uppercase tracking-wide text-muted">📱 {childName}&apos;s device pass</p>
        <p className="mt-1.5 text-xs text-muted">
          Give {childName}&apos;s own tablet or phone full plaza powers — crew, cloud saves, friends and Live —
          without signing your account in on it. The pass only works inside the plaza, and you can revoke it anytime.
        </p>
        {newPassToken ? (
          <div className="mt-2">
            <p className="break-all rounded-lg bg-black/30 px-3 py-2 font-mono text-sm font-bold tracking-wider">
              {newPassToken.replace(/(.{4})/g, "$1 ").trim()}
            </p>
            <p className="mt-1.5 text-xs font-semibold text-amber-300">
              Shown once — enter it on {childName}&apos;s device in the plaza (🔑 Kid pass). Old passes keep working until you revoke them.
            </p>
          </div>
        ) : (
          <Button size="sm" className="mt-2" disabled={busy} onClick={makePass}>
            Create device pass
          </Button>
        )}
        {passes && passes.length > 0 ? (
          <div className="mt-2 space-y-1.5">
            {passes.map((p) => (
              <div key={p.id} className="flex items-center gap-2 text-xs">
                <span>{p.active ? "🟢" : "⚪"}</span>
                <span className="min-w-0 flex-1">
                  {p.label} · made {timeAgo(p.createdAt)}
                  {p.lastUsedAt ? ` · last used ${timeAgo(p.lastUsedAt)}` : " · never used"}
                  {p.active ? "" : " · revoked"}
                </span>
                {p.active ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() =>
                      act(async () => {
                        await revokePlazaDevicePass({ data: { passId: p.id } });
                        loadPasses();
                      })
                    }
                  >
                    Revoke
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}
      </div>
      {msg ? <p className="mt-3 text-sm font-semibold">{msg}</p> : null}
    </Card>
  );
}

export function Dashboard({
  data,
  onNavigate,
}: {
  data: AppData;
  onNavigate: (s: ParentSection) => void;
}) {
  const firstName = data.profile.display_name.split(" ")[0];
  const consent = useLedger((s) => s.consent);
  const setScreen = useLedger((s) => s.setScreen);
  const ledgerPending = useLedger((s) => s.pendingCount());
  const [openTool, setOpenTool] = useState<null | "insights" | "moments" | "gift">(null);
  const [dismissedSteps, setDismissedSteps] = useState<string[]>([]);

  const totalUnits = data.children.reduce((sum, c) => sum + (c.units ?? 0), 0);
  const totalVault = data.children.reduce((sum, c) => sum + (c.vault_units ?? 0), 0);
  const kidCount = data.children.length;

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  function goLedger(screen: "load" | "home" | "give" | "vault") {
    setScreen(screen);
    onNavigate("family-ledger");
  }

  const steps = [
    {
      id: "consent",
      done: consent,
      title: "Verify parental consent",
      text: "Required before loading Units",
      action: () => goLedger("home"),
    },
    {
      id: "child",
      done: kidCount > 0,
      title: "Add your first child",
      text: "Create a supervised profile",
      action: () => onNavigate("family"),
    },
    {
      id: "load",
      done: totalUnits + totalVault > 0,
      title: "Load your first Units",
      text: "Top up the family balance",
      action: () => goLedger("load"),
    },
    {
      id: "goal",
      done: false,
      title: "Set a savings goal",
      text: "Save toward something big together",
      action: () => onNavigate("goals"),
    },
  ].filter((s) => !s.done && !dismissedSteps.includes(s.id));

  const quickActions = [
    {
      icon: ArrowDownToLine,
      label: "Load Units",
      action: () => goLedger("load"),
    },
    {
      icon: CheckCircle2,
      label: "Approve",
      badge: ledgerPending > 0 ? ledgerPending : null,
      action: () => goLedger("home"),
    },
    {
      icon: HeartHandshake,
      label: "Give",
      action: () => goLedger("give"),
    },
    {
      icon: Target,
      label: "Goals",
      action: () => onNavigate("goals"),
    },
  ];

  const tools = [
    {
      id: "insights" as const,
      icon: BarChart3,
      title: "Spending insights",
      text: "Where Units went",
    },
    {
      id: "moments" as const,
      icon: MessagesSquare,
      title: "Money moments",
      text: "Talk it over",
    },
    {
      id: "gift" as const,
      icon: Gift,
      title: "Gift mode",
      text: "Wishes & pledges",
    },
  ];

  const discoverMore: Array<{
    icon: typeof Settings;
    title: string;
    text: string;
    badge?: string;
    action: () => void;
  }> = [
    {
      icon: PackageCheck,
      title: "Orders",
      text: "Store purchases",
      badge: data.orders.length > 0 ? String(data.orders.length) : undefined,
      action: () => onNavigate("orders"),
    },
    {
      icon: Users,
      title: "Family & ledger",
      text: "Profiles, chores, history",
      action: () => onNavigate("family"),
    },
    {
      icon: GraduationCap,
      title: "Teachers",
      text: "Classroom connections",
      action: () => onNavigate("teachers"),
    },
    {
      icon: Star,
      title: "Future Units",
      text: "Closed-loop family goals",
      action: () => onNavigate("future-units"),
    },
    {
      icon: Settings,
      title: "Settings",
      text: "Profile and controls",
      action: () => onNavigate("settings"),
    },
  ];

  return (
    <section className="min-w-0 max-w-full space-y-5">
      {/* Greeting */}
      <div>
        <p className="text-sm font-medium text-muted">Parent workspace</p>
        <h1 className="break-words font-display text-3xl font-semibold leading-tight tracking-tight">
          {greeting}, {firstName}
        </h1>
      </div>

      {/* Hero balance */}
      <div className="overflow-hidden rounded-2xl bg-ink p-5 text-bg shadow-[var(--shadow-float)] sm:p-6">
        <p className="text-xs font-medium uppercase tracking-wider text-bg/60">
          Family Units
        </p>
        <p className="mt-1 break-words font-display text-4xl font-semibold leading-tight tracking-tight tabular-nums sm:text-5xl">
          {(totalUnits + totalVault).toLocaleString()}
        </p>
        <p className="mt-1 text-sm leading-snug text-bg/70">
          {totalUnits.toLocaleString()} spendable · {totalVault.toLocaleString()} in vault
          {kidCount > 0 ? ` · across ${kidCount} ${kidCount === 1 ? "child" : "children"}` : ""}
        </p>
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
        {quickActions.map(({ icon: Icon, label, badge, action }) => (
          <button
            key={label}
            type="button"
            onClick={action}
            className="group flex min-w-0 flex-col items-center gap-2 px-0.5 py-2"
          >
            <span className="relative grid size-12 shrink-0 place-items-center rounded-full bg-accent-soft text-accent transition-transform group-active:scale-95 sm:size-14">
              <Icon className="size-6" strokeWidth={1.8} />
              {badge != null ? (
                <span className="absolute -right-1 -top-1 grid size-6 min-w-6 place-items-center rounded-full bg-danger px-1 text-[11px] font-bold text-white">
                  {badge}
                </span>
              ) : null}
            </span>
            <span className="max-w-full text-center text-xs font-medium leading-tight">{label}</span>
          </button>
        ))}
      </div>

      {/* Up next */}
      {steps.length > 0 ? (
        <Card className="p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <CardTitle className="text-base leading-snug">Up next</CardTitle>
              <CardHint className="mt-0.5 leading-snug">Get the most out of PillarPath</CardHint>
            </div>
            <Badge tone="accent">
              {steps.length} left
            </Badge>
          </div>
          <div className="mt-3 divide-y divide-border">
            {steps.map((step) => (
              <div key={step.id} className="flex items-center gap-3 py-3 first:pt-1 last:pb-0">
                <button
                  type="button"
                  onClick={step.action}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="break-words text-sm font-semibold leading-snug">{step.title}</p>
                  <p className="break-words text-xs leading-snug text-muted">{step.text}</p>
                </button>
                <button
                  type="button"
                  aria-label="Dismiss"
                  onClick={() => setDismissedSteps((d) => [...d, step.id])}
                  className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2"
                >
                  <X className="size-4" />
                </button>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {/* Product cards */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={() => onNavigate("goals")}
          className="flex w-full min-w-0 items-center gap-3 rounded-2xl border border-border bg-surface p-4 text-left transition-[transform,border-color] hover:-translate-y-0.5 hover:border-accent/40 sm:gap-4 sm:p-5"
        >
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-violet-500/15 text-violet-400">
            <PiggyBank className="size-6" strokeWidth={1.8} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block break-words font-semibold leading-snug">Savings goals</span>
            <span className="block break-words text-sm leading-snug text-muted">
              Set a goal, save Units together, celebrate
            </span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-muted" />
        </button>
        <button
          type="button"
          onClick={() => goLedger("vault")}
          className="flex w-full min-w-0 items-center gap-3 rounded-2xl border border-border bg-surface p-4 text-left transition-[transform,border-color] hover:-translate-y-0.5 hover:border-accent/40 sm:gap-4 sm:p-5"
        >
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent-soft text-accent">
            <Landmark className="size-6" strokeWidth={1.8} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block break-words font-semibold leading-snug">Savings vault</span>
            <span className="block break-words text-sm leading-snug text-muted">
              {totalVault.toLocaleString()} Units growing · 5% APY
            </span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-muted" />
        </button>
      </div>

      {/* Money tools */}
      <div>
        <h2 className="mb-3 font-display text-lg font-semibold">Money tools</h2>
        <div className="grid grid-cols-2 gap-3">
          {tools.map(({ id, icon: Icon, title, text }) => (
            <button
              key={id}
              type="button"
              onClick={() => setOpenTool((t) => (t === id ? null : id))}
              className={cn(
                "min-w-0 rounded-2xl border p-4 text-left transition-[transform,border-color] hover:-translate-y-0.5",
                openTool === id
                  ? "border-accent/60 bg-accent-soft/50"
                  : "border-border bg-surface hover:border-accent/40",
              )}
            >
              <Icon className="size-5 text-accent" strokeWidth={1.8} />
              <p className="mt-3 break-words text-sm font-semibold leading-snug">{title}</p>
              <p className="mt-0.5 break-words text-xs leading-snug text-muted">{text}</p>
            </button>
          ))}
          <button
            type="button"
            onClick={() => onNavigate("store")}
            className="min-w-0 rounded-2xl border border-border bg-surface p-4 text-left transition-[transform,border-color] hover:-translate-y-0.5 hover:border-accent/40"
          >
            <ShoppingBag className="size-5 text-accent" strokeWidth={1.8} />
            <p className="mt-3 break-words text-sm font-semibold leading-snug">Store</p>
            <p className="mt-0.5 break-words text-xs leading-snug text-muted">Kid-safe shelves</p>
          </button>
        </div>
        {openTool === "insights" ? (
          <div className="mt-3"><SpendingInsightsPanel /></div>
        ) : null}
        {openTool === "moments" ? (
          <div className="mt-3"><MoneyMomentsPanel /></div>
        ) : null}
        {openTool === "gift" ? (
          <div className="mt-3">
            <GiftModePanel kids={data.children.map((c) => ({ id: c.id, name: c.name }))} />
          </div>
        ) : null}
      </div>

      {/* Children at a glance */}
      {kidCount > 0 ? (
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="min-w-0 text-base leading-snug">Children</CardTitle>
            <button
              type="button"
              onClick={() => onNavigate("family")}
              className="shrink-0 whitespace-nowrap text-sm font-semibold text-accent"
            >
              Manage
            </button>
          </div>
          <div className="mt-3 space-y-3">
            {data.children.map((child) => (
              <div key={child.id} className="rounded-2xl bg-surface-2 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-semibold leading-snug">{child.name}</p>
                    <p className="text-xs text-muted">Age {child.age ?? "—"}</p>
                  </div>
                  <span className="shrink-0 whitespace-nowrap font-mono text-sm text-accent tabular-nums">
                    {(child.units ?? 0).toLocaleString()} U
                  </span>
                </div>
                <div className="mt-3 h-2 rounded-full bg-bg">
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{
                      width: `${Math.min(100, ((child.vault_units ?? 0) / 70) * 100)}%`,
                    }}
                  />
                </div>
                <p className="mt-2 text-xs text-muted">
                  {(child.vault_units ?? 0).toLocaleString()} Units in Vault
                </p>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {/* Plaza activity — the game alive in the app */}
      {data.children[0] != null ? <PlazaActivityCard childId={data.children[0].id} /> : null}

      {data.children[0] != null ? (
        <PlazaFriendsCard childId={data.children[0].id} childName={data.children[0].name} />
      ) : null}

      {/* Discover more */}
      <div>
        <h2 className="mb-3 font-display text-lg font-semibold">Discover more</h2>
        <Card className="divide-y divide-border p-0">
          {discoverMore.map(({ icon: Icon, title, text, badge, action }) => (
            <button
              key={title}
              type="button"
              onClick={action}
              className="flex w-full min-w-0 items-center gap-3 px-4 py-4 text-left hover:bg-surface-2/60 sm:gap-4 sm:px-5"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-accent">
                <Icon className="size-5" strokeWidth={1.8} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sm font-semibold leading-snug">{title}</span>
                <span className="block break-words text-xs leading-snug text-muted">{text}</span>
              </span>
              {badge ? (
                <Badge tone="accent">{badge}</Badge>
              ) : null}
              <ChevronRight className="size-4 shrink-0 text-muted" />
            </button>
          ))}
        </Card>
      </div>
    </section>
  );
}

function QuickAction({
  icon: Icon,
  title,
  text,
  onClick,
}: {
  icon: typeof Store;
  title: string;
  text: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-2xl border border-border bg-surface p-5 text-left transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-[var(--shadow-border-hover)]"
    >
      <Icon className="size-5 text-accent" />
      <p className="mt-4 font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted">{text}</p>
    </button>
  );
}

export function StoreGrid({
  products,
  onAdded,
}: {
  products: Product[];
  onAdded: () => Promise<void>;
}) {
  return (
    <section className="space-y-5">
      <SectionIntro
        eyebrow="Pillarpath Marketplace"
        title="Curated family store"
        text="Every product is kid-safety screened and hand-picked for PillarPath families. Buy with secure checkout, or let kids request items with Units."
      />
      {products.length === 0 ? (
        <EmptyState
          icon={Store}
          title="Stocking the shelves"
          text="We're curating kid-safe products for the store. Check back soon — new arrivals are on the way."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {products.map((product) => (
            <Card key={product.id} className="flex flex-col overflow-hidden p-0">
              {product.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={product.image_url}
                  alt={product.name}
                  loading="lazy"
                  className="aspect-[1.4] w-full object-cover"
                />
              ) : (
                <ProductArt productId={product.id} />
              )}
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="muted">{product.category}</Badge>
                      <Badge tone="accent">Kid-safe screened</Badge>
                    </div>
                    <h3 className="mt-3 font-display text-xl font-semibold">
                      {product.name}
                    </h3>
                  </div>
                  <p className="font-mono text-sm text-accent tabular-nums">
                    {product.unit_price} U
                  </p>
                </div>
                <p className="mt-2 flex-1 text-sm text-muted">
                  {product.description}
                </p>
                <div className="mt-5 flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold tabular-nums">
                    {money(product.retail_price_cents)}
                  </span>
                  <Button
                    onClick={async () => {
                      await addToCart({ data: { productId: product.id, quantity: 1 } });
                      await onAdded();
                      toast.success("Added to basket");
                    }}
                  >
                    Add to basket
                  </Button>
                </div>
                <p className="mt-2 text-xs text-subtle">
                  {product.inventory} available
                </p>
              </div>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}

export function OrdersView({ data }: { data: AppData }) {
  return (
    <section className="space-y-5">
      <SectionIntro
        eyebrow="Commerce"
        title="Orders"
        text="Payment, fulfillment, and family order history."
      />
      <Card className="overflow-hidden p-0">
        {data.orders.length ? (
          data.orders.map((order) => (
            <div
              key={order.id}
              className="grid gap-3 border-b border-border px-5 py-4 last:border-0 sm:grid-cols-[1fr_auto_auto] sm:items-center"
            >
              <div>
                <p className="font-semibold">Order #{order.id}</p>
                <p className="text-xs text-muted">
                  {new Date(order.created_at).toLocaleString()}
                </p>
              </div>
              <Badge
                tone={
                  order.status === "paid" || order.status === "preview_payment"
                    ? "accent"
                    : "muted"
                }
              >
                {order.status.replaceAll("_", " ")}
              </Badge>
              <p className="font-semibold tabular-nums">
                {money(order.total_cents)}
              </p>
            </div>
          ))
        ) : (
          <EmptyState
            icon={PackageCheck}
            title="No orders"
            text="Orders appear here after checkout."
          />
        )}
      </Card>
    </section>
  );
}

export function MarketingView({
  data,
  onRefresh,
}: {
  data: AppData;
  onRefresh: () => Promise<void>;
}) {
  const [campaignName, setCampaignName] = useState("");
  const [channel, setChannel] = useState("Social");
  const [promo, setPromo] = useState("");
  const [discount, setDiscount] = useState(10);

  return (
    <section className="space-y-5">
      <SectionIntro
        eyebrow="Growth engine"
        title="Marketing that compounds"
        text="Campaigns, referrals, and promo codes live beside the store."
      />
      <div className="grid gap-4 xl:grid-cols-3">
        <Metric title="Campaigns" value={String(data.campaigns.length)} icon={Megaphone} />
        <Metric title="Referral code" value={data.referral?.code ?? "Ready"} icon={Gift} />
        <Metric
          title="Supplier-ready orders"
          value={String(data.fulfillments.length)}
          icon={Truck}
        />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        <Card className="space-y-4">
          <CardTitle>Launch campaign</CardTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              placeholder="Campaign name"
              value={campaignName}
              onChange={(e) => setCampaignName(e.target.value)}
            />
            <NativeSelect
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
            >
              <option>Social</option>
              <option>Email</option>
              <option>Search</option>
              <option>Affiliate</option>
            </NativeSelect>
          </div>
          <Button
            onClick={async () => {
              if (!campaignName.trim()) return;
              await createCampaign({
                data: {
                  name: campaignName,
                  channel,
                  budgetCents: 25000,
                },
              });
              setCampaignName("");
              await onRefresh();
              toast.success("Campaign created");
            }}
          >
            Create campaign <Plus className="size-4" />
          </Button>
          <div className="divide-y divide-border">
            {data.campaigns.map((campaign) => (
              <div
                key={campaign.id}
                className="flex items-center justify-between py-3"
              >
                <div>
                  <p className="font-medium">{campaign.name}</p>
                  <p className="text-xs text-muted">
                    {campaign.channel} · {campaign.clicks} clicks ·{" "}
                    {campaign.conversions} conversions
                  </p>
                </div>
                <Badge tone={campaign.status === "active" ? "accent" : "muted"}>
                  {campaign.status}
                </Badge>
              </div>
            ))}
          </div>
        </Card>
        <Card className="space-y-4">
          <CardTitle>Promotions</CardTitle>
          <div className="grid gap-3 sm:grid-cols-[1fr_100px]">
            <Input
              placeholder="WELCOME10"
              value={promo}
              onChange={(e) => setPromo(e.target.value)}
            />
            <Input
              type="number"
              value={discount}
              onChange={(e) => setDiscount(Number(e.target.value))}
            />
          </div>
          <Button
            variant="outline"
            onClick={async () => {
              if (!promo.trim()) return;
              await createPromoCode({
                data: { code: promo, discountPercent: discount },
              });
              setPromo("");
              toast.success("Promo code saved");
            }}
          >
            Save promo code
          </Button>
          <div className="rounded-2xl bg-accent-soft p-4">
            <p className="text-sm font-semibold text-accent">Referral program</p>
            <p className="mt-1 text-sm text-muted">
              Share{" "}
              <span className="font-mono text-ink">{data.referral?.code}</span>{" "}
              when you invite another family.
            </p>
          </div>
        </Card>
      </div>
    </section>
  );
}

export function FulfillmentView({ data }: { data: AppData }) {
  return (
    <section className="space-y-5">
      <SectionIntro
        eyebrow="Dropshipping"
        title="Supplier fulfillment center"
        text="Every paid store order is prepared for supplier routing and tracking."
      />
      <div className="grid gap-4 md:grid-cols-3">
        <Metric
          title="Queued"
          value={String(data.fulfillments.filter((f) => f.status === "queued").length)}
          icon={Boxes}
        />
        <Metric
          title="In transit"
          value={String(data.fulfillments.filter((f) => f.status === "shipped").length)}
          icon={Truck}
        />
        <Metric
          title="Tracked"
          value={String(data.fulfillments.filter((f) => f.tracking_number).length)}
          icon={PackageCheck}
        />
      </div>
      <Card className="overflow-hidden p-0">
        <div className="grid grid-cols-[1fr_1fr_120px] gap-4 border-b border-border px-5 py-3 text-xs font-semibold uppercase tracking-wider text-subtle">
          <span>Order</span>
          <span>Supplier</span>
          <span>Status</span>
        </div>
        {data.fulfillments.length ? (
          data.fulfillments.map((item) => (
            <div
              key={item.id}
              className="grid grid-cols-[1fr_1fr_120px] gap-4 border-b border-border px-5 py-4 text-sm last:border-0"
            >
              <span>#{item.order_id}</span>
              <span>{item.supplier_name}</span>
              <Badge tone={item.status === "shipped" ? "accent" : "muted"}>
                {item.status}
              </Badge>
            </div>
          ))
        ) : (
          <EmptyState
            icon={Truck}
            title="No fulfillment records yet"
            text="Complete a store checkout to queue a supplier order."
          />
        )}
      </Card>
    </section>
  );
}

export function FamilyProfiles({
  data,
  onRefresh,
}: {
  data: AppData;
  onRefresh: () => Promise<void>;
}) {
  const [childName, setChildName] = useState("");
  const [childAge, setChildAge] = useState("10");
  const [invites, setInvites] = useState<FamilyInvite[]>([]);
  const [generating, setGenerating] = useState(false);
  const [redeemCode, setRedeemCode] = useState("");
  const [redeeming, setRedeeming] = useState(false);
  const setStudioAge = useLedger((s) => s.setChildAge);

  const loadInvites = useCallback(async () => {
    try {
      const r = await listFamilyInvites();
      setInvites(r.invites);
    } catch {
      /* invites are progressive enhancement */
    }
  }, []);

  useEffect(() => {
    void loadInvites();
  }, [loadInvites]);

  async function generateCode() {
    if (!childName.trim() || generating) return;
    const age = Math.max(3, Math.min(18, parseInt(childAge, 10) || 10));
    setGenerating(true);
    try {
      await createFamilyInvite({ data: { name: childName, age } });
      setStudioAge(age);
      setChildName("");
      setChildAge("10");
      await loadInvites();
      await onRefresh();
      toast.success("Pairing code created — enter it on your child's device");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't create a code.");
    } finally {
      setGenerating(false);
    }
  }

  async function redeemCodeSubmit() {
    if (redeemCode.length !== 6 || redeeming) return;
    setRedeeming(true);
    try {
      const deviceLabel = `${navigator.platform} · ${navigator.userAgent.match(/\(([^)]+)\)/)?.[1] ?? "browser"}`.slice(0, 120);
      await redeemFamilyInvite({ data: { code: redeemCode, deviceLabel } });
      setRedeemCode("");
      await loadInvites();
      await onRefresh();
      toast.success("Code accepted! Ask your parent to approve this device.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Invalid or expired code.");
    } finally {
      setRedeeming(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Smarter empty state — explains what Family is for */}
      {data.children.length === 0 && invites.length === 0 ? (
        <Card className="p-6 text-center">
          <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-accent-soft text-accent">
            <Smartphone className="size-7" strokeWidth={1.8} />
          </div>
          <h3 className="mt-4 font-display text-xl font-semibold">
            Connect your family
          </h3>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted">
            Link your child's device with a pairing code. Once connected you
            can approve chores, load Units, track savings goals, and see
            everything they're earning — all from here.
          </p>
          <div className="mx-auto mt-4 grid max-w-sm grid-cols-3 gap-2 text-center">
            {[
              { icon: CheckCircle2, label: "Approve chores" },
              { icon: ArrowDownToLine, label: "Load Units" },
              { icon: PiggyBank, label: "Track goals" },
            ].map(({ icon: Icon, label }) => (
              <div key={label} className="rounded-xl bg-surface-2 p-3">
                <Icon className="mx-auto size-5 text-accent" strokeWidth={1.8} />
                <p className="mt-1.5 text-[11px] font-medium">{label}</p>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {/* Pending pairing codes */}
      {invites.map((invite) =>
        invite.status === "awaiting_approval" ? (
          <Card key={invite.id} className="border-accent/50">
            <div className="flex items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent-soft text-accent">
                <Smartphone className="size-5" strokeWidth={1.8} />
              </span>
              <div className="min-w-0 flex-1">
                <CardTitle className="text-base">Is this {invite.childName}'s device?</CardTitle>
                <CardHint className="mt-0.5">
                  A device just entered the pairing code — verify it's really theirs.
                </CardHint>
              </div>
            </div>
            <div className="mt-4 space-y-2 rounded-xl bg-surface-2 p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted">Device</span>
                <span className="font-medium">{invite.deviceInfo ?? "Unknown device"}</span>
              </div>
              {invite.ipAddress ? (
                <div className="flex justify-between">
                  <span className="text-muted">Network</span>
                  <span className="font-mono text-xs">{invite.ipAddress}</span>
                </div>
              ) : null}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button
                onClick={async () => {
                  try {
                    await approveDeviceLink({ data: { inviteId: invite.id } });
                    await loadInvites();
                    await onRefresh();
                    toast.success(`${invite.childName}'s device connected`);
                  } catch (e) {
                    toast.error(e instanceof Error ? e.message : "Couldn't approve.");
                  }
                }}
              >
                <CheckCircle2 className="size-4" />
                Approve
              </Button>
              <Button
                variant="outline"
                onClick={async () => {
                  await denyDeviceLink({ data: { inviteId: invite.id } });
                  await loadInvites();
                  await onRefresh();
                  toast.message("Device rejected");
                }}
              >
                Deny
              </Button>
            </div>
          </Card>
        ) : (
          <Card key={invite.id} className="border-accent/40">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">
                  Linking {invite.childName}
                </CardTitle>
                <CardHint className="mt-0.5">
                  Enter this code on your child's device in PillarPath
                </CardHint>
              </div>
              <Badge tone="accent">Waiting</Badge>
            </div>
            <p className="mt-4 text-center font-mono text-5xl font-bold tracking-[0.3em] text-accent tabular-nums">
              {invite.code}
            </p>
            <p className="mt-2 text-center text-xs text-muted">
              Expires {new Date(invite.expiresAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
            </p>
            <Button
              variant="outline"
              className="mt-4 w-full"
              onClick={async () => {
                await cancelFamilyInvite({ data: { inviteId: invite.id } });
                await loadInvites();
                await onRefresh();
              }}
            >
              Cancel code
            </Button>
          </Card>
        ),
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        {data.children.map((child) => (
          <Card key={child.id} className="relative overflow-hidden">
            <div className="flex items-start justify-between">
              <div className="grid size-12 place-items-center rounded-2xl bg-accent-soft text-accent">
                <Star className="size-5" />
              </div>
              <Badge tone={child.frozen ? "danger" : "accent"}>
                {child.frozen ? "Frozen" : "Active"}
              </Badge>
            </div>
            <h3 className="mt-5 font-display text-2xl font-semibold">{child.name}</h3>
            <p className="text-sm text-muted">
              Age {child.age ?? "—"} · {child.units} Units · {child.vault_units} Vault
            </p>
            <p className="mt-2 text-xs text-accent">
              Studio track · {bandForAge(child.age ?? 10).name} ({bandForAge(child.age ?? 10).ages})
            </p>
            <div className="mt-5 h-2 rounded-full bg-surface-2">
              <div
                className="h-full rounded-full bg-accent"
                style={{
                  width: `${Math.min(100, (child.vault_units / 70) * 100)}%`,
                }}
              />
            </div>
          </Card>
        ))}
        <Card className="border border-dashed border-border bg-transparent shadow-none">
          <div className="flex items-center gap-3">
            <div className="grid size-11 place-items-center rounded-2xl bg-surface-2">
              <Smartphone className="size-5" />
            </div>
            <div>
              <h3 className="font-semibold">Link a child's device</h3>
              <p className="text-xs text-muted">Pair with a 6-digit code.</p>
            </div>
          </div>
          <div className="mt-4 grid gap-3">
            <Input
              placeholder="Child name"
              value={childName}
              onChange={(e) => setChildName(e.target.value)}
            />
            <Input
              type="number"
              min={3}
              max={18}
              value={childAge}
              onChange={(e) => setChildAge(e.target.value)}
            />
            <Button onClick={generateCode} disabled={generating || !childName.trim()}>
              {generating ? "Creating…" : "Generate pairing code"}
            </Button>
            <p className="text-xs text-muted">
              Your child enters the code on their device — that's what links the two.
            </p>
          </div>
        </Card>

        <Card className="border border-dashed border-border bg-transparent shadow-none">
          <div className="flex items-center gap-3">
            <div className="grid size-11 place-items-center rounded-2xl bg-surface-2">
              <Smartphone className="size-5" />
            </div>
            <div>
              <h3 className="font-semibold">Join my family</h3>
              <p className="text-xs text-muted">Enter the code on this device.</p>
            </div>
          </div>
          <div className="mt-4 grid gap-3">
            <Input
              placeholder="6-digit code"
              value={redeemCode}
              onChange={(e) => setRedeemCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              maxLength={6}
              inputMode="numeric"
              className="text-center text-2xl font-mono tracking-[0.5em]"
            />
            <Button onClick={redeemCodeSubmit} disabled={redeeming || redeemCode.length !== 6}>
              {redeeming ? "Joining…" : "Join family"}
            </Button>
            <p className="text-xs text-muted">
              Open this screen on your child's device, enter the code from above,
              and you'll get an approval request here.
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}

export function SettingsView({
  data,
  onRefresh,
}: {
  data: AppData;
  onRefresh: () => Promise<void>;
}) {
  const [displayName, setDisplayName] = useState(data.profile.display_name);
  const [phone, setPhone] = useState(data.profile.phone ?? "");
  const [optIn, setOptIn] = useState(data.profile.marketing_opt_in);

  return (
    <section className="space-y-5">
      <SectionIntro
        eyebrow="Account"
        title="Settings and profile"
        text="Manage the parent account, communication preferences, and commerce defaults."
      />
      <AccountSettingsCard />
      <Card className="max-w-2xl space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <FieldLabel>Display name</FieldLabel>
            <Input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel>Phone</FieldLabel>
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
        </div>
        <label className="flex min-h-11 items-start gap-3 rounded-2xl bg-surface-2 p-4 text-sm">
          <input
            type="checkbox"
            className="mt-1 size-4 accent-accent"
            checked={optIn}
            onChange={(e) => setOptIn(e.target.checked)}
          />
          <span>
            <strong>Growth communications</strong>
            <span className="block text-muted">
              Product, marketing, and family commerce updates.
            </span>
          </span>
        </label>
        <Button
          onClick={async () => {
            await saveProfile({
              data: { displayName, phone, marketingOptIn: optIn },
            });
            await onRefresh();
            toast.success("Settings saved");
          }}
        >
          Save changes
        </Button>
      </Card>
      <Card className="max-w-2xl">
        <h3 className="font-semibold">Payments</h3>
        <p className="mt-1 text-sm text-muted">
          Pillarpath never stores raw card numbers. Stripe Checkout collects cards
          and wallets when connected.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Badge tone="muted">Cards</Badge>
          <Badge tone="muted">Apple Pay</Badge>
          <Badge tone="muted">Google Pay</Badge>
          <Badge tone="muted">Stripe Link</Badge>
        </div>
      </Card>
    </section>
  );
}
