#!/bin/sh
# Builds the tsgoparse bridge (TS 7 Go parser -> JSON AST).
# Requires a local checkout of microsoft/TypeScript (main branch, which
# carries the Go compiler under tsc/) — default sibling: ../TypeScript
set -e
REPO="$(cd "$(dirname "$0")/.." && pwd)"
CHECKOUT="${TSC_CHECKOUT:-$REPO/../TypeScript}"
CMD_DIR="$CHECKOUT/tsc/cmd/tsgoparse"

mkdir -p "$CMD_DIR"
cp "$REPO/tools/tsgoparse/main.go" "$CMD_DIR/main.go"
cd "$CHECKOUT/tsc"
go build -o "$REPO/tools/tsgoparse/tsgoparse" ./cmd/tsgoparse
echo "built $REPO/tools/tsgoparse/tsgoparse"
