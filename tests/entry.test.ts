// Run: npx tsx --require ./tests/rn-shim.cjs tests/entry.test.ts  (mock data + mocked picks server, offline)
// Reproduces the v0.1.0 picks carry-over bug and proves the fix: Micah's picks were made in the GG app and are on the
// shared server, but a browser that has never been given the leaderboard password has no derived key, so restore says
// 'locked' and the web shows 0 picks. Entering the password on the "Who are you?" screen derives + saves the key and the
// restore then brings over every pick the server has, before the Picks screen shows.
// Also covers the username suggestions (privacy: no full roster) and v0.1.2: a pre-derived key from build-time
// config skips the password prompt and auto-restores; with no (or invalid) key the prompt is still shown.
import assert from 'node:assert/strict';
import fs from 'fs';
import * as gg from './gg/src/picks/sync';
import { deriveFamilyKey } from '../src/picks/family';
import { setKv, setFamilyKey, hasFamilyKey } from '../src/picks/sync';
import { SITE_ORIGIN } from '../src/config';
import { suggest, loadSavedKey, unlockWith, restoreForEntry, SUGGEST_CAP, ensureFamilyKey, needsPasswordPrompt } from '../src/entry';
import { parseLeaderboardKey } from '../src/config';
import { Game, PickMap } from '../src/picks/core';

let pass = 0, fail = 0;
const t = async (n: string, f: () => any) => { try { await f(); pass++; console.log('  ✓', n); } catch (e: any) { fail++; console.log('  ✗', n, '\n     ', e.message); } };
const byWeek: Record<number, Game[]> = JSON.parse(fs.readFileSync(__dirname + '/fixtures/games-2026-w1-7.json', 'utf8'));
const loadWeek = async (_s: number, w: number) => byWeek[w] || [];

const PASS = 'mock-family-password';
const store = new Map<string, any[]>();
const writes: string[] = [];
let clock = 0;
const server = (async (url: string, init: any = {}) => {
  const method = (init.method || 'GET').toUpperCase();
  const m = /^(https:\/\/[^/]+)\/\.herenow\/data\/([A-Za-z0-9_]+)(\?.*)?$/.exec(url);
  if (!m) return new Response('{}', { status: 404 });
  const key = m[1] + '|' + m[2];
  if (method === 'POST') {
    writes.push(url);
    if (!store.has(key)) return new Response('{}', { status: 404 });
    store.get(key)!.push({ id: 'rec' + store.get(key)!.length, createdAt: new Date(clock).toISOString(), data: JSON.parse(init.body) });
    return new Response('{"ok":true}', { status: 201 });
  }
  if (!store.has(key)) return new Response('{}', { status: 404 });
  return new Response(JSON.stringify({ records: store.get(key) }));
}) as any as typeof fetch;

const mem = () => { const m = new Map<string, string>(); return { m, get: async (k: string) => (m.has(k) ? m.get(k)! : null), set: async (k: string, v: string) => { m.set(k, v); } }; };
const ggKv = mem(), webKv = mem();
gg.setKv(ggKv.get, ggKv.set); setKv(webKv.get, webKv.set);
const MICAH = { user_id: '1000000000000000022', username: 'micah', display_name: 'Micah' };

