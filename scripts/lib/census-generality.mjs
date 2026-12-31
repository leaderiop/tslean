/**
 * Generality census (T-P6-02): the pure half of `tsl-census.mjs --corpus
 * generality`. No I/O and no child processes here (tests/census-generality.test.ts
 * runs it in the unit project): the runner in tsl-census.mjs measures each
 * vendored library through the real CLI (`ts-lean extract --json`) and the
 * real translator, then hands the measurements to {@link generalityCensus}.
 *
 * The libraries fall in two groups given as data ({@link GENERALITY_GROUPS},
 * T-P6-29, D-13 §7): `scored` (the D-13 corpus: TSL-C3, the code ranking and
 * the construct gaps are computed over it alone) and `controls` (measured and
 * reported, never scored; their hard expectation is 0 declarations extracted
 * from unchecked input). Every library also gets a type-input line
 * ({@link typeInputOf}), and the retired rows are frozen in `retired.md`
 * ({@link RETIRED}, {@link renderRetiredReport}).
 *
 * What it computes, per library and over the scored corpus:
 *   - TSL-C3 as D-32 counts it (T-P6-320; `census-score.mjs`): of the functions,
 *     constants and own class members, how many are at level L3;
 *   - the front-end outcomes (extracted / type-only / re-export / refused) and
 *     beside the score the older count (T-P6-33, H-15;
 *     `packages/cli/src/tsl-c3.ts`, shared with `ts-lean verify`): declarations
 *     extracted, translated and Lean-typechecked over every outcome but
 *     re-exports, type-only outcomes on their own line. The stages come from
 *     `ts-lean verify --project` on the library (its `tsl-report/1` rows and
 *     TSIR manifest); the census also counts verify's own way from them and
 *     fails when the two differ ({@link censusViolations});
 *   - the extracted declarations that rest on a located realm.5, realm.6, realm.7 or
 *     realm.8 reliance (T-P6-59, D-17; {@link realmRelianceOf}), next to the
 *     score and never part of it;
 *   - the translation of what was extracted: emitted / refused by the
 *     translator, for values (functions and constants) and types;
 *   - the refusal-code ranking (declarations refused per code);
 *   - the construct-gap ranking: each refusal diagnostic is grouped by code,
 *     then by CONSTRUCT ({@link constructOf}: the diagnostic's detail with the
 *     program's own names taken out), and every group is classed as
 *       `consequence` — the refusal reports that ANOTHER declaration was
 *                       refused (TSL-E217, TSL-E507, a reference to a program
 *                       declaration that was not collected), never a construct;
 *       `idiom`       — the construct key is still project-specific after
 *                       placeholdering: it names one of the program's own
 *                       declarations ({@link projectNamesIn}). Growing the
 *                       extractor for it would match that project's names,
 *                       which ADR-EL-001 forbids;
 *       `construct`   — everything else: a TypeScript language construct, a
 *                       checker type shape or a built-in (ADR-EL-001 §Decision
 *                       names all three as the permitted growth).
 *     The number of libraries a group appears in is NOT the class: this corpus
 *     has one checked TypeScript library with types of its own (luxon is
 *     unchecked JavaScript, compare-versions 245 lines), so a library-count rule
 *     would class every type-level construct as an idiom. It is reported (the
 *     per-library columns) and breaks ties in the ranking.
 *     Only `construct` groups are task candidates (T-P6-02 Instructions 1).
 *
 * Determinism: no clock, no absolute path, every list sorted by a total order.
 */

import { idModule, idName } from "../../packages/tsir/src/ids.ts"
import { combineTslC3, outcomeDeclarations, realmReliance, realmRelianceFigure, realmRelianceLine, reportDeclarations, scoreValidity, tslC3, tslC3Line } from "../../packages/cli/src/tsl-c3.ts"
import { againstNodeLine, againstNodeOf, againstNodeViolations } from "./census-against-node.mjs"
import { renderScore, scoreOf, scoreViolations, totalScore } from "./census-score.mjs"

export const GENERALITY_CENSUS_VERSION = "tsl-census-generality/6"

/**
 * The census groups, as DATA (T-P6-29, D-13 §7): never inferred from a
 * library's results. `scored` is the D-13 corpus, the only libraries TSL-C3 is
 * measured over. `controls` stay vendored and are measured, never scored: their
 * hard expectation is 0 declarations extracted from unchecked input. A vendored
 * tree listed in neither group, or a listed one that is not vendored, fails the
 * census (Pitfall: a future vendored tree is never scored by accident).
 */
export const GENERALITY_GROUPS = Object.freeze({
  scored: Object.freeze(["std-semver@f834d02", "tempo@e80e7f2", "zod@ca42965"]),
  controls: Object.freeze(["compare-versions@497a7e0", "luxon@4262a38"]),
})

/** The strict family (ADR-EL-006 clause (a)): on under `strict: true` unless set `false` one by one. */
export const STRICT_FAMILY_FLAGS = Object.freeze([
  "alwaysStrict",
  "noImplicitAny",
  "noImplicitThis",
  "strictBindCallApply",
  "strictBuiltinIteratorReturn",
  "strictFunctionTypes",
  "strictNullChecks",
  "strictPropertyInitialization",
  "useUnknownInCatchVariables",
])

/** The two flags clause (e) handles per construct (D-13 §3), and the site code T-P6-27 allocated for them. */
export const CLAUSE_E_FLAGS = Object.freeze(["exactOptionalPropertyTypes", "noUncheckedIndexedAccess"])
export const CLAUSE_E_CODE = "TSL-E246"

/** The `any` refusal whose message detail names the origin (T-P6-04). */
export const ANY_CODE = "TSL-E100"

const JAVASCRIPT_FILE = /\.[cm]?jsx?$/

/**
 * The last scored rows of the retired libraries (D-13 §7), frozen exactly as
 * committed in `.reports/tsl/census/generality/census.json` at `11abcc5b`
 * (copied, never re-measured; zod's row is kept because the corpus rate
 * 19/617 includes it, and zod stays scored).
 */
