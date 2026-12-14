import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import type { AccountRole } from "@/lib/auth/verify.server";
import {
  chooseRoleForUser,
  getMyRoleForUser,
} from "@/lib/services/roles.service.server";

/**
 * Four-sided accounts — role read/write, server-enforced.
 *
 * The role picker (post-signup) calls `chooseRole` exactly once. The client
 * can only ever choose "parent" or "teacher" here:
 * - "parent" completes immediately.
 * - "teacher" sets teacher_status='pending' and routes into the verification
 *   flow (Phase 4 gates teacher capabilities until approved).
 * - "admin" is NOT offered — invite-only, Phase 4.
 * - "child" is NOT offered — children never hold accounts (COPPA).
 *
 * `role_set_at` is the one-time flag: once set, this fn refuses to run again.
 * Later role changes go through support/admin, never self-serve.
 */

export type MyRole = {
  role: AccountRole;
  teacherStatus: string;
  roleChosen: boolean;
};

export const getMyRole = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => getMyRoleForUser(context.userId));

export const chooseRole = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { role: "parent" | "teacher" }) => input)
  .handler(async ({ context, data }) => chooseRoleForUser(context.userId, data));
