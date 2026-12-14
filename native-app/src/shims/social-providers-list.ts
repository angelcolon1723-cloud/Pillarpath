/** Shim for `@/lib/auth/social-providers-list` — GET social-providers. */
import { api } from "../lib/api";

export type SocialProviderInfo = {
  id: string;
  label: string;
  kind: "social" | "oauth2";
};

export async function getEnabledSocialProviders(): Promise<SocialProviderInfo[]> {
  const r = await api<SocialProviderInfo[] | { providers: SocialProviderInfo[] }>(
    "GET",
    "social-providers",
  );
  return Array.isArray(r) ? r : (r?.providers ?? []);
}