export const RETIRED = Object.freeze({
  commit: "11abcc5b",
  censusVersion: "tsl-census-generality/0",
  retiredLibraries: Object.freeze(["compare-versions@497a7e0", "luxon@4262a38"]),
  summary: { libraries: 3, measured: 3, declarations: 617, extracted: 19, typeOnly: 16, reexport: 21, refused: 561, values: { extracted: 19, emitted: 17, refused: 2 }, types: { typeOnly: 16, emitted: 4, refused: 0 }, extractionRate: 0.0308, valueTranslationRate: 0.8947 },
  libraries: [
    { name: "compare-versions@497a7e0", project: "fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json", problem: null, declarations: 21, extracted: 1, typeOnly: 1, reexport: 5, refused: 14, extractionRate: 0.0476, errorDiagnostics: 14, unattributedDiagnostics: 0, translation: { values: { extracted: 1, emitted: 1, refused: 0 }, types: { typeOnly: 1, emitted: 0, refused: 0 }, valueRate: 1 } },
    { name: "luxon@4262a38", project: "fixtures/generality/luxon@4262a38/tsconfig.ts-lean.json", problem: null, declarations: 292, extracted: 13, typeOnly: 0, reexport: 1, refused: 278, extractionRate: 0.0445, errorDiagnostics: 289, unattributedDiagnostics: 0, translation: { values: { extracted: 13, emitted: 11, refused: 2 }, types: { typeOnly: 0, emitted: 0, refused: 0 }, valueRate: 0.8462 } },
    { name: "zod@ca42965", project: "fixtures/generality/zod@ca42965/tsconfig.ts-lean.json", problem: null, declarations: 304, extracted: 5, typeOnly: 15, reexport: 15, refused: 269, extractionRate: 0.0164, errorDiagnostics: 363, unattributedDiagnostics: 0, translation: { values: { extracted: 5, emitted: 5, refused: 0 }, types: { typeOnly: 15, emitted: 4, refused: 0 }, valueRate: 1 } },
  ],
})

const byString = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

/** Codes that report the refusal of another declaration, never a construct of
 * the refused one: TSL-E217 (front end: uses a declaration that is not
 * extracted), TSL-E507 (translator: uses a declaration the translator
 * refused). TSL-E213 on a program name that was not collected and TSL-E244
 * (module state that unextracted code can change) are classed by message in
 * {@link isConsequence}. */
export const CONSEQUENCE_CODES = Object.freeze(["TSL-E217", "TSL-E507"])

/** Whether a refusal diagnostic reports another declaration's refusal. */
export function isConsequence(code, message) {
  if (CONSEQUENCE_CODES.includes(code)) return true
  // A reference to a program declaration that is not collected (it was refused,
  // or is a class/namespace the front end does not collect): an ambient name and
  // the global object are a built-in gap, and a call that the model has no form
  // for is one of the front end; they stay constructs.
  if (code === "TSL-E213") return !/ambient declaration|: a call of |is the global object/.test(message)
  // State written by code the model does not run: the unextracted code is a
  // refused declaration of the program.
  if (code === "TSL-E244") return true
  return false
}

const NAME = "[A-Za-z_$][\\w$]*"
// Backticked words that name a construct (a keyword, a type), not a program name.
const KEYWORDS = new Set([
  "any", "unknown", "never", "void", "null", "undefined", "symbol", "bigint", "object", "this",
  "var", "let", "const", "new", "in", "delete", "typeof", "instanceof", "yield", "await", "using",
  "arguments", "eval", "with", "switch", "case", "default", "break", "continue", "finally", "try", "catch",
  "return", "string", "number", "boolean", "function", "Record<string, V>",
])

/** Split a type text at its top-level `sep` (outside <>, (), [], {} and quotes). */
function splitTop(text, sep) {
  const parts = []
  let depth = 0
  let quote = null
  let start = 0
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i]
    if (quote !== null) {
      if (c === quote) quote = null
      continue
    }
    if (c === '"' || c === "'") quote = c
    else if ("<([{".includes(c)) depth += 1
    else if (">)]}".includes(c) && text[i - 1] !== "=") depth = Math.max(0, depth - 1)
    else if (c === sep && depth === 0) {
      parts.push(text.slice(start, i).trim())
      start = i + 1
    }
  }
  parts.push(text.slice(start).trim())
  return parts.filter((p) => p !== "")
}

/** A type text (`string | number`, `undefined | null | …`, `A & { … }`) by the
 * kinds of its members, so one construct is one key whatever the program's types. */
function typeShape(text) {
  const members = splitTop(text, "|")
  const primitive = /^(string|number|boolean|bigint|symbol|true|false|"[^"]*"|'[^']*'|`[^`]*`|-?\d[\d.e+-]*)$/
  const kindOf = (m) => {
    if (m === "null") return "null"
    if (m === "undefined" || m === "void") return "undefined"
    if (primitive.test(m)) return "primitive"
    if (splitTop(m, "&").length > 1) return "intersection"
    if (/\[\]$/.test(m) || /^(readonly )?\[/.test(m) || /^(Readonly)?Array</.test(m)) return "array"
    if (/=>/.test(m)) return "function"
    return "object"
  }
  if (members.length < 2) return members.length === 1 && kindOf(members[0]) === "intersection" ? "intersection type" : null
  return `union of ${[...new Set(members.map(kindOf))].sort(byString).join(", ")} members`
}

// Words that follow `class`, `type`, … in a detail and are not a program name.
const NOT_NAMES = new Set(["parameter", "parameters", "is", "does", "not", "has", "member", "members", "declaration", "alias", "argument", "arguments", "of", "with", "that", "names", "reads", "body"])

/**
 * The construct a refusal diagnostic names: the code's detail clause (the text
 * after the code's own title), cut at its explanation, with the program's own
 * names (declaration ids, identifiers, union member types) replaced by
 * placeholders. Built-in names stay (an ambient `parseInt`, `new TypeError`):
 * the built-in is the construct.
 */
export function constructOf(code, message) {
  let text = String(message).replace(/\s+/g, " ").trim()
  // A field refusal wraps the field type's diagnostic: the construct is the field type's.
  const field = new RegExp(`^(?:interface|type|class) ${NAME} is refused, field ${NAME}: (.*)$`).exec(text)
  if (field !== null) text = field[1]
  // The code's title is the text before the first ": "; the detail follows.
  const colon = text.indexOf(": ")
  let detail = colon >= 0 ? text.slice(colon + 2) : text
  // A detail that is a type text (`string | number`, `undefined | null | …`, `A & { … }`): its member kinds.
  const typeText = detail.split(" — ")[0]
  if (/^\S+ \| /.test(typeText) || (/^TSL-E1\d\d$/.test(code) && / [|&] /.test(typeText))) {
    const shape = typeShape(typeText)
    if (shape !== null) return shape
  }
  // Cut the explanation: " — …", a parenthesised aside, a further ": …".
  for (const sep of [" — ", " (", ": ", "; "]) {
    const at = detail.indexOf(sep)
    if (at > 0) detail = detail.slice(0, at)
  }
  detail = detail.trim()
  const ambient = /names an ambient declaration/.test(detail)
  detail = detail
    .replace(/v:[^\s,;)]+/g, "<decl>")
    .replace(/ at line \d+/g, "") // where a refusal of an update found its reason (T-P6-330)
    .replace(/`([^`]*)`/g, (_m, inner) => {
      // A keyword or a built-in member (`Map#clear`, `RegExp#test`) is the construct; a keyword
      // before a program name (`let x`) keeps the keyword. An operator holds no letter or digit.
      if (KEYWORDS.has(inner) || /^[^\w$\s"'`]+$/.test(inner) || new RegExp(`^${NAME}#${NAME}$`).test(inner)) return `\`${inner}\``
      const lead = new RegExp(`^(${NAME}) ${NAME}$`).exec(inner)
      return lead !== null && KEYWORDS.has(lead[1]) ? `\`${lead[1]} <name>\`` : "`<name>`"
    })
  if (!ambient) {
    detail = detail
      .replace(new RegExp(`\\b(class|callee|identifier|namespace|function|parameter of|the initializer of|the function|enum|interface|type) (${NAME}(?:\\.${NAME})*)`, "g"), (m, kw, name) => (NOT_NAMES.has(name) ? m : `${kw} <name>`))
      .replace(new RegExp(`^(${NAME}) (holds|is generic|is mutable)`), "<name> $2")
      .replace(new RegExp(`^module-level (${NAME})\\b`), "module-level <name>")
  }
  return detail === "" ? text : detail
}

