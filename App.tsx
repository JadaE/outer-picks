// Outer Picks: Galaxy Gridiron's Picks tab as a standalone web app (fork of Galaxy Gridiron).
// Same data as GG: same picks server (GG's here.now Site Data), same leaderboard, same identity (Sleeper user_id +
// username). Sleeper is read-only here: public GETs for league members, team names and the username lookup.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, TextInput, ActivityIndicator, Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Picks from './src/screens/Picks';
import { AppCtx, Ctx, Me, Tap, T } from './src/ui';
import { C } from './src/theme';
import { sleeper, saveSetting, loadSetting } from './src/api';
import { LEAGUES, LEADERBOARD_KEY } from './src/config';
import { getSecret, setSecret } from './src/secure';
import { nflNow, loadWeek } from './src/picks/espn';
import { loadPicks, savePicks } from './src/picks/store';
import { restoreMessage } from './src/picks/restore';
import { suggest, unlockWith, restoreForEntry, ensureFamilyKey } from './src/entry';
import { startPickSync } from './src/picks/retry';

const toMe = (u: any): Me | null => (u?.user_id && /^\d{1,24}$/.test(String(u.user_id)) ? { user_id: String(u.user_id), username: String(u.username || u.display_name || ''), display_name: u.display_name || undefined, avatar: u.avatar || undefined } : null);

// Android Chrome: keep the page dark and full-height behind the app even if the template styles are missing (scroll fix).
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  for (const el of [document.documentElement, document.body]) { el.style.backgroundColor = C.bg; el.style.height = '100%'; el.style.margin = '0'; }
}

export default function App() {
  const [phase, setPhase] = useState<'loading' | 'pick' | 'ready'>('loading');
  const [me, setMe] = useState<Me | null>(null);
  const [leagueId, setLeagueId] = useState(LEAGUES[0]?.id || '');
  const [names, setNames] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');

  const enter = useCallback(async (u: Me, lid: string) => {
    // Bring this user's shared picks in BEFORE the Picks screen mounts (picks carry-over fix, see src/entry.ts).
    setPhase('loading');
    await saveSetting('username', u.username); await saveSetting('league', lid);
    let m = '';
    try {
      const n = await nflNow();
      const hadLocal = Object.keys(await loadPicks(u.user_id, n.season)).length > 0;
      const r = await restoreForEntry(u, n.season, n.week, { getKey: () => getSecret('lb_family'), load: () => loadPicks(u.user_id, n.season), save: p => savePicks(u.user_id, n.season, p), loadWeek: (s, w) => loadWeek(s, w) });
      m = r.status === 'locked' ? 'No leaderboard password on this browser yet, so your Galaxy Gridiron picks are not here. Tap the league name at the top and enter it.' : restoreMessage(r, hadLocal);
    } catch {}
    setMe(u); setLeagueId(lid); setPhase('ready');
    if (m) { setNote(m); setTimeout(() => setNote(x => (x === m ? '' : x)), 9000); }
  }, []);

  useEffect(() => { (async () => {
    // league names come from Sleeper (read-only); config labels are the fallback
    LEAGUES.forEach(l => sleeper.league(l.id).then((x: any) => x?.name && setNames(o => ({ ...o, [l.id]: String(x.name) }))).catch(() => {}));
    const saved = await loadSetting('username'); const lid = (await loadSetting('league')) || '';
    const okLid = LEAGUES.some(l => l.id === lid) ? lid : LEAGUES[0]?.id || '';
    await ensureFamilyKey(() => getSecret('lb_family'), { setKey: v => setSecret('lb_family', v), configured: LEADERBOARD_KEY });
    if (saved) { try { const u = toMe(await sleeper.user(saved)); if (u) return enter(u, okLid); } catch {} }
    setLeagueId(okLid); setPhase('pick');
  })(); }, []);

  useEffect(() => {
    if (phase !== 'ready') return;
    const { stop } = startPickSync({ getKey: () => getSecret('lb_family') });
    return stop;
  }, [phase]);

  const leagueName = names[leagueId] || LEAGUES.find(l => l.id === leagueId)?.label || 'Outer Picks';
  const ctx: Ctx | null = useMemo(() => (me ? { me, leagueName, openLeagues: () => setPhase('pick'), go: () => {} } : null), [me, leagueName]);

  return (
    <SafeAreaProvider style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar style="light" />
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        {phase === 'loading' ? <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={C.mint} /></View>
          : phase === 'pick' || !ctx ? <PickPlayer leagueId={leagueId} names={names} current={me} onLeague={setLeagueId} onPick={u => enter(u, leagueId)} onBack={me ? () => setPhase('ready') : undefined} />
          : <AppCtx.Provider value={ctx}><Picks key={ctx.me.user_id} /></AppCtx.Provider>}
        {note ? <View style={{ position: 'absolute', bottom: 18, left: 16, right: 16, backgroundColor: C.card, borderColor: C.mint, borderWidth: 1, borderRadius: 12, padding: 10 }}><Text style={T.body}>{note}</Text></View> : null}
      </View>
    </SafeAreaProvider>
  );
}

/** League picker (from config) + "who are you?": type your Sleeper username. Suggestions (usernames only, 2+ typed
 * characters, at most 3) come from the league's members held in memory; the full roster is never rendered. */
