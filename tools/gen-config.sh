#!/usr/bin/env bash
# Write src/appconfig.generated.json (gitignored) with ONLY the bundled keys: siteSlug (Galaxy Gridiron's site, the
# shared picks server), leagues [{id,label}], and optionally a pre-derived leaderboard key (never the raw password,
# never hereNowSecretLink). The key may also be supplied at build time via $OP_LEADERBOARD_KEY (JSON object with
# live + archive). A missing or placeholder key is omitted so a dev build still falls back to the password prompt.
set -euo pipefail
D=$(cd "$(dirname "$0")/.." && pwd); LOCAL=$D/config.local.json; EX=$D/config.example.json
OUT=$D/src/appconfig.generated.json; DEF=$D/src/appconfig.default.json
if ! command -v jq >/dev/null 2>&1; then cp "$DEF" "$OUT"; echo "gen-config: no jq, wrote placeholders"; exit 0; fi
SRC=$EX; [ -f "$LOCAL" ] && SRC=$LOCAL || echo "gen-config: no config.local.json, using config.example.json placeholders" >&2

jq '{ siteSlug: (.siteSlug // ""), leagues: [ (.leagues // [])[] | { id: (.id|tostring), label: (.label // "League") } ] }' "$SRC" > "$OUT.tmp"

# Optional pre-derived key from $OP_LEADERBOARD_KEY or config. Never print the key or collection names.
KEY_FILE=$(mktemp)
trap 'rm -f "$OUT.tmp" "$OUT.tmp2" "$KEY_FILE"' EXIT
: > "$KEY_FILE"
if [ -n "${OP_LEADERBOARD_KEY:-}" ]; then
  printf '%s' "$OP_LEADERBOARD_KEY" > "$KEY_FILE"
else
  jq -c '.leaderboardKey // empty' "$SRC" > "$KEY_FILE"
fi
if [ -s "$KEY_FILE" ] && jq -e '(.live|type=="string") and (.live|test("^gg[0-9a-f]{40}$")) and (.archive == (.live + "_a"))' "$KEY_FILE" >/dev/null; then
  jq --slurpfile k "$KEY_FILE" '. + {leaderboardKey: {live: $k[0].live, archive: $k[0].archive}}' "$OUT.tmp" > "$OUT.tmp2"
  mv "$OUT.tmp2" "$OUT.tmp"
  echo "gen-config: included pre-derived leaderboard key"
else
  if [ -s "$KEY_FILE" ]; then
    echo "gen-config: ignoring invalid or placeholder leaderboardKey" >&2
  fi
fi
rm -f "$KEY_FILE"

mv "$OUT.tmp" "$OUT"
trap - EXIT
KEYS=$(jq -r 'keys|join(",")' "$OUT")
case "$KEYS" in
  leagues,siteSlug|leaderboardKey,leagues,siteSlug) ;;
  *) echo "gen-config: unexpected keys" >&2; exit 1 ;;
esac
echo "gen-config: wrote src/appconfig.generated.json ($(jq '.leagues|length' "$OUT") leagues)"
