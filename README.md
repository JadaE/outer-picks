# Outer Picks

A standalone web app that is just the **Picks** tab of [Galaxy Gridiron](https://github.com/JadaE/galaxy-gridiron):
NFL pick'em plus the win-loss leaderboard. **Outer Picks is a fork of Galaxy Gridiron.** The Picks screen, picks
logic (`src/picks/`), theme and charts are copied from Galaxy Gridiron (ai-dev `3182d1e`) with only web wiring changed.

## Same data as the Galaxy Gridiron app

Outer Picks is another window onto the **same** leaderboard, not a new one:

- `src/picks/*` is byte-identical to Galaxy Gridiron's `app/src/picks/*` (checked by `tests/same-data.test.ts`).
- Same picks server: Galaxy Gridiron's here.now Site Data (`siteSlug` in config is GG's own site slug).
- Same collections: derived on the device from the same leaderboard password (one-way hash; the password is never stored).
- Same identity: Sleeper `user_id` + username. Same record shape (`app: "gg"`).
- `tests/same-data.test.ts` proves, against a mocked server, that a pick written by the website is read back by GG's
  own sync/restore code and the reverse.

## Data and safety

- Public NFL schedule and scores from ESPN's public scoreboard JSON (no key).
- Sleeper is **read-only**: public GETs for the username lookup, league names, and league members (held in memory only, for up to 3 username suggestions after 2+ typed characters; the roster is never shown).
- A browser needs the leaderboard password once (on "Who are you?") to bring over Galaxy Gridiron picks; only the derived key is kept.
  No login, no Sleeper session token, never writes to Sleeper.
- No AI, no API keys.

## Config

`config.local.json` (gitignored) holds real values; `config.example.json` has placeholders only.
`tools/gen-config.sh` bundles only `siteSlug` and `leagues` into `src/appconfig.generated.json` (gitignored).
The here.now secret link (`hereNowSecretLink`) stays in `config.local.json` and is never bundled.

## Develop

```
npm install
npm test        # picks logic, sync, retry, and the same-data test (mock data only)
npm run typecheck
npm run build   # static web export to dist/
```

Deploy note: the leaderboard POSTs to GG's site origin, so the export should be served from GG's here.now site
(e.g. a secret folder there, with Expo `experiments.baseUrl` set to that folder) to stay same-origin.
