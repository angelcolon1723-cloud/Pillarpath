/**
 * Shim for `@/lib/pillarpath-server` — same export names/signatures as
 * the TanStack server functions, backed by Lane 1 REST endpoints.
 * Functions with no endpoint yet are honest deferred errors (writes)
 * or empty states the UI already degrades on (reads). Never fake data.
 */
import { api, dataOf, deferred, type FnArgs } from "../lib/api";

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyArgs = FnArgs<any>;

// ── Types (copied from the web module; shapes are the API contract) ──
export interface FamilyInvite {
  id: number;
  code: string;
  childId: number;
  childName: string;
  childAge: number | null;
  status: string;
  expiresAt: string;
  deviceInfo: string | null;
  ipAddress: string | null;
}
export interface MarketplaceProduct {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  unitPrice: number;
  retailPriceCents: number;
  category: string | null;
  stockQuantity: number;
}
export interface CartItem {
  productId: string;
  name: string;
  imageUrl: string | null;
  retailPriceCents: number;
  quantity: number;
  stockQuantity: number | null;
}
export interface SavingsGoal {
  id: string;
  childId: number;
  childName: string;
  title: string;
  emoji: string;
  targetUnits: number;
  savedUnits: number;
  status: "active" | "completed" | "released";
  createdAt: string;
  progressPct: number;
}
export type UnitsTxKind =
  | "earn" | "spend" | "save" | "vault" | "give" | "goal"
  | "release" | "load" | "award" | "adjust";
export interface SpendingInsights {
  childId: number | null;
  childName: string;
  earned: number;
  spent: number;
  saved: number;
  given: number;
  txCount: number;
  recent: Array<{ kind: UnitsTxKind; amount: number; note: string | null; at: string }>;
}
export interface MoneyMoment {
  id: string;
  icon: string;
  headline: string;
  prompt: string;
  at: string;
}
export interface GiftContribution {
  id: string;
  contributorName: string;
  amountUnits: number;
  message: string | null;
  createdAt: string;
}
export interface GiftWish {
  id: string;
  childId: number;
  childName: string;
  title: string;
  emoji: string;
  costUnits: number;
  fundedUnits: number;
  occasion: string | null;
  status: "open" | "funded" | "gifted";
  createdAt: string;
  progressPct: number;
  contributions: GiftContribution[];
}

/** Bootstrap payload — identical shape to web getPillarpathData. */
export interface PillarpathData {
  profile: {
    display_name: string;
    phone: string | null;
    marketing_opt_in: boolean;
    currency: string;
    studio_plus: boolean;
  };
  children: Array<{
    id: number;
    name: string;
    age: number | null;
    avatar: string;
    units: number;
    vault_units: number;
    frozen: boolean;
  }>;
  products: Array<{
    id: string;
    name: string;
    description: string;
    category: string;
    image_url: string | null;
    unit_price: number;
    retail_price_cents: number;
    supplier_name: string;
    supplier_sku: string;
    inventory: number;
  }>;
  cart: Array<{ productId: string; quantity: number }>;
  orders: Array<{
    id: number;
    status: string;
    total_cents: number;
    created_at: string;
    payment_provider: string;
    payment_reference: string | null;
  }>;
  campaigns: Array<{
    id: number;
    name: string;
    channel: string;
    status: string;
    budget_cents: number;
    clicks: number;
    conversions: number;
  }>;
  referral: { code: string; reward_cents: number; referrals: number } | null;
  fulfillments: Array<{
    id: number;
    order_id: number;
    supplier_name: string;
    status: string;
    tracking_number: string | null;
  }>;
  futurePlans: Array<{
    id: string;
    plan_code: string;
    committed_units: number;
    bonus_units: number;
    maturity_at: string;
    status: string;
    funding_mode: string;
    created_at: string;
  }>;
}

