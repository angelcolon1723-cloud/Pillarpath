/**
 * Society status service (server-only) — shared by the web server function
 * (`@/lib/society-server`) and the native API (More-menu admin door).
 * Body extracted verbatim from the handler (see the `context` shim).
 * Callers MUST pass a server-verified userId.
 */
import { getSql } from "@/lib/db";
import type { SocietyStatus } from "@/lib/society-server";

export async function getSocietyStatusForUser(userId: string): Promise<SocietyStatus> {
  const context = { userId };
  const sql = await getSql();
  const rows = await sql<{ role: string | null }>`
    select role from "user" where id = ${context.userId}`;
  const role = rows[0]?.role;
  const adminRows = await sql<{ n: string }>`
    select count(*)::text as n from "user" where role = 'admin'`;
  return {
    signedIn: true,
    isAdmin: role === "admin",
    adminExists: Number(adminRows[0]?.n ?? "0") > 0,
  };
}
