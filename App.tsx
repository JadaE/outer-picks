// Outer Picks: Galaxy Gridiron's Picks tab as a standalone web app (fork of Galaxy Gridiron).
// Same data as GG: same picks server (GG's here.now Site Data), same leaderboard, same identity (Sleeper user_id +
// username). Sleeper is read-only here: public GETs for league members, team names and the username lookup.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, TextInput, Image, ActivityIndicator } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Picks from './src/screens/Picks';
import { AppCtx, Ctx, Me, T } from './src/ui';
import { C } from './src/theme';
import { sleeper, avatarUrl, saveSetting, loadSetting } from './src/api';
import { LEAGUES } from './src/config';
import { getSecret } from './src/secure';
import { nflNow, loadWeek } from './src/picks/espn';
import { loadPicks, savePicks } from './src/picks/store';
import { restoreOnStart, restoreMessage } from './src/picks/restore';
import { startPickSync } from './src/picks/retry';

type Member = { user_id: string; display_name?: string; avatar?: string; team?: string };
const toMe = (u: any): Me | null => (u?.user_id && /^\d{1,24}$/.test(String(u.user_id)) ? { user_id: String(u.user_id), username: String(u.username || u.display_name || ''), display_name: u.display_name || undefined, avatar: u.avatar || undefined } : null);

export default function App() {
  const [phase, setPhase] = useState<'loading' | 'pick' | 'ready'>('loading');
  const [me, setMe] = useState<Me | null>(null);
  const [leagueId, setLeagueId] = useState(LEAGUES[0]?.id || '');
  const [names, setNames] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');

  const enter = useCallback(async (u: Me, lid: string) => {
    setMe(u); setLeagueId(lid); setPhase('ready');
    await saveSetting('username', u.username); await saveSetting('league', lid);
    // Same as GG at launch: bring this user's shared picks back from the leaderboard. Never re-shares them.
    try {
      const n = await nflNow();
      const hadLocal = Object.keys(await loadPicks(u.user_id, n.season)).length > 0;
      const r = await restoreOnStart({ uid: u.user_id, username: u.username, display: u.display_name }, () => getSecret('lb_family'),
        { season: n.season, curWeek: n.week, load: () => loadPicks(u.user_id, n.season), save: p => savePicks(u.user_id, n.season, p), loadWeek: (s, w) => loadWeek(s, w) });
      const m = restoreMessage(r, hadLocal);
      if (m) { setNote(m); setTimeout(() => setNote(x => (x === m ? '' : x)), 6000); }
    } catch {}
  }, []);

  useEffect(() => { (async () => {
    // league names come from Sleeper (read-only); config labels are the fallback
    LEAGUES.forEach(l => sleeper.league(l.id).then((x: any) => x?.name && setNames(o => ({ ...o, [l.id]: String(x.name) }))).catch(() => {}));
    const saved = await loadSetting('username'); const lid = (await loadSetting('league')) || '';
    const okLid = LEAGUES.some(l => l.id === lid) ? lid : LEAGUES[0]?.id || '';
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
    <SafeAreaProvider>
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

/** League picker (from config) + "who are you?" from that league's Sleeper members, or type a Sleeper username. */
function PickPlayer({ leagueId, names, current, onLeague, onPick, onBack }: { leagueId: string; names: Record<string, string>; current: Me | null; onLeague: (id: string) => void; onPick: (u: Me) => void; onBack?: () => void }) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState('');
  useEffect(() => {
    if (!leagueId) { setMembers([]); return; }
    setMembers(null); setErr('');
    sleeper.users(leagueId).then(us => setMembers((us || []).filter(u => u?.user_id).map(u => ({ user_id: String(u.user_id), display_name: u.display_name, avatar: u.avatar, team: u.metadata?.team_name }))))
      .catch(() => { setMembers([]); setErr("Couldn't load this league from Sleeper. You can still type your Sleeper username below."); });
  }, [leagueId]);
  const choose = async (q: string) => {
    if (!q.trim()) return;
    setBusy(true); setErr('');
    try { const u = toMe(await sleeper.user(q)); if (!u) throw new Error(); onPick(u); } catch { setErr(`No Sleeper user named "${q.trim()}"`); }
    setBusy(false);
  };
  const chip = (on: boolean) => ({ borderRadius: 18, borderWidth: 1, borderColor: C.mint + '88', paddingHorizontal: 12, paddingVertical: 7, backgroundColor: on ? C.mint : 'transparent' });
  return (
    <ScrollView contentContainerStyle={{ padding: 18, paddingTop: 44, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      <Text style={{ color: C.text, fontSize: 26, fontWeight: '800' }}>🎯 Outer Picks</Text>
      <Text style={T.sub}>NFL pick'em and the win-loss leaderboard from Galaxy Gridiron. Same picks and same leaderboard as the app. Read-only on Sleeper.</Text>
      {onBack ? <Pressable onPress={onBack}><Text style={{ color: C.mint, fontWeight: '700' }}>← Back to picks{current ? ` (${current.display_name || current.username})` : ''}</Text></Pressable> : null}
      <Text style={{ color: C.text, fontWeight: '800' }}>League</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {LEAGUES.map(l => <Pressable key={l.id} onPress={() => onLeague(l.id)} style={chip(l.id === leagueId)}><Text style={{ color: l.id === leagueId ? C.bg : C.mint, fontWeight: '700' }}>{names[l.id] || l.label}</Text></Pressable>)}
      </View>
      <Text style={{ color: C.text, fontWeight: '800' }}>Who are you?</Text>
      {members === null ? <ActivityIndicator color={C.mint} /> : members.map(m => (
        <Pressable key={m.user_id} disabled={busy} onPress={() => choose(m.user_id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, borderColor: C.border, borderWidth: 1, borderRadius: 12, padding: 10 }}>
          {m.avatar ? <Image source={{ uri: avatarUrl(m.avatar) }} style={{ width: 30, height: 30, borderRadius: 15 }} /> : <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: C.purple + '55' }} />}
          <View style={{ flex: 1 }}><Text style={T.body}>{m.display_name || 'Member'}</Text>{m.team ? <Text style={T.sub}>{m.team}</Text> : null}</View>
        </Pressable>
      ))}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <TextInput value={typed} onChangeText={setTyped} placeholder="Or type your Sleeper username" placeholderTextColor={C.dim} autoCapitalize="none" autoCorrect={false} onSubmitEditing={() => choose(typed)}
          style={{ flex: 1, color: C.text, borderColor: C.border, borderWidth: 1, borderRadius: 10, padding: 10, backgroundColor: C.card }} />
        <Pressable disabled={busy || !typed.trim()} onPress={() => choose(typed)} style={chip(true)}><Text style={{ color: C.bg, fontWeight: '800' }}>{busy ? '…' : 'Go'}</Text></Pressable>
      </View>
      {err ? <Text style={{ color: C.gold }}>{err}</Text> : null}
      <Text style={T.sub}>Please only pick yourself. Outer Picks never logs in to Sleeper and never changes anything there.</Text>
    </ScrollView>
  );
}
