/**
 * Visso local mode.
 *
 * `VISSO_LOCAL=1` turns this checkout into the local, single-tenant Visso
 * desktop: no OpenWork Cloud sign-in, no hosted-model promos, and no account
 * menu entries beyond Settings. The flag is evaluated at build time by Vite so
 * the default OpenWork behaviour stays untouched when it is absent.
 */

type ViteEnv = ImportMetaEnv & { readonly VISSO_LOCAL?: string };

export function isVissoLocalMode(): boolean {
  return (import.meta.env as ViteEnv).VISSO_LOCAL === "1";
}

/** Spanish copy in local mode, the caller's fallback everywhere else. */
export function vissoLocalText(spanish: string, fallback: string): string {
  return isVissoLocalMode() ? spanish : fallback;
}
