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
  /** Byte offsets of every line start, for pos → line/col diagnostics. */
  readonly lineStarts: ReadonlyArray<number>
}

export function buildLineStarts(source: string): ReadonlyArray<number> {
  const starts = [0]
  for (let i = 0; i < source.length; i++) {
    if (source.charCodeAt(i) === 10) starts.push(i + 1)
  }
  return starts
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
  return { root, source, lineStarts: buildLineStarts(source) }
}
