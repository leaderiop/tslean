import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, derivingInstance, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { leanTerm } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-176: a map whose values are narrower than the declared map's (one variant of a tagged union, alone or beside a nil)
 * lands at the declared map, value by value, its keys and their order kept. Every row runs the fixture function in Node (this process
 * imports the fixture) and becomes a `#guard` on the emitted Lean, in the real compiler. */

const DIR = "packages/translate/test/fixtures/variant-in-map"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

/** Positive (a variant), zero (one nil) and negative (the other). */
const NS = [2, 0, -1]
const FNS = [
  "one", "ordered", "numberKeys", "booleanKeys", "mutableResult",
  "withUndefined", "withNull", "withBoth", "onlyUndefined", "onlyNull",
  "annotated", "annotatedNil", "argument", "alias", "field", "element", "optional", "nested", "lists", "mapped", "readTable", "callback",
  "plainObject", "called", "writtenBefore", "writtenAfter",
]
const APARTS: readonly (readonly [string, unknown])[] = [["z", { _tag: "A", a: 1 }], ["b", { _tag: "A", a: 2 }]]

const ROWS: readonly Row[] = [
  ...FNS.flatMap((fn) => NS.map((n) => ({ fn, args: [n] }))),
  ...["passed", "copied"].flatMap((fn) => [{ fn, args: [new Map()] }, { fn, args: [new Map(APARTS)] }]),
  { fn: "plainPassed", args: [Object.fromEntries(APARTS)] },
  { fn: "whole", args: [{ _tag: "B", b: "bee" }] },
  { fn: "widened", args: [new Map([["z", 3], ["b", 0]])] },
]

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
  readonly names: LeanNames
}

/** A value in a message: `JSON.stringify` prints every map as `{}`. */
const shown = (v: unknown): string | undefined => JSON.stringify(v, (_, x: unknown) => (x instanceof Map ? [...x] : x))

/** The Lean term of a value at a TSIR type. */
const term = (v: unknown, type: TsirType, e: Emitted): string => leanTerm(v, type, e.mod)

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, text: moduleText(mod).join("\n"), names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

/** The unions derive no `BEq`, nor a record that holds one: the guards compare them with one derived here. */
const probe = (e: Emitted, guards: readonly string[]): string => {
  const compared = e.mod.types.flatMap((t) => (t.k === "union" || t.name === "Holder" ? [e.names.ref(t.id, t.k)] : []))
  return [HEADER([e.mod]), e.text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, "deriving instance BEq for TsLean.JsMap", derivingInstance("BEq", compared, e.text), ...guards].join("\n")
}

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  // A function that writes a map has the error type `TslValue`, no parameter of it.
  const error = e.text.includes(`def ${row.fn} {ε : Type}`) ? " (ε := Empty)" : ""
  const call = `(${row.fn}${error} ${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
  return `-- ${row.fn}(${row.args.map((a) => shown(a)).join(", ")}) Node: ${shown(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(node, fn.result, e)} | _ => false)`
}

describe("a map of one variant at a map of the union (T-P6-176)", () => {
  it("every row agrees with Node in the real Lean compiler, and every exported function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(Object.keys(exports).filter((name) => typeof exports[name] === "function")))
    // The headline facts are Node's: the entries in their order, and each nil as itself.
    expect([...(exports["ordered"]!(2) as Map<string, unknown>)]).toEqual([["2", { _tag: "A", a: 7 }], ["1", { _tag: "A", a: 1 }]])
    expect([0, -1].map((n) => (exports["withBoth"]!(n) as Map<string, unknown>).get("k"))).toEqual([null, undefined])
    const outcome = await lean(probe(e, ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), e))), { name: "VariantInMapProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard with the entries in another order, another variant, or the other nil is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const A = (a: number): unknown => ({ _tag: "A", a })
    const wrong = [
      guardFor({ fn: "ordered", args: [2] }, new Map([["1", A(1)], ["2", A(7)]]), e),
      guardFor({ fn: "one", args: [2] }, new Map([["k", { _tag: "B", b: "bee" }]]), e),
      guardFor({ fn: "withBoth", args: [0] }, new Map([["k", undefined]]), e),
    ]
    const outcome = await lean(probe(e, wrong), { name: "VariantInMapControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(wrong.length)
  })

  it("refused: a value that would gain a field, a value with no conversion, and a map written under two names", { timeout: 900000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    const translation = translate(program.modules)
    const id = (fn: string): string => `v:${DIR}/refused.ts#${fn}`
    for (const fn of ["gainsField", "gainsFieldInList", "plainGainsField", "tupleAsList"]) {
      expect(translation.declarations.get(id(fn)), fn).toMatchObject({ status: "refused", code: "TSL-E512", detail: expect.stringContaining("has no conversion") })
    }
    for (const fn of ["writtenSource", "writtenWide", "writtenInField", "writtenParameter"]) {
      expect(outcomes.find((o) => o.decl === id(fn)), fn).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
    }
  })
})
