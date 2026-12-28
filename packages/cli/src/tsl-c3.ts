/**
 * TSL-C3, the generality rate, counted ONE way (T-P6-33, owner ruling H-15;
 * the written definition is `.plan/KPI-GATES.md` § "TSL-C3 counting
 * definition (H-15)"). Both `node scripts/tsl-census.mjs --corpus generality`
 * and `ts-lean verify` count through {@link tslC3}, so they report the same
 * numerator and denominator on the same library.
 *
 *   - Unit: a declaration outcome of the front end (`v:` value or `t:` type,
 *     status `extracted` / `typeOnly` / `reexport` / `refused`). A type the
 *     front end synthesizes has no outcome and is never a declaration.
 *   - Denominator: every outcome except re-exports.
 *   - Numerator: extracted (or type-only), translated to a Lean declaration
 *     of its own id, and in the Lean-typechecked build (`build: "built"`): a
 *     module Lean rejects, and those that import it, count nothing and are
 *     listed ({@link TslC3.notBuilt}); the others keep their count (T-P6-317).
 *   - Type-only outcomes are reported on their own line ({@link TslC3.types}).
 *
 * Pure; its one import is the parser of declaration ids.
 * `scripts/lib/census-generality.mjs` imports it from plain Node (type
 * stripping), the CLI from TypeScript.
 */

import { idModule } from "@ts-lean/tsir"

export const TSL_C3_DEFINITION = "H-15"

/** A front-end outcome status (`ts-lean extract --json`). */
export type C3Extraction = "extracted" | "typeOnly" | "reexport" | "refused"

/** One declaration as TSL-C3 counts it: its outcome and how far it went (the `tsl-report/1` row stages). */
export interface C3Declaration {
  readonly id: string
  readonly extraction: C3Extraction
  readonly translation: string
  readonly build: string
  /** The front end extracted it under the condition of the keyed reads alone (T-P6-498). */
  readonly underKeyedReads?: boolean
}

/** `a:keyed-reads.<name>.<n>`: "None of the keyed reads listed here gives the built-in Function, or no code calls it with a text, and none gives a function
 * or an object of Node that loads or runs code." What rests on it is counted apart, in the report and in TSL-C3 (T-P6-498, EL-COMP-005 §2.1). */
export const restsOnKeyedReads = (assumptions: readonly string[]): boolean => assumptions.some((id) => id.startsWith("a:keyed-reads."))

export interface TslC3 {
  readonly definition: string
  /** The denominator: every outcome but re-exports. */
  readonly declarations: number
  /** The numerator: extracted (or type-only), translated and built. */
  readonly endToEnd: number
  readonly rate: number
  /** Re-exports seen (never in the denominator). */
  readonly reexports: number
  /** `v:` declarations: extracted, of which translated and end to end; refused by the front end or by the translator. */
  readonly values: { readonly declarations: number; readonly extracted: number; readonly translated: number; readonly endToEnd: number; readonly frontRefused: number; readonly translatorRefused: number }
  /** `t:` declarations, on their own line: type-only, of which translated and end to end; refused by the front end. */
  readonly types: { readonly declarations: number; readonly typeOnly: number; readonly translated: number; readonly endToEnd: number; readonly refused: number }
  /** The TypeScript modules with a translated declaration Lean did not build, because it rejects the module or one it
   * imports; sorted. Absent when there is none. */
  readonly notBuilt?: readonly string[]
  /** How many of {@link TslC3.endToEnd} are there only under the condition of the keyed reads. Absent when there is none. */
  readonly underKeyedReads?: number
}

/** The key of {@link TslC3.notBuilt}: present only when a module is named. */
const listed = (modules: Iterable<string>): { readonly notBuilt?: readonly string[] } => {
  const names = [...new Set(modules)].sort()
  return names.length === 0 ? {} : { notBuilt: names }
}

const conditional = (count: number): { readonly underKeyedReads?: number } => (count === 0 ? {} : { underKeyedReads: count })

const rate = (n: number, d: number): number => (d === 0 ? 0 : Number((n / d).toFixed(4)))

/** Whether one declaration counts in the numerator. */
export function isEndToEnd(d: C3Declaration): boolean {
  return (d.extraction === "extracted" || d.extraction === "typeOnly") && d.translation === "translated" && d.build === "built"
}

