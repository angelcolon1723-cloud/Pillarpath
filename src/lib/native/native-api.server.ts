/**
 * Native API v1 (server-only) — the standalone app's data surface.
 *
 * Why this exists: the web server-fn RPC is same-origin only by design
 * (TanStack CSRF check + fetch-metadata isolation), so the Capacitor app
 * on origin https://localhost cannot call it. This API is the additive
 * cross-origin road: bearer-token auth (the token Better Auth returns as
 * `set-auth-token` on sign-in), scoped CORS for https://localhost only
 * (see native-cors), and the SAME domain services the web server
 * functions call — no duplicated SQL, no schema change, and the web
 * CSRF/isolation middleware are untouched.
 *
 * Auth contract:
 *   - `Authorization: Bearer <session-token>` is required on every
 *     endpoint except GET health and GET social-providers. Cookies are
 *     never relied on (CORS sends no credentials).
 *   - Verification is the existing `requireUserId` / `requireIdentity`,
 *     so the login-OTP ceremony (403 OTP_REQUIRED) and role rules are
 *     inherited exactly. The OTP endpoints themselves resolve with
 *     `skipOtpCheck`, as on the web.
 *   - Parent-only endpoints (orders, shipping address, unit purchase)
 *     enforce parent-or-admin, matching `roleMiddleware("parent")`.
 *
 * Response contract: success bodies mirror the corresponding web server
 * function's return shape. Errors are `{ error: { code, message } }`
 * with 400 (validation / domain), 401 (no/invalid bearer), 403 (role or
 * OTP_REQUIRED), 404 (unknown route), 405 (wrong method), 500 (internal,
 * generic message). Every response is `Cache-Control: no-store`.
 */
import { z } from "zod";
import { nativePreflightResponse, withNativeCors } from "@/lib/auth/native-cors";
import { requireIdentity, requireUserId } from "@/lib/auth/verify.server";
import { getEnabledDirectProviders } from "@/lib/auth/direct-providers.server";
import {
  getLoginOtpStateForUser,
  requestLoginOtpForUser,
  verifyLoginOtpForUser,
} from "@/lib/auth/login-otp.service.server";
import {
  addToCartForUser,
  approveDeviceLinkForUser,
  cancelFamilyInviteForUser,
  contributeToGoalForUser,
  contributeToWishForUser,
  createCheckoutForUser,
  createChildForUser,
  createFamilyInviteForUser,
  createGiftWishForUser,
  createSavingsGoalForUser,
  deleteGiftWishForUser,
  denyDeviceLinkForUser,
  getCartForUser,
  getMarketplaceProductsForUser,
  getMoneyMomentsForUser,
  getPillarpathDataForUser,
  getSpendingInsightsForUser,
  listFamilyInvitesForUser,
  listGiftWishesForUser,
  listSavingsGoalsForUser,
  loadUnitsForChildForUser,
  logUnitsTransactionForUser,
  markWishGiftedForUser,
  redeemFamilyInviteForUser,
  releaseSavingsGoalForUser,
  saveProfileForUser,
  setCartQuantityForUser,
} from "@/lib/services/pillarpath.service.server";
import {
  fulfillUnitPurchaseForUser,
  getShippingAddressForUser,
  listMyOrdersForUser,
  saveShippingAddressForUser,
} from "@/lib/services/fulfillment.service.server";
import { chooseRoleForUser, getMyRoleForUser } from "@/lib/services/roles.service.server";
import { getSocietyStatusForUser } from "@/lib/services/society-status.service.server";

/* ------------------------------------------------------------------ */
/* Errors + responses                                                   */
/* ------------------------------------------------------------------ */

class NativeApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "NativeApiError";
  }
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function errorResponse(status: number, code: string, message: string): Response {
  return jsonResponse(status, { error: { code, message } });
}

/**
 * Domain errors from the services carry user-facing messages (the web UI
 * shows them verbatim), so they map to 400 with the message preserved.
 * Anything that looks like an internal/DB failure is hidden behind a
 * generic 500 instead of leaking implementation detail.
 */
