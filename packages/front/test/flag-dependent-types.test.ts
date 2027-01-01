import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import type { Diagnostic, TsirFunction } from "@ts-lean/tsir"

import { extractProgram, type ExtractResult } from "../src/index.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-27, ADR-EL-006 clause (e): with `noUncheckedIndexedAccess` or `exactOptionalPropertyTypes` off, a checker type
 * the flag weakens is not evidence. Every inventoried construct is extracted twice from ONE source, flags off and flags
 * on (the untyped door `extractProgram`, so a source the flag-on checker would reject still shows what the lowering
 * does with the type the checker gives it). Flag off: the construct is lowered from the model (its TSIR is the flag-on
 * TSIR, byte for byte) or refused `TSL-E246` at its site. Flag on: the lowering never consults the clause, so the
 * outcome is the one the checker's type gives (extracted). */

const BASE = { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true, types: [] }

const SOURCE = `export function needsElement(xs: number[], i: number): number { return xs[i] }
export function unannotatedLocal(xs: number[], i: number): number { const x = xs[i]; return x }
export function strNeedsChar(s: string, i: number): string { return s[i] }
export function elementInArithmetic(xs: number[], i: number): number { return xs[i] + 1 }
export function returnsOption(xs: number[], i: number): number | undefined { return xs[i] }
export function nullish(xs: number[], i: number): number { return xs[i] ?? 0 }
export function nullishParen(xs: number[], i: number): number { return (xs[i]) ?? 0 }
export function isUndefined(xs: number[], i: number): boolean { return xs[i] === undefined }
export function comparesElement(xs: string[], s: string): boolean { return xs.every((x, i) => x === s[i]) }
export function notEqual(xs: number[], i: number, v: number): boolean { return v !== xs[i] }
export function nonNull(xs: number[], i: number): number { return xs[i]! }
export function annotatedLocal(xs: number[], i: number): number | undefined { const y: number | undefined = xs[i]; return y }
export function assignedLocal(xs: number[], i: number): number | undefined { let y: number | undefined; y = xs[i]; return y }
export function strOption(s: string, i: number): string | undefined { return s[i] }
export function optionalArgument(xs: number[], i: number): number { return take(xs[i]) }
function take(v?: number): number { return v ?? -1 }
export function optionElement(xs: (number | undefined)[], i: number): number | undefined { return xs[i] }
export function tupleMember(t: [number, string]): number { return t[0] }
export interface P { readonly a?: number; readonly b: number }
export interface R { readonly b: number }
export function valueRead(p: P): boolean { return p.a === undefined }
//@ exact p
export function keysOfOptional(p: P): number { return Object.keys(p).length }
//@ exact p
export function valuesOfOptional(p: P): number { return Object.values(p).length }
//@ exact p
export function entriesOfOptional(p: P): number { return Object.entries(p).length }
//@ exact p
export function hasOwnOfOptional(p: P): boolean { return Object.hasOwn(p, "a") }
//@ exact p
export function hasOwnPropertyOfOptional(p: P): boolean { return p.hasOwnProperty("a") }
//@ exact p
export function keysOfRequired(p: R): number { return Object.keys(p).length }
//@ exact p
export function spreadMerge(p: P, q: P): P { return { ...q, ...p } }
//@ exact p
export function spreadUpdate(p: P): P { return { ...p, b: 1 } }
export function inOperator(p: P): boolean { return "a" in p }
export function nullishRight(d: number | undefined, xs: number[], i: number): number { return d ?? xs[i] }
export interface RK { readonly kind: "r"; readonly b: number }
export interface ZK { readonly kind: "z"; readonly z?: number }
//@ exact p
export function keysOfUnion(p: RK | ZK): number { return Object.keys(p).length }
//@ exact p
export function namesOfOptional(p: P): number { return Object.getOwnPropertyNames(p).length }
//@ exact p
export function propertyIsEnumerableOfOptional(p: P): boolean { return p.propertyIsEnumerable("a") }
export function mapNeedsValue(o: { [k: string]: number }, k: string): number { return o[k] }
export function mapOption(o: { [k: string]: number }, k: string): number | undefined { return o[k] }
export function arrayLiteralItem(xs: number[], i: number): (number | undefined)[] { return [xs[i]] }
export interface Q { readonly a?: number }
export function objectLiteralItem(xs: number[], i: number): Q { return { a: xs[i] } }
export function conditionalBranch(c: boolean, xs: number[], i: number): number | undefined { return c ? xs[i] : undefined }
export const arrowBodyOption = (xs: number[], i: number): number | undefined => xs[i]
`

/** Refused `TSL-E246` with the flag off (the located diagnostic's line), and the flag-on outcome's codes: extracted (`[]`), or
 * refused for a cause of its own that the flag-off refusal precedes (`xs[i] + 1` on an option is `TSL-E212` once the
 * checker types the read `number | undefined`; `Object.values`/`entries` of a record has no TSIR result type; an external
 * that reads which keys an object has is `TSL-E214`, since `{}` and `{ a: undefined }` are one value of the model, T-P6-293). */
