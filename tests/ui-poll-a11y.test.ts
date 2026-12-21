// JC-408 (Outer Picks): useLivePoll, leaderboard virtualization, split Picks, a11y (<Tap>, contrast), and PWA shell.
// Mock data only. Run: npx tsx --require ./tests/rn-shim.cjs tests/ui-poll-a11y.test.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { C, T } from '../src/theme';
import { createLivePoller, type AppStateLike } from '../src/useLivePoll';

let pass = 0, fail = 0;
const t = async (name: string, fn: () => any) => {
  try { await fn(); pass++; console.log('  ✓', name); }
  catch (e: any) { fail++; console.log('  ✗', name, '\n     ', e?.stack || e?.message || e); }
};

const rootDir = path.resolve(__dirname, '..');
const src = (rel: string) => fs.readFileSync(path.join(rootDir, rel), 'utf8');

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function relLum(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(fg: string, bg: string): number {
  const l1 = relLum(fg), l2 = relLum(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function walkTsx(dir: string, out: string[] = []): string[] {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === 'node_modules' || ent.name === 'dist' || ent.name === 'tests') continue;
      walkTsx(full, out);
    } else if (ent.name.endsWith('.tsx')) {
      out.push(full);
    }
  }
  return out;
}

(async () => {
  console.log('JC-408 (Outer Picks): useLivePoll, virtualization, a11y & PWA');

  await t('M2: useLivePoll pauses in background and fires immediately on resume', async () => {
    let listener: ((s: string) => void) | null = null;
    const appState: AppStateLike = {
      currentState: 'active',
      addEventListener: (_ev, fn) => {
        listener = fn;
        return { remove: () => { listener = null; } };
      },
    };
    let ticks = 0;
    const poller = createLivePoller({ fn: () => { ticks++; }, ms: 25, appState });
    await new Promise(r => setTimeout(r, 45));
    assert.ok(ticks >= 1, 'should tick while active');

    appState.currentState = 'background';
    listener?.('background');
    const pausedAt = ticks;
    await new Promise(r => setTimeout(r, 70));
    assert.equal(ticks, pausedAt, 'must not tick while backgrounded');

    appState.currentState = 'active';
    listener?.('active');
    assert.equal(ticks, pausedAt + 1, 'should refresh immediately on resume');
    poller.stop();
  });

  await t('M2: Picks.tsx uses useLivePoll (no ungated setInterval) and splits into memoized subcomponents', () => {
    const picks = src('src/screens/Picks.tsx');
    const lb = src('src/screens/picks/Leaderboard.tsx');
    const gc = src('src/screens/picks/GameCard.tsx');
    const lc = src('src/screens/picks/LazyCharts.tsx');
    assert.ok(picks.includes('useLivePoll('));
    assert.ok(!picks.includes('setInterval('), 'Picks.tsx should not use an ungated setInterval');
    assert.ok(lb.includes('<FlatList'));
    assert.ok(lb.includes('React.memo'));
    assert.ok(gc.includes('React.memo'));
    assert.ok(lc.includes('React.lazy('));
  });

  await t('M2: C.dim and C.sub meet WCAG AA (>= 4.5:1) against C.bg, C.card, and C.card2', () => {
    for (const [fgName, fg] of [['C.dim', C.dim], ['C.sub', C.sub]] as const) {
      for (const [bgName, bg] of [['C.bg', C.bg], ['C.card', C.card], ['C.card2', C.card2]] as const) {
        const r = contrast(fg, bg);
        assert.ok(r >= 4.5, fgName + ' vs ' + bgName + ' contrast ' + r.toFixed(2) + ' < 4.5');
      }
    }
    assert.ok(T.xs < T.sm && T.sm < T.md && T.md < T.lg && T.lg < T.xl && T.xl < T.xxl);
  });

  await t('M2: all interactive Pressable controls migrated to <Tap> (or labelled in Info.tsx)', () => {
    const files = walkTsx(rootDir);
    const bad: string[] = [];
    for (const f of files) {
      const rel = path.relative(rootDir, f);
      const code = fs.readFileSync(f, 'utf8');
      if (rel === 'src/ui.tsx') continue;
      if (rel === 'src/screens/Info.tsx') {
        const lines = code.split('\n').filter(l => l.includes('<Pressable'));
        assert.ok(lines.length > 0);
        for (const l of lines) {
          assert.ok(l.includes('accessibilityRole="button"'));
          assert.ok(l.includes('accessibilityLabel='));
        }
        continue;
      }
      if (/<Pressable\b/.test(code)) bad.push(rel);
    }
    assert.deepEqual(bad, [], 'Unmigrated <Pressable> in: ' + bad.join(', '));
  });

  await t('L2: PWA manifest.json, offline shell sw.js, and index.html registration are valid and mock-safe', () => {
    const manifest = JSON.parse(src('public/manifest.json'));
    assert.equal(manifest.name, 'Outer Picks');
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.background_color, '#0B1022');
    const sw = src('public/sw.js');
    assert.ok(sw.includes('/.herenow/'), 'SW must bypass live data endpoints');
    assert.ok(sw.includes("req.mode === 'navigate'"), 'SW should handle navigation network-first with shell fallback');
    const html = src('public/index.html');
    assert.ok(html.includes('rel="manifest"'));
    assert.ok(html.includes("serviceWorker.register('./sw.js')"));
  });

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  if (fail) process.exit(1);
})();