/** The program's own declaration names, from its outcome ids
 * (`v:src/a.ts#parse`, `t:src/c.ts#C`, `v:src/c.ts#C.m` → `parse`, `C`): the
 * top-level name of every declaration it defines (a re-export defines none). */
export function programNames(outcomes) {
  const names = new Set()
  for (const o of outcomes) {
    if (o.status === "reexport") continue
    const id = String(o.decl)
    if (idModule(id) === undefined) continue
    const top = idName(id).split(".")[0]
    if (new RegExp(`^${NAME}$`).test(top)) names.add(top)
  }
  return names
}

/**
 * The program declaration names a construct key still holds after
 * placeholdering, sorted: the key is then project-specific, one project's
 * idiom (ADR-EL-001). Only CODE slots are read (a backticked text, the name
 * after `new`, `callee`, `identifier`, `class`, `type`, … and the receiver of
 * a built-in member `X#y`), never the key's English words: zod declares
 * `string`, `literal`, `union`, which are also words of construct keys. A
 * keyword is never a program name.
 */
export function projectNamesIn(construct, names) {
  const slots = []
  const key = String(construct).replace(/<[^<>]*>/g, " ")
  // In a backticked text a built-in member `X#y` counts by its receiver only.
  for (const m of key.matchAll(/`([^`]*)`/g)) slots.push(...m[1].replace(new RegExp(`(${NAME})#${NAME}`, "g"), "$1").split(/[^\w$]+/))
  for (const m of key.matchAll(new RegExp(`\\b(?:new|callee|identifier|class|type|interface|enum|namespace|function|module-level) (${NAME}(?:\\.${NAME})*)`, "g"))) slots.push(...m[1].split("."))
  for (const m of key.matchAll(new RegExp(`(${NAME})#${NAME}`, "g"))) slots.push(m[1])
  return [...new Set(slots.filter((w) => w !== "" && !KEYWORDS.has(w) && !NOT_NAMES.has(w) && names.has(w)))].sort(byString)
}

/** The refused outcome a diagnostic belongs to: the refused declaration of the
 * same file whose span holds the diagnostic's start (the innermost when spans
 * nest). `null` when none holds it (a diagnostic outside every declaration). */
function ownerOf(diagnostic, refusedByFile) {
  const rows = refusedByFile.get(diagnostic.span?.file) ?? []
  let best = null
  for (const o of rows) {
    if (o.span.start <= diagnostic.span.start && diagnostic.span.start < Math.max(o.span.end, o.span.start + 1)) {
      if (best === null || o.span.end - o.span.start < best.span.end - best.span.start) best = o
    }
  }
  return best
}

const rate = (n, d) => (d === 0 ? 0 : Number((n / d).toFixed(4)))

/**
 * TSL-C3 of one measured library (pure; T-P6-33, H-15): counted from the
 * census's front-end outcomes with the stages of verify's report rows, and
 * again verify's own way (`reportDeclarations`: its manifest and rows). Both
 * go through the one `tslC3`; `verifyAgrees` is false when the two differ,
 * and the census then fails (every count but `reexports`, which verify's
 * TSIR never lists). The `verify: TSL-C3` line the tool printed must also be
 * the census's count, word for word (`verifyPrinted` holds it when it is not).
 * `tslC3: null` when verify was not run.
 */
export function endToEndOf(lib) {
  if (lib.verify === undefined || lib.verify === null) return { tslC3: null, verifyAgrees: null }
  const census = tslC3(outcomeDeclarations(lib.outcomes, lib.verify.declarations))
  const verify = tslC3(reportDeclarations(lib.verify.manifest, lib.verify.declarations))
  // Re-exports are outside the denominator and verify's TSIR never lists them: every other count must match.
  const counted = ({ reexports: _reexports, ...rest }) => JSON.stringify(rest)
  const countsAgree = counted(census) === counted(verify)
  // The number the tool itself prints (its `verify: TSL-C3` stdout line) must be the census's count too:
  // recounting verify's way from its files on disk alone never sees what `ts-lean verify` reports.
  const printed = typeof lib.verify.printed === "string" ? lib.verify.printed : null
  const printedAgrees = printed === `verify: ${tslC3Line(census)}`
  const agrees = countsAgree && printedAgrees
  return { tslC3: census, verifyAgrees: agrees, ...(countsAgree ? {} : { verifyTslC3: verify }), ...(printedAgrees ? {} : { verifyPrinted: printed }) }
}

/**
 * The located realm reliances of one measured library (pure; T-P6-59, D-17): how many extracted declarations rest on
 * one, counted from the census's own extraction through the one `realmReliance` that `ts-lean verify` counts with. The
 * `verify: realm reliances` line the tool printed must be this count, word for word; `verifyPrintedRealm` holds it when
 * it is not (`null`: no such line), and the census then fails. A library verify was not run on has no line to compare.
 */
export function realmRelianceOf(lib) {
  const count = realmReliance(outcomeDeclarations(lib.outcomes, []), lib.realmReliances)
  if (lib.verify === undefined || lib.verify === null) return { realmReliance: count }
  const printed = lib.verify.printedRealm ?? null
  return { realmReliance: count, ...(printed === `verify: ${realmRelianceLine(count)}` ? {} : { verifyPrintedRealm: printed }) }
}

