import { describe, expect, it } from "vitest"
import type { ObjectSource, TsirExpr, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import type { LeanRun } from "../../cli/src/lean/start.ts"
import { lean, moduleText, renderRun } from "./support/lean-probe.ts"
import { functionOf, moduleOf, translateOne } from "./support/translate-one.ts"
import { numberTerm as N, optionTerm } from "./support/scalar-terms.ts"

/** `spreadMerge` (CCR-EL-142): several sources, later wins per key, an optional
 * key of a spread source falls through when absent, an explicit property
 * overrides even with `undefined`. Every case is emitted AND run in Lean. */

const NUM: TsirType = { k: "num" }
const UNDEF: TsirType = { k: "undef" }
const BOOL: TsirType = { k: "bool" }
const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const ref = (name: string): TsirType => ({ k: "ref", decl: `t:input.ts#${name}` })

const record = (name: string, fields: readonly { name: string; type: TsirType; optional: boolean }[]): TsirTypeDecl =>
  ({ k: "record", id: `t:input.ts#${name}`, name, fields, exact: true }) as TsirTypeDecl

// R is the literal's type; Full has a required `k`, Maybe an optional `k`, Just only `a`.
const TYPES = [
  record("R", [{ name: "a", type: NUM, optional: false }, { name: "k", type: NUM, optional: true }]),
  record("Full", [{ name: "a", type: NUM, optional: false }, { name: "k", type: NUM, optional: false }]),
  record("Maybe", [{ name: "k", type: NUM, optional: true }]),
  record("Just", [{ name: "a", type: NUM, optional: false }]),
]

const e = (fields: Record<string, unknown>, type: TsirType = NUM): TsirExpr => ({ type, span: SPAN, ...fields }) as unknown as TsirExpr
const num = (n: number): TsirExpr => e({ k: "lit", value: n })
const field = (name: string, value: TsirExpr) => ({ name, value })
const full = (a: number, k: number): TsirExpr => e({ k: "object", decl: "t:input.ts#Full", fields: [field("a", num(a)), field("k", num(k))] }, ref("Full"))
const maybe = (k: number | undefined): TsirExpr =>
  e({ k: "object", decl: "t:input.ts#Maybe", fields: k === undefined ? [] : [field("k", num(k))] }, ref("Maybe"))
const just = (a: number): TsirExpr => e({ k: "object", decl: "t:input.ts#Just", fields: [field("a", num(a))] }, ref("Just"))
const props = (...fields: { name: string; value: TsirExpr }[]): ObjectSource => ({ k: "props", fields })
const spread = (value: TsirExpr): ObjectSource => ({ k: "spread", value })
const when = (test: boolean, then: ObjectSource[], other: ObjectSource[]): ObjectSource => ({
  k: "when",
  test: e({ k: "lit", value: test }, BOOL),
  then,
  else: other,
})
const merge = (...sources: ObjectSource[]): TsirExpr => e({ k: "spreadMerge", sources }, ref("R"))
const undef = e({ k: "libConst", model: "lib:es/undefined#value" }, UNDEF)

/** The probe function's body for `expr`: bindings, then `return <term>`. */
function body(expr: TsirExpr): readonly string[] {
  return translateOne({ expr }, { types: TYPES, functions: [functionOf("input.ts", "f", { result: NUM, body: [{ k: "return", value: num(0) } as never] })] }).bodyLines
}
/** The term of an expression that binds nothing. */
function emit(expr: TsirExpr): string {
  const lines = body(expr)
  expect(lines.length).toBe(1)
  return lines[0]!.replace(/^return /, "")
}

const R = (a: number, k: number | undefined): string =>
  `({ a := ${N(a)}, k := ${optionTerm(k)} } : TsLeanCorpus.Input.Record_R)`

/** name, TSIR, expected Lean value of `R` (what JavaScript builds). */
const CASES: readonly (readonly [string, TsirExpr, string])[] = [
  // { ...just, ...maybe }: disjoint keys.
  ["disjoint", merge(spread(just(1)), spread(maybe(5))), R(1, 5)],
  ["disjoint, later optional absent", merge(spread(just(1)), spread(maybe(undefined))), R(1, undefined)],
  // { ...full, ...full }: an overlapping required key, the later wins.
  ["required overlap", merge(spread(full(1, 10)), spread(full(2, 20))), R(2, 20)],
  // { ...full, ...maybe }: an optional key of the later source overrides only when present.
  ["optional overrides when present", merge(spread(full(1, 10)), spread(maybe(7))), R(1, 7)],
  ["optional falls through on none", merge(spread(full(1, 10)), spread(maybe(undefined))), R(1, 10)],
  // { a: 1, ...just }: the spread overrides the earlier property.
  ["property before a spread", merge(props(field("a", num(1))), spread(just(2))), R(2, undefined)],
  // { ...just, a: 3 }: the later property overrides.
  ["property after a spread", merge(spread(just(2)), props(field("a", num(3)))), R(3, undefined)],
  // { ...full, k: undefined }: an explicit `undefined` overrides (`none` is the model's undefined).
  ["explicit undefined overrides", merge(spread(full(1, 10)), props(field("k", undef))), R(1, undefined)],
  // { ...full, ...maybe, ...maybe }: three sources, the last present one wins.
  ["three spreads", merge(spread(full(1, 10)), spread(maybe(7)), spread(maybe(undefined))), R(1, 7)],
  ["three spreads, last present", merge(spread(full(1, 10)), spread(maybe(undefined)), spread(maybe(8))), R(1, 8)],
  // { a: 1, ...maybe, k: 4 }: properties around a spread.
  ["properties around a spread", merge(props(field("a", num(1))), spread(maybe(7)), props(field("k", num(4)))), R(1, 4)],
  // { ...full, ...(c ? {} : { k: 9 }) }: the spread of a conditional.
  ["when: empty branch", merge(spread(full(1, 10)), when(true, [], [props(field("k", num(9)))])), R(1, 10)],
  ["when: property branch", merge(spread(full(1, 10)), when(false, [], [props(field("k", num(9)))])), R(1, 9)],
  ["when: followed by a later source", merge(spread(full(1, 10)), when(true, [spread(maybe(6))], []), props(field("a", num(5)))), R(5, 6)],
]

describe("spreadMerge emission (T-P0-25, CCR-EL-142)", () => {
  it("emits a per-key fold over the sources, in source order", () => {
    const text = emit(merge(spread(full(1, 10)), spread(maybe(7))))
    // Full.k is required: the later optional source overrides only when `some`.
    // The payload's binder is a fresh name of the supply (T-P2-116).
    expect(text).toMatch(/k := \(match spread_2\.k with \| some (present_\d+) => some \1 \| none => \(some spread_1\.k\)\)/)
    expect(text).toContain("a := spread_1.a")
    // Every type and declaration reference is qualified by its module (T-P2-55).
    expect(text).toMatch(/^\(let spread_1 := .*; let spread_2 := .*; \(\{ .* \} : TsLeanCorpus\.Input\.Record_R\)\)$/)
  })

  it("a later explicit property replaces the value, undefined included", () => {
    const text = emit(merge(spread(full(1, 10)), props(field("k", undef))))
    expect(text).toContain("k := none")
  })

  it("the test of a `when` is evaluated where the conditional sits and only the taken branch runs", () => {
    const call = e({ k: "call", callee: "v:input.ts#f", args: [] }, NUM)
    const lines = body(merge(spread(full(1, 10)), when(true, [], [props(field("k", call))])))
    const text = lines.slice(0, -1).join("\n")
    // The fallible call sits inside the else branch of a bound conditional.
    expect(text).toMatch(/let merge_\d+ ← if .* then do\n\s+pure .*\n\s+else do\n\s+let f_\d+ ← TsLeanCorpus\.Input\.f\n/)
    expect(lines[lines.length - 1]).toMatch(/^return merge_\d+$/)
  })

  it("every case builds in Lean and evaluates to what JavaScript builds", { timeout: 360000 }, async () => {
    const m = moduleOf("input.ts", { types: TYPES })
    const namespaces = moduleText(m)
    const defs = CASES.map(([, expr], i) => `def case${i} : TsLeanCorpus.Input.Record_R := ${emit(expr)}`)
    const guards = CASES.map(([name, , expected], i) => `#guard case${i} == ${expected} -- ${name}`)
    // Every record is an abbrev of a canonical shape (T-P2-09-F4): declare them inline.
    const shapes = translate([m]).files["TsLeanCorpus/Shapes.lean"]!.split("\n").filter((l) => !l.startsWith("import ")).join("\n")
    const text = `import TsLean\nimport TsLean.Value\nopen TsLean\n${shapes}\n${namespaces.join("\n")}\n\n${defs.join("\n")}\n\n${guards.join("\n")}\n`
    const result = await lean(text, { name: "SpreadMergeProbe", runTimeoutMs: 100000 })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })
})

/** T-PIPE-06 review: `lean-probe.ts` is a wrapper over the Lean port, and its callers match on the text it renders
 * (`not.toContain("error")`, `KEYCASE n verdict`). The rendering keeps lake's shape: severity in every diagnostic row. */
describe("renderRun: the text of a Lean run, in the shape raw lake output had", () => {
  const run = (diagnostics: LeanRun["diagnostics"], lines: readonly string[]): LeanRun => ({ exit: 1, diagnostics: [...diagnostics], lines: [...lines] })
  it("renders each diagnostic as file:line:column: severity: message, then the plain lines", () => {
    const out = renderRun(run([{ file: "<Probe>/Probe.lean", line: 3, column: 8, severity: "error", message: "Type mismatch" }], ["KEYCASE 0 ok"]))
    expect(out).toBe("<Probe>/Probe.lean:3:8: error: Type mismatch\nKEYCASE 0 ok\n")
    expect(renderRun(run([{ file: "A.lean", line: 1, column: 1, severity: "error", name: "lean.invalidField", message: "Invalid field" }], []))).toBe("A.lean:1:1: error(lean.invalidField): Invalid field\n")
  })
  it("keeps warnings distinguishable from errors, and an empty run empty", () => {
    expect(renderRun(run([{ file: "A.lean", line: 1, column: 1, severity: "warning", message: "unused" }], []))).not.toContain("error")
    expect(renderRun(run([], []))).toBe("")
  })
})
