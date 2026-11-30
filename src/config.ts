// The ONE place Outer Picks reads deployment values. tools/gen-config.sh writes the gitignored
// src/appconfig.generated.json from config.local.json (falling back to config.example.json placeholders).
// Bundled keys: siteSlug + leagues, and optionally a pre-derived leaderboard key (never the raw password,
// never hereNowSecretLink). NEVER import config.local.json here.
//
// SAME DATA AS GALAXY GRIDIRON: siteSlug must be Galaxy Gridiron's own here.now site slug, so SITE_ORIGIN below is
// byte-for-byte the origin GG's app uses. picks/sync.ts is GG's sync module unchanged, so the leaderboard, the
// collection names (derived from the same family password), record shapes and identity (Sleeper user_id + username)
// are all identical. There is no separate Outer Picks store.
// The optional leaderboardKey is the same derived {live, archive} object the password prompt would have stored.
// Production builds inject it so the secret here.now link is the access control (no password prompt). A dev build
// without a valid key keeps the prompt as a fallback.
import generated from './appconfig.generated.json';
import { validKey, FamilyKey } from './picks/family';
export type League = { id: string; label: string };
export type AppConfig = { siteSlug: string; leagues: League[]; leaderboardKey?: FamilyKey | null };
const cfg = generated as AppConfig;
const okId = (s: any) => typeof s === 'string' && /^\d{1,24}$/.test(s);
/** Accept only a well-shaped pre-derived key; placeholders and junk become null (prompt fallback). */
export function parseLeaderboardKey(raw: unknown): FamilyKey | null {
  return validKey(raw) ? { live: raw.live, archive: raw.archive } : null;
}
export const CONFIG: AppConfig = {
  siteSlug: String(cfg.siteSlug || ''),
  leagues: (Array.isArray(cfg.leagues) ? cfg.leagues : []).filter(l => l && okId(l.id)).slice(0, 4).map(l => ({ id: l.id, label: String(l.label || 'League').slice(0, 40) })),
  leaderboardKey: parseLeaderboardKey((cfg as { leaderboardKey?: unknown }).leaderboardKey),
};
export const SITE_SLUG = CONFIG.siteSlug;
export const SITE_ORIGIN = `https://${CONFIG.siteSlug}.here.now`;
export const LEAGUES = CONFIG.leagues;
export const LEADERBOARD_KEY: FamilyKey | null = CONFIG.leaderboardKey ?? null;
