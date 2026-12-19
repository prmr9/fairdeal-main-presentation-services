// Which environment this console is talking to, and where its email links return.
// Framework-free so it can be unit-tested like the other helpers.

type PublicConfig = { environment?: string; demoMode?: boolean };

/** "STAGING DEMO", or "LOCAL DEMO" when the API does not name a hosted environment. */
export const demoLabel = (cfg: PublicConfig): string =>
  `${(cfg.environment || "local").toUpperCase()} DEMO`;

/**
 * Where a password-reset link should bring the user back to: this site, unless
 * the API names another address because Supabase would refuse this one.
 */
export const authReturnUrl = (
  auth: { adminReturnUrl?: string },
  origin: string,
): string => auth.adminReturnUrl || origin + "/";
