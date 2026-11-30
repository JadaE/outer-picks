// Outer Picks entry flow (web only; src/picks/* stays byte-identical to Galaxy Gridiron).
//
// WHY THIS EXISTS (picks carry-over bug, v0.1.0): the shared leaderboard collections are derived on each device from the
// leaderboard password and kept in that device's storage (secure.ts -> localStorage on the web). A browser that has never
// unlocked has no key, so GG's restoreOnStart() returns 'locked' and the Picks screen only shows this browser's own
// (empty) picks: 0/16 picked, 0-0, even though the server has her app picks. The only hint was a 6 s toast and a
// password box on the Leaderboard view. Now the password is part of entering, and the restore finishes BEFORE the
// Picks screen mounts, so the first render already has her shared picks (no load/restore race).
//
// v0.1.2: production builds can inject the same pre-derived key (never the raw password) at build time. When that key
// is present, skip the password prompt, store/use the key the same way a typed password would have, and run restore
// automatically before Picks. When it is absent, the typed-password prompt remains as a fallback for dev builds.
import type { Me } from './ui';
import { deriveFamilyKey, validKey, FamilyKey } from './picks/family';
import { probeFamilyKey, setFamilyKey, hasFamilyKey } from './picks/sync';
import { restoreOnStart, RestoreResult } from './picks/restore';
import { PickMap, Game } from './picks/core';

/** Username suggestions: nothing under 2 typed characters, at most `cap` matches, usernames only (no avatars/teams). */
export const SUGGEST_MIN = 2, SUGGEST_CAP = 3;
export function suggest(names: string[], q: string, cap = SUGGEST_CAP): string[] {
  const s = q.trim().toLowerCase();
  if (s.length < SUGGEST_MIN) return [];
  const uniq = [...new Set(names.filter(n => typeof n === 'string' && n.trim()).map(n => n.trim()))];
  const starts = uniq.filter(n => n.toLowerCase().startsWith(s));
  const has = uniq.filter(n => !n.toLowerCase().startsWith(s) && n.toLowerCase().includes(s));
  return [...starts, ...has].slice(0, cap);
}

/** Load the saved key (if any). True when this browser can read the shared leaderboard. */
export async function loadSavedKey(getKey: () => Promise<string | null>): Promise<boolean> {
  if (hasFamilyKey()) return true;
  try { const k = JSON.parse((await getKey()) || 'null'); if (validKey(k)) setFamilyKey(k); } catch {}
  return hasFamilyKey();
}

/**
 * Make sure this session has the derived leaderboard key. Order:
 * 1) an in-memory or previously saved key (same as loadSavedKey);
 * 2) a valid pre-derived key from build-time config, stored exactly like a successful password unlock;
 * 3) otherwise false — the "Who are you?" screen should still show the password prompt.
 */
export async function ensureFamilyKey(
  getKey: () => Promise<string | null>,
  opts?: { setKey?: (v: string) => Promise<void>; configured?: FamilyKey | null },
): Promise<boolean> {
  if (await loadSavedKey(getKey)) return true;
  const k = opts?.configured;
  if (!validKey(k)) return false;
  const stored: FamilyKey = { live: k.live, archive: k.archive };
  if (opts?.setKey) await opts.setKey(JSON.stringify(stored));
  setFamilyKey(stored);
  return true;
}

/** The password field is shown only when this browser still has no derived key. */
export function needsPasswordPrompt(hasKey: boolean): boolean {
  return !hasKey;
}

/** Check a typed leaderboard password against the shared site (GET only) and keep ONLY the derived key. */
export async function unlockWith(pw: string, setKey: (v: string) => Promise<void>, fetcher: typeof fetch = fetch): Promise<'ok' | 'wrong' | 'offline'> {
  if (!pw.trim()) return 'wrong';
  const k: FamilyKey = deriveFamilyKey(pw);
  const r = await probeFamilyKey(k, fetcher);
  if (r === 'ok') { await setKey(JSON.stringify(k)); setFamilyKey(k); }
  return r;
}

/** Bring this Sleeper user's shared picks into this browser before the Picks screen shows. */
export function restoreForEntry(u: Me, season: number, curWeek: number, d: {
  getKey: () => Promise<string | null>; load: () => Promise<PickMap>; save: (p: PickMap) => Promise<void>;
  loadWeek?: (s: number, w: number) => Promise<Game[]>; fetcher?: typeof fetch;
}): Promise<RestoreResult> {
  return restoreOnStart({ uid: u.user_id, username: u.username, display: u.display_name }, d.getKey,
    { season, curWeek, load: d.load, save: d.save, loadWeek: d.loadWeek, fetcher: d.fetcher });
}