const INTERNAL_MESSAGE =
  /relation .* does not exist|column .* does not exist|syntax error|ECONN|ENOTFOUND|fetch failed|duplicate key|violates|permission denied for|invalid input syntax/i;

function toErrorResponse(err: unknown): Response {
  if (err instanceof NativeApiError) {
    return errorResponse(err.status, err.code, err.message);
  }
  if (err instanceof z.ZodError) {
    const first = err.issues[0];
    const path = first?.path.join(".");
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      first ? `${path ? `${path}: ` : ""}${first.message}` : "Invalid request body.",
    );
  }
  const status = (err as { status?: unknown })?.status;
  const message = err instanceof Error ? err.message : "";
  if (status === 401) return errorResponse(401, "UNAUTHORIZED", "Unauthorized");
  if (status === 403) {
    // OtpRequiredError's message is the stable OTP_REQUIRED contract.
    return message === "OTP_REQUIRED"
      ? errorResponse(403, "OTP_REQUIRED", "OTP_REQUIRED")
      : errorResponse(403, "FORBIDDEN", message || "Forbidden");
  }
  if (err instanceof Error && message && !INTERNAL_MESSAGE.test(message)) {
    return errorResponse(400, "BAD_REQUEST", message);
  }
  console.error("[native-api] internal error", err);
  return errorResponse(500, "INTERNAL_ERROR", "Something went wrong. Please try again.");
}

/* ------------------------------------------------------------------ */
/* Auth guards                                                          */
/* ------------------------------------------------------------------ */

function bearerToken(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) {
    throw new NativeApiError(401, "UNAUTHORIZED", "Unauthorized");
  }
  return match[1].trim();
}

/**
 * Headers for session resolution: explicit (no ALS dependency) and with
 * cookies stripped — the native API is bearer-only, so a cookie can
 * never ride along as ambient authority.
 */
function bearerHeaders(request: Request): Headers {
  const headers = new Headers(request.headers);
  headers.delete("cookie");
  return headers;
}

/** Verified user id from the bearer token; OTP ceremony inherited. */
async function requireBearerUser(
  request: Request,
  opts?: { skipOtpCheck?: boolean },
): Promise<string> {
  return requireUserId(bearerToken(request), {
    ...opts,
    requestHeaders: bearerHeaders(request),
  });
}

/** Verified parent (or admin) user id — mirrors roleMiddleware("parent"). */
async function requireBearerParent(request: Request): Promise<string> {
  const identity = await requireIdentity(bearerToken(request), {
    requestHeaders: bearerHeaders(request),
  });
  if (identity.kind !== "parent" && identity.kind !== "admin") {
    throw new NativeApiError(403, "FORBIDDEN", `Forbidden for role: ${identity.kind}`);
  }
  return identity.userId;
}

/* ------------------------------------------------------------------ */
/* Body parsing + validation                                            */
/* ------------------------------------------------------------------ */

async function parseJsonBody(request: Request): Promise<unknown> {
  const text = await request.text();
  if (!text.trim()) return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new NativeApiError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }
}

async function validated<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  return schema.parse(await parseJsonBody(request));
}

const idParam = (raw: string, label: string): number => {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) {
    throw new NativeApiError(400, "VALIDATION_ERROR", `${label} must be a positive integer.`);
  }
  return n;
};

const str = (max = 200) => z.string().trim().min(1).max(max);
const amount = z.number().int().min(1).max(1_000_000);

