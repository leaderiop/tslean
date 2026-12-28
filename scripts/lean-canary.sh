#!/bin/sh
# Lean canary (T-P1-11, EL-PROC-02): build TsLean and TsLean.Examples on a
# CANDIDATE toolchain, off the verification path, and report pass/fail with a
# deprecation-warning count.
#
# Usage: sh scripts/lean-canary.sh [toolchain]
#   Without an argument the candidate is resolved live from the Lean GitHub
#   releases: the newest `vX.Y.Z-rcN` release candidate, else the newest
#   release, passed to elan as the fully qualified `leanprover/lean4:<tag>`
#   (elan rejects a bare channel name with `invalid toolchain name` — the
#   T-P1-13 defect). If the releases feed cannot be fetched the script
#   reports `canary: skipped (offline)` and exits 0.
#   Example: sh scripts/lean-canary.sh leanprover/lean4:v4.34.1
#
# A known failure (T-P6-501): scripts/lean-canary-known.txt holds the task, the
# toolchain, the modules that fail and their errors. While exactly that fails
# the canary says so and exits 0. Anything else exits 1: another version,
# module or error, and also a candidate that builds, since the task can start.
#
# The upgrade itself is H-7-governed: one move, when a release ships Std.WP,
# through the TsLean.Spec facade migration (see lean/TsLean/Spec.lean).

set -u

TOOLCHAIN=${1:-}

# Resolve the default candidate: newest rc prerelease, else newest release.
if [ -z "$TOOLCHAIN" ]; then
  FEED=""
  if command -v curl >/dev/null 2>&1; then
    FEED=$(curl -fsSL --max-time 20 \
      "https://api.github.com/repos/leanprover/lean4/releases?per_page=30" 2>/dev/null)
  fi
  TAG=$(printf '%s\n' "$FEED" | awk '
    /"tag_name": *"/ {
      tag = $0
      sub(/.*"tag_name": *"/, "", tag)
      sub(/".*/, "", tag)
    }
    /"prerelease": *true/ {
      if (rc == "" && tag ~ /^v[0-9]+\.[0-9]+\.[0-9]+-rc[0-9]+$/) rc = tag
    }
    /"prerelease": *false/ {
      if (stable == "" && tag ~ /^v[0-9]+\.[0-9]+\.[0-9]+$/) stable = tag
    }
    END { if (rc != "") print rc; else if (stable != "") print stable }
  ')
  if [ -n "$TAG" ]; then
    TOOLCHAIN="leanprover/lean4:$TAG"
  else
    echo "canary: skipped (offline) — cannot resolve the latest candidate toolchain"
    exit 0
  fi
fi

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

# What failed, without the numbers that a change elsewhere in a file moves.
FOUND="$TMP/found"
{
  printf 'toolchain %s\n' "$TOOLCHAIN"
  sed -nE 's/^✖ \[[0-9]+\/[0-9]+\] [A-Za-z]+ ([^ ]+).*/module \1/p' "$BUILD_LOG" | sort -u
  sed -nE 's/^error: ([^:]+\.lean):[0-9]+:[0-9]+: (.*)/error \1: \2/p' "$BUILD_LOG" | sort -u
} >"$FOUND"
KNOWN="$TMP/known"
grep -vE '^(#|task |$)' "$REPO/scripts/lean-canary-known.txt" >"$KNOWN"
TASK=$(sed -n 's/^task //p' "$REPO/scripts/lean-canary-known.txt")

if [ "$RESULT" = pass ]; then
  [ -z "$TASK" ] && exit 0
  echo "canary: $TASK can start: $TOOLCHAIN builds the library, and scripts/lean-canary-known.txt still names a failure"
  exit 1
fi

echo "canary: errors"
# Each error with the lines that belong to it, up to the next message of lake.
awk '/^(✖|✔|⚠|ℹ|trace:|warning:|info:|Some required)/ { show = 0 } /^error:/ { show = 1 } show' "$BUILD_LOG" | head -n 120
if [ -n "$TASK" ] && cmp -s "$KNOWN" "$FOUND"; then
  echo "canary: known failure, $TASK: exactly what scripts/lean-canary-known.txt names"
  exit 0
fi
echo "canary: not the known failure (< scripts/lean-canary-known.txt, > this build)"
diff "$KNOWN" "$FOUND"
exit 1
