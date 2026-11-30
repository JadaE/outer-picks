// The ONE place Outer Picks reads deployment values. tools/gen-config.sh writes the gitignored
// src/appconfig.generated.json from config.local.json (falling back to config.example.json placeholders).
// Bundled keys: siteSlug + leagues ONLY. NEVER import config.local.json here.
//
// SAME DATA AS GALAXY GRIDIRON: siteSlug must be Galaxy Gridiron's own here.now site slug, so SITE_ORIGIN below is
// byte-for-byte the origin GG's app uses. picks/sync.ts is GG's sync module unchanged, so the leaderboard, the
// collection names (derived from the same family password), record shapes and identity (Sleeper user_id + username)
// are all identical. There is no separate Outer Picks store.
import generated from './appconfig.generated.json';
export type League = { id: string; label: string };
export type AppConfig = { siteSlug: string; leagues: League[] };
const cfg = generated as AppConfig;
const okId = (s: any) => typeof s === 'string' && /^\d{1,24}$/.test(s);
export const CONFIG: AppConfig = {
  siteSlug: String(cfg.siteSlug || ''),
  leagues: (Array.isArray(cfg.leagues) ? cfg.leagues : []).filter(l => l && okId(l.id)).slice(0, 4).map(l => ({ id: l.id, label: String(l.label || 'League').slice(0, 40) })),
};
export const SITE_SLUG = CONFIG.siteSlug;
export const SITE_ORIGIN = `https://${CONFIG.siteSlug}.here.now`;
export const LEAGUES = CONFIG.leagues;