/**
 * The rows, totals and gap ranking of one group of measured libraries (pure).
 *
 * @param {readonly {
 *   name: string,                       // the vendored directory name, `<lib>@<sha>`
 *   project: string,                    // the tsconfig, relative to the repository
 *   problem: string | null,             // the project was refused (extract exit 2): the stable reason; nothing measured
 *   outcomes: readonly {decl: string, status: string, codes: readonly string[], span: {file: string, start: number, end: number}}[],
 *   diagnostics: readonly {code: string, category: string, message: string, span: {file: string, start: number}}[],
 *   translation: readonly {id: string, kind: string, status: "emitted" | "refused", code?: string, detail?: string}[] | null,
 *   realmReliances: readonly {decl: string, assumption: string}[],  // the located realm reliances of the TSIR manifest extract wrote
 *   classMembers?: readonly import("../../packages/cli/src/tsl-c3.ts").WrittenMembers[],  // the members its classes write, of the same manifest
 *   generics?: readonly {decl: string, instances: readonly string[]}[],  // its generic functions with their instances, of the same manifest
 *   verify?: {manifest: {refused: {decl: string}[], typeSpans: {decl: string}[]}, declarations: {id: string, extraction: {status: string}, translation: {status: string}, build: string}[], printed: string | null, printedRealm: string | null} | null,
 *                                       // `ts-lean verify --project` on the library: its TSIR manifest, report rows and the
 *                                       // `verify: TSL-C3` and `verify: realm reliances` lines it printed (null: none) (verify null: not run)
 *   againstNode?: object | null,         // what `compareProjectWithNode` says of the library's values (T-P6-314); null: not compared
 * }[]} libraries
 */
function measureLibraries(libraries, validity) {
  const libs = [...libraries].sort((a, b) => byString(a.name, b.name))
  const groups = new Map()
  const group = (stage, code, construct, consequence) => {
    const key = `${stage}\u0000${code}\u0000${construct}`
    if (!groups.has(key)) groups.set(key, { stage, code, construct, consequence, diagnostics: 0, decls: new Map(), examples: new Map() })
    return groups.get(key)
  }
  const codeRows = new Map()
  /** The row of a refused project ends after `problem`.
   * @type {{ name: string, project: string, problem: string | null, declarations?: number, extracted?: number, tslC3?: import("../../packages/cli/src/tsl-c3.ts").TslC3 | null, realmReliance?: import("../../packages/cli/src/tsl-c3.ts").RealmReliance, verifyAgrees?: boolean | null, unattributedDiagnostics?: number, translation?: { values: Record<string, number>, types: Record<string, number>, valueRate: number } | null, [figure: string]: unknown }[]} */
  const libraryRows = []
  const namesByLib = new Map()
  const totals = { declarations: 0, extracted: 0, typeOnly: 0, reexport: 0, refused: 0, values: { extracted: 0, emitted: 0, refused: 0 }, types: { typeOnly: 0, emitted: 0, refused: 0 } }

  for (const lib of libs) {
    if (lib.problem !== null) {
      libraryRows.push({ name: lib.name, project: lib.project, problem: lib.problem })
      continue
    }
    namesByLib.set(lib.name, programNames(lib.outcomes))
    const count = (s) => lib.outcomes.filter((o) => o.status === s).length
    const refusedRows = lib.outcomes.filter((o) => o.status === "refused")
    const refusedByFile = new Map()
    for (const o of refusedRows) {
      if (!refusedByFile.has(o.span.file)) refusedByFile.set(o.span.file, [])
      refusedByFile.get(o.span.file).push(o)
    }
    // Front-end refusals: every error diagnostic, grouped by code then construct.
    let unattributed = 0
    for (const d of lib.diagnostics) {
      if (d.category !== "error") continue
      const owner = ownerOf(d, refusedByFile)
      if (owner === null) unattributed += 1
      const g = group("extract", d.code, constructOf(d.code, d.message), isConsequence(d.code, d.message))
      g.diagnostics += 1
      if (!g.decls.has(lib.name)) g.decls.set(lib.name, new Set())
      const declId = owner?.decl ?? `${d.span.file}@${d.span.start}`
      g.decls.get(lib.name).add(declId)
      const ex = g.examples.get(lib.name)
      const exNew = { decl: declId, message: d.message }
      if (ex === undefined || byString(`${exNew.decl}\u0000${exNew.message}`, `${ex.decl}\u0000${ex.message}`) < 0) g.examples.set(lib.name, exNew)
    }
    for (const o of refusedRows) {
      for (const code of new Set(o.codes)) {
        if (!codeRows.has(code)) codeRows.set(code, new Map())
        const m = codeRows.get(code)
        m.set(lib.name, (m.get(lib.name) ?? 0) + 1)
      }
    }
    // Translation of what was extracted.
    const tr = lib.translation ?? []
    const trById = new Map(tr.map((t) => [t.id, t]))
    const valueIds = lib.outcomes.filter((o) => o.status === "extracted").map((o) => o.decl)
    const typeIds = lib.outcomes.filter((o) => o.status === "typeOnly").map((o) => o.decl)
    const tally = (ids) => {
      const uniq = [...new Set(ids)]
      return { emitted: uniq.filter((id) => trById.get(id)?.status === "emitted").length, refused: uniq.filter((id) => trById.get(id)?.status === "refused").length }
    }
    const values = { extracted: valueIds.length, ...tally(valueIds) }
    const types = { typeOnly: typeIds.length, ...tally(typeIds) }
    for (const t of [...tr].sort((a, b) => byString(a.id, b.id))) {
      if (t.status !== "refused") continue
      const g = group("translate", t.code, constructOf(t.code, t.detail ?? ""), isConsequence(t.code, t.detail ?? ""))
      g.diagnostics += 1
      if (!g.decls.has(lib.name)) g.decls.set(lib.name, new Set())
      g.decls.get(lib.name).add(t.id)
      if (!g.examples.has(lib.name)) g.examples.set(lib.name, { decl: t.id, message: t.detail ?? "" })
      if (!codeRows.has(t.code)) codeRows.set(t.code, new Map())
      codeRows.get(t.code).set(lib.name, (codeRows.get(t.code).get(lib.name) ?? 0) + 1)
    }
    const compared = againstNodeOf(lib)
    const row = {
      name: lib.name,
      project: lib.project,
      problem: null,
      declarations: lib.outcomes.length,
      extracted: count("extracted"),
      typeOnly: count("typeOnly"),
      reexport: count("reexport"),
      refused: refusedRows.length,
      ...scoreOf(lib, compared.againstNode, validity),
      ...endToEndOf(lib),
      ...realmRelianceOf(lib),
      ...compared,
      errorDiagnostics: lib.diagnostics.filter((d) => d.category === "error").length,
      unattributedDiagnostics: unattributed,
      translation: lib.translation === null ? null : { values, types, valueRate: rate(values.emitted, values.extracted) },
    }
    libraryRows.push(row)
    totals.declarations += row.declarations
    totals.extracted += row.extracted
    totals.typeOnly += row.typeOnly
    totals.reexport += row.reexport
    totals.refused += row.refused
    totals.values.extracted += values.extracted
    totals.values.emitted += values.emitted
    totals.values.refused += values.refused
    totals.types.typeOnly += types.typeOnly
    totals.types.emitted += types.emitted
    totals.types.refused += types.refused
  }
  const measuredC3 = libraryRows.filter((l) => l.problem === null && l.tslC3 !== null).map((l) => l.tslC3)

  const codeRanking = [...codeRows.entries()]
    .map(([code, m]) => ({ code, declarations: [...m.values()].reduce((a, b) => a + b, 0), libraries: Object.fromEntries([...m.entries()].sort((a, b) => byString(a[0], b[0]))) }))
    .sort((a, b) => b.declarations - a.declarations || byString(a.code, b.code))

  const gapRows = [...groups.values()].map((g) => {
    const perLib = [...g.decls.entries()].sort((a, b) => byString(a[0], b[0]))
    // Project-specific: the key names a declaration of a library the group appears in.
    const projectNames = [...new Set(perLib.flatMap(([name]) => projectNamesIn(g.construct, namesByLib.get(name) ?? new Set())))].sort(byString)
    const cls = g.consequence ? "consequence" : projectNames.length > 0 ? "idiom" : "construct"
    return {
      stage: g.stage,
      code: g.code,
      construct: g.construct,
      class: cls,
      ...(projectNames.length > 0 ? { projectNames } : {}),
      declarations: perLib.reduce((n, [, s]) => n + s.size, 0),
      diagnostics: g.diagnostics,
      libraries: Object.fromEntries(perLib.map(([name, s]) => [name, s.size])),
      examples: Object.fromEntries([...g.examples.entries()].sort((a, b) => byString(a[0], b[0]))),
    }
  })
  const rank = (a, b) =>
    b.declarations - a.declarations ||
    Object.keys(b.libraries).length - Object.keys(a.libraries).length ||
    b.diagnostics - a.diagnostics ||
    byString(a.code, b.code) ||
    byString(a.construct, b.construct) ||
    byString(a.stage, b.stage)
  gapRows.sort(rank)
  let n = 0
  for (const g of gapRows) if (g.class === "construct") g.rank = ++n

  return {
    libraries: libraryRows,
    summary: {
      libraries: libraryRows.length,
      measured: libraryRows.filter((l) => l.problem === null).length,
      ...totals,
      score: totalScore(libraryRows, validity),
      tslC3: measuredC3.length === 0 ? null : combineTslC3(measuredC3),
      endToEndLibraries: measuredC3.length,
      valueTranslationRate: rate(totals.values.emitted, totals.values.extracted),
      codeRanking,
    },
    gaps: gapRows,
  }
}

