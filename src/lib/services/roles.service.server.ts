/**
 * Role read/write services (server-only) — shared by the web server
 * functions (`@/lib/roles-server`) and the native API. Bodies extracted
 * verbatim from the handlers (see the `context` shim). Callers MUST pass
 * a server-verified userId.
 */
import { getSql } from "@/lib/db";
import { DEV_USER_ID, type AccountRole } from "@/lib/auth/verify.server";
import type { MyRole } from "@/lib/roles-server";

export async function getMyRoleForUser(userId: string): Promise<MyRole> {
  const context = { userId };
  // Dev fallback (auth off): the dev user is a parent, picker skipped.
  if (context.userId === DEV_USER_ID) {
    return { role: "parent", teacherStatus: "unverified", roleChosen: true };
  }
  const sql = await getSql();
  try {
    const rows = await sql<{
      role: string | null;
      teacher_status: string | null;
      role_set_at: string | null;
    }>`select role, teacher_status, role_set_at from "user" where id = ${context.userId}`;
    const row = rows[0];
    const role = (
      row?.role === "teacher" || row?.role === "admin" ? row.role : "parent"
    ) as AccountRole;
    return {
      role,
      teacherStatus: row?.teacher_status ?? "unverified",
      roleChosen: row?.role_set_at != null,
    };
  } catch {
    // Pre-0005 database: legacy account, picker still needed.
    return { role: "parent", teacherStatus: "unverified", roleChosen: false };
  }
}

export async function chooseRoleForUser(userId: string, data: { role: "parent" | "teacher" }) {
  const context = { userId };
  const choice = data.role;
  if (choice !== "parent" && choice !== "teacher") {
    throw new Error("Invalid role choice");
  }
  // Dev fallback: nothing to persist; the dev user is always a parent.
  if (context.userId === DEV_USER_ID) return { role: "parent" as const };
  const sql = await getSql();
  // One-time, fail-closed: only rows that never chose can choose.
  const result = await sql<{ id: string }>`
    update "user"
    set role = ${choice},
        teacher_status = ${choice === "teacher" ? "pending" : "unverified"},
        role_set_at = now()
    where id = ${context.userId} and role_set_at is null
    returning id
  `;
  if (result.length === 0) {
    throw new Error("Role already chosen");
  }
  return { role: choice };
}