const REFUSED_OFF: Readonly<Record<string, readonly [line: number, onCodes: readonly string[]]>> = {
  needsElement: [1, []],
  unannotatedLocal: [2, []],
  strNeedsChar: [3, []],
  elementInArithmetic: [4, ["TSL-E212"]],
  // The checker narrows a declared `number | undefined` local to the assigned value's (weakened) `number`, so a later read
  // of `y` would rest on that type: an assignment takes no option. (An initializer does: `annotatedLocal`, T-P6-90.)
  assignedLocal: [13, []],
  keysOfOptional: [23, ["TSL-E214"]],
  valuesOfOptional: [25, ["TSL-E100"]],
  entriesOfOptional: [27, ["TSL-E100"]],
  hasOwnOfOptional: [29, ["TSL-E214"]],
  hasOwnPropertyOfOptional: [31, ["TSL-E214"]],
  spreadMerge: [35, []],
  // The right operand of `??` is the result itself, not a value tested for `undefined`.
  nullishRight: [39, []],
  // The optional property is declared by a later member of the union only (the checker orders the members by name).
  keysOfUnion: [43, ["TSL-E214"]],
  // Two more observations of which keys exist (review F2).
  namesOfOptional: [45, ["TSL-E214"]],
  propertyIsEnumerableOfOptional: [47, ["TSL-E214"]],
}

/** Lowered from the model with the flag off: the TSIR body equals the flag-on body. */
const SAME_AS_ON = [
  "returnsOption",
  "nullish",
  "nullishParen",
  "isUndefined",
  "comparesElement",
  "notEqual",
  "nonNull",
  "annotatedLocal",
  "strOption",
  "optionalArgument",
  "optionElement",
  "tupleMember",
  "valueRead",
  "keysOfRequired",
  "spreadUpdate",
  "arrowBodyOption",
  // The checker types what holds the read from the weakened element (`[xs[i]]` is `number[]`, review F5). The place alone types it (T-P6-269).
  "arrayLiteralItem",
  "conditionalBranch",
]

