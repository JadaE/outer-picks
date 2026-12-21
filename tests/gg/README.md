Verbatim copies of Galaxy Gridiron's `app/src/picks/*.ts` refreshed from `ai-dev` @ `d184660`, used ONLY by
`tests/same-data.test.ts` to prove the website and the GG app read and write the same leaderboard. `api.ts` and
`config.ts` here are tiny test stand-ins. `npm run check:gg-sync` verifies both that `tests/gg/src/picks/*`
matches `src/picks/*` and that shared files stay in sync with Galaxy Gridiron.
