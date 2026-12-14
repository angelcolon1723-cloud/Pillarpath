/**
 * Shim for `@/lib/corporate-server` — Society Network corporate admin
 * has no Lane 1 endpoint; honest deferred errors only.
 */
import { deferred, type FnArgs } from "../lib/api";
/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyArgs = FnArgs<any>;
export interface CorporateRoleRef {
  slug: string;
  title: string;
  department: string;
  departmentName: string;
  level: number;
}
export interface CorporateStatus {
  signedIn: boolean;
  /** True when the caller holds any corporate position (or is the admin/CEO). */
  isCorporate: boolean;
  isCeo: boolean;
  displayTitle: string | null;
  roles: CorporateRoleRef[];
  /** Canonical "resource:action" grants, or ["*"]. */
  permissions: string[];
  /** True when the reference structure has not been seeded yet. */
  needsSeed: boolean;
}
export interface OrgDepartment {
  slug: string;
  name: string;
  tagline: string;
  icon: string;
  room: string;
  mandate: string;
  roles: {
    slug: string;
    title: string;
    level: number;
    summary: string;
    responsibilities: string[];
    memberCount: number;
    members: { name: string; email: string }[];
  }[];
}
export interface TeamMember {
  id: number;
  name: string;
  email: string;
  roleSlug: string;
  roleTitle: string;
  department: string;
  departmentName: string;
  level: number;
  status: string;
  grantedAt: string;
}
export interface MatrixRole {
  slug: string;
  title: string;
  departmentName: string;
  level: number;
  grants: string[];
}
export interface TowerChannel {
  id: string;
  name: string;
  description: string;
  isAnnouncement: boolean;
  isDm: boolean;
  peerName: string | null;
  canPost: boolean;
  lastAt: string | null;
}
export interface TowerMessage {
  id: string;
  senderName: string;
  senderTitle: string | null;
  isMe: boolean;
  body: string;
  at: string;
}
export interface AdminFulfillmentOrder {
  orderId: number;
  customerEmail: string;
  totalCents: number;
  status: string;
  createdAt: string;
  items: { productName: string; quantity: number }[];
  shipTo: string;
  cjStatus: string | null;
  cjOrderId: string | null;
  trackingNumber: string | null;
  cjError: string | null;
}

export const getCorporateStatus = async (_args?: AnyArgs): Promise<CorporateStatus> => deferred("Society Network admin");
export const seedCorporateStructure = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const listOrgStructure = async (_args?: AnyArgs): Promise<{ departments: OrgDepartment[] }> => deferred("Society Network admin");
export const listTeam = async (_args?: AnyArgs): Promise<{ members: TeamMember[] }> => deferred("Society Network admin");
export const assignCorporateRole = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const revokeCorporateRole = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const getPermissionMatrix = async (_args?: AnyArgs): Promise<{ roles: MatrixRole[] }> => deferred("Society Network admin");
export const testCjConnection = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const listTowerChannels = async (_args?: AnyArgs): Promise<{ channels: TowerChannel[] }> => deferred("Society Network admin");
export const listTowerMessages = async (_args?: AnyArgs): Promise<{ messages: TowerMessage[] }> => deferred("Society Network admin");
export const sendTowerMessage = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const openTowerDirectMessage = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const listFulfillmentOrders = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const payCjOrder = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const retryCjFulfillment = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const refreshCjTracking = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const assignSelfToRole = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
export const cjDeepDiagnostic = async (_args?: AnyArgs): Promise<any> => deferred("Society Network admin");