const schemas = {
  role: z.object({ role: z.enum(["parent", "teacher"]) }),
  profile: z.object({
    displayName: z.string().max(120),
    phone: z.string().max(40),
    marketingOptIn: z.boolean(),
  }),
  otpVerify: z.object({
    code: z.string().regex(/^\d{4}$/, "Enter the 4-digit code from your email."),
  }),
  cartAdd: z.object({ productId: str(200), quantity: z.number().int().min(1).max(999) }),
  cartQuantity: z.object({ productId: str(200), quantity: z.number().int().min(0).max(999) }),
  checkout: z.object({
    email: z.email().max(320),
    shippingName: str(160),
    shippingAddress: z.object({
      line1: str(240),
      city: str(120),
      state: str(60),
      postalCode: str(20),
    }),
  }),
  shippingAddress: z.object({
    recipientName: str(160),
    street: str(240),
    city: str(120),
    state: z
      .string()
      .trim()
      .regex(/^[A-Za-z]{2}$/, "Enter the 2-letter state code."),
    zip: z
      .string()
      .trim()
      .regex(/^\d{5}(-\d{4})?$/, "Enter a valid ZIP code."),
    phone: z.string().max(40).optional(),
  }),
  unitPurchase: z.object({
    productId: str(200),
    quantity: z.number().int().min(1).max(999).optional(),
  }),
  child: z.object({
    name: str(80),
    age: z.number().finite(),
    avatar: str(60),
  }),
  loadUnits: z.object({ amount }),
  unitsTransaction: z.object({
    childId: z.number().int().min(1).optional(),
    kind: z.enum([
      "earn",
      "spend",
      "save",
      "vault",
      "give",
      "goal",
      "release",
      "load",
      "award",
      "adjust",
    ]),
    amount: z
      .number()
      .int()
      .refine((n) => n !== 0, "Invalid amount."),
    note: z.string().max(500).optional(),
  }),
  savingsGoal: z.object({
    childId: z.number().int().min(1),
    title: str(120),
    emoji: z.string().max(16).optional(),
    targetUnits: z.number().int().min(10).max(1_000_000),
  }),
  contribute: z.object({ amount }),
  familyInvite: z.object({ name: str(80), age: z.number().finite() }),
  redeem: z.object({ code: str(20), deviceLabel: z.string().max(160).optional() }),
  giftWish: z.object({
    childId: z.number().int().min(1),
    title: str(120),
    emoji: z.string().max(16).optional(),
    costUnits: amount,
    occasion: z.string().max(80).optional(),
  }),
  giftContribute: z.object({
    contributorName: str(80),
    amountUnits: amount,
    message: z.string().max(500).optional(),
  }),
};

/* ------------------------------------------------------------------ */
/* Routes                                                               */
/* ------------------------------------------------------------------ */

type RouteHandler = (
  request: Request,
  params: Record<string, string>,
  url: URL,
) => Promise<unknown>;

interface NativeRoute {
  method: string;
  pattern: string[]; // segments; ":name" captures one segment
  handler: RouteHandler;
}

const route = (method: string, path: string, handler: RouteHandler): NativeRoute => ({
  method,
  pattern: path.split("/").filter(Boolean),
  handler,
});

