import type { SourceSpan } from "@ts-lean/tsir"
import { idName, toCanonicalJson } from "@ts-lean/tsir"
import type { Translation } from "./translation.ts"

/** Source maps: Lean declaration <-> TypeScript span (T-P2-08, EL-COMP-004).
 *
 * One `ModuleSourceMap` per generated module. Each declaration the translator
 * places in the module's Lean text has an entry `{ lean, kind, tsirId, ts }`;
 * each declaration that did NOT reach Lean (refused by the front end, or
 * refused by the translator) is reported in `refused`, never silently absent.
 *
 * Where the TS span comes from (never recomputed, PITFALL of the task):
 *  - functions, constants and types: the TSIR declaration's own `span` (UTF-16
 *    offsets), carried on its outcome (`spanSource: "tsir"`). A type's is the
 *    top-level statement of a named type and, for a type the type mapper
 *    synthesizes (an inline object type, a literal union), the earliest site the
 *    front end synthesized it at (`tsir/0.10`, T-P0-27). A type whose TSIR has no
 *    span (a document of an older spelling) has `ts: null`, `spanSource: null`,
 *    counted by `summarize`;
 *  - refused declarations: the top-level statement span from the front end's
 *    census outcome (`span` of the golden manifest's `refused` rows).
 *
 * Determinism: entries sorted by Lean name, refused by tsirId; canonical JSON
 * (sorted keys, 2-space indent, trailing newline), no timestamps, no absolute
 * paths. */

export const SOURCE_MAP_VERSION = "tsl-map/1" as const

/** Where an entry's span comes from: the TSIR declaration's own `span` (every kind, since T-P0-27). */
export type SpanSource = "tsir"

export interface SourceMapEntry {
  /** Fully qualified Lean name, `TsLeanCorpus.<Module>.<name>`. */
  readonly lean: string
  readonly kind: "function" | "constant" | "type"
  readonly tsirId: string
  /** 1-based line of the declaration keyword in the Lean text the map was built from. */
  readonly leanLine: number
  /** The generated file that holds the declaration, when it is not the module's (`DeclarationOutcome.leanFile`, T-P6-413). */
  readonly leanFile?: string
  readonly ts: SourceSpan | null
  readonly spanSource: SpanSource | null
  /** A monomorphized instance's generic's source name (`tsir/0.11`, T-P4-17): its span is the generic's node, so the round
   * trip looks for this name in it, not the instance's `f__<key>`. Absent on every other entry. */
  readonly instanceOf?: string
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
  /** As `SourceMapEntry.leanFile`. */
  readonly leanFile?: string
}

export interface ModuleSourceMap {
  readonly version: typeof SOURCE_MAP_VERSION
  readonly module: string
  readonly entries: ReadonlyArray<SourceMapEntry>
  readonly refused: ReadonlyArray<RefusedEntry>
  /** The Lean names of the types that the translator made for the module, which no declaration of the program has (`ModuleOutcome.made`).
   * A theorem about a function can meet them. Absent where there are none. */
  readonly made?: ReadonlyArray<string>
}

export interface FrontRefusal {
  readonly decl: string
  readonly codes: ReadonlyArray<string>
  readonly span?: SourceSpan | undefined
}

/** What the translation does not hold about a module: the refusals the front end reported (every emitted or
 * translator-refused declaration's TSIR span is on its outcome). */
export interface FrontFacts {
  /** Manifest rows of this module (front-end refusals). */
  readonly refused: ReadonlyArray<FrontRefusal>
}

