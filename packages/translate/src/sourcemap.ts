import type { SourceSpan, TsirModule } from "@ts-lean/tsir"
import { idName, toCanonicalJson } from "@ts-lean/tsir"
import { leanNames } from "./lean-names.ts"
import type { LeanNames } from "./lean-names.ts"
import { indexProgram } from "./program.ts"

/** Source maps: Lean declaration <-> TypeScript span (T-P2-08, EL-COMP-004).
 *
 * One `ModuleSourceMap` per generated module. Each declaration the translator
 * places in the module's Lean text has an entry `{ lean, kind, tsirId, ts }`;
 * each declaration that did NOT reach Lean (refused by the front end, or
 * refused by the translator) is reported in `refused`, never silently absent.
 *
 * Where the TS span comes from (never recomputed, PITFALL of the task):
 *  - functions and constants: the TSIR node's own `span` (UTF-16 offsets);
 *  - named types: the span of the top-level statement the front end reported
 *    for the declaration (`typeSpans`, from the golden manifest). TSIR type
 *    declarations carry NO span, and the ones the type mapper synthesizes
 *    (inline object types, literal unions) have no statement of their own:
 *    their entry has `ts: null`, `spanSource: null`. That is a recorded gap of
 *    the TSIR contract, counted by `summarize`, not a decision of this module;
 *  - refused declarations: the top-level statement span from the front end's
 *    census outcome (`span` of the golden manifest's `refused` rows).
 *
 * Determinism: entries sorted by Lean name, refused by tsirId; canonical JSON
 * (sorted keys, 2-space indent, trailing newline), no timestamps, no absolute
 * paths. */

export const SOURCE_MAP_VERSION = "tsl-map/1" as const

export type SpanSource = "tsir" | "statement"

export interface SourceMapEntry {
  /** Fully qualified Lean name, `TsLeanCorpus.<Module>.<name>`. */
  readonly lean: string
  readonly kind: "function" | "constant" | "type"
  readonly tsirId: string
  /** 1-based line of the declaration keyword in the Lean text the map was built from. */
  readonly leanLine: number
  readonly ts: SourceSpan | null
  readonly spanSource: SpanSource | null
}

export interface RefusedEntry {
  /** `null` only for a translator refusal comment outside any declaration. */
  readonly tsirId: string | null
  readonly reporter: "front" | "translator"
  readonly codes: ReadonlyArray<string>
  readonly ts: SourceSpan | null
  /** Translator refusals: the refusal comment, and its 1-based Lean line. */
  readonly message?: string
  readonly leanLine?: number
}

export interface ModuleSourceMap {
  readonly version: typeof SOURCE_MAP_VERSION
  readonly module: string
  readonly entries: ReadonlyArray<SourceMapEntry>
  readonly refused: ReadonlyArray<RefusedEntry>
}

export interface FrontRefusal {
  readonly decl: string
  readonly codes: ReadonlyArray<string>
  readonly span?: SourceSpan | undefined
}

export interface TypeStatementSpan {
  readonly decl: string
  readonly span: SourceSpan
}

export interface SourceMapInput {
  readonly module: TsirModule
  /** The root namespace the module's Lean text is spelled under (`Translation.root`). */
  readonly root: string
  /** The module's generated Lean text (the text `leanLine`s refer to). */
  readonly leanText: string
  /** Front-end refusals for THIS module (`v:`/`t:` decl ids). */
  readonly frontRefused?: ReadonlyArray<FrontRefusal>
  /** Statement spans of the module's type-only declarations. */
  readonly typeSpans?: ReadonlyArray<TypeStatementSpan>
}

