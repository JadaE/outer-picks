#!/usr/bin/env bash
# Write src/appconfig.generated.json (gitignored) with ONLY the bundled keys: siteSlug (Galaxy Gridiron's site, the
# shared picks server) and leagues [{id,label}]. hereNowSecretLink and anything else in config.local.json stay out.
set -euo pipefail
D=$(cd "$(dirname "$0")/.." && pwd); LOCAL=$D/config.local.json; EX=$D/config.example.json
OUT=$D/src/appconfig.generated.json; DEF=$D/src/appconfig.default.json
if ! command -v jq >/dev/null 2>&1; then cp "$DEF" "$OUT"; echo "gen-config: no jq, wrote placeholders"; exit 0; fi
SRC=$EX; [ -f "$LOCAL" ] && SRC=$LOCAL || echo "gen-config: no config.local.json, using config.example.json placeholders" >&2
jq '{ siteSlug: (.siteSlug // ""), leagues: [ (.leagues // [])[] | { id: (.id|tostring), label: (.label // "League") } ] }' "$SRC" > "$OUT.tmp"
mv "$OUT.tmp" "$OUT"
[ "$(jq -r 'keys|join(",")' "$OUT")" = "leagues,siteSlug" ] || { echo "gen-config: unexpected keys" >&2; exit 1; }
echo "gen-config: wrote src/appconfig.generated.json ($(jq '.leagues|length' "$OUT") leagues)"