// ── Contract-backed ───────────────────────────────────────────────────
export async function getPillarpathData(): Promise<PillarpathData> {
  const r = await api<any>("GET", "bootstrap");
  // Tolerate { profile... } | { data: {...} } | { appData: {...} }.
  const payload = r?.profile ? r : (r?.appData ?? r?.data ?? r);
  // Lane 1 bootstrap strips marketing campaigns/referral and supplier
  // internals; normalize their absence so verbatim screens never crash
  // on undefined (empty = not provided to the app, not invented data).
  return {
    ...payload,
    campaigns: payload.campaigns ?? [],
    referral: payload.referral ?? null,
    products: (payload.products ?? []).map((p: any) => ({
      supplier_name: "",
      supplier_sku: "",
      inventory: 0,
      ...p,
    })),
    fulfillments: (payload.fulfillments ?? []).map((f: any) => ({
      supplier_name: "",
      ...f,
    })),
  } as PillarpathData;
}

export const createChild = (args: AnyArgs) =>
  api<{ id: number }>("POST", "children", dataOf(args));

export const loadUnitsForChild = (args: AnyArgs) => {
  const d = dataOf<{ childId: number; amount: number }>(args);
  return api<{ ok: boolean; newBalance: number }>(
    "POST",
    `children/${d.childId}/units/load`,
    { amount: d.amount },
  );
};

export const createFamilyInvite = (args: AnyArgs) =>
  api<{ invite: FamilyInvite }>("POST", "family-invites", dataOf(args));
export const listFamilyInvites = () =>
  api<{ invites: FamilyInvite[] }>("GET", "family-invites");
export const cancelFamilyInvite = (args: AnyArgs) =>
  api("POST", `family-invites/${dataOf<any>(args).inviteId}/cancel`, {});
export const approveDeviceLink = (args: AnyArgs) =>
  api("POST", `family-invites/${dataOf<any>(args).inviteId}/approve`, {});
export const denyDeviceLink = (args: AnyArgs) =>
  api("POST", `family-invites/${dataOf<any>(args).inviteId}/deny`, {});
export const redeemFamilyInvite = (args: AnyArgs) =>
  api<{ ok: boolean; inviteId: number }>("POST", "family-invites/redeem", dataOf(args));

export const getMarketplaceProducts = (_args?: AnyArgs) =>
  api<{ products: MarketplaceProduct[] }>("GET", "products");
export const addToCart = (args: AnyArgs) => api("POST", "cart/items", dataOf(args));
export const setCartQuantity = (args: AnyArgs) =>
  api("POST", "cart/items/quantity", dataOf(args));
export const getCart = (_args?: AnyArgs) => api<{ items: CartItem[] }>("GET", "cart");
export const createCheckout = (args: AnyArgs) =>
  api<{ mode: string; orderId: number; checkoutUrl: string | null }>(
    "POST",
    "checkout",
    dataOf(args),
  );

export const createSavingsGoal = (args: AnyArgs) =>
  api<{ goal: SavingsGoal }>("POST", "savings-goals", dataOf(args));
export const listSavingsGoals = (args?: AnyArgs) => {
  const childId = dataOf<{ childId?: number }>(args).childId;
  return api<{ goals: SavingsGoal[] }>(
    "GET",
    childId ? `savings-goals?childId=${childId}` : "savings-goals",
  );
};
export const contributeToGoal = (args: AnyArgs) => {
  const d = dataOf<{ goalId: string; amount: number }>(args);
  return api<{ goal: SavingsGoal }>("POST", `savings-goals/${d.goalId}/contribute`, {
    amount: d.amount,
  });
};
export const releaseSavingsGoal = (args: AnyArgs) =>
  api<{ ok: boolean; releasedUnits: number }>(
    "POST",
    `savings-goals/${dataOf<any>(args).goalId}/release`,
    {},
  );

export const logUnitsTransaction = (args: AnyArgs) =>
  api<{ ok: boolean }>("POST", "units/transactions", dataOf(args));
export const getSpendingInsights = () =>
  api<{ insights: SpendingInsights[] }>("GET", "spending-insights");
export const getMoneyMoments = () =>
  api<{ moments: MoneyMoment[] }>("GET", "money-moments");

