/**
 * Parse bridge for the legacy extractor.
 *
 * Default (T-P0-15, CCR-EL-116): `parseViaTsApi` — the official TS 7 API
 * (`typescript/unstable/*`, pristine lockfile binary per H-9) parses the
 * file and the AST is converted to the exact `JNode` JSON shape the Go
 * bridge produced: { kind, pos (trivia-stripped), end, text (semantic,
 * quotes stripped), children }. Byte-parity with the Go bridge was proven
 * over all fixtures, the negative/positive rule corpora and the whole qadi
 * core before the default flipped (157/157 files identical).
 *
 * `parseViaTsgo` — the retired Go bridge (`tools/tsgoparse`, sources and
 * binary kept in-tree until P7; reachable via `EL_PARSER=go`) parses with
 * the same Go parser and reports UTF-8 byte offsets, converted here to
 * UTF-16 char offsets once, right after parsing, so `source.slice()` and
 * `lineColOf` are both correct everywhere.
 */
import { execFileSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { resolve, sep } from "node:path"
import { tmpdir } from "node:os"
import { API } from "typescript/unstable/sync"
import { formatSyntaxKind } from "typescript/unstable/ast/utils"
import { skipTrivia } from "typescript/unstable/ast/scanner"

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

/** The TS 7 Go parser's `ast.Kind.String()` names two kinds differently from
 * the JS `formatSyntaxKind` used on the API client side; this map is the
 * complete divergence over the whole corpus + qadi core (T-P0-15 parity fuzz,
 * 157/157 files byte-identical with it in place). */
const KIND_NAME_COMPAT: Record<string, string> = {
  EndOfFileToken: "EndOfFile",
}

/** Kinds whose `text` the Go bridge carries (`main.go`'s `conv`). */
const TEXT_KINDS: ReadonlySet<string> = new Set([
  "Identifier",
  "StringLiteral",
  "NumericLiteral",
  "NoSubstitutionTemplateLiteral",
  "TemplateHead",
  "TemplateMiddle",
  "TemplateTail",
  "PrivateIdentifier",
  "BigIntLiteral",
  "RegularExpressionLiteral",
])

/** Minimal duck type of the TS 7 API's remote AST node — only the surface
 * this conversion touches (the full generated surface lives behind
 * `typescript/unstable/ast`). */
interface TsApiNode {
  readonly kind: number
  readonly pos: number
  readonly end: number
  readonly text?: string
  readonly types?: readonly TsApiNode[]
  readonly expression?: TsApiNode
  readonly typeArguments?: TsApiNode
  forEachChild(callback: (child: TsApiNode | undefined) => void): void
}

/** JNode conversion from a TS 7 API node. Offsets are UTF-16 chars already —
 * no byte→char pass. Two Go-AST compatibilities (T-P0-15): the IPC AST
 * exposes a bare-name heritage type as `ExpressionWithTypeArguments` →
 * `Identifier` where the Go AST keeps TS5's `TypeReference` wrapper, and
 * empty-string `text` is omitted exactly like Go's `json:"text,omitempty"`. */
function convTsApiNode(n: TsApiNode, source: string): JNode {
  const kind = KIND_NAME_COMPAT[formatSyntaxKind(n.kind)] ?? formatSyntaxKind(n.kind)
  const j: { kind: string; pos: number; end: number; text?: string; children?: JNode[] } = {
    kind,
    pos: skipTrivia(source, n.pos),
    end: n.end,
  }
  if (TEXT_KINDS.has(kind) && n.text) j.text = n.text
  const kids: JNode[] = []
  if (kind === "HeritageClause") {
    for (const t of n.types ?? []) {
      if (t.expression != null && formatSyntaxKind(t.expression.kind) === "Identifier") {
        const tkids: JNode[] = [convTsApiNode(t.expression, source)]
        if (t.typeArguments != null) tkids.push(convTsApiNode(t.typeArguments, source))
        kids.push({ kind: "TypeReference", pos: skipTrivia(source, t.expression.pos), end: t.expression.end, children: tkids })
      } else {
        kids.push(convTsApiNode(t, source))
      }
    }
  } else {
    n.forEachChild((c) => {
      if (c != null) kids.push(convTsApiNode(c, source))
    })
  }
  if (kids.length > 0) j.children = kids
  return j
}

/** One temp tsconfig per parsed file: `fixtures/tsconfig.json` only covers
 * `apps/**`, so an inferred/openFiles project would resolve ambiguously per
 * ancestor search — an explicit `files: [<file>]` project is deterministic
 * and parses identically regardless of where the file lives (verified:
 * corpus, negative corpus, qadi core). */
export function parseViaTsApi(fixturePath: string): ParsedFile {
  const source = readFileSync(fixturePath, "utf8")
  const abs = resolve(fixturePath)
  const dir = mkdtempSync(`${tmpdir()}${sep}tsl-parse-`)
  try {
    const tsconfig = resolve(dir, "tsconfig.json")
    writeFileSync(
      tsconfig,
      JSON.stringify({
        compilerOptions: { target: "esnext", module: "nodenext", moduleResolution: "nodenext", strict: true, allowImportingTsExtensions: true, noEmit: true, types: [] },
        files: [abs],
      }),
    )
    const api = new API({ cwd: process.cwd() })
    try {
      const snapshot = api.updateSnapshot({ openProjects: [tsconfig] })
      const sf = snapshot.getProject(tsconfig)?.program.getSourceFile(abs)
      if (sf === undefined) throw new Error(`tsapi parser did not load ${fixturePath}`)
      return { root: convTsApiNode(sf, source), source, lineStarts: buildLineStarts(source) }
    } finally {
      api.close()
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** The parse entry the legacy pipeline uses. `EL_PARSER=go` keeps the
 * pre-T-P0-15 bridge (the binary and sources stay in-tree until P7);
 * the default is the TS 7 API path, proven byte-identical over the whole
 * corpus + qadi core before the flip. */
export function parseFixture(fixturePath: string): ParsedFile {
  return process.env.EL_PARSER === "go" ? parseViaTsgo(fixturePath) : parseViaTsApi(fixturePath)
}