/** TSL-C3 of one library's declarations (pure). Each id counts once: a repeated id is an error, never a double count. */
export function tslC3(rows: readonly C3Declaration[]): TslC3 {
  const seen = new Set<string>()
  const values = { declarations: 0, extracted: 0, translated: 0, endToEnd: 0, frontRefused: 0, translatorRefused: 0 }
  const types = { declarations: 0, typeOnly: 0, translated: 0, endToEnd: 0, refused: 0 }
  const notBuilt: string[] = []
  let underKeyedReads = 0
  let reexports = 0
  for (const d of rows) {
    if (seen.has(d.id)) throw new Error(`tslC3: declaration ${d.id} is counted twice`)
    seen.add(d.id)
    if (d.extraction === "reexport") {
      reexports += 1
      continue
    }
    const ok = isEndToEnd(d)
    if (ok && d.underKeyedReads === true) underKeyedReads += 1
    const translated = d.extraction !== "refused" && d.translation === "translated"
    if (translated && d.build === "not-built") notBuilt.push(idModule(d.id) ?? d.id)
    if (d.id.startsWith("t:")) {
      types.declarations += 1
      if (d.extraction === "refused") types.refused += 1
      else types.typeOnly += 1
      if (translated) types.translated += 1
      if (ok) types.endToEnd += 1
    } else {
      values.declarations += 1
      if (d.extraction === "refused") values.frontRefused += 1
      else values.extracted += 1
      if (translated) values.translated += 1
      if (d.extraction !== "refused" && d.translation === "refused") values.translatorRefused += 1
      if (ok) values.endToEnd += 1
    }
  }
  const declarations = values.declarations + types.declarations
  const endToEnd = values.endToEnd + types.endToEnd
  return { definition: TSL_C3_DEFINITION, declarations, endToEnd, rate: rate(endToEnd, declarations), reexports, values, types, ...listed(notBuilt), ...conditional(underKeyedReads) }
}

/** TSL-C3 over several libraries: summed numerators over summed denominators (pure). */
export function combineTslC3(parts: readonly TslC3[]): TslC3 {
  const sum = <K extends string>(pick: (c: TslC3) => Readonly<Record<K, number>>, keys: readonly K[]): Record<K, number> =>
    Object.fromEntries(keys.map((k) => [k, parts.reduce((n, c) => n + pick(c)[k], 0)])) as Record<K, number>
  const values = sum((c) => c.values, ["declarations", "extracted", "translated", "endToEnd", "frontRefused", "translatorRefused"] as const)
  const types = sum((c) => c.types, ["declarations", "typeOnly", "translated", "endToEnd", "refused"] as const)
  const declarations = values.declarations + types.declarations
  const endToEnd = values.endToEnd + types.endToEnd
  return { definition: TSL_C3_DEFINITION, declarations, endToEnd, rate: rate(endToEnd, declarations), reexports: parts.reduce((n, c) => n + c.reexports, 0), values, types, ...listed(parts.flatMap((c) => c.notBuilt ?? [])), ...conditional(parts.reduce((n, c) => n + (c.underKeyedReads ?? 0), 0)) }
}

/** The declarations of a census measurement: the front-end outcomes, each with the stages its `tsl-report/1` row records (none: not reached). */
export function outcomeDeclarations(
  outcomes: readonly { readonly decl: string; readonly status: string }[],
  rows: readonly { readonly id: string; readonly translation: { readonly status: string }; readonly build: string; readonly assumptions?: readonly string[] }[],
): C3Declaration[] {
  const byId = new Map(rows.map((r) => [r.id, r]))
  return outcomes.map((o) => {
    const row = byId.get(o.decl)
    return { id: o.decl, extraction: o.status as C3Extraction, translation: row?.translation.status ?? "not-reached", build: row?.build ?? "not-reached", ...(restsOnKeyedReads(row?.assumptions ?? []) ? { underKeyedReads: true } : {}) }
  })
}

/**
 * The declarations `ts-lean verify` counts, from its TSIR manifest and its
 * `tsl-report/1` rows: every front-end refusal (`manifest.refused`), every
 * extracted value (a `v:` row), and every type-only declaration
 * (`manifest.typeSpans`: a type with a source statement). An extracted `t:`
 * row with no type span is a synthesized type, not a declaration; a type-only
 * declaration with no row was not translated under its own id.
 */
export function reportDeclarations(
  manifest: { readonly refused: readonly { readonly decl: string }[]; readonly typeSpans: readonly { readonly decl: string }[] },
  rows: readonly { readonly id: string; readonly extraction: { readonly status: string }; readonly translation: { readonly status: string }; readonly build: string; readonly assumptions?: readonly string[] }[],
): C3Declaration[] {
  const outcomes: { decl: string; status: C3Extraction }[] = [
    ...manifest.refused.map((r) => ({ decl: r.decl, status: "refused" as const })),
    ...rows.filter((r) => r.extraction.status === "extracted" && r.id.startsWith("v:")).map((r) => ({ decl: r.id, status: "extracted" as const })),
    ...manifest.typeSpans.map((t) => ({ decl: t.decl, status: "typeOnly" as const })),
  ]
  return outcomeDeclarations(outcomes, rows)
}

