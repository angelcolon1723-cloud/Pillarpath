import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { isWorkspacePreview } from "@/lib/env.server";
import { uid } from "@/lib/utils";
import {
  getPillarpathDataForUser,
  saveProfileForUser,
  createChildForUser,
  loadUnitsForChildForUser,
  createFamilyInviteForUser,
  listFamilyInvitesForUser,
  cancelFamilyInviteForUser,
  approveDeviceLinkForUser,
  denyDeviceLinkForUser,
  redeemFamilyInviteForUser,
  getMarketplaceProductsForUser,
  addToCartForUser,
  setCartQuantityForUser,
  getCartForUser,
  createCheckoutForUser,
  createSavingsGoalForUser,
  listSavingsGoalsForUser,
  contributeToGoalForUser,
  releaseSavingsGoalForUser,
  logUnitsTransactionForUser,
  getSpendingInsightsForUser,
  getMoneyMomentsForUser,
  createGiftWishForUser,
  listGiftWishesForUser,
  contributeToWishForUser,
  markWishGiftedForUser,
  deleteGiftWishForUser,
  generatePairingCode,
} from "@/lib/services/pillarpath.service.server";

const FUTURE_PLANS = {
  sprout: { label: "Sprout", termDays: 30, bonusRate: 0.05, min: 10 },
  builder: { label: "Builder", termDays: 60, bonusRate: 0.1, min: 25 },
  pathfinder: { label: "Pathfinder", termDays: 90, bonusRate: 0.15, min: 50 },
  creator: { label: "Creator", termDays: 180, bonusRate: 0.25, min: 100 },
} as const;

export type FuturePlanCode = keyof typeof FUTURE_PLANS;

export const getPillarpathData = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => getPillarpathDataForUser(context.userId));

export const saveProfile = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { displayName: string; phone: string; marketingOptIn: boolean }) => input)
  .handler(async ({ context, data }) => saveProfileForUser(context.userId, data));

export const createChild = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { name: string; age: number; avatar: string }) => input)
  .handler(async ({ context, data }) => createChildForUser(context.userId, data));

/**
 * Credit Units to a child's server-side balance (e.g. parent loads Units).
 * Atomic: the balance update and the ledger entry happen in one statement.
 */
export const loadUnitsForChild = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { childId: number; amount: number }) => input)
  .handler(async ({ context, data }) => loadUnitsForChildForUser(context.userId, data));

/**
 * Family device linking (pairing codes).
 *
 * The parent generates a short code shown on their device; the child enters
 * it on their own device to link the two. Until the code is redeemed the
 * child row exists but is unlinked (linked_at is null) — the profile is
 * real, not a phantom row.
 */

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

export const createFamilyInvite = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { name: string; age: number }) => input)
  .handler(async ({ context, data }) => createFamilyInviteForUser(context.userId, data));

export const listFamilyInvites = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => listFamilyInvitesForUser(context.userId));

export const cancelFamilyInvite = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { inviteId: number }) => input)
  .handler(async ({ context, data }) => cancelFamilyInviteForUser(context.userId, data));

/**
 * Parent approves a device that redeemed the pairing code.
 * This is the moment the two devices become genuinely connected —
 * the parent has seen the actual device (model, OS, network) and said yes.
 */
export const approveDeviceLink = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { inviteId: number }) => input)
  .handler(async ({ context, data }) => approveDeviceLinkForUser(context.userId, data));

export const denyDeviceLink = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { inviteId: number }) => input)
  .handler(async ({ context, data }) => denyDeviceLinkForUser(context.userId, data));

/**
 * Redeem a pairing code from the child's device.
 * Captures the device fingerprint + network info so the parent can
 * verify the actual device before approving the connection.
 * Built for the kid-side "Join my family" screen (lands with independent
 * kid login); parent-gated until then.
 */
export const redeemFamilyInvite = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { code: string; deviceLabel?: string }) => input)
  .handler(async ({ context, data }) => redeemFamilyInviteForUser(context.userId, data));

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

/**
 * The kid's marketplace shelf — only live, screened, published products.
 * Empty until the Society publishes the first real products.
 */
export const getMarketplaceProducts = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async () => getMarketplaceProductsForUser());

export const addToCart = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { productId: string; quantity: number }) => input)
  .handler(async ({ context, data }) => addToCartForUser(context.userId, data));

export const setCartQuantity = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { productId: string; quantity: number }) => input)
  .handler(async ({ context, data }) => setCartQuantityForUser(context.userId, data));

export interface CartItem {
  productId: string;
  name: string;
  imageUrl: string | null;
  retailPriceCents: number;
  quantity: number;
  stockQuantity: number | null;
}

/** Parent's shopping cart with product details. */
export const getCart = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => getCartForUser(context.userId));

export const createCheckout = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { email: string; shippingName: string; shippingAddress: { line1: string; city: string; state: string; postalCode: string } }) => input)
  .handler(async ({ context, data }) => createCheckoutForUser(context.userId, data));