export const saveProfile = (args: AnyArgs) =>
  api("PUT", "me/profile", dataOf(args));

export const createGiftWish = (args: AnyArgs) =>
  api<{ id: string }>("POST", "gift-wishes", dataOf(args));
export const listGiftWishes = () =>
  api<{ wishes: GiftWish[] }>("GET", "gift-wishes");
export const contributeToWish = (args: AnyArgs) => {
  const d = dataOf<{
    wishId: string;
    contributorName: string;
    amountUnits: number;
    message?: string;
  }>(args);
  return api<{ ok: boolean }>("POST", `gift-wishes/${d.wishId}/contribute`, {
    contributorName: d.contributorName,
    amountUnits: d.amountUnits,
    ...(d.message !== undefined ? { message: d.message } : {}),
  });
};
export const markWishGifted = (args: AnyArgs) =>
  api<{ ok: boolean }>(
    "POST",
    `gift-wishes/${dataOf<any>(args).wishId}/gifted`,
    {},
  );
export const deleteGiftWish = (args: AnyArgs) =>
  api<{ ok: boolean }>(
    "POST",
    `gift-wishes/${dataOf<any>(args).wishId}/delete`,
    {},
  );

// ── Deferred (no Lane 1 endpoint): honest error / empty state ────────
export const createCampaign = async (_args?: AnyArgs): Promise<any> => deferred("Marketing campaigns");
export const createPromoCode = async (_args?: AnyArgs): Promise<any> => deferred("Promo codes");
export const createFutureUnitPlan = async (_args?: AnyArgs): Promise<any> => deferred("Future Units plans");
export const matureFutureUnitPlan = async (_args?: AnyArgs): Promise<any> => deferred("Future Units plans");
export const saveStudioProject = async (_args?: AnyArgs): Promise<any> => deferred("Saving Studio projects");
export const recordLearningActivity = async (_args?: AnyArgs) =>
  deferred("Recording learning activity");
export const createStudioCheckout = async (_args?: AnyArgs): Promise<any> => deferred("Studio checkout");

// Plaza server sync: the game already degrades to local solo play on
// rejection (see PillarPlaza3D), so these throw the honest error.
export const getPlazaServerState = async (_args?: AnyArgs): Promise<any> => deferred("Plaza cloud save");
export const plazaEarn = async (_args?: AnyArgs): Promise<any> => deferred("Plaza cloud save");
export const plazaSpend = async (_args?: AnyArgs): Promise<any> => deferred("Plaza cloud save");
export const plazaSaveGame = async (_args?: AnyArgs): Promise<any> => deferred("Plaza cloud save");
export const logPlazaEvent = async (_args?: AnyArgs): Promise<any> => deferred("Plaza activity");
export const getPlazaEvents = async (
  _args?: AnyArgs,
): Promise<Array<{ icon: string; headline: string; detail: string; created_at: string }>> => [];
export const getPlazaCrew = async (_args?: AnyArgs): Promise<any> => deferred("Plaza Crew");
export const plazaCrewHelp = async (_args?: AnyArgs): Promise<any> => deferred("Plaza Crew");
export const plazaCrewClaim = async (_args?: AnyArgs): Promise<any> => deferred("Plaza Crew");
export const createPlazaFriendInvite = async (_args?: AnyArgs): Promise<any> => deferred("Plaza friends");
export const redeemPlazaFriendInvite = async (_args?: AnyArgs): Promise<any> => deferred("Plaza friends");
export const getPlazaSocial = async (_args?: AnyArgs): Promise<any> => deferred("Plaza friends");
export const respondPlazaFriend = async (_args?: AnyArgs): Promise<any> => deferred("Plaza friends");
export const removePlazaFriend = async (_args?: AnyArgs): Promise<any> => deferred("Plaza friends");
export const setPlazaLiveEnabled = async (_args?: AnyArgs): Promise<any> => deferred("Plaza Live");
export const plazaLiveSync = async (_args?: AnyArgs): Promise<any> => deferred("Plaza Live");
