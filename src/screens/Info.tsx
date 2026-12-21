// Outer Picks: (i) buttons from Galaxy Gridiron, trimmed to the Picks pages. Plain-words explanations of each page's numbers, anchored to what Sleeper shows.
import React, { useState } from 'react';
import { View, Text, Modal, ScrollView, Pressable } from 'react-native';
import { C } from '../theme';
import { useInsets } from '../safe';

export type InfoKey = 'picks' | 'picksboard';
type Sec = [string, string];
const PAGES: Record<InfoKey, { title: string; secs: Sec[] }> = {
  picks: { title: 'Picks page', secs: [
    ['Record and chart', 'Your pick\'em record by week. The gold line is your season win %. Games are graded from ESPN\'s public final scores.'],
    ['Leaderboard', "For friends and family: ask the app owner for the leaderboard password and enter it once. Picks are shared by Sleeper username. Other players' picks stay hidden until that game kicks off."],
  ] },
  picksboard: { title: 'How the leaderboard works', secs: [
    ['Grading', "Graded on each phone from ESPN's public scores. Ties and postponed games are no result."],
    ['Kickoff lock', 'A pick counts if it reached the shared board before kickoff (server timestamp). Changes after kickoff are ignored ("late"). Picks that only reached the board after kickoff show as ✱ backfilled.'],
    ['Password', "The password is turned into the leaderboard's address on your phone with a one-way code, and the password itself isn't saved. Anyone with the password can read the board, so hiding other picks until kickoff happens in the app, not on the server. No logins."],
    ['Your record', 'Your own record always comes from the picks on this phone.'],
    ['Picks by week', 'Newest week first. Swipe the grid sideways for older weeks; names stay put on the left. Gold = best record that week.'],
  ] },
};

export function InfoSheet({ k, onClose }: { k: InfoKey; onClose: () => void }) {
  const ins = useInsets();
  const p = PAGES[k];
  return (
    <Modal visible animationType="slide" transparent statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close info dialog" style={{ flex: 1, backgroundColor: 'rgba(5,8,20,0.6)' }} />
      <View style={{ maxHeight: '82%', backgroundColor: C.bg2, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderColor: C.border, paddingTop: 16, paddingHorizontal: 18 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
          <Text style={{ color: C.text, fontSize: 18, fontWeight: '900', flex: 1 }}>ⓘ  {p.title}: what the numbers mean</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close"><Text style={{ color: C.text, fontSize: 20 }}>✕</Text></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: ins.bottom + 24, gap: 10 }}>
          {p.secs.map(([h, t]) => (
            <View key={h}><Text style={{ color: C.mint, fontWeight: '800', fontSize: 13.5 }}>{h}</Text><Text style={{ color: C.text, fontSize: 13, lineHeight: 18, marginTop: 2 }}>{t}</Text></View>
          ))}
          <Text style={{ color: C.dim, fontSize: 11, marginTop: 4 }}>Outer Picks is read-only on Sleeper: it never makes moves there.</Text>
        </ScrollView>
      </View>
    </Modal>
  );
}

export function InfoButton({ k, size = 22 }: { k: InfoKey; size?: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="What do these numbers mean?" style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderColor: C.mint, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,206,184,0.12)' }}>
        <Text style={{ color: C.mint, fontWeight: '900', fontSize: size * 0.6, fontStyle: 'italic' }}>i</Text>
      </Pressable>
      {open ? <InfoSheet k={k} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