const CONSTRUCT_RULE = `a construct group is a task candidate when it is not a consequence of another refusal (${CONSEQUENCE_CODES.join(", ")}, TSL-E244, TSL-E213 on a program name) and its construct key, after placeholdering, names none of the program's own declarations; a key that still names one is that project's idiom (ADR-EL-001: an idiom is a recognizer for one project's names, statement sequence or algorithm; a language construct, checker type shape or built-in is not one, in however many libraries it appears). The library count is reported and breaks ties, never the class`

/**
 * The gate config of one library as the type-input line reports it (pure):
 * from the RAW `compilerOptions` of its gate tsconfig. The strict family is
 * `on` only under `strict: true` with no family flag set `false`; the clause
 * (e) flags and `checkJs` are on only when set `true` (their default is off).
 */
export function gateConfigOf(compilerOptions) {
  const o = compilerOptions ?? {}
  const off = o.strict === true ? STRICT_FAMILY_FLAGS.filter((f) => o[f] === false) : ["strict"]
  return {
    strictFamily: off.length === 0 ? "on" : `off: ${off.join(", ")}`,
    ...Object.fromEntries(CLAUSE_E_FLAGS.map((f) => [f, o[f] === true])),
    allowJs: o.allowJs === true,
    checkJs: o.checkJs === true,
  }
}

/**
 * The `tsc --noEmit --pretty false` error count of one run (pure): its
 * `error TS<n>:` lines. A non-zero exit with no such line is not a count (a
 * crash, a bad flag): it throws rather than report 0.
 */
export function tscErrorCount(output, status, project = "") {
  const n = String(output).split("\n").filter((l) => /\berror TS\d+:/.test(l)).length
  if (status !== 0 && n === 0) throw new Error(`tsl-census --corpus generality: tsc -p ${project} exited ${status} without a parseable error`)
  return n
}

/**
 * The type-input line of one measured library (pure; T-P6-29, H-14): its gate
 * config, the `tsc --noEmit` error count under it, the project refusals of a
 * refused project, `TSL-E100` sites by the origin their message names
 * (T-P6-04), the clause-(e) site refusals (`TSL-E246`) per flag (T-P6-27: the
 * detail says "with `<flag>` off"; the code's title names both flags), and
 * the declarations extracted from unchecked input: an extracted or type-only
 * declaration whose source is JavaScript while `checkJs` is not on (the
 * checker reports no error there, ADR-EL-006 clause (b)) and that is not one
 * of `typeInput.checkedFiles`, which have themselves checked, or any extracted or
 * type-only declaration of a project `tsc` reports errors in.
 */
export function typeInputOf(lib, group) {
  const config = gateConfigOf(lib.typeInput?.compilerOptions)
  const tscErrors = lib.typeInput?.tscErrors ?? null
  const projectRefusals = {}
  for (const e of [...(lib.projectErrors ?? [])].sort((a, b) => byString(a.code, b.code))) projectRefusals[e.code] = (projectRefusals[e.code] ?? 0) + 1
  const anyByOrigin = {}
  const clauseE = Object.fromEntries(CLAUSE_E_FLAGS.map((f) => [f, 0]))
  for (const d of lib.diagnostics) {
    if (d.category !== "error") continue
    if (d.code === ANY_CODE) {
      const origin = constructOf(d.code, d.message)
      anyByOrigin[origin] = (anyByOrigin[origin] ?? 0) + 1
    }
    if (d.code === CLAUSE_E_CODE) {
      const flag = CLAUSE_E_FLAGS.find((f) => String(d.message).includes(`with \`${f}\` off`))
      clauseE[flag ?? "unattributed"] = (clauseE[flag ?? "unattributed"] ?? 0) + 1
    }
  }
  const checked = new Set(lib.typeInput?.checkedFiles ?? [])
  const uncheckedFile = (file) => (JAVASCRIPT_FILE.test(String(file)) && !config.checkJs && !checked.has(file)) || (tscErrors !== null && tscErrors > 0)
  const uncheckedExtracted = lib.outcomes.filter((o) => (o.status === "extracted" || o.status === "typeOnly") && uncheckedFile(o.span?.file)).length
  return {
    name: lib.name,
    group,
    config,
    tscErrors,
    projectRefusals,
    anyByOrigin: Object.fromEntries(Object.entries(anyByOrigin).sort((a, b) => byString(a[0], b[0]))),
    clauseE,
    uncheckedExtracted,
  }
}