function bug(message: string): never {
  throw new Error(`ts-lean internal error: ${message}`)
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/** The tsl-map/1 map of one module of `t`, from its outcomes: an emitted declaration is an entry at its `leanLine`
 * with its `lean` name, a refused one is a translator refusal at its `leanLine` with its code and detail; the spans are
 * the outcomes' TSIR spans (a type's may be absent), and the front end's refusals come from `front`. Nothing is read back from the Lean text. Throws (internal error) when `module` is not a
 * module of `t` (a refused project has none), when a function or constant outcome has no span, or when two declarations
 * map to one Lean name. */
export function buildSourceMap(t: Translation, module: string, front: FrontFacts): ModuleSourceMap {
  if (!t.modules.has(module)) bug(`source map: module ${module} is not a module of the translation`)
  const entries: SourceMapEntry[] = []
  const refused: RefusedEntry[] = []
  const seen = new Set<string>()
  for (const outcome of t.declarations.values()) {
    if (outcome.module !== module) continue
    const ts = outcome.span ?? (outcome.kind === "type" ? null : bug(`source map: ${outcome.kind} ${outcome.id} has no TSIR span on its outcome`))
    const at = { leanLine: outcome.leanLine, ...(outcome.leanFile === undefined ? {} : { leanFile: outcome.leanFile }) }
    if (outcome.status === "refused") {
      refused.push({ tsirId: outcome.id, reporter: "translator", codes: [outcome.code], ts, message: outcome.detail, ...at })
      continue
    }
    if (seen.has(outcome.lean)) bug(`source map: two declarations map to the Lean name \`${outcome.lean}\``)
    seen.add(outcome.lean)
    entries.push({ lean: outcome.lean, kind: outcome.kind, tsirId: outcome.id, ...at, ts, spanSource: ts === null ? null : "tsir", ...(outcome.instanceOf === undefined ? {} : { instanceOf: outcome.instanceOf }) })
  }
  entries.sort((a, b) => (a.lean < b.lean ? -1 : a.lean > b.lean ? 1 : 0))
  for (const f of front.refused) {
    refused.push({ tsirId: f.decl, reporter: "front", codes: [...f.codes], ts: f.span ?? null })
  }
  refused.sort((a, b) => {
    const left = `${a.tsirId ?? ""}\u0000${a.reporter}\u0000${a.leanLine ?? 0}`
    const right = `${b.tsirId ?? ""}\u0000${b.reporter}\u0000${b.leanLine ?? 0}`
    return left < right ? -1 : left > right ? 1 : 0
  })
  const { made } = t.modules.get(module)!
  return { version: SOURCE_MAP_VERSION, module, entries, refused, ...(made === undefined ? {} : { made: [...made].sort() }) }
}

/** Canonical JSON of a map (the bytes committed as `<Module>.sourcemap.json`). */
export function renderSourceMap(map: ModuleSourceMap): string {
  return toCanonicalJson(map)
}

/** Forward lookup: the TS span of a Lean declaration (`null` when the name is
 * not in the map, or the declaration is a type whose TSIR carries no span). */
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

/** Whether `source` declares a type named `name` (an interface, type alias, enum or class declaration): the types whose
 * span is their own statement. Any other type of a map is one the front end synthesized. */
function declaresType(source: string, name: string): boolean {
  return new RegExp(`(?<![\\w$.])(?:interface|type|enum|class)\\s+${escapeRegExp(name)}(?![\\w$])`).test(source)
}

export interface RoundTripEnv {
  /** The Lean module name of the map's module (`ModuleOutcome.lean`): the namespace its entries live under. */
  readonly prefix: string
  /** TS source text of a repo-relative file under the corpus root, or `undefined`. */
  readonly readSource: (file: string) => string | undefined
  /** The Lean text the map was built from. */
  readonly leanFile: string
  /** The text of another generated file: an entry that names one is read there. */
  readonly readLean?: (file: string) => string | undefined
}

/** Verify a map against the real Lean text and the real TS sources.
 * Returns the problems (empty = the map round-trips):
 *  - every entry's Lean declaration exists at `leanLine` (and only once);
 *  - every span lies inside its source file, its line/column agree with the
 *    UTF-16 offsets, and its text names the declaration's TS identifier (a type
 *    the source does not declare by name is synthesized, and is exempt; a
 *    monomorphized instance's identifier is its generic's, `instanceOf`);
 *  - forward and reverse lookups agree for every spanned entry;
 *  - every translator refusal's Lean line holds its code;
 *  - every refused entry has a code, and a span unless it is a translator
 *    refusal outside any declaration. */
export function verifySourceMap(map: ModuleSourceMap, env: RoundTripEnv): string[] {
  const problems: string[] = []
  const own = env.leanFile.split("\n")
  const linesOf = (file: string | undefined): readonly string[] => (file === undefined ? own : (env.readLean?.(file) ?? "").split("\n"))
  const prefix = env.prefix
  const names = new Set<string>()
  for (const entry of map.entries) {
    if (names.has(entry.lean)) problems.push(`${entry.lean}: duplicate entry`)
    names.add(entry.lean)
    if (!entry.lean.startsWith(`${prefix}.`)) problems.push(`${entry.lean}: not under namespace ${prefix}`)
    const short = entry.lean.slice(prefix.length + 1)
    const line = linesOf(entry.leanFile)[entry.leanLine - 1]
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
    // A monomorphized instance's span is its generic's node: it spells the generic's name (`instanceOf`, T-P4-17).
    // A class-form service's static accessor `Tag.op` (EL-COMP-011 §10, T-P5-03b) is declared inside the class body: its
    // span spells the member `op`, the class name sits outside it.
    const declared = entry.instanceOf ?? idName(entry.tsirId).replace(/<.*$/, "")
    const dot = declared.lastIndexOf(".")
    const member = dot > 0 && dot < declared.length - 1 ? declared.slice(dot + 1) : declared
    const tsName = entry.kind === "type" || entry.instanceOf !== undefined ? declared : member
    // A function bound as `const f = (..) => ..` has the ARROW's span (TSIR
    // records the function node), so the identifier sits before the span on
    // its first line: accept the span's text extended back to that line start.
    // A type the source does not declare by its name is synthesized: its span is
    // a site where the front end synthesized it, which never spells that name.
    const lineStart = source.lastIndexOf("\n", ts.start - 1) + 1
    const text = source.slice(lineStart, ts.end)
    const named = entry.kind !== "type" || declaresType(source, tsName)
    if (named && !new RegExp(`(?<![\\w$])${escapeRegExp(tsName)}(?![\\w$])`).test(text)) problems.push(`${entry.lean}: span text does not mention \`${tsName}\``)
    if (leanToTs(map, entry.lean) !== ts) problems.push(`${entry.lean}: forward lookup disagrees`)
    const back = tsToLean(map, ts.file, ts.start)
    const contained = back?.ts !== undefined && back.ts !== null && back.ts.start >= ts.start && back.ts.end <= ts.end
    if (back === undefined || (back.lean !== entry.lean && !contained)) {
      problems.push(`${entry.lean}: reverse lookup at its own start finds ${back?.lean ?? "nothing"}`)
    }
  }
  for (const r of map.refused) {
    if (r.reporter === "translator" && r.leanLine !== undefined && r.codes.length > 0 && !(linesOf(r.leanFile)[r.leanLine - 1] ?? "").includes(r.codes[0]!)) {
      problems.push(`refused ${r.tsirId ?? "<none>"}: Lean line ${r.leanLine} does not hold ${r.codes[0]}`)
    }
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
