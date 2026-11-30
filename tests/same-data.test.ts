// Run: npx tsx --require ./tests/rn-shim.cjs tests/same-data.test.ts  (mock data + mocked picks server, offline)
// Proves Outer Picks and the Galaxy Gridiron app share ONE leaderboard: a pick written by the web client's sync is read
// back by GG's own sync/restore code, and the reverse. Same endpoints, same derived collections, same record shape,
// same identity (Sleeper user_id + username).
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import * as web from '../src/picks/sync';
import * as webRestore from '../src/picks/restore';
import { deriveFamilyKey as webDerive } from '../src/picks/family';
import { SITE_ORIGIN as WEB_SITE } from '../src/config';
import * as gg from './gg/src/picks/sync';
import * as ggRestore from './gg/src/picks/restore';
import { deriveFamilyKey as ggDerive } from './gg/src/picks/family';
import { SITE_ORIGIN as GG_SITE } from './gg/src/config';
import { Game, PickMap } from '../src/picks/core';

let pass = 0, fail = 0;
const t = async (n: string, f: () => any) => { try { await f(); pass++; console.log('  ✓', n); } catch (e: any) { fail++; console.log('  ✗', n, '\n     ', e.message); } };
const byWeek: Record<number, Game[]> = JSON.parse(fs.readFileSync(__dirname + '/fixtures/games-2026-w1-7.json', 'utf8'));
const games: Record<string, Game> = {}; for (const w of Object.keys(byWeek)) for (const g of byWeek[+w]) games[g.id] = g;
const loadWeek = async (_s: number, w: number) => byWeek[w] || [];

// Mock here.now Site Data: insert-only collections, server-stamped id + createdAt, paged GET, 404 for unknown collections.
const PASS = 'mock-family-password';
const store = new Map<string, any[]>();
const log: { method: string; url: string; body?: any; headers?: any }[] = [];
let clock = 0;
const server = (async (url: string, init: any = {}) => {
  const method = (init.method || 'GET').toUpperCase();
  const m = /^(https:\/\/[^/]+)\/\.herenow\/data\/([A-Za-z0-9_]+)(\?.*)?$/.exec(url);
  if (!m) return new Response('{}', { status: 404 });
  const [, origin, coll] = m;
  const key = origin + '|' + coll;
  if (method === 'POST') {
    const body = JSON.parse(init.body);
    log.push({ method, url, body, headers: init.headers });
    if (!store.has(key)) return new Response('{}', { status: 404 });
    store.get(key)!.push({ id: 'rec' + store.get(key)!.length, createdAt: new Date(clock).toISOString(), data: body });
    return new Response('{"ok":true}', { status: 201 });
  }
  log.push({ method, url });
  if (!store.has(key)) return new Response('{}', { status: 404 });
  return new Response(JSON.stringify({ records: store.get(key) }));
}) as any as typeof fetch;

const mem = () => { const m = new Map<string, string>(); return { get: async (k: string) => (m.has(k) ? m.get(k)! : null), set: async (k: string, v: string) => { m.set(k, v); } }; };
const webKv = mem(), ggKv = mem();
web.setKv(webKv.get, webKv.set); gg.setKv(ggKv.get, ggKv.set);

// Mock people only (public repo): Kida uses the website, Micah uses the GG app.
const KIDA = { uid: '1000000000000000021', un: 'kida' };
const MICAH = { uid: '1000000000000000022', un: 'micah' };
const w7 = byWeek[7];
const g1 = w7[0], g2 = w7[1];
const before = (g: Game) => g.kickoff - 3600e3;

(async () => {
  console.log('Same data as Galaxy Gridiron');
  await t('src/picks/* is byte-identical to GG app/src/picks/* (ai-dev 3182d1e)', () => {
    for (const f of ['sync', 'family', 'sha256', 'core', 'restore', 'store', 'teams'])
      assert.equal(fs.readFileSync(path.join(__dirname, '../src/picks', f + '.ts'), 'utf8'), fs.readFileSync(path.join(__dirname, 'gg/src/picks', f + '.ts'), 'utf8'), f + '.ts differs');
  });
  await t('same picks server origin and same derived collections from the same password', () => {
    assert.equal(WEB_SITE, GG_SITE);
    assert.deepEqual(webDerive(PASS), ggDerive(PASS));
  });
  const k = webDerive(PASS);
  store.set(GG_SITE + '|' + k.live, []); // the GG leaderboard's live collection exists; archive is optional (404)
  web.setFamilyKey(k); gg.setFamilyKey(ggDerive(PASS));

  await t('web pick → GG app reads it (fetchSnaps + resolve + restore)', async () => {
    const picks: PickMap = { [g1.id]: { team: g1.home.abbr, week: 7, at: 1, src: 'live' } };
    await web.enqueue(web.snapshotFor(KIDA, 2026, 7, picks));
    clock = before(g1);
    const r = await web.flush(server);
    assert.equal(r.sent, 1); assert.equal(r.left, 0);
    const post = log.filter(x => x.method === 'POST').pop()!;
    assert.equal(post.url, `${GG_SITE}/.herenow/data/${k.live}`);
    assert.equal(post.body.app, 'gg'); assert.equal(post.body.uid, KIDA.uid); assert.equal(post.body.un, KIDA.un);
    const { snaps } = await gg.fetchSnaps(2026, true, server);
    const kida = gg.resolve(snaps, games).find(p => p.uid === KIDA.uid)!;
    assert.equal(kida.picks[g1.id].team, g1.home.abbr);
    let local: PickMap = {};
    const rr = await ggRestore.restoreFromServer({ season: 2026, curWeek: 7, who: { uid: KIDA.uid, username: KIDA.un }, load: async () => local, save: async p => { local = p; }, loadWeek });
    assert.equal(rr.status, 'restored'); assert.equal(local[g1.id].team, g1.home.abbr);
  });

  await t('GG app pick → web reads it (fetchSnaps + resolve + restore)', async () => {
    const picks: PickMap = { [g2.id]: { team: g2.away.abbr, week: 7, at: 1, src: 'live' } };
    await gg.enqueue(gg.snapshotFor(MICAH, 2026, 7, picks));
    clock = before(g2);
    const r = await gg.flush(server);
    assert.equal(r.sent, 1);
    const { snaps } = await web.fetchSnaps(2026, true, server);
    const people = web.resolve(snaps, games);
    assert.equal(people.find(p => p.uid === MICAH.uid)!.picks[g2.id].team, g2.away.abbr);
    assert.equal(people.find(p => p.uid === KIDA.uid)!.picks[g1.id].team, g1.home.abbr, 'one leaderboard holds both');
    let local: PickMap = {};
    const rr = await webRestore.restoreFromServer({ season: 2026, curWeek: 7, who: { uid: MICAH.uid, username: MICAH.un }, load: async () => local, save: async p => { local = p; }, loadWeek });
    assert.equal(rr.status, 'restored'); assert.equal(local[g2.id].team, g2.away.abbr);
  });

  await t('both clients send identical request shapes (URL, headers, body keys)', () => {
    const posts = log.filter(x => x.method === 'POST');
    assert.equal(posts.length, 2);
    assert.equal(posts[0].url, posts[1].url);
    assert.deepEqual(Object.keys(posts[0].body).sort(), Object.keys(posts[1].body).sort());
    assert.deepEqual(Object.keys(posts[0].headers).sort(), Object.keys(posts[1].headers).sort());
    assert.equal(posts[0].headers.Origin, posts[1].headers.Origin);
  });

  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
})();