function PickPlayer({ leagueId, names, current, onLeague, onPick, onBack }: { leagueId: string; names: Record<string, string>; current: Me | null; onLeague: (id: string) => void; onPick: (u: Me) => void; onBack?: () => void }) {
  const pool = useRef<{ lid: string; names: string[] } | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState('');
  const [pw, setPw] = useState('');
  const [unlocked, setUnlocked] = useState<boolean | null>(LEADERBOARD_KEY ? true : null);
  const [hits, setHits] = useState<string[]>([]);
  useEffect(() => { ensureFamilyKey(() => getSecret('lb_family'), { setKey: v => setSecret('lb_family', v), configured: LEADERBOARD_KEY }).then(setUnlocked); }, []);
  useEffect(() => {
    const q = typed;
    if (q.trim().length < 2 || !leagueId) { setHits([]); return; }
    const run = () => setHits(suggest(pool.current?.names || [], q).filter(n => n.toLowerCase() !== q.trim().toLowerCase()));
    if (pool.current?.lid === leagueId) { run(); return; }
    // members are fetched only once she starts typing, and kept in memory (never in the page)
    sleeper.users(leagueId).then(us => { pool.current = { lid: leagueId, names: (us || []).map(u => String(u?.display_name || '')).filter(Boolean) }; run(); }).catch(() => {});
  }, [typed, leagueId]);
  const choose = async (q: string) => {
    if (!q.trim()) return;
    setBusy(true); setErr('');
    try {
      const u = toMe(await sleeper.user(q));
      if (!u) { setErr(`No Sleeper user named "${q.trim()}"`); setBusy(false); return; }
      if (!unlocked && pw.trim()) {
        const r = await unlockWith(pw, v => setSecret('lb_family', v));
        if (r !== 'ok') { setErr(r === 'wrong' ? "That leaderboard password didn't work." : "Couldn't reach the leaderboard. Check your connection and try again."); setBusy(false); return; }
        setUnlocked(true); setPw('');
      }
      setBusy(false); onPick(u);
    } catch { setErr(`No Sleeper user named "${q.trim()}"`); setBusy(false); }
  };
  const chip = (on: boolean) => ({ borderRadius: 18, borderWidth: 1, borderColor: C.mint + '88', paddingHorizontal: 12, paddingVertical: 7, backgroundColor: on ? C.mint : 'transparent' });
  const field = { color: C.text, borderColor: C.border, borderWidth: 1, borderRadius: 10, padding: 10, backgroundColor: C.card } as const;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, padding: 18, paddingTop: 44, paddingBottom: 48, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      <Text style={{ color: C.text, fontSize: 26, fontWeight: '800' }}>🎯 Outer Picks</Text>
      <Text style={T.sub}>NFL pick'em and the win-loss leaderboard from Galaxy Gridiron. Same picks and same leaderboard as the app. Read-only on Sleeper.</Text>
      {onBack ? <Tap onPress={onBack} label="Back to picks"><Text style={{ color: C.mint, fontWeight: '700' }}>← Back to picks{current ? ` (${current.display_name || current.username})` : ''}</Text></Tap> : null}
      <Text style={{ color: C.text, fontWeight: '800' }}>League</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {LEAGUES.map(l => <Tap key={l.id} onPress={() => { onLeague(l.id); setHits([]); }} label={`Select league ${names[l.id] || l.label}`} accessibilityState={{ selected: l.id === leagueId }} style={chip(l.id === leagueId)}><Text style={{ color: l.id === leagueId ? C.bg : C.mint, fontWeight: '700' }}>{names[l.id] || l.label}</Text></Tap>)}
      </View>
      <Text style={{ color: C.text, fontWeight: '800' }}>Who are you?</Text>
      <TextInput testID="username" value={typed} onChangeText={setTyped} placeholder="Your Sleeper username" placeholderTextColor={C.dim} autoCapitalize="none" autoCorrect={false} onSubmitEditing={() => choose(typed)} style={field} />
      {hits.length ? <View testID="suggestions" style={{ gap: 6 }}>
        {hits.map(n => <Tap key={n} onPress={() => { setTyped(n); setHits([]); }} label={`Select username ${n}`} hitSlop={2} style={{ paddingVertical: 8, paddingHorizontal: 10, borderRadius: 8, backgroundColor: C.card }}><Text style={T.body}>{n}</Text></Tap>)}
      </View> : null}
      {unlocked === false ? <>
        <Text style={{ color: C.text, fontWeight: '800' }}>Leaderboard password</Text>
        <TextInput testID="lbpw" value={pw} onChangeText={setPw} placeholder="From whoever runs your league's picks" placeholderTextColor={C.dim} secureTextEntry autoCapitalize="none" autoCorrect={false} onSubmitEditing={() => choose(typed)} style={field} />
        <Text style={T.sub}>Needed once per browser to bring over your Galaxy Gridiron picks and see the leaderboard. Only a one-way code made from it is kept here.</Text>
      </> : null}
      <Tap disabled={busy || !typed.trim()} onPress={() => choose(typed)} label="Continue with Sleeper username" accessibilityState={{ disabled: busy || !typed.trim() }} style={[chip(true), { alignSelf: 'flex-start', paddingHorizontal: 22 }]}><Text style={{ color: C.bg, fontWeight: '800' }}>{busy ? '…' : 'Go'}</Text></Tap>
      {err ? <Text style={{ color: C.gold }}>{err}</Text> : null}
      <Text style={T.sub}>Please only pick yourself. Outer Picks never logs in to Sleeper and never changes anything there.</Text>
    </ScrollView>
  );
}
