#!/bin/sh
# T-P6-01 (H-4) — fetch the generality corpus at pinned commits.
#
# Usage:
#   sh scripts/fetch-generality.sh            # fetch/refresh fixtures/generality/
#   sh scripts/fetch-generality.sh --verify   # re-fetch to a temp dir and diff
#                                             # against the committed trees
#
# Each entry pins: name, owner/repo, full commit SHA, the tarball's sha256, and
# the top-level items kept in the vendored tree. Content is pinned by commit
# SHA + tarball checksum, so a moved tag cannot change what lands in the
# corpus. Selection criteria (H-4): pure logic, MIT/Apache-class license,
# 2-10 kLOC, no DOM/IO; licenses in THIRD_PARTY_NOTICES.md, provenance in
# fixtures/README.md.
set -eu

ROOT=$(cd "$(dirname "$0")/.." && pwd)
DEST="$ROOT/fixtures/generality"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# name|owner/repo|commit-sha|tarball-sha256|kept items (space separated)
ENTRIES="
compare-versions@497a7e0|omichelsen/compare-versions|497a7e0c5fc00c6bb16f3aa81ce32fe2acdd43cd|71ffd53a05fc8a0e73302d1eb3aec9226f198cf77ffd927f6142ac815230c248|src test LICENSE README.md package.json tsconfig.json
luxon@4262a38|moment/luxon|4262a38ded7762e22608a9feb9f117b40d338ced|3e12b39b04b21560f5e28155b7e16a35703177e1fcba5c736832dd6d88768135|src test LICENSE.md README.md package.json
zod@ca42965|colinhacks/zod|ca42965df46b2f7e2747db29c40a26bcb32a51d5|dd9fb012f8dcfd12f956884a97e316be130aa47cb35089ccb7640ea9497b25e6|src LICENSE README.md package.json tsconfig.json
"

# build_one <name> <repo> <sha> <sum> <keep> <dest-prefix>
build_one() {
  name=$1; repo=$2; sha=$3; sum=$4; keep=$5; prefix=$6
  tgz="$TMP/$name.tgz"
  echo "fetch-generality: $name ($repo @ ${sha})"
  curl -fsSL -o "$tgz" "https://codeload.github.com/$repo/tar.gz/$sha"
  actual=$(shasum -a 256 "$tgz" | cut -d' ' -f1)
  if [ "$actual" != "$sum" ]; then
    echo "fetch-generality: CHECKSUM MISMATCH for $name" >&2
    echo "  expected $sum" >&2
    echo "  actual   $actual" >&2
    exit 1
  fi
  extract="$TMP/extract/$name"
  mkdir -p "$extract"
  tar xzf "$tgz" -C "$extract" --strip-components=1
  mkdir -p "$prefix/$name"
  for item in $keep; do
    cp -R "$extract/$item" "$prefix/$name/"
  done
}

MODE=${1:-fetch}
case "$MODE" in
  --verify)
    echo "$ENTRIES" | while IFS='|' read -r name repo sha sum keep; do
      [ -z "$name" ] && continue
      build_one "$name" "$repo" "$sha" "$sum" "$keep" "$TMP/verify"
      # tsconfig.ts-lean.json (the tsc gate config) is ours, not upstream content.
      cp "$DEST/$name/tsconfig.ts-lean.json" "$TMP/verify/$name/tsconfig.ts-lean.json"
      if diff -r "$TMP/verify/$name" "$DEST/$name" >/dev/null 2>&1; then
        echo "fetch-generality: $name matches the committed tree"
      else
        echo "fetch-generality: $name DIFFERS from the committed tree" >&2
        exit 1
      fi
    done
    ;;
  fetch|"")
    echo "$ENTRIES" | while IFS='|' read -r name repo sha sum keep; do
      [ -z "$name" ] && continue
      build_one "$name" "$repo" "$sha" "$sum" "$keep" "$DEST"
    done
    ;;
  *)
    echo "usage: sh scripts/fetch-generality.sh [--verify]" >&2
    exit 4
    ;;
esac

echo "fetch-generality: OK"
