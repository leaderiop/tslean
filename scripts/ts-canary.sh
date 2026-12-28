#!/bin/sh
# TypeScript 7.x canary (T-P0-17, TSL-S6).
#
# The TS 7 API is `unstable` (RISKS R-2): shape changes show up as compile
# errors, checker behaviour changes only as TSIR golden diffs. This canary
# runs BOTH against a candidate `typescript` version in a THROWAWAY detached
# worktree (the repo's package.json and lockfile are never touched) and
# reports the two break classes separately:
#
#   shape:     does packages/front still typecheck (tsapi.ts compiles)?
#   behaviour: do the committed corpus TSIR goldens still match?
#
# Usage: sh scripts/ts-canary.sh [version]
#   version defaults to the latest 7.x on npm (needs network; offline with
#   no explicit version reports `skipped (offline)` and exits 0).
#   The pinned version itself must pass clean: it is the same package the
#   repo already vendors, so any diff means the check is order-dependent.
#
# A break that scripts/ts-canary-known.txt names, and nothing else, exits 0:
# scripts/canary-known.mjs judges it (T-P6-501).
#
# Exit codes: 0 ok/skipped/known · 1 shape or behaviour break · 4 nothing measured: usage error, no worktree, or the candidate is not in place.
set -u

REPO_ROOT=$(git rev-parse --show-toplevel) || exit 4
cd "$REPO_ROOT"

WANTED="${1:-}"
PIN=$(node -p "require('./package.json').devDependencies.typescript || require('./package.json').dependencies.typescript")

say() { printf '%s\n' "$*"; }

# --- resolve the candidate version -------------------------------------------

if [ -n "$WANTED" ]; then
  VERSION="$WANTED"
