#!/bin/sh
# T-P6-01 (H-4), T-P6-01b (H-14, D-13) — fetch the generality corpus at pinned
# commits.
#
# Usage:
#   sh scripts/fetch-generality.sh            # fetch/refresh fixtures/generality/
#   sh scripts/fetch-generality.sh --verify   # re-fetch to a temp dir and diff
#                                             # against the committed trees
#
# Each entry pins: name, owner/repo, full commit SHA, a content checksum, and
# the top-level items kept in the vendored tree (paths relative to the tarball
# root, so a monorepo entry keeps one subtree, e.g. "semver LICENSE"). The
# content checksum is the tarball's sha256 for a single-library repository,
# and the kept-tree sha256 for a monorepo (tree_sum below: sha256 of the
# sorted "<sha256>  <path>" list of every kept file), because there the
# tarball is the whole monorepo and only the kept subtree is vendored. Every
# entry pins at least one of the two ("-" marks the unused one); an entry with
# neither is refused. Content is pinned by commit SHA + checksum, so a moved
# tag cannot change what lands in the corpus. Selection rule: D-13
# (.tasks/decisions/D-13-generality-corpus-readmission.md); licenses in
# THIRD_PARTY_NOTICES.md, provenance in fixtures/README.md. luxon and
# compare-versions stay vendored as the census controls (D-13 §7).
#
# std-semver@f834d02: the denoland/std tarball at that commit had sha256
# a67343044e612f8559a3cb48845d4ebe2eda1615092afd1797c5ff5a9ea51d6e when it was
# vendored (2026-12-01, T-P6-01b); recorded here, not pinned.
set -eu

ROOT=$(cd "$(dirname "$0")/.." && pwd)
DEST="$ROOT/fixtures/generality"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# name|owner/repo|commit-sha|tarball-sha256 or -|kept-tree-sha256 or -|kept items (space separated)
ENTRIES="
compare-versions@497a7e0|omichelsen/compare-versions|497a7e0c5fc00c6bb16f3aa81ce32fe2acdd43cd|71ffd53a05fc8a0e73302d1eb3aec9226f198cf77ffd927f6142ac815230c248|-|src test LICENSE README.md package.json tsconfig.json
luxon@4262a38|moment/luxon|4262a38ded7762e22608a9feb9f117b40d338ced|3e12b39b04b21560f5e28155b7e16a35703177e1fcba5c736832dd6d88768135|-|src test LICENSE.md README.md package.json
zod@ca42965|colinhacks/zod|ca42965df46b2f7e2747db29c40a26bcb32a51d5|dd9fb012f8dcfd12f956884a97e316be130aa47cb35089ccb7640ea9497b25e6|-|src LICENSE README.md package.json tsconfig.json
std-semver@f834d02|denoland/std|f834d0223364361169314833e3c7a8f62ce11d58|-|66f7d1b0995044521a6551cb581095b42a91242921d25d51f0e3c844f7686eb6|semver LICENSE
tempo@e80e7f2|formkit/tempo|e80e7f2d65cf429a086ee8fe9c1adb07b81c9917|50896d4a5b17c63ec7ddd490d129688254ea48b13b0f2f0ceb8cd74be95e3229|-|src LICENSE README.md package.json tsconfig.json
"

# tree_sum <dir> <kept items>: sha256 of the sorted "<sha256>  <path>" list of
# every regular file under the kept items (paths relative to <dir>).
tree_sum() {
  (
    cd "$1"
    shift
    find "$@" -type f | LC_ALL=C sort | while IFS= read -r f; do
      shasum -a 256 "$f"
    done
  ) | shasum -a 256 | cut -d' ' -f1
}

# build_one <name> <repo> <sha> <sum> <treesum> <keep> <dest-prefix>
build_one() {
  name=$1; repo=$2; sha=$3; sum=$4; treesum=$5; keep=$6; prefix=$7
  tgz="$TMP/$name.tgz"
  echo "fetch-generality: $name ($repo @ ${sha})"
  if [ "$sum" = "-" ] && [ "$treesum" = "-" ]; then
    echo "fetch-generality: $name pins no checksum (tarball or kept tree)" >&2
    exit 1
  fi
  curl -fsSL -o "$tgz" "https://codeload.github.com/$repo/tar.gz/$sha"
  if [ "$sum" != "-" ]; then
    actual=$(shasum -a 256 "$tgz" | cut -d' ' -f1)
    if [ "$actual" != "$sum" ]; then
      echo "fetch-generality: CHECKSUM MISMATCH for $name" >&2
      echo "  expected $sum" >&2
      echo "  actual   $actual" >&2
      exit 1
    fi
  fi
  extract="$TMP/extract/$name"
  mkdir -p "$extract"
  tar xzf "$tgz" -C "$extract" --strip-components=1
  if [ "$treesum" != "-" ]; then
    # shellcheck disable=SC2086 # $keep is a space-separated item list
    actual_tree=$(tree_sum "$extract" $keep)
    if [ "$actual_tree" != "$treesum" ]; then
      echo "fetch-generality: KEPT-TREE CHECKSUM MISMATCH for $name" >&2
      echo "  expected $treesum" >&2
      echo "  actual   $actual_tree" >&2
      exit 1
    fi
  fi
  mkdir -p "$prefix/$name"
  for item in $keep; do
    cp -R "$extract/$item" "$prefix/$name/"
  done
}

MODE=${1:-fetch}
case "$MODE" in
  --verify)
    echo "$ENTRIES" | while IFS='|' read -r name repo sha sum treesum keep; do
      [ -z "$name" ] && continue
      build_one "$name" "$repo" "$sha" "$sum" "$treesum" "$keep" "$TMP/verify"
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
    echo "$ENTRIES" | while IFS='|' read -r name repo sha sum treesum keep; do
      [ -z "$name" ] && continue
      build_one "$name" "$repo" "$sha" "$sum" "$treesum" "$keep" "$DEST"
    done
    ;;
  *)
    echo "usage: sh scripts/fetch-generality.sh [--verify]" >&2
    exit 4
    ;;
esac

echo "fetch-generality: OK"