/**
 * The census document from the measurements (pure).
 *
 * `groups` ({@link GENERALITY_GROUPS} in the runner) says which library is
 * scored and which is a control. Only the scored libraries make `libraries`,
 * `summary` (TSL-C3) and `gaps`; the controls are measured into
 * `controls.libraries` and checked by the controls line. A measured library in
 * neither group is `unlisted`, a listed one that was not measured `missing`:
 * both fail {@link censusViolations}.
 *
 * @param {object} input
 * @param {readonly { name: string, [measured: string]: unknown }[]} input.libraries  the measurements (see measureLibraries), each with
 *   `typeInput: {compilerOptions, tscErrors}` and, for a refused project, `projectErrors: {code}[]`
 * @param {{scored: readonly string[], controls: readonly string[]}} input.groups
 * @param {object} input.header  identification fields copied to the document
 * @param {Readonly<Record<string, readonly string[]>>} [input.expectedFailures]  the open failures of the two suites of false statements, by task
 */
export function generalityCensus({ libraries, groups, header, expectedFailures = {} }) {
  if (groups === undefined || !Array.isArray(groups.scored) || !Array.isArray(groups.controls)) throw new Error("generalityCensus: groups {scored, controls} is required (membership is data, never inferred)")
  const both = groups.scored.filter((n) => groups.controls.includes(n))
  if (both.length > 0) throw new Error(`generalityCensus: ${both.join(", ")} is both scored and a control`)
  const groupOf = (name) => (groups.scored.includes(name) ? "scored" : groups.controls.includes(name) ? "controls" : null)
  const measured = new Set(libraries.map((l) => l.name))
  const validity = scoreValidity(expectedFailures, null)
  const scored = measureLibraries(libraries.filter((l) => groupOf(l.name) === "scored"), validity)
  const controlLibs = libraries.filter((l) => groupOf(l.name) === "controls")
  // Controls are never counted (H-15 unit: a declaration of a scored library), whatever their measurement holds.
  const controls = measureLibraries(controlLibs.map((l) => ({ ...l, verify: null })), validity)
  const typeInput = libraries
    .filter((l) => groupOf(l.name) !== null)
    .map((l) => typeInputOf(l, groupOf(l.name)))
    .sort((a, b) => byString(a.name, b.name))
  const uncheckedExtracted = typeInput.filter((t) => t.group === "controls").reduce((n, t) => n + t.uncheckedExtracted, 0)
  return {
    censusVersion: GENERALITY_CENSUS_VERSION,
    corpus: "generality",
    ...header,
    groups: { scored: [...groups.scored].sort(byString), controls: [...groups.controls].sort(byString) },
    unlisted: [...measured].filter((n) => groupOf(n) === null).sort(byString),
    missing: [...groups.scored, ...groups.controls].filter((n) => !measured.has(n)).sort(byString),
    constructRule: CONSTRUCT_RULE,
    expectedFailures,
    libraries: scored.libraries,
    summary: scored.summary,
    gaps: scored.gaps,
    typeInput,
    controls: {
      libraries: controls.libraries,
      expectation: "0 declarations extracted from unchecked input (D-13 §7)",
      uncheckedExtracted,
      holds: uncheckedExtracted === 0,
    },
    retired: { commit: RETIRED.commit, report: "retired.md", libraries: [...RETIRED.retiredLibraries], extracted: RETIRED.summary.extracted, declarations: RETIRED.summary.declarations, extractionRate: RETIRED.summary.extractionRate },
  }
}

/** The `problem` of a library whose extraction gave no answer: the machine lost it, and the front end refused nothing. */
export const EXTRACTION_FAILED = "extraction failed"

/** The hard checks of the census (pure): one message per violation; the runner exits 1 on any. */
export function censusViolations(census) {
  const out = []
  if (!census.controls.holds) out.push(`controls: ${census.controls.uncheckedExtracted} declaration(s) extracted from unchecked input (expected 0, D-13 §7)`)
  for (const n of census.unlisted) out.push(`${n} is vendored but in neither the scored nor the controls group (GENERALITY_GROUPS)`)
  for (const n of census.missing) out.push(`${n} is listed in GENERALITY_GROUPS but not vendored with a gate tsconfig`)
  // A run that lost a library is no census (T-P6-684).
  for (const { name, problem } of [...census.libraries, ...census.controls.libraries]) if (problem === EXTRACTION_FAILED) out.push(`${name}: ${problem}`)
  // T-P6-33 (H-15): every measured scored library is counted end to end, and the census and `ts-lean verify` agree on it.
  for (const l of census.libraries) {
    if (l.problem !== null) continue
    if (l.tslC3 === null) out.push(`${l.name}: TSL-C3 not measured end to end (ts-lean verify --project produced no report)`)
    else if (l.verifyAgrees !== true) {
      if (l.verifyTslC3 !== undefined) out.push(`${l.name}: the census counts TSL-C3 ${l.tslC3.endToEnd}/${l.tslC3.declarations} and ts-lean verify ${l.verifyTslC3.endToEnd}/${l.verifyTslC3.declarations}: the one definition must give one number (H-15)`)
      if (l.verifyPrinted !== undefined) out.push(`${l.name}: ts-lean verify prints ${l.verifyPrinted === null ? "no TSL-C3 line" : JSON.stringify(l.verifyPrinted)}, but the census counts ${JSON.stringify(`verify: ${tslC3Line(l.tslC3)}`)}: the one definition must give one number (H-15)`)
    }
    // T-P6-59: the realm-reliance column is the figure ts-lean verify prints.
    if (l.verifyPrintedRealm !== undefined) out.push(`${l.name}: ts-lean verify prints ${l.verifyPrintedRealm === null ? "no realm-reliance line" : JSON.stringify(l.verifyPrintedRealm)}, but the census counts ${JSON.stringify(`verify: ${realmRelianceLine(l.realmReliance)}`)}: the census and verify must report one figure (T-P6-59)`)
  }
  return [...out, ...scoreViolations(census), ...againstNodeViolations(census)]
}

