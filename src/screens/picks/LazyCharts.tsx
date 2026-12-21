import React, { Suspense } from 'react';
import { ActivityIndicator } from 'react-native';
import { C } from '../../theme';
import type { PickChart as PickChartT, PctLines as PctLinesT } from '../../charts';

const LazyPickChartImpl = React.lazy(() => import('../../charts').then(m => ({ default: m.PickChart })));
const LazyPctLinesImpl = React.lazy(() => import('../../charts').then(m => ({ default: m.PctLines })));

export function LazyPickChart(props: React.ComponentProps<typeof PickChartT>) {
  return (
    <Suspense fallback={<ActivityIndicator color={C.mint} style={{ marginVertical: 20 }} />}>
      <LazyPickChartImpl {...props} />
    </Suspense>
  );
}

export function LazyPctLines(props: React.ComponentProps<typeof PctLinesT>) {
  return (
    <Suspense fallback={<ActivityIndicator color={C.mint} style={{ marginVertical: 20 }} />}>
      <LazyPctLinesImpl {...props} />
    </Suspense>
  );
}