const pct = (r: number): string => `${(r * 100).toFixed(2)} %`

/** The one text line of a TSL-C3 count (the census's report and `verify`'s summary print it). */
export function tslC3Line(c: TslC3): string {
  const v = c.values
  const t = c.types
  return `TSL-C3 (${c.definition}): ${c.endToEnd}/${c.declarations} declarations end to end (${pct(c.rate)}): extracted, translated and Lean-typechecked, re-exports out of the denominator; values ${v.endToEnd}/${v.declarations} (${v.extracted} extracted, ${v.translated} translated; ${v.frontRefused} refused by the front end, ${v.translatorRefused} by the translator); type-only ${t.endToEnd}/${t.typeOnly} end to end (${t.translated} translated), ${t.refused} type declarations refused${c.notBuilt === undefined ? "" : `; not built by Lean, so not counted: ${c.notBuilt.join(", ")}`}${c.underKeyedReads === undefined ? "" : `; ${c.underKeyedReads} of them only under the condition of the keyed reads (a:keyed-reads), ${c.endToEnd - c.underKeyedReads}/${c.declarations} (${pct(rate(c.endToEnd - c.underKeyedReads, c.declarations))}) without it`}`
}

/** The realm assumptions the front end locates per declaration (EL-COMP-007 §10; the `assumption` of a manifest
 * `realmReliances` record is `a:<realm>`, its id `a:<realm>.<name>.<n>`). */
const LOCATED_REALMS = ["realm.6", "realm.7", "realm.8"] as const

type LocatedRealm = (typeof LOCATED_REALMS)[number]

/** How many extracted declarations of a library rest on a located realm reliance (T-P6-59, D-17), printed next to TSL-C3. */
export interface RealmReliance {
  /** The extracted values (`v:`): a type relies on no realm assumption. */
  readonly extracted: number
  /** Those with at least one located reliance, whatever the realm: each declaration once. */
  readonly reliant: number
  /** Those with at least one located reliance on that realm: each declaration once per realm, so the realms may sum to more than `reliant`. */
  readonly realms: Readonly<Record<LocatedRealm, number>>
}

/**
 * The realm-reliance count of one library (pure): declarations, never reliances, over the declarations TSL-C3 counts.
 * `reliances` is the manifest's `realmReliances`; the module-wide `a:realm.<n>` entries every module carries are not in
 * it. It reads and changes no TSL-C3 figure. A reliance on another realm assumption, or of a declaration that is not an
 * extracted value, is an error, never a silent undercount.
 */
export function realmReliance(rows: readonly C3Declaration[], reliances: readonly { readonly decl: string; readonly assumption: string }[]): RealmReliance {
  const extracted = new Set(rows.filter((r) => r.extraction === "extracted" && r.id.startsWith("v:")).map((r) => r.id))
  const byRealm: Record<LocatedRealm, Set<string>> = { "realm.6": new Set(), "realm.7": new Set(), "realm.8": new Set() }
  for (const { decl, assumption } of reliances) {
    const realm = LOCATED_REALMS.find((r) => assumption === `a:${r}`)
    if (realm === undefined) throw new Error(`realmReliance: ${decl} relies on ${assumption}, which the count does not know`)
    if (!extracted.has(decl)) throw new Error(`realmReliance: ${decl} relies on ${assumption} but is not an extracted declaration`)
    byRealm[realm].add(decl)
  }
  const { "realm.6": six, "realm.7": seven, "realm.8": eight } = byRealm
  return {
    extracted: extracted.size,
    reliant: new Set([...six, ...seven, ...eight]).size,
    realms: { "realm.6": six.size, "realm.7": seven.size, "realm.8": eight.size },
  }
}

/** The figure of a realm-reliance count (the census's column and `verify`'s summary print it). */
export function realmRelianceFigure(r: RealmReliance): string {
  return `${r.reliant}/${r.extracted} (${Object.entries(r.realms).map(([realm, n]) => `${realm}: ${n}`).join(", ")})`
}

/** The one text line of a realm-reliance count (`verify`'s summary prints it after the TSL-C3 line). */
export function realmRelianceLine(r: RealmReliance): string {
  return `realm reliances: ${realmRelianceFigure(r)} extracted declarations rest on a located realm.6, realm.7 or realm.8 reliance, each counted once per realm and once in the total`
}
