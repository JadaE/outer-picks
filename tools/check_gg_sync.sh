#!/usr/bin/env bash
# Verifies shared picks/, charts.tsx, and useLivePoll.ts stay in sync with Galaxy Gridiron
# and that tests/gg/src/picks/* matches src/picks/* byte-for-byte.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SHARED_FILES=(
  "src/picks/core.ts"
  "src/picks/sync.ts"
  "src/picks/family.ts"
  "src/picks/restore.ts"
  "src/picks/sha256.ts"
  "src/picks/store.ts"
  "src/picks/teams.ts"
  "src/picks/espn.ts"
  "src/picks/parse.ts"
  "src/picks/retry.ts"
  "src/charts.tsx"
  "src/useLivePoll.ts"
)
SNAP_FILES=(
  "core.ts"
  "family.ts"
  "restore.ts"
  "sha256.ts"
  "store.ts"
  "sync.ts"
  "teams.ts"
)

drift=0

echo "=== Checking tests/gg/src/picks snapshot vs src/picks ==="
for f in "${SNAP_FILES[@]}"; do
  if ! cmp -s "$ROOT/src/picks/$f" "$ROOT/tests/gg/src/picks/$f"; then
    echo "DRIFT: tests/gg/src/picks/$f differs from src/picks/$f"
    diff -u "$ROOT/tests/gg/src/picks/$f" "$ROOT/src/picks/$f" | head -30 || true
    drift=1
  fi
done
if [ "$drift" -eq 0 ]; then
  echo "OK: all ${#SNAP_FILES[@]} tests/gg/src/picks/* files match src/picks/*"
fi

GG_DIR="${GG_REPO_DIR:-}"
if [ -z "$GG_DIR" ]; then
  for cand in "$ROOT/../galaxy-gridiron-repo" "$ROOT/../galaxy-gridiron" "/workspace/galaxy-gridiron-repo"; do
    if [ -d "$cand/app/src/picks" ]; then
      GG_DIR="$cand"
      break
    fi
  done
fi

if [ -z "$GG_DIR" ] || [ ! -d "$GG_DIR/app/src/picks" ]; then
  echo "SKIP: sibling Galaxy Gridiron repo not found (set GG_REPO_DIR to compare against GG)"
  exit "$drift"
fi

echo "=== Checking ${#SHARED_FILES[@]} shared files against $GG_DIR/app ==="
for f in "${SHARED_FILES[@]}"; do
  if [ ! -f "$GG_DIR/app/$f" ]; then
    echo "DRIFT: missing $GG_DIR/app/$f"
    drift=1
  elif ! cmp -s "$ROOT/$f" "$GG_DIR/app/$f"; then
    echo "DRIFT: $f differs from $GG_DIR/app/$f"
    diff -u "$GG_DIR/app/$f" "$ROOT/$f" | head -30 || true
    drift=1
  fi
done

if [ "$drift" -eq 0 ]; then
  echo "OK: all ${#SHARED_FILES[@]} shared files match Galaxy Gridiron"
else
  echo "FAIL: shared-file drift detected"
  exit 1
fi