function bug(message: string): never {
  throw new Error(`ts-lean internal error: ${message}`)
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/** 1-based line of the (single) top-level `def|structure|abbrev|opaque NAME`. */
function findDeclLine(lines: ReadonlyArray<string>, name: string, what: string): number {
  const pattern = new RegExp(`^\\s*(?:def|structure|abbrev|opaque|inductive)\\s+${escapeRegExp(name)}(?![\\w'.«»])`)
  const hits: number[] = []
  lines.forEach((line, index) => {
    if (pattern.test(line)) hits.push(index + 1)
  })
  if (hits.length !== 1) bug(`source map: ${what} \`${name}\` is declared ${hits.length} times in the Lean text (expected exactly once)`)
  return hits[0]!
}

const REFUSAL_COMMENT = /^\s*--\s*(TSL-E5\w*):\s*(.*)$/

/** Build the source map of one module. Throws (internal error) when a TSIR
 * declaration is neither placed in the Lean text nor reported refused: a map
 * that silently loses a declaration is the failure this task exists to stop. */
export function buildSourceMap(input: SourceMapInput): ModuleSourceMap {
  const { module: mod, leanText } = input
  const names = leanNames(indexProgram([mod]), input.root)
  const lines = leanText.split("\n")
  const typeSpanById = new Map((input.typeSpans ?? []).map((t) => [t.decl, t.span]))

  // Translator refusal comments, by Lean line.
  const comments: { line: number; code: string; message: string }[] = []
  lines.forEach((text, index) => {
    const m = REFUSAL_COMMENT.exec(text)
    if (m !== null) comments.push({ line: index + 1, code: m[1]!, message: m[2]! })
  })
  // A refused declaration is its refusal line in place of the `def`
  // (`refusal.ts`: `-- <code>: constant|function <name>: <detail>`).
  const refusedConstants = new Map<string, { line: number; code: string; message: string }>()
  for (const c of mod.constants) {
    const hit = comments.find((k) => k.message.startsWith(`constant ${c.name}: `))
    if (hit !== undefined) refusedConstants.set(c.id as string, hit)
  }
  const refusedFunctions = new Map<string, { line: number; code: string; message: string }>()
  for (const fn of mod.functions) {
    const hit = comments.find((k) => k.message.startsWith(`function ${fn.name}: `))
    if (hit !== undefined) refusedFunctions.set(fn.id as string, hit)
  }

  const entries: SourceMapEntry[] = []
  const refused: RefusedEntry[] = []
  const seen = new Set<string>()
  const push = (entry: SourceMapEntry): void => {
    if (seen.has(entry.lean)) bug(`source map: two declarations map to the Lean name \`${entry.lean}\``)
    seen.add(entry.lean)
    entries.push(entry)
  }

  for (const fn of mod.functions) {
    const hit = refusedFunctions.get(fn.id as string)
    if (hit !== undefined) {
      refused.push({ tsirId: fn.id as string, reporter: "translator", codes: [hit.code], ts: fn.span, message: hit.message, leanLine: hit.line })
      continue
    }
    const name = names.site(fn.id as string)
    push({ lean: names.ref(fn.id as string), kind: "function", tsirId: fn.id as string, leanLine: findDeclLine(lines, name, `function ${fn.id}`), ts: fn.span, spanSource: "tsir" })
  }
  for (const constant of mod.constants) {
    const hit = refusedConstants.get(constant.id as string)
    if (hit !== undefined) {
      refused.push({ tsirId: constant.id as string, reporter: "translator", codes: [hit.code], ts: constant.span, message: hit.message, leanLine: hit.line })
      continue
    }
    const name = names.site(constant.id as string)
    push({ lean: names.ref(constant.id as string), kind: "constant", tsirId: constant.id as string, leanLine: findDeclLine(lines, name, `constant ${constant.id}`), ts: constant.span, spanSource: "tsir" })
  }
  for (const decl of mod.types) {
    const name = names.site(decl.id as string, decl.k)
    const ts = typeSpanById.get(decl.id as string) ?? null
    push({ lean: names.ref(decl.id as string, decl.k), kind: "type", tsirId: decl.id as string, leanLine: findDeclLine(lines, name, `type ${decl.id}`), ts, spanSource: ts === null ? null : "statement" })
  }
  entries.sort((a, b) => (a.lean < b.lean ? -1 : a.lean > b.lean ? 1 : 0))

  // Other translator refusal comments (inside a function body): attribute to
  // the nearest preceding declaration.
  const accounted = new Set([...refusedConstants.values(), ...refusedFunctions.values()].map((c) => c.line))
  const byLine = [...entries].sort((a, b) => a.leanLine - b.leanLine)
  for (const comment of comments) {
    if (accounted.has(comment.line)) continue
    let owner: SourceMapEntry | undefined
    for (const entry of byLine) if (entry.leanLine < comment.line) owner = entry
    refused.push({ tsirId: owner?.tsirId ?? null, reporter: "translator", codes: [comment.code], ts: owner?.ts ?? null, message: comment.message, leanLine: comment.line })
  }
  for (const f of input.frontRefused ?? []) {
    refused.push({ tsirId: f.decl, reporter: "front", codes: [...f.codes], ts: f.span ?? null })
  }
  refused.sort((a, b) => {
    const left = `${a.tsirId ?? ""}\u0000${a.reporter}\u0000${a.leanLine ?? 0}`
    const right = `${b.tsirId ?? ""}\u0000${b.reporter}\u0000${b.leanLine ?? 0}`
    return left < right ? -1 : left > right ? 1 : 0
  })
  return { version: SOURCE_MAP_VERSION, module: mod.path, entries, refused }
}

/** Canonical JSON of a map (the bytes committed as `<Module>.sourcemap.json`). */
export function renderSourceMap(map: ModuleSourceMap): string {
  return toCanonicalJson(map)
}

/** Forward lookup: the TS span of a Lean declaration (`null` when the name is
 * not in the map, or the declaration is a span-less synthesized type). */
export function leanToTs(map: ModuleSourceMap, lean: string): SourceSpan | null {
  return map.entries.find((e) => e.lean === lean)?.ts ?? null
}

/** Reverse lookup: the innermost mapped declaration whose span contains the
 * UTF-16 offset `offset` of `file` (a proof failure at a TS position finds
 * its Lean declaration). Ties resolve to the smallest span, then Lean name. */
export function tsToLean(map: ModuleSourceMap, file: string, offset: number): SourceMapEntry | undefined {
  let best: SourceMapEntry | undefined
  for (const entry of map.entries) {
    const ts = entry.ts
    if (ts === null || ts.file !== file || offset < ts.start || offset >= ts.end) continue
    if (best === undefined || best.ts === null || ts.end - ts.start < best.ts.end - best.ts.start) best = entry
  }
  return best
}

export interface MapTotals {
  readonly functions: number
  readonly constants: number
  readonly types: number
  readonly typesWithSpan: number
  readonly typesWithoutSpan: number
  readonly refusedFront: number
  readonly refusedTranslator: number
}

export function summarize(maps: ReadonlyArray<ModuleSourceMap>): MapTotals {
  let functions = 0
  let constants = 0
  let types = 0
  let typesWithSpan = 0
  let refusedFront = 0
  let refusedTranslator = 0
  for (const map of maps) {
    for (const e of map.entries) {
      if (e.kind === "function") functions++
      else if (e.kind === "constant") constants++
      else {
        types++
        if (e.ts !== null) typesWithSpan++
      }
    }
    for (const r of map.refused) {
      if (r.reporter === "front") refusedFront++
      else refusedTranslator++
    }
  }
  return { functions, constants, types, typesWithSpan, typesWithoutSpan: types - typesWithSpan, refusedFront, refusedTranslator }
}

/** UTF-16 offset -> 1-based line/column, TypeScript's line-break rules. */
export function positionOf(text: string, offset: number): { line: number; column: number } {
  let line = 1
  let lineStart = 0
  for (let i = 0; i < offset && i < text.length; i++) {
    const c = text.charCodeAt(i)
    if (c === 13 && text.charCodeAt(i + 1) === 10) continue
    if (c === 10 || c === 13 || c === 0x2028 || c === 0x2029) {
      line++
      lineStart = i + 1
    }
  }
  return { line, column: offset - lineStart + 1 }
}

export interface RoundTripEnv {
  /** The names the map was built with. */
  readonly names: LeanNames
  /** TS source text of a repo-relative file under the corpus root, or `undefined`. */
  readonly readSource: (file: string) => string | undefined
  /** The Lean text the map was built from. */
  readonly leanText: string
}

/** Verify a map against the real Lean text and the real TS sources.
 * Returns the problems (empty = the map round-trips):
 *  - every entry's Lean declaration exists at `leanLine` (and only once);
 *  - every span lies inside its source file, its line/column agree with the
 *    UTF-16 offsets, and its text names the declaration's TS identifier;
 *  - forward and reverse lookups agree for every spanned entry;
 *  - every refused entry has a code, and a span unless it is a translator
 *    refusal outside any declaration. */
export function verifySourceMap(map: ModuleSourceMap, env: RoundTripEnv): string[] {
  const problems: string[] = []
  const lean = env.leanText.split("\n")
  const prefix = env.names.module(map.module).lean
  const names = new Set<string>()
  for (const entry of map.entries) {
    if (names.has(entry.lean)) problems.push(`${entry.lean}: duplicate entry`)
    names.add(entry.lean)
    if (!entry.lean.startsWith(`${prefix}.`)) problems.push(`${entry.lean}: not under namespace ${prefix}`)
    const short = entry.lean.slice(prefix.length + 1)
    const line = lean[entry.leanLine - 1]
    if (line === undefined || !new RegExp(`^\\s*(?:def|structure|abbrev|opaque|inductive)\\s+${escapeRegExp(short)}(?![\\w'.«»])`).test(line)) {
      problems.push(`${entry.lean}: Lean line ${entry.leanLine} does not declare it`)
    }
    const ts = entry.ts
    if (ts === null) {
      if (entry.kind !== "type") problems.push(`${entry.lean}: ${entry.kind} has no TS span`)
      continue
    }
    if (ts.file !== map.module) problems.push(`${entry.lean}: span file ${ts.file} is not the module ${map.module}`)
    const source = env.readSource(ts.file)
    if (source === undefined) {
      problems.push(`${entry.lean}: TS source ${ts.file} not found`)
      continue
    }
    if (!(ts.start >= 0 && ts.start < ts.end && ts.end <= source.length)) {
      problems.push(`${entry.lean}: span [${ts.start}, ${ts.end}) outside ${ts.file} (${source.length} UTF-16 units)`)
      continue
    }
    const at = positionOf(source, ts.start)
    if (at.line !== ts.line || at.column !== ts.column) {
      problems.push(`${entry.lean}: span says ${ts.line}:${ts.column} but offset ${ts.start} is ${at.line}:${at.column}`)
    }
    const tsName = idName(entry.tsirId).replace(/<.*$/, "")
    // A function bound as `const f = (..) => ..` has the ARROW's span (TSIR
    // records the function node), so the identifier sits before the span on
    // its first line: accept the span's text extended back to that line start.
    const lineStart = source.lastIndexOf("\n", ts.start - 1) + 1
    const text = source.slice(lineStart, ts.end)
    if (!new RegExp(`(?<![\\w$])${escapeRegExp(tsName)}(?![\\w$])`).test(text)) problems.push(`${entry.lean}: span text does not mention \`${tsName}\``)
    if (leanToTs(map, entry.lean) !== ts) problems.push(`${entry.lean}: forward lookup disagrees`)
    const back = tsToLean(map, ts.file, ts.start)
    const contained = back?.ts !== undefined && back.ts !== null && back.ts.start >= ts.start && back.ts.end <= ts.end
    if (back === undefined || (back.lean !== entry.lean && !contained)) {
      problems.push(`${entry.lean}: reverse lookup at its own start finds ${back?.lean ?? "nothing"}`)
    }
  }
  for (const r of map.refused) {
    if (r.codes.length === 0) problems.push(`refused ${r.tsirId ?? "<none>"}: no code`)
    if (r.ts === null && r.tsirId !== null) problems.push(`refused ${r.tsirId}: no TS span`)
    if (r.ts !== null) {
      const source = env.readSource(r.ts.file)
      if (source === undefined || r.ts.end > source.length || r.ts.start >= r.ts.end) problems.push(`refused ${r.tsirId}: span outside ${r.ts.file}`)
      else {
        const at = positionOf(source, r.ts.start)
        if (at.line !== r.ts.line || at.column !== r.ts.column) problems.push(`refused ${r.tsirId}: span line/column disagree with the offset`)
      }
    }
  }
  return problems
}
