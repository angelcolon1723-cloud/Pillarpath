/**
 * Shim for `@/lib/society-server`. Society Network admin tooling has
 * no Lane 1 endpoint; it opens on the web via Capacitor Browser (see
 * the More-menu link handling in main.tsx). getSocietyStatus uses
 * Lane 1's GET society-status so the admin doorway shows for King
 * and nobody else.
 */
import { api, deferred, type FnArgs } from "../lib/api";
/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyArgs = FnArgs<any>;
export interface BlueprintChoice {
  id: number;
  title: string;
  brand: string | null;
  description: string | null;
}
export interface LowStockProduct {
  storeProductId: string;
  name: string;
  stockQuantity: number;
  supplierName: string;
  imageUrl: string | null;
}
export interface TeacherVerificationRequest {
  teacherId: string;
  email: string | null;
  name: string | null;
  school: string;
  district: string;
  workEmail: string;
  notes: string;
  status: string;
  createdAt: string;
  reviewedAt: string | null;
}
export interface CjSearchHit {
  pid: string;
  name: string;
  image: string;
  price: number;
  nowPrice: number | null;
  category: string | null;
  usStock: number;
  deliveryCycle: string | null;
}
export interface EproloSearchHit {
  id: string;
  name: string;
  image: string | null;
  price: number;
  category: string | null;
  usStock: number;
  deliveryEstimate: string | null;
}
export interface SocietyStatus { signedIn: boolean; isAdmin: boolean; adminExists: boolean; }
export async function getSocietyStatus(): Promise<SocietyStatus> {
  const r = await api<{ signedIn: boolean; isAdmin: boolean }>("GET", "society-status");
  return { signedIn: r.signedIn, isAdmin: r.isAdmin, adminExists: true };
}

export const claimSocietyAdmin = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const getStock = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const approveStockItem = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const rejectStockItem = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const publishStockItem = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const publishAllApproved = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const searchPrintifyBlueprints = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const importPrintifySelection = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const syncPrintifyCosts = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const unpublishStockItem = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const dedupeStock = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const syncCjStockNow = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const getLowStockProducts = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const createRankShirts = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const createPrintifyDrafts = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const listTeacherVerifications = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const reviewTeacherVerification = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const searchCjProducts = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const importCjSelection = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const searchEproloProducts = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const importEproloSelection = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