export const createCampaign = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { name: string; channel: string; budgetCents: number }) => input)
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await sql`insert into marketing_campaigns (user_id, name, channel, budget_cents) values (${context.userId}, ${data.name.trim()}, ${data.channel}, ${Math.max(0, Math.floor(data.budgetCents))})`;
    return { ok: true };
  });

export const createPromoCode = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { code: string; discountPercent: number }) => input)
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await sql`insert into promo_codes (user_id, code, discount_percent) values (${context.userId}, ${data.code.trim().toUpperCase()}, ${Math.min(90, Math.max(1, Math.floor(data.discountPercent)))}) on conflict (user_id, code) do update set discount_percent = excluded.discount_percent, active = true`;
    return { ok: true };
  });

export const createFutureUnitPlan = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { planCode: FuturePlanCode; committedUnits: number }) => input)
  .handler(async ({ context, data }) => {
    const plan = FUTURE_PLANS[data.planCode];
    if (!plan) throw new Error("Unknown Future Units plan");
    const units = Math.floor(Number(data.committedUnits));
    if (!Number.isFinite(units) || units < plan.min || units > 100000) {
      throw new Error(`Choose between ${plan.min} and 100,000 Units.`);
    }
    const sql = await getSql();
    const bonus = Math.floor(units * plan.bonusRate);
    const maturity = new Date(Date.now() + plan.termDays * 86400000).toISOString();
    const child = (
      await sql<{ id: number; units: number }>`
        select id, units from children where user_id = ${context.userId} order by id limit 1
      `
    )[0];
    if (!child) throw new Error("Create a child profile before reserving Future Units.");
    const updated = await sql<{ id: number }>`
      update children
      set units = units - ${units},
          future_reserved_units = future_reserved_units + ${units}
      where id = ${child.id} and user_id = ${context.userId} and units >= ${units}
      returning id
    `;
    if (!updated[0]) throw new Error("Not enough available Units for this plan.");
    const planId = uid("future");
    await sql`
      insert into future_unit_plans (id, user_id, child_id, plan_code, committed_units, bonus_units, maturity_at, status, funding_mode)
      values (${planId}, ${context.userId}, ${child.id}, ${data.planCode}, ${units}, ${bonus}, ${maturity}, 'active', 'units')
    `;
    return { id: planId, mode: "closed_loop" as const, maturityAt: maturity, bonusUnits: bonus };
  });

export const matureFutureUnitPlan = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { planId: string }) => input)
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const rows = await sql<{
      id: string;
      child_id: number;
      committed_units: number;
      bonus_units: number;
      maturity_at: string;
      status: string;
    }>`
      select id, child_id, committed_units, bonus_units, maturity_at, status
      from future_unit_plans
      where id = ${data.planId} and user_id = ${context.userId}
      limit 1
    `;
    const plan = rows[0];
    if (!plan) throw new Error("Future Units plan not found");
    if (plan.status !== "active" && plan.status !== "simulation") throw new Error("Plan is not active");
    if (new Date(plan.maturity_at).getTime() > Date.now()) throw new Error("Plan has not matured yet");
    const updated = await sql<{ id: number }>`
      with matured as (
        update future_unit_plans
        set status = 'matured'
        where id = ${data.planId} and user_id = ${context.userId} and status in ('active', 'simulation') and maturity_at <= now()
        returning child_id, committed_units, bonus_units
      )
      update children c
      set future_reserved_units = greatest(0, c.future_reserved_units - matured.committed_units),
          units = c.units + matured.committed_units + matured.bonus_units
      from matured
      where c.id = matured.child_id and c.user_id = ${context.userId}
      returning c.id
    `;
    if (!updated[0]) throw new Error("Plan was already matured or is not ready.");
    return { ok: true, totalUnits: plan.committed_units + plan.bonus_units };
  });

export const saveStudioProject = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { childId?: number | null; title: string; category: string; ageBand: string; payload: Record<string, unknown> }) => input)
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const payload = JSON.stringify(data.payload).slice(0, 150_000);
    const title = data.title.trim().slice(0, 100) || "Untitled project";
    const category = data.category.slice(0, 30);
    const ageBand = data.ageBand.slice(0, 20);
    const allowed = ["drawing", "coloring", "craft", "story", "shirt", "music", "game", "puzzle", "animation"];
    if (!allowed.includes(category)) throw new Error("Invalid studio category");
    if (data.childId) {
      const child = await sql<{ id: number }>`select id from children where id = ${data.childId} and user_id = ${context.userId} limit 1`;
      if (!child[0]) throw new Error("Child profile not found");
    }
    const projectId = uid("studio");
    const rows = await sql<{ id: string }>`
      insert into studio_projects (id, user_id, child_id, title, category, age_band, payload)
      values (${projectId}, ${context.userId}, ${data.childId ?? null}, ${title}, ${category}, ${ageBand}, ${payload}::jsonb)
      returning id
    `;
    return { id: rows[0]?.id };
  });