const routes: NativeRoute[] = [
  // Public
  route("GET", "health", async () => ({ ok: true, api: 1 })),
  route("GET", "social-providers", async () => getEnabledDirectProviders()),

  // Bootstrap: getPillarpathData shape minus marketing campaigns/referral
  // and minus supplier internals (supplier_name/supplier_sku/inventory on
  // products, supplier_name on fulfillments) — never customer-facing.
  route("GET", "bootstrap", async (request) => {
    const userId = await requireBearerUser(request);
    const data = await getPillarpathDataForUser(userId);
    const { campaigns: _campaigns, referral: _referral, ...rest } = data;
    return {
      ...rest,
      products: data.products.map(
        ({ supplier_name: _sn, supplier_sku: _ss, inventory: _inv, ...product }) => product,
      ),
      fulfillments: data.fulfillments.map(({ supplier_name: _sn, ...fulfillment }) => fulfillment),
    };
  }),

  // Role + profile
  route("GET", "me/role", async (request) => getMyRoleForUser(await requireBearerUser(request))),
  route("POST", "me/role", async (request) => {
    const userId = await requireBearerUser(request);
    return chooseRoleForUser(userId, await validated(request, schemas.role));
  }),
  route("PUT", "me/profile", async (request) => {
    const userId = await requireBearerUser(request);
    return saveProfileForUser(userId, await validated(request, schemas.profile));
  }),
  route("POST", "me/profile", async (request) => {
    const userId = await requireBearerUser(request);
    return saveProfileForUser(userId, await validated(request, schemas.profile));
  }),

  // Login OTP ceremony (skipOtpCheck — these endpoints ARE the ceremony)
  route("POST", "auth/login-otp/request", async (request) =>
    requestLoginOtpForUser(await requireBearerUser(request, { skipOtpCheck: true })),
  ),
  route("POST", "auth/login-otp/verify", async (request) => {
    const userId = await requireBearerUser(request, { skipOtpCheck: true });
    return verifyLoginOtpForUser(userId, await validated(request, schemas.otpVerify));
  }),
  route("GET", "auth/login-otp/state", async (request) =>
    getLoginOtpStateForUser(await requireBearerUser(request, { skipOtpCheck: true })),
  ),

  // More-menu admin door only; Society internals stay web/admin-only.
  route("GET", "society-status", async (request) => {
    const status = await getSocietyStatusForUser(await requireBearerUser(request));
    return { signedIn: true, isAdmin: status.isAdmin };
  }),

  // Store
  route("GET", "products", async (request) => {
    await requireBearerUser(request);
    return getMarketplaceProductsForUser();
  }),
  route("GET", "cart", async (request) => getCartForUser(await requireBearerUser(request))),
  route("POST", "cart/items", async (request) => {
    const userId = await requireBearerUser(request);
    return addToCartForUser(userId, await validated(request, schemas.cartAdd));
  }),
  route("POST", "cart/items/quantity", async (request) => {
    const userId = await requireBearerUser(request);
    return setCartQuantityForUser(userId, await validated(request, schemas.cartQuantity));
  }),
  route("POST", "checkout", async (request) => {
    const userId = await requireBearerUser(request);
    return createCheckoutForUser(userId, await validated(request, schemas.checkout));
  }),

  // Orders + shipping (parent)
  route("GET", "orders", async (request) =>
    listMyOrdersForUser(await requireBearerParent(request)),
  ),
  route("GET", "shipping-address", async (request) =>
    getShippingAddressForUser(await requireBearerParent(request)),
  ),
  route("PUT", "shipping-address", async (request) => {
    const userId = await requireBearerParent(request);
    return saveShippingAddressForUser(userId, await validated(request, schemas.shippingAddress));
  }),
  route("POST", "shipping-address", async (request) => {
    const userId = await requireBearerParent(request);
    return saveShippingAddressForUser(userId, await validated(request, schemas.shippingAddress));
  }),
  route("POST", "orders/unit-purchase", async (request) => {
    const userId = await requireBearerParent(request);
    return fulfillUnitPurchaseForUser(userId, await validated(request, schemas.unitPurchase));
  }),

  // Children + Units
  route("POST", "children", async (request) => {
    const userId = await requireBearerUser(request);
    return createChildForUser(userId, await validated(request, schemas.child));
  }),
  route("POST", "children/:id/units/load", async (request, params) => {
    const userId = await requireBearerUser(request);
    const { amount: units } = await validated(request, schemas.loadUnits);
    return loadUnitsForChildForUser(userId, {
      childId: idParam(params.id, "child id"),
      amount: units,
    });
  }),
  route("POST", "units/transactions", async (request) => {
    const userId = await requireBearerUser(request);
    return logUnitsTransactionForUser(userId, await validated(request, schemas.unitsTransaction));
  }),

  // Savings goals
  route("GET", "savings-goals", async (request, _params, url) => {
    const userId = await requireBearerUser(request);
    const raw = url.searchParams.get("childId");
    return listSavingsGoalsForUser(
      userId,
      raw === null ? {} : { childId: idParam(raw, "childId") },
    );
  }),
  route("POST", "savings-goals", async (request) => {
    const userId = await requireBearerUser(request);
    return createSavingsGoalForUser(userId, await validated(request, schemas.savingsGoal));
  }),
  route("POST", "savings-goals/:id/contribute", async (request, params) => {
    const userId = await requireBearerUser(request);
    const { amount: units } = await validated(request, schemas.contribute);
    return contributeToGoalForUser(userId, { goalId: params.id, amount: units });
  }),
  route("POST", "savings-goals/:id/release", async (request, params) => {
    const userId = await requireBearerUser(request);
    return releaseSavingsGoalForUser(userId, { goalId: params.id });
  }),

  // Insights
  route("GET", "spending-insights", async (request) =>
    getSpendingInsightsForUser(await requireBearerUser(request)),
  ),
  route("GET", "money-moments", async (request) =>
    getMoneyMomentsForUser(await requireBearerUser(request)),
  ),

  // Family device linking. Literal "redeem" is matched before ":id"
  // routes by table order for POST family-invites/redeem.
  route("POST", "family-invites", async (request) => {
    const userId = await requireBearerUser(request);
    return createFamilyInviteForUser(userId, await validated(request, schemas.familyInvite));
  }),
  route("GET", "family-invites", async (request) =>
    listFamilyInvitesForUser(await requireBearerUser(request)),
  ),
  route("POST", "family-invites/redeem", async (request) => {
    const userId = await requireBearerUser(request);
    return redeemFamilyInviteForUser(
      userId,
      await validated(request, schemas.redeem),
      request.headers,
    );
  }),
  route("POST", "family-invites/:id/cancel", async (request, params) => {
    const userId = await requireBearerUser(request);
    return cancelFamilyInviteForUser(userId, { inviteId: idParam(params.id, "invite id") });
  }),
  route("POST", "family-invites/:id/approve", async (request, params) => {
    const userId = await requireBearerUser(request);
    return approveDeviceLinkForUser(userId, { inviteId: idParam(params.id, "invite id") });
  }),
  route("POST", "family-invites/:id/deny", async (request, params) => {
    const userId = await requireBearerUser(request);
    return denyDeviceLinkForUser(userId, { inviteId: idParam(params.id, "invite id") });
  }),

  // Gift Mode wishes (commerce panel)
  route("GET", "gift-wishes", async (request) =>
    listGiftWishesForUser(await requireBearerUser(request)),
  ),
  route("POST", "gift-wishes", async (request) => {
    const userId = await requireBearerUser(request);
    return createGiftWishForUser(userId, await validated(request, schemas.giftWish));
  }),
  route("POST", "gift-wishes/:id/contribute", async (request, params) => {
    const userId = await requireBearerUser(request);
    const data = await validated(request, schemas.giftContribute);
    return contributeToWishForUser(userId, { wishId: params.id, ...data });
  }),
  route("POST", "gift-wishes/:id/gifted", async (request, params) => {
    const userId = await requireBearerUser(request);
    return markWishGiftedForUser(userId, { wishId: params.id });
  }),
  route("POST", "gift-wishes/:id/delete", async (request, params) => {
    const userId = await requireBearerUser(request);
    return deleteGiftWishForUser(userId, { wishId: params.id });
  }),
];

