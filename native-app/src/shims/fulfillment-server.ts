/** Shim for `@/lib/fulfillment-server` — orders + shipping address. */
import { api, dataOf, type FnArgs } from "../lib/api";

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

export const getShippingAddress = () =>
  api<{ address: ShippingAddress | null }>("GET", "shipping-address");
export const saveShippingAddress = (
  args: FnArgs<{
    recipientName: string;
    street: string;
    city: string;
    state: string;
    zip: string;
    phone?: string;
  }>,
) => api<{ address: ShippingAddress }>("PUT", "shipping-address", dataOf(args));
export const fulfillUnitPurchase = (
  args: FnArgs<{ productId: string; quantity?: number }>,
) => api<{ orderId: number }>("POST", "orders/unit-purchase", dataOf(args));
export const listMyOrders = () => api<{ orders: FulfillmentOrder[] }>("GET", "orders");