/** The top `n` construct gaps of a census document, in rank order. */
export function topConstructGaps(census, n = 10) {
  return census.gaps.filter((g) => g.class === "construct").slice(0, n)
}

/**
 * The `--check` comparison (pure): which of the generated `files` (path →
 * text) differ from what `readFile(path)` returns (`null` for a missing file),
 * sorted, and the exit code (0 fresh, 1 stale).
 */
export function censusCheck(files, readFile) {
  const stale = Object.keys(files)
    .sort(byString)
    .filter((rel) => readFile(rel) !== files[rel])
  return { stale, exitCode: stale.length === 0 ? 0 : 1 }
}

const pct = (r) => `${(r * 100).toFixed(2)} %`
const cell = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ")

/** The TSL-C3 summary sentence of a pre-H-15 summary object (retired.md: the frozen rows' own definition). */
function summaryLine(s, of = "libraries") {
  return `**TSL-C3 extraction rate: ${pct(s.extractionRate)}** (${s.extracted} extracted / ${s.declarations} declaration outcomes across ${s.measured} of ${s.libraries} ${of}). Translation of extracted values: ${s.values.emitted}/${s.values.extracted} emitted (${pct(s.valueTranslationRate)}), ${s.values.refused} refused by the translator; types: ${s.types.emitted}/${s.types.typeOnly} emitted.`
}

const LIBRARY_HEADER = ["| Library | Declarations | Extracted | Type-only | Re-export | Refused | TSL-C3 | Values translated | Types translated |", "|---|---:|---:|---:|---:|---:|---:|---:|---:|"]

/** One pre-H-15 per-library table row (retired.md). */
function libraryLine(l) {
  if (l.problem !== null) return `| ${cell(l.name)} | project refused: ${cell(l.problem)} | | | | | | | |`
  const t = l.translation
  return `| ${cell(l.name)} | ${l.declarations} | ${l.extracted} | ${l.typeOnly} | ${l.reexport} | ${l.refused} | ${pct(l.extractionRate)} | ${t === null ? "—" : `${t.values.emitted}/${t.values.extracted} (${t.values.refused} refused)`} | ${t === null ? "—" : `${t.types.emitted}/${t.types.typeOnly}`} |`
}

const C3_HEADER = ["| Library | Declarations | Re-export | Extracted | Type-only | Refused | Values end to end | Type-only end to end | TSL-C3 (H-15) | Realm-reliant | Values translated | Types translated |", "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|"]

/** One per-library row of report.md (T-P6-33): the outcomes, the H-15 end-to-end counts and the translation of what was extracted. */
function c3LibraryLine(l) {
  if (l.problem !== null) return `| ${cell(l.name)} | project refused: ${cell(l.problem)} | | | | | | | | | | |`
  const t = l.translation
  const c = l.tslC3
  const e2e = c === null ? ["—", "—", "not measured end to end"] : [`${c.values.endToEnd}/${c.values.declarations}`, `${c.types.endToEnd}/${c.types.typeOnly}`, `${c.endToEnd}/${c.declarations} = ${pct(c.rate)}`]
  return `| ${cell(l.name)} | ${l.declarations} | ${l.reexport} | ${l.extracted} | ${l.typeOnly} | ${l.refused} | ${e2e.join(" | ")} | ${realmRelianceFigure(l.realmReliance)} | ${t === null ? "—" : `${t.values.emitted}/${t.values.extracted} (${t.values.refused} refused)`} | ${t === null ? "—" : `${t.types.emitted}/${t.types.typeOnly}`} |`
}

/** The TSL-C3 sentence of report.md (T-P6-33): the corpus count under the H-15 definition, and how it was measured. */
function c3SummaryLine(s) {
  if (s.tslC3 === null) return `**TSL-C3 (H-15): not measured end to end** (no scored library has a verify report); ${s.measured} of ${s.libraries} scored libraries extracted.`
  const c = s.tslC3
  return `**TSL-C3 (H-15): ${pct(c.rate)}** across ${s.endToEndLibraries} of ${s.libraries} scored libraries (${c.reexports} re-exports left out): ${tslC3Line(c).replace(/^TSL-C3 \(H-15\): /, "")}. End to end = extracted, translated to a Lean declaration of its own id, and in the Lean build of \`ts-lean verify --project\` (the definition: \`.plan/KPI-GATES.md\` § "The older count (H-15)"); the census and \`ts-lean verify\` count it through the one \`tslC3\` (\`packages/cli/src/tsl-c3.ts\`) and the census fails when they differ. It stands beside the score until the P11 exit, and no gate asks for a share of it (D-32).`
}

const counts = (m) => {
  const e = Object.entries(m).filter(([, n]) => n > 0)
  return e.length === 0 ? "0" : e.map(([k, n]) => `${k}: ${n}`).join("; ")
}

/** One type-input line (T-P6-29): gate config, tsc errors, project refusals, TSL-E100 by origin, clause-(e) sites, unchecked input. */
function typeInputLine(t) {
  const c = t.config
  return `| ${cell(t.name)} | ${t.group} | ${cell(c.strictFamily)} | ${c.noUncheckedIndexedAccess ? "on" : "off"} | ${c.exactOptionalPropertyTypes ? "on" : "off"} | ${c.allowJs ? "on" : "off"} / ${c.checkJs ? "on" : "off"} | ${t.tscErrors ?? "—"} | ${cell(counts(t.projectRefusals))} | ${cell(counts(t.anyByOrigin))} | ${cell(counts(t.clauseE))} | ${t.uncheckedExtracted} |`
}

