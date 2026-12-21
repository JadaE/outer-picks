#!/usr/bin/env bash
# Verifies shared picks/, charts.tsx, and useLivePoll.ts stay in sync with Galaxy Gridiron
# and that tests/gg/src/picks/* matches src/picks/* byte-for-byte.
#
# Which GG to compare against:
#   - GG_REPO_DIR set: compare against that directory's working-tree files.
#   - GG_REPO_DIR unset: find a sibling GG git repo and compare against the committed ref
#     GG_REF (default origin/ai-dev), NOT whatever branch that checkout happens to be on.
#   - No sibling repo at all (e.g. isolated CI): skip the GG comparison gracefully.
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
GG_REF="${GG_REF:-origin/ai-dev}"
USE_REF=0
if [ -n "$GG_DIR" ]; then
  MODE="working tree"
  if [ ! -d "$GG_DIR/app" ]; then
    echo "SKIP: GG_REPO_DIR=$GG_DIR has no app/ directory"
    exit "$drift"
  fi
else
  for cand in "$ROOT/../galaxy-gridiron-repo" "$ROOT/../galaxy-gridiron" "/workspace/galaxy-gridiron-repo"; do
    if git -C "$cand" rev-parse --git-dir >/dev/null 2>&1; then
      GG_DIR="$cand"
      break
    fi
    if [ -z "$GG_DIR" ] && [ -d "$cand/app/src/picks" ]; then
      GG_DIR="$cand"
    fi
  done
  if [ -z "$GG_DIR" ]; then
    echo "SKIP: sibling Galaxy Gridiron repo not found (set GG_REPO_DIR to compare against GG)"
    exit "$drift"
  fi
  if git -C "$GG_DIR" rev-parse --git-dir >/dev/null 2>&1; then
    if git -C "$GG_DIR" rev-parse --verify --quiet "$GG_REF^{commit}" >/dev/null; then
      USE_REF=1
      MODE="ref $GG_REF ($(git -C "$GG_DIR" rev-parse --short "$GG_REF"))"
    else
      echo "FAIL: $GG_DIR is a git repo but ref $GG_REF was not found (fetch it, or set GG_REPO_DIR/GG_REF)"
      exit 1
    fi
  else
    MODE="working tree"
  fi
fi

TMP=""
if [ "$USE_REF" -eq 1 ]; then
  TMP="$(mktemp -d)"
  trap 'rm -rf "$TMP"' EXIT
fi

echo "=== Checking ${#SHARED_FILES[@]} shared files against $GG_DIR ($MODE) ==="
for f in "${SHARED_FILES[@]}"; do
  if [ "$USE_REF" -eq 1 ]; then
    GG_FILE="$TMP/$f"
    mkdir -p "$(dirname "$GG_FILE")"
    if ! git -C "$GG_DIR" show "$GG_REF:app/$f" > "$GG_FILE" 2>/dev/null; then
      echo "DRIFT: missing app/$f at $GG_REF in $GG_DIR"
      drift=1
      continue
    fi
  else
    GG_FILE="$GG_DIR/app/$f"
    if [ ! -f "$GG_FILE" ]; then
      echo "DRIFT: missing $GG_FILE"
      drift=1
      continue
    fi
  fi
  if ! cmp -s "$ROOT/$f" "$GG_FILE"; then
    echo "DRIFT: $f differs from GG app/$f ($MODE)"
    diff -u "$GG_FILE" "$ROOT/$f" | head -30 || true
    drift=1
  fi
done

if [ "$drift" -eq 0 ]; then
  echo "OK: all ${#SHARED_FILES[@]} shared files match Galaxy Gridiron ($MODE)"
else
  echo "FAIL: shared-file drift detected"
  exit 1
fi