(async () => {
  console.log('Entry: picks carry-over + username suggestions');
  const k = deriveFamilyKey(PASS);
  store.set(SITE_ORIGIN + '|' + k.live, []);
  // Micah picks all of week 7 in the GG app; GG shares it to the leaderboard before kickoff.
  gg.setFamilyKey(k);
  const w7 = byWeek[7];
  const appPicks: PickMap = {}; for (const g of w7) appPicks[g.id] = { team: g.home.abbr, week: 7, at: 1, src: 'live' };
  await gg.enqueue(gg.snapshotFor({ uid: MICAH.user_id, un: MICAH.username }, 2026, 7, appPicks));
  clock = Math.min(...w7.map(g => g.kickoff)) - 3600e3;
  await gg.flush(server);
  assert.equal(store.get(SITE_ORIGIN + '|' + k.live)!.length, 1);
  const nWrites = writes.length;

  let browser: PickMap = {};
  const secrets = new Map<string, string>();
  const deps = { getKey: async () => secrets.get('lb_family') ?? null, load: async () => browser, save: async (p: PickMap) => { browser = p; }, loadWeek, fetcher: server };

  await t('BUG REPRO: a fresh browser has no leaderboard key, so restore is "locked" and the web shows 0 of his app picks', async () => {
    setFamilyKey(null);
    assert.equal(await loadSavedKey(deps.getKey), false);
    const r = await restoreForEntry(MICAH, 2026, 7, deps);
    assert.equal(r.status, 'locked');
    assert.equal(Object.values(browser).filter(p => p.week === 7).length, 0);
  });
  await t('a wrong password is refused and nothing is saved', async () => {
    assert.equal(await unlockWith('not-it', async v => { secrets.set('lb_family', v); }, server), 'wrong');
    assert.equal(secrets.has('lb_family'), false); assert.equal(hasFamilyKey(), false);
  });
  await t('FIX: entering the password on "Who are you?" saves only the derived key, then every server pick shows on the web', async () => {
    assert.equal(await unlockWith(PASS, async v => { secrets.set('lb_family', v); }, server), 'ok');
    assert.ok(!secrets.get('lb_family')!.includes(PASS), 'password must not be stored');
    assert.deepEqual(JSON.parse(secrets.get('lb_family')!), k);
    const r = await restoreForEntry(MICAH, 2026, 7, deps);
    assert.equal(r.status, 'restored');
    const shown = Object.entries(browser).filter(([, p]) => p.week === 7);
    assert.equal(shown.length, w7.length);
    for (const [g, p] of shown) assert.equal(p.team, appPicks[g].team);
  });
  await t('next visit: the saved key is picked up on its own (no password again)', async () => {
    setFamilyKey(null); browser = {};
    assert.equal(await loadSavedKey(deps.getKey), true);
    assert.equal((await restoreForEntry(MICAH, 2026, 7, deps)).status, 'restored');
    assert.equal(Object.values(browser).filter(p => p.week === 7).length, w7.length);
  });
  await t('entry + restore is read-only (no writes to the picks server)', () => assert.equal(writes.length, nWrites));

  const roster = ['kida', 'Kidaroo', 'micah', 'Mickey', 'Kidd', 'skidmark', 'kidz'];
  await t('no suggestions under 2 typed characters', () => { assert.deepEqual(suggest(roster, ''), []); assert.deepEqual(suggest(roster, 'k'), []); assert.deepEqual(suggest(roster, ' m '), []); });
  await t(`at most ${SUGGEST_CAP} suggestions, prefix matches first, case-insensitive`, () => {
    const s = suggest(roster, 'KI');
    assert.equal(s.length, 3); assert.deepEqual(s, ['kida', 'Kidaroo', 'Kidd']);
    assert.deepEqual(suggest(roster, 'idm'), ['skidmark']);
  });
  await t('suggestions are plain usernames only (strings, no avatars or team names)', () => { for (const x of suggest(roster, 'mi')) assert.equal(typeof x, 'string'); });

  await t('configured key: no password prompt, key is stored, restore brings server picks over by itself', async () => {
    setFamilyKey(null); browser = {}; secrets.clear();
    assert.equal(await ensureFamilyKey(deps.getKey, { setKey: async v => { secrets.set('lb_family', v); }, configured: k }), true);
    assert.equal(needsPasswordPrompt(true), false);
    assert.ok(!secrets.get('lb_family')!.includes(PASS), 'password must not be stored');
    assert.deepEqual(JSON.parse(secrets.get('lb_family')!), k);
    const r = await restoreForEntry(MICAH, 2026, 7, deps);
    assert.equal(r.status, 'restored');
    assert.equal(Object.values(browser).filter(p => p.week === 7).length, w7.length);
  });
  await t('no configured key: password prompt is still shown and restore stays locked', async () => {
    setFamilyKey(null); browser = {}; secrets.clear();
    assert.equal(await ensureFamilyKey(deps.getKey, { setKey: async v => { secrets.set('lb_family', v); }, configured: null }), false);
    assert.equal(needsPasswordPrompt(false), true);
    assert.equal(secrets.has('lb_family'), false);
    assert.equal((await restoreForEntry(MICAH, 2026, 7, deps)).status, 'locked');
    assert.equal(Object.values(browser).filter(p => p.week === 7).length, 0);
  });
  await t('placeholder or invalid configured key is ignored (prompt still shown)', async () => {
    setFamilyKey(null); secrets.clear();
    const placeholder = { live: 'YOUR_DERIVED_LIVE_KEY', archive: 'YOUR_DERIVED_ARCHIVE_KEY' };
    assert.equal(parseLeaderboardKey(placeholder), null);
    assert.equal(parseLeaderboardKey(undefined), null);
    assert.equal(parseLeaderboardKey({ live: k.live, archive: 'nope' }), null);
    assert.deepEqual(parseLeaderboardKey(k), k);
    assert.equal(await ensureFamilyKey(deps.getKey, { configured: placeholder as any }), false);
    assert.equal(needsPasswordPrompt(false), true);
  });

  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
})();