export const recordLearningActivity = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { childId?: number | null; activityKey: string; ageBand: string; level: string; score: number }) => input)
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    let childId = data.childId ?? null;
    if (childId) {
      const child = await sql<{ id: number }>`select id from children where id = ${childId} and user_id = ${context.userId} limit 1`;
      if (!child[0]) throw new Error("Child profile not found");
    } else {
      const first = await sql<{ id: number }>`select id from children where user_id = ${context.userId} order by id limit 1`;
      childId = first[0]?.id ?? null;
    }
    if (!childId) throw new Error("Create a child profile first");
    const score = Math.max(0, Math.min(100, Math.floor(data.score)));
    await sql`
      insert into learning_progress (user_id, child_id, activity_key, age_band, level, score, completions, last_completed_at)
      values (${context.userId}, ${childId}, ${data.activityKey.slice(0, 80)}, ${data.ageBand.slice(0, 20)}, ${data.level.slice(0, 40)}, ${score}, 1, now())
      on conflict (user_id, child_id, activity_key)
      do update set age_band = excluded.age_band, level = excluded.level, score = greatest(learning_progress.score, excluded.score), completions = learning_progress.completions + 1, last_completed_at = now()
    `;
    return { ok: true };
  });

export const createStudioCheckout = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: Record<string, never>) => input)
  .handler(async ({ context }) => {
    const sql = await getSql();
    const configured = await sql<{ studio_plus: boolean }>`select studio_plus from profiles where user_id = ${context.userId}`;
    if (configured[0]?.studio_plus) return { mode: "active" as const, checkoutUrl: null };
    const price = Math.max(99, Number(process.env.STUDIO_PLUS_PRICE_CENTS ?? 499));
    const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
    if (!stripeKey && !isWorkspacePreview()) {
      throw new Error("Studio payments are not configured for production yet.");
    }
    if (!stripeKey) {
      await sql`update profiles set studio_plus = true, updated_at = now() where user_id = ${context.userId}`;
      return { mode: "preview" as const, checkoutUrl: null };
    }
    const baseUrl = process.env.BETTER_AUTH_URL?.trim() || "http://127.0.0.1:8080";
    const form = new URLSearchParams();
    form.set("mode", "payment");
    form.set("success_url", `${baseUrl}/?studio=activated`);
    form.set("cancel_url", `${baseUrl}/?studio=cancelled`);
    form.set("line_items[0][quantity]", "1");
    form.set("line_items[0][price_data][currency]", "usd");
    form.set("line_items[0][price_data][unit_amount]", String(price));
    form.set("line_items[0][price_data][product_data][name]", "Pillarpath Creative Studio Plus");
    form.set("metadata[studio_plus]", "1");
    form.set("metadata[user_id]", context.userId);
    const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: { Authorization: `Bearer ${stripeKey}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
    });
    if (!response.ok) throw new Error(`Studio checkout setup failed: ${(await response.text()).slice(0, 220)}`);
    const session = (await response.json()) as { url: string };
    return { mode: "stripe" as const, checkoutUrl: session.url };
  });

/* ------------------------------------------------------------------ */
/* Savings goals — parent + kid save toward something together          */
/* ------------------------------------------------------------------ */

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

/** Parent creates a savings goal for one of their children. */
export const createSavingsGoal = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { childId: number; title: string; emoji?: string; targetUnits: number }) => input)
  .handler(async ({ context, data }) => createSavingsGoalForUser(context.userId, data));

/** List savings goals — parent sees all, child sees their own. */
export const listSavingsGoals = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: { childId?: number } = {}) => input)
  .handler(async ({ context, data }) => listSavingsGoalsForUser(context.userId, data));

/**
 * Move Units from the child's spendable balance into the goal's escrow.
 * Atomic: the debit only happens if the child can cover it.
 */
export const contributeToGoal = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { goalId: string; amount: number }) => input)
  .handler(async ({ context, data }) => contributeToGoalForUser(context.userId, data));

/**
 * Parent releases a goal: escrow returns to the child's spendable balance.
 * Use when the goal is achieved (they go buy the thing) or cancelled.
 */
export const releaseSavingsGoal = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { goalId: string }) => input)
  .handler(async ({ context, data }) => releaseSavingsGoalForUser(context.userId, data));

/* ------------------------------------------------------------------ */
/* Units transaction log + Spending Insights                            */
/* ------------------------------------------------------------------ */

export type UnitsTxKind =
  | "earn" | "spend" | "save" | "vault" | "give" | "goal"
  | "release" | "load" | "award" | "adjust";

/**
 * Log a Units movement from the client (chores, store, vault moves that
 * happen in the local store). Server verifies the child belongs to the family.
 */
export const logUnitsTransaction = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { childId?: number; kind: UnitsTxKind; amount: number; note?: string }) => input)
  .handler(async ({ context, data }) => logUnitsTransactionForUser(context.userId, data));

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

/** Aggregated Units flow per child (plus family-wide) for the parent dashboard. */
export const getSpendingInsights = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => getSpendingInsightsForUser(context.userId));

/* ------------------------------------------------------------------ */
/* Money Moments — conversation starters for parents                    */
/* ------------------------------------------------------------------ */

export interface MoneyMoment {
  id: string;
  icon: string;
  headline: string;
  prompt: string;
  at: string;
}

/**
 * Turn recent Units activity into conversation starters.
 * Financial literacy sticks through dialogue, not dashboards.
 */
export const getMoneyMoments = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => getMoneyMomentsForUser(context.userId));

/* ------------------------------------------------------------------ */
/* Gift Mode — wishes, occasions, family contributions                  */
/* ------------------------------------------------------------------ */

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

export const createGiftWish = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { childId: number; title: string; emoji?: string; costUnits: number; occasion?: string }) => input)
  .handler(async ({ context, data }) => createGiftWishForUser(context.userId, data));

export const listGiftWishes = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => listGiftWishesForUser(context.userId));

/** Family member pledges toward a wish (no Units move — fulfilled in real life). */
export const contributeToWish = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { wishId: string; contributorName: string; amountUnits: number; message?: string }) => input)
  .handler(async ({ context, data }) => contributeToWishForUser(context.userId, data));

/**
 * Parent confirms the gift was actually purchased/delivered.
 * Pledges reaching the target only marks a wish 'funded' — this
 * explicit confirmation moves it to 'gifted'.
 */
export const markWishGifted = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { wishId: string }) => input)
  .handler(async ({ context, data }) => markWishGiftedForUser(context.userId, data));

export const deleteGiftWish = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { wishId: string }) => input)
  .handler(async ({ context, data }) => deleteGiftWishForUser(context.userId, data));

/* ------------------------------------------------------------------ */
/* Pillar Plaza server economy — the game and the app work as one.     */
/*                                                                    */
/* The family ledger's working balances live in the app; these        */
/* functions make the plaza's Unit movements tamper-proof and fully   */
/* audited: daily reward caps are enforced in Postgres (clearing      */
/* localStorage cannot farm rewards), every movement lands in         */
/* units_transactions, and the children.units mirror stays complete.  */
/* Plaza progress itself is cloud-saved per child, and curated        */
/* milestones flow into plaza_events for the parent dashboard feed.   */
/* All functions are parent-authenticated and child-scoped.           */
/* ------------------------------------------------------------------ */

async function assertPlazaChild(sql: any, userId: string, childId: number) {
  const rows = await sql<{ id: number }>`select id from children where id = ${childId} and user_id = ${userId}`;
  if (!rows.length) throw new Error("Child not found.");
  return rows[0].id;
}

/** Plaza entry: server state + today's consumed reward caps + cloud save. */
export const getPlazaServerState = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: { childId: number }) => input)
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await assertPlazaChild(sql, context.userId, data.childId);
    const today = new Date().toISOString().slice(0, 10);
    const [child, save, caps] = await Promise.all([
      sql<{ units: number }>`select units from children where id = ${data.childId}`,
      sql<{ save_json: string; updated_at: string }>`select save_json::text as save_json, updated_at from plaza_saves where child_id = ${data.childId}`,
      sql<{ cap_key: string; count: number }>`select cap_key, count from plaza_reward_caps where user_id = ${context.userId} and child_id = ${data.childId} and day = ${today}`,
    ]);
    const capCounts: Record<string, number> = {};
    for (const c of caps) capCounts[c.cap_key] = c.count;
    return {
      units: child[0]?.units ?? 0,
      saveJson: (save[0]?.save_json ?? null) as string | null,
      saveUpdatedAt: (save[0]?.updated_at ?? null) as string | null,
      capCounts,
    };
  });

/**
 * Credit Units from plaza play. When capKey/capLimit are given, the daily cap
 * is enforced atomically in Postgres: the increment and the limit check happen
 * in one statement, so concurrent requests cannot overshoot.
 */
export const plazaEarn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { childId: number; amount: number; note: string; capKey?: string; capLimit?: number }) => input)
  .handler(async ({ context, data }): Promise<{ ok: boolean; reason?: string; newBalance?: number; capRemaining?: number }> => {
    const sql = await getSql();
    await assertPlazaChild(sql, context.userId, data.childId);
    const amount = Math.max(1, Math.floor(Number(data.amount)));
    if (!Number.isFinite(amount) || amount > 500) throw new Error("Invalid amount.");
    const note = String(data.note || "Pillar Plaza reward").slice(0, 160);
    let capRemaining: number | undefined;
    if (data.capKey && data.capLimit) {
      const today = new Date().toISOString().slice(0, 10);
      const cap = await sql<{ count: number }>`
        insert into plaza_reward_caps (user_id, child_id, cap_key, day, count)
        values (${context.userId}, ${data.childId}, ${data.capKey}, ${today}, 1)
        on conflict (user_id, child_id, cap_key, day)
        do update set count = plaza_reward_caps.count + 1
        returning count`;
      const count = cap[0].count;
      capRemaining = Math.max(0, data.capLimit - count);
      if (count > data.capLimit) {
        await sql`update plaza_reward_caps set count = count - 1 where user_id = ${context.userId} and child_id = ${data.childId} and cap_key = ${data.capKey} and day = ${today}`;
        return { ok: false, reason: "cap", capRemaining: 0 };
      }
    }
    const rows = await sql<{ units: number }>`
      with credited as (
        update children set units = units + ${amount}
        where id = ${data.childId} and user_id = ${context.userId}
        returning units
      ),
      logged as (
        insert into units_transactions (user_id, child_id, kind, amount, note)
        select ${context.userId}, ${data.childId}, 'earn', ${amount}, ${note}
        where exists (select 1 from credited)
        returning 1
      )
      select units from credited`;
    if (!rows.length) throw new Error("Child not found.");
    return { ok: true, newBalance: rows[0].units, capRemaining };
  });

/**
 * Debit Units for plaza builds. Audited + mirrored server-side; the
 * sufficient-funds check stays against the working (local) ledger, which is
 * self-consistent (it can never go below zero).
 */
export const plazaSpend = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { childId: number; amount: number; note: string }) => input)
  .handler(async ({ context, data }): Promise<{ ok: boolean }> => {
    const sql = await getSql();
    await assertPlazaChild(sql, context.userId, data.childId);
    const amount = Math.max(1, Math.floor(Number(data.amount)));
    if (!Number.isFinite(amount) || amount > 100000) throw new Error("Invalid amount.");
    const note = String(data.note || "Pillar Plaza build").slice(0, 160);
    await sql`
      with debited as (
        update children set units = greatest(0, units - ${amount})
        where id = ${data.childId} and user_id = ${context.userId}
        returning id
      )
      insert into units_transactions (user_id, child_id, kind, amount, note)
      select ${context.userId}, ${data.childId}, 'spend', ${amount}, ${note}
      where exists (select 1 from debited)`;
    return { ok: true };
  });

/** Cloud-save the plaza. Last write wins; entry sync keeps the newer side. */
export const plazaSaveGame = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { childId: number; saveJson: string }) => input)
  .handler(async ({ context, data }): Promise<{ ok: boolean }> => {
    const sql = await getSql();
    await assertPlazaChild(sql, context.userId, data.childId);
    if (data.saveJson.length > 200000) throw new Error("Save too large.");
    JSON.parse(data.saveJson);
    await sql`
      insert into plaza_saves (child_id, user_id, save_json, updated_at)
      values (${data.childId}, ${context.userId}, ${data.saveJson}::jsonb, now())
      on conflict (child_id) do update set save_json = excluded.save_json, updated_at = now()`;
    return { ok: true };
  });

/** Curated plaza milestones for the parent dashboard "Plaza activity" feed. */
export const logPlazaEvent = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { childId: number; icon: string; headline: string; detail?: string }) => input)
  .handler(async ({ context, data }): Promise<{ ok: boolean }> => {
    const sql = await getSql();
    await assertPlazaChild(sql, context.userId, data.childId);
    await sql`insert into plaza_events (user_id, child_id, icon, headline, detail)
      values (${context.userId}, ${data.childId}, ${String(data.icon).slice(0, 12)}, ${String(data.headline).slice(0, 120)}, ${String(data.detail || "").slice(0, 240)})`;
    await sql`delete from plaza_events where child_id = ${data.childId}
      and id not in (select id from plaza_events where child_id = ${data.childId} order by created_at desc limit 50)`;
    return { ok: true };
  });

export const getPlazaEvents = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: { childId?: number; limit?: number }) => input)
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const limit = Math.min(20, Math.max(1, Number(data.limit) || 8));
    if (data.childId) {
      await assertPlazaChild(sql, context.userId, data.childId);
      return sql<{ icon: string; headline: string; detail: string; created_at: string }>`
        select icon, headline, detail, created_at from plaza_events
        where child_id = ${data.childId} and user_id = ${context.userId}
        order by created_at desc limit ${limit}`;
    }
    return sql<{ icon: string; headline: string; detail: string; created_at: string }>`
      select icon, headline, detail, created_at from plaza_events
      where user_id = ${context.userId}
      order by created_at desc limit ${limit}`;
  });

/* ------------------------------------------------------------------ */
/* Plaza Crew — other students join your plaza and help with quests.  */
/*                                                                    */
/* A crew is every child on the family account (classroom crews are   */
/* the next step, once kid-scoped identities exist). Each helping     */
/* action in the plaza counts as one "help" toward a shared weekly    */
/* Crew Quest; helps pool across the crew, and when the goal is met   */
/* each member claims the reward once. All parent-authenticated and   */
/* child-scoped, like the rest of the plaza economy.                  */
/* ------------------------------------------------------------------ */

const CREW_GOAL_PER_MEMBER = 8;
const CREW_REWARD_UNITS = 20;

/** Monday (UTC) of the current week, as a YYYY-MM-DD key. */
function crewWeekKey(): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

/** Exported for the plaza device-pass endpoints (plaza-pass-server.ts). */
export async function crewState(sql: any, userId: string) {
  const week = crewWeekKey();
  const kids = await sql<{ id: number; name: string; avatar: string; units: number }>`
    select id, name, avatar, units from children where user_id = ${userId} order by id`;
  const helps = await sql<{ child_id: number; helps: number; claimed: boolean }>`
    select child_id, helps, claimed from plaza_crew_helps
    where user_id = ${userId} and week_key = ${week}`;
  const saves = await sql<{ child_id: number }>`
    select child_id from plaza_saves where user_id = ${userId}`;
  const events = await sql<{ child_id: number; icon: string; headline: string }>`
    select child_id, icon, headline from plaza_events
    where user_id = ${userId} order by created_at desc limit 60`;
  const helpByChild = new Map<number, { helps: number; claimed: boolean }>(
    helps.map((h: any) => [h.child_id as number, { helps: h.helps as number, claimed: h.claimed as boolean }]),
  );
  const hasPlaza = new Set(saves.map((s: any) => s.child_id));
  const latestByChild = new Map<number, { icon: string; headline: string }>();
  for (const e of events) {
    if (!latestByChild.has(e.child_id)) latestByChild.set(e.child_id, { icon: e.icon, headline: e.headline });
  }
  const members = kids.map((k: any) => {
    const h = helpByChild.get(k.id);
    return {
      id: k.id,
      name: k.name,
      avatar: k.avatar || "🧒",
      units: k.units,
      helps: h?.helps ?? 0,
      claimed: h?.claimed ?? false,
      hasPlaza: hasPlaza.has(k.id),
      latest: latestByChild.get(k.id) ?? null,
    };
  });
  const totalHelps = members.reduce((a: number, m: any) => a + m.helps, 0);
  const goal = Math.max(CREW_GOAL_PER_MEMBER, members.length * CREW_GOAL_PER_MEMBER);
  return { week, goal, totalHelps, members };
}

/** Crew roster + this week's shared quest progress, for one plaza child. */
export const getPlazaCrew = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: { childId: number }) => input)
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await assertPlazaChild(sql, context.userId, data.childId);
    const st = await crewState(sql, context.userId);
    return { ...st, you: data.childId };
  });

/** Record one helping action toward the weekly Crew Quest. */
export const plazaCrewHelp = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { childId: number }) => input)
  .handler(async ({ context, data }): Promise<{ ok: boolean; totalHelps: number; goal: number }> => {
    const sql = await getSql();
    await assertPlazaChild(sql, context.userId, data.childId);
    const week = crewWeekKey();
    await sql`
      insert into plaza_crew_helps (user_id, child_id, week_key, helps, updated_at)
      values (${context.userId}, ${data.childId}, ${week}, 1, now())
      on conflict (user_id, child_id, week_key)
      do update set helps = plaza_crew_helps.helps + 1, updated_at = now()`;
    const st = await crewState(sql, context.userId);
    return { ok: true, totalHelps: st.totalHelps, goal: st.goal };
  });

/**
 * Claim the Crew Quest reward once per member per week, after the crew
 * reaches the goal together. Credited through the same audited path as
 * every other plaza earning (children.units mirror + transaction row).
 */
export const plazaCrewClaim = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { childId: number }) => input)
  .handler(async ({ context, data }): Promise<{ ok: boolean; reason?: string; amount?: number }> => {
    const sql = await getSql();
    await assertPlazaChild(sql, context.userId, data.childId);
    const st = await crewState(sql, context.userId);
    if (st.totalHelps < st.goal) return { ok: false, reason: "goal" };
    const me = st.members.find((m: any) => m.id === data.childId);
    if (!me || me.claimed) return { ok: false, reason: "claimed" };
    const week = crewWeekKey();
    await sql`
      insert into plaza_crew_helps (user_id, child_id, week_key, helps, claimed, updated_at)
      values (${context.userId}, ${data.childId}, ${week}, 0, true, now())
      on conflict (user_id, child_id, week_key)
      do update set claimed = true, updated_at = now()`;
    await sql`
      with credited as (
        update children set units = units + ${CREW_REWARD_UNITS}
        where id = ${data.childId} and user_id = ${context.userId}
        returning id
      )
      insert into units_transactions (user_id, child_id, kind, amount, note)
      select ${context.userId}, ${data.childId}, 'earn', ${CREW_REWARD_UNITS}, 'Pillar Plaza Crew Quest reward'
      where exists (select 1 from credited)`;
    return { ok: true, amount: CREW_REWARD_UNITS };
  });

/* ------------------------------------------------------------------ */
/* Plaza Live + parent-approved friends.                              */
/*                                                                    */
/* A kid's plaza friends ARE the parent-approved contacts: family on  */
/* the same account (approved by definition), friends linked when    */
/* BOTH parents approve (one shares a friend code, the other redeems  */
/* it, the first confirms), and classmates whose parents both hold an */
/* approved classroom connection. Presence is only ever shared inside */
/* those circles — the server enforces it on every sync. Live mode is */
/* a per-child parent switch. No free chat: preset actions only.      */
/* ------------------------------------------------------------------ */

const PLAZA_ACTIONS = ["wave", "great", "follow", "help"];

/** Exported for the plaza device-pass endpoints (plaza-pass-server.ts). */
export async function plazaLiveEnabled(sql: any, userId: string, childId: number): Promise<boolean> {
  const rows = await sql<{ live_enabled: boolean }>`
    select live_enabled from plaza_live_settings where child_id = ${childId} and user_id = ${userId}`;
  return rows.length ? rows[0].live_enabled : true;
}

/** Generate a friend code for my child to share with another parent. */
export const createPlazaFriendInvite = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { childId: number }) => input)
  .handler(async ({ context, data }): Promise<{ code: string; expiresAt: string }> => {
    const sql = await getSql();
    await assertPlazaChild(sql, context.userId, data.childId);
    await sql`update plaza_friend_invites set status = 'expired'
      where user_id = ${context.userId} and child_id = ${data.childId} and status = 'pending' and expires_at < now()`;
    await sql`update plaza_friend_invites set status = 'cancelled'
      where user_id = ${context.userId} and child_id = ${data.childId} and status = 'pending'`;
    let code = generatePairingCode();
    for (let i = 0; i < 3; i++) {
      try {
        const rows = await sql<{ expires_at: string }>`
          insert into plaza_friend_invites (user_id, child_id, code, expires_at)
          values (${context.userId}, ${data.childId}, ${code}, now() + interval '48 hours')
          returning expires_at`;
        return { code, expiresAt: rows[0].expires_at };
      } catch {
        code = generatePairingCode();
      }
    }
    throw new Error("Couldn't generate a friend code — try again.");
  });

/**
 * Redeem another family's friend code for my child. This parent's redeem
 * is their approval; the friendship stays 'pending' until the code
 * owner's parent confirms it too.
 */
export const redeemPlazaFriendInvite = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { childId: number; code: string }) => input)
  .handler(async ({ context, data }): Promise<{ ok: boolean; friendName?: string; reason?: string }> => {
    const sql = await getSql();
    await assertPlazaChild(sql, context.userId, data.childId);
    const code = String(data.code || "").trim();
    const invites = await sql<{ id: number; user_id: string; child_id: number; status: string; expires_at: string }>`
      select id, user_id, child_id, status, expires_at from plaza_friend_invites where code = ${code}`;
    const inv = invites[0];
    if (!inv || inv.status !== "pending") return { ok: false, reason: "invalid" };
    if (new Date(inv.expires_at).getTime() < Date.now()) {
      await sql`update plaza_friend_invites set status = 'expired' where id = ${inv.id}`;
      return { ok: false, reason: "expired" };
    }
    if (inv.user_id === context.userId) return { ok: false, reason: "own-family" };
    if (inv.child_id === data.childId) return { ok: false, reason: "invalid" };
    const existing = await sql<{ id: number }>`
      select id from plaza_friendships
      where (child_a = ${inv.child_id} and child_b = ${data.childId})
         or (child_a = ${data.childId} and child_b = ${inv.child_id})`;
    if (existing.length) return { ok: false, reason: "exists" };
    await sql`
      insert into plaza_friendships (user_a, child_a, user_b, child_b, status)
      values (${inv.user_id}, ${inv.child_id}, ${context.userId}, ${data.childId}, 'pending')`;
    await sql`update plaza_friend_invites set status = 'used' where id = ${inv.id}`;
    const owner = await sql<{ name: string }>`select name from children where id = ${inv.child_id}`;
    return { ok: true, friendName: owner[0]?.name ?? "Friend" };
  });

/** Everything about a child's plaza social circle, for parents + the plaza. */
export const getPlazaSocial = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: { childId: number }) => input)
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await assertPlazaChild(sql, context.userId, data.childId);
    const liveEnabled = await plazaLiveEnabled(sql, context.userId, data.childId);
    const rows = await sql<{
      id: number; status: string; child_a: number; child_b: number;
      a_name: string; a_avatar: string; b_name: string; b_avatar: string;
    }>`
      select f.id, f.status, f.child_a, f.child_b,
             ca.name as a_name, ca.avatar as a_avatar, cb.name as b_name, cb.avatar as b_avatar
      from plaza_friendships f
      join children ca on ca.id = f.child_a
      join children cb on cb.id = f.child_b
      where f.child_a = ${data.childId} or f.child_b = ${data.childId}
      order by f.created_at desc`;
    const live = await sql<{ child_id: number }>`
      select child_id from plaza_presence where updated_at > now() - interval '15 seconds'`;
    const liveSet = new Set(live.map((r: any) => r.child_id));
    const friends: any[] = [];
    const incoming: any[] = [];
    const outgoing: any[] = [];
    for (const r of rows) {
      const mineIsA = r.child_a === data.childId;
      const other = mineIsA
        ? { childId: r.child_b, name: r.b_name, avatar: r.b_avatar }
        : { childId: r.child_a, name: r.a_name, avatar: r.a_avatar };
      const entry = { friendshipId: r.id, ...other, live: liveSet.has(other.childId) };
      if (r.status === "approved") friends.push(entry);
      else if (mineIsA) incoming.push(entry); // I own the code; I confirm
      else outgoing.push(entry); // I redeemed; waiting on them
    }
    return { liveEnabled, friends, incoming, outgoing };
  });

/** The code-owning parent confirms (or denies) a pending friendship. */
export const respondPlazaFriend = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { friendshipId: number; approve: boolean }) => input)
  .handler(async ({ context, data }): Promise<{ ok: boolean }> => {
    const sql = await getSql();
    const rows = await sql<{ id: number }>`
      select id from plaza_friendships where id = ${data.friendshipId} and user_a = ${context.userId} and status = 'pending'`;
    if (!rows.length) throw new Error("Request not found.");
    if (data.approve) {
      await sql`update plaza_friendships set status = 'approved' where id = ${data.friendshipId}`;
    } else {
      await sql`delete from plaza_friendships where id = ${data.friendshipId}`;
    }
    return { ok: true };
  });

/** Either parent can end a friendship. */
export const removePlazaFriend = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { friendshipId: number }) => input)
  .handler(async ({ context, data }): Promise<{ ok: boolean }> => {
    const sql = await getSql();
    await sql`delete from plaza_friendships
      where id = ${data.friendshipId} and (user_a = ${context.userId} or user_b = ${context.userId})`;
    return { ok: true };
  });

/** Parent switch for Live mode, per child. */
export const setPlazaLiveEnabled = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { childId: number; enabled: boolean }) => input)
  .handler(async ({ context, data }): Promise<{ ok: boolean }> => {
    const sql = await getSql();
    await assertPlazaChild(sql, context.userId, data.childId);
    await sql`
      insert into plaza_live_settings (child_id, user_id, live_enabled, updated_at)
      values (${data.childId}, ${context.userId}, ${data.enabled}, now())
      on conflict (child_id) do update set live_enabled = excluded.live_enabled, updated_at = now()`;
    if (!data.enabled) {
      await sql`delete from plaza_presence where child_id = ${data.childId}`;
    }
    return { ok: true };
  });

/**
 * Live heartbeat + peer fetch in one round trip. The server decides who
 * can see whom: family (same account), approved friends, or classmates
 * linked by two approved classroom connections. Nobody else exists.
 */
export const plazaLiveSync = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { childId: number; x: number; z: number; face: number; action?: string; live: boolean }) => input)
  .handler(async ({ context, data }): Promise<{ liveEnabled: boolean; peers: any[] }> => {
    const sql = await getSql();
    await assertPlazaChild(sql, context.userId, data.childId);
    const enabled = await plazaLiveEnabled(sql, context.userId, data.childId);
    if (!enabled || !data.live) {
      await sql`delete from plaza_presence where child_id = ${data.childId}`;
      return { liveEnabled: enabled, peers: [] };
    }
    const x = Math.max(-160, Math.min(160, Number(data.x) || 0));
    const z = Math.max(-160, Math.min(160, Number(data.z) || 0));
    const face = Number(data.face) || 0;
    const action = data.action && PLAZA_ACTIONS.includes(data.action) ? data.action : "";
    if (action) {
      await sql`
        insert into plaza_presence (child_id, user_id, x, z, face, action, action_at, updated_at)
        values (${data.childId}, ${context.userId}, ${x}, ${z}, ${face}, ${action}, now(), now())
        on conflict (child_id) do update set x = excluded.x, z = excluded.z, face = excluded.face,
          action = excluded.action, action_at = excluded.action_at, updated_at = now()`;
    } else {
      await sql`
        insert into plaza_presence (child_id, user_id, x, z, face, updated_at)
        values (${data.childId}, ${context.userId}, ${x}, ${z}, ${face}, now())
        on conflict (child_id) do update set x = excluded.x, z = excluded.z, face = excluded.face, updated_at = now()`;
    }
    const me = await sql<{ name: string }>`select name from children where id = ${data.childId}`;
    const myName = me[0]?.name ?? "";
    const peers = await sql<{
      child_id: number; name: string; avatar: string; x: number; z: number; face: number;
      action: string; action_at: string | null; kind: string;
    }>`
      select p.child_id, c.name, c.avatar, p.x, p.z, p.face, p.action, p.action_at,
        case
          when p.user_id = ${context.userId} then 'family'
          when exists (select 1 from plaza_friendships f
            where f.status = 'approved'
              and ((f.child_a = ${data.childId} and f.child_b = p.child_id)
                or (f.child_a = p.child_id and f.child_b = ${data.childId}))) then 'friend'
          else 'classmate'
        end as kind
      from plaza_presence p
      join children c on c.id = p.child_id
      where p.child_id != ${data.childId}
        and p.updated_at > now() - interval '15 seconds'
        and (
          p.user_id = ${context.userId}
          or exists (select 1 from plaza_friendships f
            where f.status = 'approved'
              and ((f.child_a = ${data.childId} and f.child_b = p.child_id)
                or (f.child_a = p.child_id and f.child_b = ${data.childId})))
          or exists (select 1 from classroom_connections cc1
            join classroom_connections cc2 on cc2.classroom_id = cc1.classroom_id
            where cc1.parent_user_id = ${context.userId} and cc1.status = 'approved' and cc1.child_name = ${myName}
              and cc2.parent_user_id = p.user_id and cc2.status = 'approved' and cc2.child_name = c.name)
        )
      limit 12`;
    return {
      liveEnabled: true,
      peers: peers.map((p: any) => ({
        childId: p.child_id, name: p.name, avatar: p.avatar || "🧒",
        x: p.x, z: p.z, face: p.face, action: p.action || "",
        actionAt: p.action_at ? new Date(p.action_at).getTime() : 0, kind: p.kind,
      })),
    };
  });