const directories: string[] = []
afterAll(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

/** `undefined` omits the flag from the tsconfig (its default, off: how zod's D-13 config leaves both). */
async function extract(flags: boolean | undefined, exactOptional: boolean | undefined = flags): Promise<ExtractResult> {
  const directory = mkdtempSync(join(tmpdir(), "tsl-flag-dependent-"))
  directories.push(directory)
  const compilerOptions = { ...BASE, noUncheckedIndexedAccess: flags, exactOptionalPropertyTypes: exactOptional }
  writeFileSync(join(directory, "tsconfig.json"), programConfig({ compilerOptions, include: ["./**/*.ts"] }))
  writeFileSync(join(directory, "index.ts"), SOURCE)
  return extractProgram("tsconfig.json", { repoRoot: directory })
}

let off: ExtractResult
let on: ExtractResult
// T-P2-121: extracted in the first test (`memoInTests`, read from a `beforeEach`), not in a `beforeAll`: a hook runs
// outside any test, so Stryker would count every mutant the two extractions reach as static.
const extracted = memoInTests(async () => {
  const offResult = await extract(false)
  const onResult = await extract(true)
  return { off: offResult, on: onResult }
})
beforeEach(async () => {
  ;({ off, on } = await extracted())
}, 120000)

const outcome = (result: ExtractResult, name: string) => result.outcomes.find((o) => o.decl === `v:index.ts#${name}`)
const fn = (result: ExtractResult, name: string): TsirFunction | undefined => result.program.modules[0]!.functions.find((f) => f.name === name)
const located = (result: ExtractResult, code: string): readonly Diagnostic[] =>
  result.program.diagnostics.filter((d) => d.code === code)

describe("clause (e): the construct x flag matrix (T-P6-27)", () => {
  it.each(Object.entries(REFUSED_OFF))("%s: flag off refuses TSL-E246 at the construct; flag on is the checker type's outcome", (name, [line, onCodes]) => {
    expect(outcome(off, name)).toMatchObject({ status: "refused", codes: ["TSL-E246"] })
    // Located at the construct (its own line), not at the tsconfig.
    expect(located(off, "TSL-E246").filter((d) => d.span.file === "index.ts" && d.span.line === line)).toHaveLength(1)
    expect(outcome(on, name)).toMatchObject({ status: onCodes.length === 0 ? "extracted" : "refused", codes: onCodes })
  })

  it.each(SAME_AS_ON)("%s: flag off lowers it from the model, the same TSIR as flag on", (name) => {
    expect(outcome(off, name)).toMatchObject({ status: "extracted", codes: [] })
    expect(outcome(on, name)).toMatchObject({ status: "extracted", codes: [] })
    expect(JSON.stringify(fn(off, name)?.body)).toBe(JSON.stringify(fn(on, name)?.body))
  })

  it("objectLiteralItem: flag off builds the record that the place declares, flag on the checker's own type of the literal (T-P6-269)", () => {
    const body = (result: typeof off): string => JSON.stringify(fn(result, "objectLiteralItem")?.body)
    for (const result of [off, on]) expect(outcome(result, "objectLiteralItem")).toMatchObject({ status: "extracted", codes: [] })
    expect(body(off)).toContain('"decl":"t:index.ts#Q"')
    expect(body(off).replaceAll("t:index.ts#Q", "R")).toBe(body(on).replaceAll(/t:index\.ts#RecordA-\w+/g, "R"))
  })

  it("an index read whose use takes `undefined` is option-typed with the flag off, as the flag-on checker types it", () => {
    const body = JSON.stringify(fn(off, "nullish")?.body)
    expect(body).toContain('"k":"index"')
    expect(body).toContain('"type":{"k":"option","some":{"k":"num"},"none":"undef"}')
  })

  it("the `in` operator stays refused TSL-E201 under both flags (it was never lowered)", () => {
    expect(outcome(off, "inOperator")).toMatchObject({ status: "refused", codes: ["TSL-E201"] })
    expect(outcome(on, "inOperator")).toMatchObject({ status: "refused", codes: ["TSL-E201"] })
  })

  it("each flag guards only its own constructs (one on, the other off)", async () => {
    const indexOnly = await extract(true, false)
    const optionalOnly = await extract(false, true)
    // `noUncheckedIndexedAccess` on, `exactOptionalPropertyTypes` off: the index read is the checker's, the key-presence
    // observation is refused.
    expect(outcome(indexOnly, "needsElement")).toMatchObject({ status: "extracted", codes: [] })
    expect(outcome(indexOnly, "keysOfOptional")).toMatchObject({ status: "refused", codes: ["TSL-E246"] })
    expect(outcome(indexOnly, "spreadMerge")).toMatchObject({ status: "refused", codes: ["TSL-E246"] })
    // And the converse.
    expect(outcome(optionalOnly, "needsElement")).toMatchObject({ status: "refused", codes: ["TSL-E246"] })
    expect(outcome(optionalOnly, "keysOfOptional")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(outcome(optionalOnly, "spreadMerge")).toMatchObject({ status: "extracted", codes: [] })
  })

  it("a tsconfig that omits both flags is the flags-off run (the default is off; review F1)", async () => {
    const omitted = await extract(undefined)
    for (const name of Object.keys(REFUSED_OFF)) {
      expect(outcome(omitted, name), name).toMatchObject({ status: "refused", codes: ["TSL-E246"] })
    }
    for (const name of SAME_AS_ON) {
      expect(outcome(omitted, name), name).toMatchObject({ status: "extracted", codes: [] })
      expect(JSON.stringify(fn(omitted, name)?.body), name).toBe(JSON.stringify(fn(off, name)?.body))
    }
  })

  // An index-signature read (review F4) reads a string-keyed plain object: T-P2-143 refused it TSL-E214 at the read; since
  // T-P2-158 it is a modelled own-property read, so the flag's own rule applies again: with the flag off, `mapNeedsValue`
  // (whose use needs the value) is refused TSL-E246 at the read and `mapOption` (whose use takes `undefined`) is lowered
  // from the model, the same TSIR as flag on; with the flag on both extract.
  it("mapNeedsValue: an index-signature read whose use needs the value is refused TSL-E246 with the flag off and extracts with it on (T-P2-158)", async () => {
    const omitted = await extract(undefined)
    for (const result of [off, omitted]) {
      expect(outcome(result, "mapNeedsValue")).toMatchObject({ status: "refused", codes: ["TSL-E246"] })
      expect(located(result, "TSL-E246").filter((d) => d.span.file === "index.ts" && d.span.line === 48)).toHaveLength(1)
    }
    expect(outcome(on, "mapNeedsValue")).toMatchObject({ status: "extracted", codes: [] })
  })

  it("mapOption: an index-signature read whose use takes `undefined` is lowered from the model with the flag off, the same TSIR as flag on (T-P2-158)", async () => {
    const omitted = await extract(undefined)
    for (const result of [off, on, omitted]) expect(outcome(result, "mapOption")).toMatchObject({ status: "extracted", codes: [] })
    expect(JSON.stringify(fn(off, "mapOption")?.body)).toBe(JSON.stringify(fn(on, "mapOption")?.body))
    expect(JSON.stringify(fn(off, "mapOption")?.body)).toContain('"plain":true')
  })

  it("no `a:compilerOption` assumption is recorded, flags off or on", () => {
    for (const result of [off, on]) {
      const assumptions = result.program.modules.flatMap((m) => m.assumptions)
      expect(assumptions.filter((a) => a.id.startsWith("a:compilerOption") || a.k === "compilerOption")).toEqual([])
    }
  })
})
