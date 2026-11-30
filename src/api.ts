// Read-only access to public Sleeper endpoints (trimmed from Galaxy Gridiron's api.ts). Only GET requests, no keys.
import AsyncStorage from '@react-native-async-storage/async-storage';

const SLEEPER = 'https://api.sleeper.app/v1';
const mem: Record<string, { t: number; v: any }> = {};

export const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;

async function readCache(key: string) {
  if (mem[key]) return mem[key];
  try {
    const s = await AsyncStorage.getItem('gg:' + key);
    if (s) { const o = JSON.parse(s); mem[key] = o; return o; }
  } catch {}
  return null;
}
async function writeCache(key: string, v: any, persist = true) {
  const o = { t: Date.now(), v };
  mem[key] = o;
  if (persist) { try { await AsyncStorage.setItem('gg:' + key, JSON.stringify(o)); } catch {} }
}

export let lastFetchAt = 0;
/** GET json with cache. ttl in ms; force bypasses ttl. Falls back to stale cache when offline. */
export async function getJSON<T = any>(url: string, ttl: number, opts: { force?: boolean; key?: string; transform?: (x: any) => any; persist?: boolean } = {}): Promise<T> {
  const key = opts.key || url;
  const c = await readCache(key);
  if (c && !opts.force && Date.now() - c.t < ttl) return c.v;
  try {
    const r = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    let v = await r.json();
    if (opts.transform) v = opts.transform(v);
    await writeCache(key, v, opts.persist !== false);
    lastFetchAt = Date.now();
    return v;
  } catch (e) {
    if (c) return c.v;
    throw e;
  }
}

export const sleeper = {
  state: (f?: boolean) => getJSON(`${SLEEPER}/state/nfl`, 10 * MIN, { force: f }),
  user: (u: string) => getJSON(`${SLEEPER}/user/${encodeURIComponent(u.trim())}`, DAY),
  league: (id: string, f?: boolean) => getJSON(`${SLEEPER}/league/${encodeURIComponent(id)}`, HOUR, { force: f }),
  users: (id: string, f?: boolean) => getJSON<any[]>(`${SLEEPER}/league/${encodeURIComponent(id)}/users`, HOUR, { force: f }),
};

export const avatarUrl = (a?: string) => (a ? `https://sleepercdn.com/avatars/thumbs/${a}` : undefined);
export async function saveSetting(k: string, v: string) { try { await AsyncStorage.setItem('ggs:' + k, v); } catch {} }
export async function loadSetting(k: string) { try { return await AsyncStorage.getItem('ggs:' + k); } catch { return null; } }
