#!/bin/sh
# Lean canary (T-P1-11, EL-PROC-02): build TsLean and TsLean.Examples on a
# CANDIDATE toolchain, off the verification path, and report pass/fail with a
# deprecation-warning count.
#
# Usage: sh scripts/lean-canary.sh [toolchain]
#   toolchain defaults to `leanprover/lean4` — the latest release elan offers.
#   Example: sh scripts/lean-canary.sh leanprover/lean4:v4.34.1
#
# The candidate toolchain name is written into a TEMP COPY's lean-toolchain;
# the repository pin is never read or modified (instruction 1). If the
# candidate cannot be installed (offline), the script reports
# `canary: skipped (offline)` and exits 0 — a canary is information, not a
# gate. A candidate that is already installed locally is used as-is.
#
# The upgrade itself is H-7-governed: one move, when a release ships Std.WP,
# through the TsLean.Spec facade migration (see lean/TsLean/Spec.lean).

set -u

TOOLCHAIN=${1:-leanprover/lean4}
REPO=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd) || exit 1

if ! command -v elan >/dev/null 2>&1; then
  echo "canary: skipped (no elan) — cannot evaluate $TOOLCHAIN"
  exit 0
fi

TMP=$(mktemp -d) || exit 1
trap 'rm -rf "$TMP"' EXIT INT TERM

# The sources under test, isolated from the repo: no lean-toolchain is copied.
cp -R "$REPO/lean" "$TMP/lean" || exit 1
cp "$REPO/lakefile.toml" "$TMP/lakefile.toml" || exit 1
printf '%s\n' "$TOOLCHAIN" > "$TMP/lean-toolchain"

echo "canary: toolchain $TOOLCHAIN"

INSTALL_LOG="$TMP/install.log"
if ! elan toolchain install "$TOOLCHAIN" >"$INSTALL_LOG" 2>&1; then
  if elan toolchain list 2>/dev/null | grep -qF "$TOOLCHAIN"; then
    echo "canary: install skipped (already installed)"
  else
    echo "canary: skipped (offline) — cannot install $TOOLCHAIN"
    tail -n 3 "$INSTALL_LOG" 2>/dev/null
    exit 0
  fi
fi

cd "$TMP" || exit 1
BUILD_LOG="$TMP/build.log"
# The temp dir's lean-toolchain makes the elan lake shim use exactly the
# candidate toolchain; nothing in $REPO is touched.
if lake build TsLean TsLean.Examples >"$BUILD_LOG" 2>&1; then
  RESULT=pass
else
  RESULT=fail
fi

DEPRECATIONS=$(grep -ci "deprecat" "$BUILD_LOG")

echo "canary: build $RESULT"
echo "canary: deprecation warnings $DEPRECATIONS"

if [ "$RESULT" != pass ]; then
  echo "canary: build log (last 30 lines)"
  tail -n 30 "$BUILD_LOG"
  exit 1
fi
exit 0
