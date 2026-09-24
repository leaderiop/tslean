/**
 * Bridge to the official TS 7 Go parser.
 *
 * `tools/tsgoparse` (Go) parses a file with the microsoft/TypeScript tsc
 * module parser — the same parser the `tsc` CLI uses — and prints the AST as
 * JSON: { kind, pos (trivia-stripped), end, text (semantic, quotes stripped),
 * children }. Build it with scripts/build-tsgoparse.sh (requires a local
 * checkout of microsoft/TypeScript; see tools/tsgoparse/main.go).
 */
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"

export interface JNode {
  readonly kind: string
  readonly pos: number
  readonly end: number
  readonly text?: string
  readonly children?: ReadonlyArray<JNode>
}

export interface ParsedFile {
  readonly root: JNode
  readonly source: string
  /** UTF-16 char offsets of every line start, for pos → line/col diagnostics. */
  readonly lineStarts: ReadonlyArray<number>
}

export function buildLineStarts(source: string): ReadonlyArray<number> {
  const starts = [0]
  for (let i = 0; i < source.length; i++) {
    if (source.charCodeAt(i) === 10) starts.push(i + 1)
  }
  return starts
}

/** tsgoparse (Go) reports `pos`/`end` as UTF-8 BYTE offsets; `source` is a JS
 * string, indexed in UTF-16 code units — every multi-byte character (an
 * em-dash, an arrow, any non-ASCII byte) before a node shifts byte and char
 * offsets apart. Any `ctx.file.source.slice(node.pos, node.end)` call site
 * silently read the wrong span whenever such a character preceded it — not
 * hypothetical: a doc-comment em-dash before a `.slice(0, -1)` call broke
 * that idiom's own recognition (found via §93 pilot INV-PILOT-005 work).
 * Converts every node's `pos`/`end` to char offsets once, right after
 * parsing, so `source.slice()` and `lineColOf` are both correct everywhere,
 * not just at the positions exercised so far. */
function byteToCharOffset(source: string): (byteOffset: number) => number {
  const map: number[] = []
  let byteLen = 0
  let i = 0
  while (i < source.length) {
    const cp = source.codePointAt(i) ?? 0
    const charLen = cp > 0xffff ? 2 : 1
    const utf8Len = Buffer.byteLength(String.fromCodePoint(cp), "utf8")
    for (let b = 0; b < utf8Len; b++) map[byteLen + b] = i
    byteLen += utf8Len
    i += charLen
  }
  map[byteLen] = source.length
  return (byteOffset: number) => map[byteOffset] ?? source.length
}

function fixPositions(node: { pos: number; end: number; children?: ReadonlyArray<JNode> }, toChar: (b: number) => number): void {
  ;(node as { pos: number }).pos = toChar(node.pos)
  ;(node as { end: number }).end = toChar(node.end)
  for (const c of node.children ?? []) fixPositions(c, toChar)
}

export function lineColOf(file: ParsedFile, pos: number): { line: number; column: number } {
  let lo = 0
  let hi = file.lineStarts.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (file.lineStarts[mid] <= pos) lo = mid
    else hi = mid - 1
  }
  return { line: lo + 1, column: pos - file.lineStarts[lo] + 1 }
}

export function parseViaTsgo(fixturePath: string): ParsedFile {
  const source = readFileSync(fixturePath, "utf8")
  const abs = resolve(fixturePath)
  const bin = resolve("tools/tsgoparse/tsgoparse")
  if (!existsSync(bin)) {
    throw new Error(`tsgoparse binary missing at ${bin} — build it with scripts/build-tsgoparse.sh`)
  }
  const out = execFileSync(bin, [abs], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
  const root = JSON.parse(out) as JNode
  fixPositions(root, byteToCharOffset(source))
  return { root, source, lineStarts: buildLineStarts(source) }
}