/** The human-readable report (Markdown), rendered from the document alone. */
export function renderGeneralityReport(census) {
  const out = []
  const s = census.summary
  const r = census.retired
  out.push("# Generality census (TSL-C3)")
  out.push("")
  out.push(`> Generated by \`node scripts/tsl-census.mjs --corpus generality\` (${census.censusVersion}); do not edit. Data: [census.json](census.json). Checked by \`--check\`.`)
  out.push("")
  out.push(...renderScore(census))
  out.push("")
  out.push("## The older count (H-15)")
  out.push("")
  out.push(c3SummaryLine(s))
  out.push("")
  out.push(`**Of these, ${againstNodeLine(census)}** (T-P6-314). What "compared" says of each, by name: [against-node.md](against-node.md).`)
  out.push("")
  out.push(`Scored: ${census.groups.scored.map((n) => `\`${n}\``).join(", ")} (the D-13 corpus). Controls, measured and never scored: ${census.groups.controls.map((n) => `\`${n}\``).join(", ")}. The groups are data (\`GENERALITY_GROUPS\` in \`scripts/lib/census-generality.mjs\`); a vendored tree in neither group fails the census.`)
  out.push("")
  out.push(`Before the D-13 corpus: TSL-C3 ${pct(r.extractionRate)} (${r.extracted}/${r.declarations}) at \`${r.commit}\`, with ${r.libraries.map((n) => `\`${n}\``).join(" and ")} scored; their last scored rows are frozen in [retired.md](${r.report}).`)
  out.push("")
  const violations = censusViolations(census)
  if (violations.length > 0) {
    out.push("**Census check failed:**")
    out.push("")
    for (const v of violations) out.push(`- ${cell(v)}`)
    out.push("")
  }
  out.push("## Per library (scored)")
  out.push("")
  out.push(...C3_HEADER)
  for (const l of census.libraries) out.push(c3LibraryLine(l))
  out.push("")
  out.push("Realm-reliant (T-P6-59, D-17): the extracted declarations that rest on a located reliance `a:realm.5.<name>.<n>`, `a:realm.6.<name>.<n>`, `a:realm.7.<name>.<n>` or `a:realm.8.<name>.<n>` (EL-COMP-007 §10), over the extracted declarations. A declaration counts once per realm and once in the total, however many reliances it has; the module-wide `a:realm.<n>` entries every module carries are not counted. It is counted by the `realmReliance` of `packages/cli/src/tsl-c3.ts`, which `ts-lean verify` prints, and changes no TSL-C3 figure.")
  out.push("")
  out.push("## Type input (per library)")
  out.push("")
  out.push(`The gate config of each library (\`${census.tsconfig ?? "tsconfig.ts-lean.json"}\`: the strict family, the two clause-(e) flags, \`allowJs\` / \`checkJs\`), the \`tsc --noEmit\` error count under it, the project refusals of a refused project, the ${ANY_CODE} sites by the origin their message names, the clause-(e) site refusals (${CLAUSE_E_CODE}) per flag, and the declarations (values and types) extracted from unchecked input (JavaScript with \`checkJs\` off, or a project \`tsc\` reports errors in).`)
  out.push("")
  out.push(`| Library | Group | Strict family | noUncheckedIndexedAccess | exactOptionalPropertyTypes | allowJs / checkJs | tsc errors | Project refusals | ${ANY_CODE} by origin | ${CLAUSE_E_CODE} by flag | Extracted from unchecked input |`)
  out.push("|---|---|---|---|---|---|---:|---|---|---|---:|")
  for (const t of census.typeInput) out.push(typeInputLine(t))
  out.push("")
  out.push("## Controls (measured, not scored)")
  out.push("")
  out.push(`Controls line: **${census.controls.uncheckedExtracted} declarations extracted from unchecked input** (expected ${census.controls.expectation}): ${census.controls.holds ? "holds" : "FAILS"}.`)
  out.push("")
  out.push(...C3_HEADER)
  for (const l of census.controls.libraries) out.push(c3LibraryLine(l))
  out.push("")
  out.push("## Refusal codes (scored; declarations refused per code)")
  out.push("")
  const names = census.libraries.map((l) => l.name)
  out.push(`| Code | Declarations | ${names.map(cell).join(" | ")} |`)
  out.push(`|---|---:|${names.map(() => "---:").join("|")}|`)
  for (const c of s.codeRanking) out.push(`| ${c.code} | ${c.declarations} | ${names.map((nm) => c.libraries[nm] ?? 0).join(" | ")} |`)
  out.push("")
  out.push("## Construct gaps (scored)")
  out.push("")
  out.push(`Rule: ${census.constructRule}. Declarations are counted once per group (a declaration with several refusals counts in each of its groups).`)
  out.push("")
  const table = (rows, ranked) => {
    if (rows.length === 0) {
      out.push("None.")
      out.push("")
      return
    }
    out.push(`| ${ranked ? "Rank | " : ""}Stage | Code | Construct | Declarations | Diagnostics | Libraries | ${names.map(cell).join(" | ")} |`)
    out.push(`|${ranked ? "---:|" : ""}---|---|---|---:|---:|---:|${names.map(() => "---:").join("|")}|`)
    for (const g of rows) out.push(`| ${ranked ? `${g.rank} | ` : ""}${g.stage} | ${g.code} | ${cell(g.construct)}${g.projectNames === undefined ? "" : ` (names ${g.projectNames.map((n) => `\`${n}\``).join(", ")})`} | ${g.declarations} | ${g.diagnostics} | ${Object.keys(g.libraries).length} | ${names.map((nm) => g.libraries[nm] ?? 0).join(" | ")} |`)
    out.push("")
  }
  out.push("### Construct-shaped (task candidates, ranked)")
  out.push("")
  table(census.gaps.filter((g) => g.class === "construct"), true)
  out.push("### Idiom-shaped (the key names the program's own declarations; not a task, ADR-EL-001)")
  out.push("")
  table(census.gaps.filter((g) => g.class === "idiom"), false)
  out.push("### Consequences (another declaration's refusal)")
  out.push("")
  table(census.gaps.filter((g) => g.class === "consequence"), false)
  return out.join("\n") + "\n"
}

/** `retired.md` (T-P6-29, D-13 §7): the retired libraries' last scored rows, rendered from {@link RETIRED} alone. */
export function renderRetiredReport(retired = RETIRED) {
  const out = []
  out.push("# Generality census: retired rows (frozen)")
  out.push("")
  out.push(`> Generated by \`node scripts/tsl-census.mjs --corpus generality\` from the frozen \`RETIRED\` rows in \`scripts/lib/census-generality.mjs\`; do not edit. Checked by \`--check\`. Linked from [report.md](report.md).`)
  out.push("")
  out.push(`${retired.retiredLibraries.map((n) => `\`${n}\``).join(" and ")} left the scored corpus under D-13 (H-14): they are measured as controls in [report.md](report.md) and never scored again. Their last scored rows, and the corpus TSL-C3 they were part of, are copied here exactly as committed in \`.reports/tsl/census/generality/census.json\` at commit \`${retired.commit}\` (${retired.censusVersion}); they are not re-measured. zod's row is kept because the corpus rate includes it; zod stays scored.`)
  out.push("")
  out.push(`Corpus at \`${retired.commit}\`: ${summaryLine(retired.summary)}`)
  out.push("")
  out.push(...LIBRARY_HEADER)
  for (const l of retired.libraries) out.push(libraryLine(l))
  out.push("")
  out.push("## The frozen rows (census.json)")
  out.push("")
  out.push("```json")
  out.push(JSON.stringify({ commit: retired.commit, summary: retired.summary, libraries: retired.libraries }, null, 2))
  out.push("```")
  return out.join("\n") + "\n"
}