/* ------------------------------------------------------------------ */
/* Dispatcher                                                           */
/* ------------------------------------------------------------------ */

function matchPattern(pattern: string[], segments: string[]): Record<string, string> | null {
  if (pattern.length !== segments.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < pattern.length; i++) {
    if (pattern[i].startsWith(":")) {
      params[pattern[i].slice(1)] = segments[i];
    } else if (pattern[i] !== segments[i]) {
      return null;
    }
  }
  return params;
}

export async function handleNativeRequest(request: Request): Promise<Response> {
  if (request.method === "OPTIONS") {
    return (
      nativePreflightResponse(request) ??
      errorResponse(405, "METHOD_NOT_ALLOWED", "Method not allowed.")
    );
  }
  let response: Response;
  try {
    const url = new URL(request.url);
    const segments = url.pathname
      .replace(/^\/api\/native\/?/, "")
      .split("/")
      .filter(Boolean)
      .map((s) => decodeURIComponent(s));
    let pathMatched = false;
    let result: unknown;
    let handled = false;
    for (const r of routes) {
      const params = matchPattern(r.pattern, segments);
      if (!params) continue;
      pathMatched = true;
      if (r.method !== request.method) continue;
      result = await r.handler(request, params, url);
      handled = true;
      break;
    }
    if (!handled) {
      response = pathMatched
        ? errorResponse(405, "METHOD_NOT_ALLOWED", "Method not allowed.")
        : errorResponse(404, "NOT_FOUND", "Unknown native API route.");
    } else {
      response = jsonResponse(200, result ?? { ok: true });
    }
  } catch (err) {
    response = toErrorResponse(err);
  }
  return withNativeCors(request, response);
}
