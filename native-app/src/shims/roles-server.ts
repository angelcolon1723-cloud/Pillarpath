/** Shim for `@/lib/roles-server` — GET/POST me/role. */
import { api, dataOf, type FnArgs } from "../lib/api";

export type MyRole = {
  role: "parent" | "teacher" | "admin";
  teacherStatus: string;
  roleChosen: boolean;
};

export const getMyRole = () => api<MyRole>("GET", "me/role");
export const chooseRole = (args: FnArgs<{ role: "parent" | "teacher" }>) =>
  api<{ role: "parent" | "teacher" }>("POST", "me/role", dataOf(args));
