import { createServerFn } from "@tanstack/react-start";
import { roleMiddleware } from "@/lib/auth/middleware";
import {
  fulfillUnitPurchaseForUser,
  getShippingAddressForUser,
  listMyOrdersForUser,
  saveShippingAddressForUser,
} from "@/lib/services/fulfillment.service.server";

/* ------------------------------------------------------------------ */
/* Physical fulfillment: Units approval -> doorstep delivery             */
/* ------------------------------------------------------------------ */
/*
 * Kids pay in Units (already real money — the parent loaded them).
 * Parent approval is the checkout moment. This module bridges that
 * approval to physical fulfillment via the product's own supplier
 * (CJ Dropshipping, or Printify for brand merch):
 *
 *   parent approves -> order created (paid in Units)
 *                   -> supplier fulfillment submitted
 *                   -> tracking surfaced to the parent
 *
 * Shipping addresses are captured once and reused.
 */

export interface ShippingAddress {
  id: string;
  recipientName: string;
  street: string;
  city: string;
  state: string;
  zip: string;
  country: string;
  phone: string;
}

export interface FulfillmentOrder {
  id: number;
  status: string;
  totalCents: number;
  createdAt: string;
  paymentProvider: string | null;
  items: { productName: string; quantity: number; unitPriceCents: number; imageUrl: string | null }[];
  fulfillmentStatus: string | null;
  trackingNumber: string | null;
}

/** Parent's default shipping address, if any. */
export const getShippingAddress = createServerFn({ method: "GET" })
  .middleware([roleMiddleware("parent")])
  .handler(async ({ context }) => getShippingAddressForUser(context.identity.userId));

/** Save (or replace) the parent's shipping address. */
export const saveShippingAddress = createServerFn({ method: "POST" })
  .middleware([roleMiddleware("parent")])
  .validator((input: {
    recipientName: string; street: string; city: string;
    state: string; zip: string; phone?: string;
  }) => input)
  .handler(async ({ context, data }) => saveShippingAddressForUser(context.identity.userId, data));

/**
 * Fulfill a kid's approved marketplace purchase.
 *
 * Called by the parent right after approving (Units are deducted
 * client-side as today). Creates the order as paid-in-Units and kicks
 * off CJ fulfillment in the background.
 */
export const fulfillUnitPurchase = createServerFn({ method: "POST" })
  .middleware([roleMiddleware("parent")])
  .validator((input: { productId: string; quantity?: number }) => input)
  .handler(async ({ context, data }) => fulfillUnitPurchaseForUser(context.identity.userId, data));

/** Parent's order history with fulfillment status. */
export const listMyOrders = createServerFn({ method: "GET" })
  .middleware([roleMiddleware("parent")])
  .handler(async ({ context }) => listMyOrdersForUser(context.identity.userId));

/* ------------------------------------------------------------------ */
