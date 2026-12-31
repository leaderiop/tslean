/* How far each declaration got, L0 to L5, and what stops the next level (EL-COMP-013 §2.4, T-P6-318). One rule over the rows of a report: `verify` writes
 * its answer and the validator of a report asks for it again. */

import { idModule, idName } from "@ts-lean/tsir"
import type { ModelFault, ModelStop } from "./model-stops.ts"
import { refutedUnder, type NodeComparison } from "./node-comparison.ts"

/** What each level says. A declaration has a level only with every level below it. */
export const LEVELS = {
  L0: "seen: it has no Lean definition that Lean accepted",
  L1: "partial: Lean accepted its definition, which reaches a built-in that has no model",
  L2: "modelled: it reaches no built-in without a model",
  L3: "tested: Node ran it and gave the answers of the model",
  L4: "safe: the model cannot stop in it",
  L5: "proved: a theorem about it is PROVEN",
} as const satisfies Readonly<Record<string, string>>
export type Level = keyof typeof LEVELS

/** A use of a built-in that Lean knows nothing about. */
export interface OpaqueUse {
  /** As TypeScript has it (`Number.toFixed`); the Lean constant where no place in the source was found. */
  readonly operation: string
  /** The declaration that uses it: this one, or one that this one reaches. */
  readonly decl: string
  readonly line: number | null
}

export interface DeclarationLevel {
  readonly reached: Level
  /** What stops the next level; `null` at the last one. */
  readonly next: string | null
  readonly opaque: readonly OpaqueUse[]
}

/** What the level of a declaration is read from: its row, or one of a census with the comparison that it made itself. */
export interface LevelRow {
  readonly id: string
  readonly kind: string
  readonly extraction: { readonly status: string; readonly codes: readonly string[] }
  readonly translation: { readonly status: string; readonly codes: readonly string[] }
  readonly build: string
  readonly modelFault: ModelFault
  readonly stops: readonly ModelStop[] | null
  readonly node: NodeComparison | null
  readonly opaques: readonly string[]
  readonly deps: readonly string[]
  readonly theorems: readonly { readonly status: string }[]
}

const NOT_BUILT: Readonly<Record<string, string>> = {
  missing: "its module was built without it",
  "not-built": "Lean rejects its module, or one that the module imports",
  "not-determined": "whether Lean accepts it is not known",
}

const place = (use: OpaqueUse): string => `${use.operation} (${use.line === null ? idName(use.decl) : `${idModule(use.decl)}:${use.line}`})`

/** The opaque constants that stand for something of the program. Ours are none: `TsLean.JsVoid.of` hides a value that nobody may read. The names decide, for no
 * generated library may have the root `TsLean` (`RESERVED_LEAN_ROOTS`). One of ours that can hide a stop has its place in `stops`. */
const unmodelled = (row: LevelRow): readonly string[] => row.opaques.filter((name) => !name.startsWith("TsLean."))

/** The uses of `row`, its own first. One that reaches such a constant has at least one: the constants are named themselves where no use has a place. */
function opaqueUses(row: LevelRow, rowOf: ReadonlyMap<string, LevelRow>): readonly OpaqueUse[] {
  const uses = [row.id, ...row.deps].flatMap((id): OpaqueUse[] => {
    const at = rowOf.get(id)
    if (at === undefined) return []
    if (at.stops === null) return unmodelled(at).map((operation) => ({ operation, decl: id, line: null }))
    return at.stops.filter((s) => s.through === null && s.reasons.includes("outside")).map((s) => ({ operation: s.operation, decl: id, line: s.line }))
  })
  return uses.length > 0 ? uses : unmodelled(row).map((operation) => ({ operation, decl: row.id, line: null }))
}

/** The level of each of `rows`, which are all the declarations of a report. */
export function levelsOf(rows: readonly LevelRow[]): ReadonlyMap<string, DeclarationLevel> {
  const rowOf = new Map(rows.map((r) => [r.id, r]))
  const refuted = refutedUnder(rows)
  return new Map(rows.map((row) => {
    const opaque = opaqueUses(row, rowOf)
    const at = (reached: Level, next: string | null): readonly [string, DeclarationLevel] => [row.id, { reached, next, opaque }]
    if (row.extraction.status !== "extracted") return at("L0", `refused by the front end: ${row.extraction.codes.join(", ")}`)
    if (row.translation.status === "refused") return at("L0", `refused by the translator: ${row.translation.codes.join(", ")}`)
    if (row.translation.status !== "translated") return at("L0", "the translation has no Lean definition of it")
    if (row.build !== "built") return at("L0", NOT_BUILT[row.build] ?? `its build is ${row.build}`)
    if (opaque.length > 0) return at("L1", `reaches ${[...new Set(opaque.map(place))].join(", ")}, of which Lean knows nothing`)
    if (row.node === null) return at("L2", "a type is not run, so Node says nothing of it")
    if (row.node.compared === "through") return at("L2", `compared with Node only through ${idName(row.node.by!)}: ${row.node.reason}`)
    if (row.node.compared !== "itself") return at("L2", `${row.node.compared === "refuted" ? "Node refutes the model" : "never compared with Node"}: ${row.node.reason}`)
    const wrong = refuted([row.id])
    if (wrong.length > 0) return at("L2", `reaches ${wrong.map(idName).join(", ")}, where Node refutes the model`)
    if (row.modelFault === "not-determined") return at("L3", "where the model may stop was not judged")
    const first = row.stops?.[0]
    if (first !== undefined) return at("L3", `the model may stop in ${row.stops!.length} place${row.stops!.length === 1 ? "" : "s"}, the first ${first.operation}${first.line === null ? "" : ` (line ${first.line})`}: ${first.reasons.join(", ")}`)
    return row.theorems.some((t) => t.status === "PROVEN") ? at("L5", null) : at("L4", "no theorem about it is PROVEN")
  }))
}

/** How many of the functions and constants of `rows` stand at each level. A type is not counted: it is never run. */
export function levelCounts(rows: readonly { readonly id: string; readonly level: DeclarationLevel }[]): Readonly<Record<Level, number>> {
  const counts: Record<Level, number> = { L0: 0, L1: 0, L2: 0, L3: 0, L4: 0, L5: 0 }
  for (const r of rows) if (r.id.startsWith("v:")) counts[r.level.reached] += 1
  return counts
}

/** How many built-ins the lines name; the report has each. */
const MOST_NAMED = 20

/** The lines of a summary: the count of each level, and each built-in without a model with the declarations that reach it. */
export function levelLines(rows: readonly { readonly id: string; readonly level: DeclarationLevel }[]): readonly string[] {
  const values = rows.filter((r) => r.id.startsWith("v:"))
  const counts = levelCounts(rows)
  const by = new Map<string, Set<string>>()
  for (const r of values) for (const use of r.level.opaque) by.set(place(use), (by.get(place(use)) ?? new Set()).add(r.id))
  return [
    `levels of the ${values.length} functions and constants, each with all below it: ${Object.entries(LEVELS).map(([level, says]) => `${level} ${says.split(":")[0]} ${counts[level as Level]}`).join(", ")}`,
    ...[...by].slice(0, MOST_NAMED).map(([use, ids]) => `no model of ${use}: ${ids.size} function${ids.size === 1 ? "" : "s"} or constant${ids.size === 1 ? "" : "s"} at L1 for it: ${[...ids].map(idName).join(", ")}`),
    ...(by.size > MOST_NAMED ? [`no model of ${by.size - MOST_NAMED} more, which the report lists`] : []),
  ]
}