else
  # As JSON: one version is a text, several are a list. Without it several are lines like `typescript@7.1.2 '7.1.2'` (T-P6-500).
  VERSION=$(npm view typescript@7.x version --json 2>/dev/null | node -e '
    let text = ""
    process.stdin.on("data", (part) => { text += part }).on("end", () => {
      let answer
      try { answer = JSON.parse(text) } catch { return }
      const parts = (version) => version.split(".").map(Number)
      const newest = [answer].flat().filter((version) => /^7\.\d+\.\d+$/.test(version))
        .sort((a, b) => parts(a)[1] - parts(b)[1] || parts(a)[2] - parts(b)[2]).at(-1)
      if (newest !== undefined) console.log(newest)
    })')
  if [ -z "$VERSION" ]; then
    say "ts-canary: skipped (offline) — could not query npm for the latest 7.x"
    exit 0
  fi
fi

say "ts-canary: candidate typescript@$VERSION (pin $PIN)"

# --- throwaway detached worktree ---------------------------------------------

# Beside the checkout and never inside one: a module that the candidate no longer has would be found in the `node_modules` further up (T-P6-500).
TMPDIR_CANARY=$(mktemp -d "${REPO_ROOT%/*}/tsl-ts-canary.XXXXXX") || exit 4
WORKTREE="$TMPDIR_CANARY/repo"
cleanup() {
  git worktree remove --force "$WORKTREE" >/dev/null 2>&1
  rm -rf "$TMPDIR_CANARY"
}
trap cleanup EXIT
# `sh` runs that trap when it exits, and not when a signal ends it.
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

git worktree add --detach "$WORKTREE" HEAD >/dev/null 2>&1 || {
  say "ts-canary: failed to create the detached temp worktree"
  exit 4
}

cd "$WORKTREE" || exit 4

# Dependencies from the store (offline-safe), then overlay the candidate
# typescript. The overlay edits the TEMP WORKTREE's manifest only — the worktree
# is discarded on exit and nothing is committed.
if ! pnpm install --offline --frozen-lockfile >/dev/null 2>&1; then
  say "ts-canary: skipped (offline) — could not install the repo dependencies from the store"
  exit 0
fi

# Every manifest that names typescript: packages/front has a pin of its own, and `pnpm add` at the root leaves it (T-P6-500).
# `pnpm update` would move other packages too.
MANIFESTS=$(git grep -lE '"typescript": "[^"]*"' -- package.json 'packages/*/package.json')
sed -i -E "s/\"typescript\": \"[^\"]*\"/\"typescript\": \"$VERSION\"/" $MANIFESTS
INSTALL_LOG=$(pnpm install --no-frozen-lockfile 2>&1)
if [ $? -ne 0 ]; then
  # npm listed the version a moment ago, so this is no "offline": say what the installer said.
  say "ts-canary: failed — could not install typescript@$VERSION (exit 4)"
  say "$INSTALL_LOG" | tail -3
  exit 4
fi
for manifest in $MANIFESTS; do
  INSTALLED=$(node -p "require('./$(dirname "$manifest")/node_modules/typescript/package.json').version" 2>/dev/null)
  if [ "$INSTALLED" != "$VERSION" ]; then
    say "ts-canary: failed — $manifest has typescript@${INSTALLED:-nothing}, not $VERSION: nothing was measured (exit 4)"
    exit 4
  fi
  say "ts-canary: installed typescript@$INSTALLED for $manifest"
done

# --- shape: does the front-end still compile? --------------------------------

SHAPE="ok"
SHAPE_DETAIL=""
pnpm exec tsc -p packages/tsconfig.json --noEmit >"$TMPDIR_CANARY/tsc.log" 2>&1
TSC_ENDED=$?
if [ "$TSC_ENDED" -ne 0 ]; then
  SHAPE="broken"
  # A module that is gone comes first: most of the other errors follow from it.
  SHAPE_DETAIL=$({ grep "error TS2307" "$TMPDIR_CANARY/tsc.log"; grep "error TS" "$TMPDIR_CANARY/tsc.log" | grep -v "error TS2307"; } | head -8)
fi

# --- behaviour: do the corpus TSIR goldens still match? -----------------------

BEHAVIOUR="ok"
BEHAVIOUR_DETAIL=""
node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check >"$TMPDIR_CANARY/goldens.log" 2>&1
GOLDENS_ENDED=$?
if [ "$GOLDENS_ENDED" -ne 0 ]; then
  BEHAVIOUR="broken"
  BEHAVIOUR_DETAIL=$(grep -E "stale golden|diff|Error" "$TMPDIR_CANARY/goldens.log" | head -8)
fi

# --- front-end tests (behaviour at unit scale) --------------------------------

# Without a module that the front end imports no test file starts: they would fail for ten minutes and measure nothing.
set -- "$TSC_ENDED" "$TMPDIR_CANARY/tsc.log" "$GOLDENS_ENDED" "$TMPDIR_CANARY/goldens.log"
if grep -qE "error TS2307: Cannot find module 'typescript" "$TMPDIR_CANARY/tsc.log"; then
  BEHAVIOUR_DETAIL="$BEHAVIOUR_DETAIL
the front-end tests are not run: the candidate has no module of a name that the front end imports"
else
  pnpm vitest run packages/front/test/ >"$TMPDIR_CANARY/vitest.log" 2>&1
  TESTS_ENDED=$?
  if [ "$TESTS_ENDED" -ne 0 ]; then
    BEHAVIOUR="broken"
    BEHAVIOUR_DETAIL="$BEHAVIOUR_DETAIL
$(grep -E "Tests  |FAIL " "$TMPDIR_CANARY/vitest.log" | head -6)"
  fi
  set -- "$@" "$TESTS_ENDED" "$TMPDIR_CANARY/vitest.log"
fi

# --- verdict ------------------------------------------------------------------

say "ts-canary: shape: $SHAPE"
[ -n "$SHAPE_DETAIL" ] && say "$SHAPE_DETAIL"
say "ts-canary: behaviour: $BEHAVIOUR (goldens + front-end tests)"
[ -n "$BEHAVIOUR_DETAIL" ] && say "$BEHAVIOUR_DETAIL"

if [ "$SHAPE" = "ok" ] && [ "$BEHAVIOUR" = "ok" ]; then
  say "ts-canary: typescript@$INSTALLED is clean against the pin $PIN"
else
  say "ts-canary: typescript@$INSTALLED diverges from the pin $PIN — plan the upgrade (R-2)"
fi
node "$REPO_ROOT/scripts/canary-known.mjs" ts "typescript@$INSTALLED" "$@"
