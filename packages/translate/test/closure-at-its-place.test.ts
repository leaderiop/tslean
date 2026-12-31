import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode } from "./support/runs-as-node.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { leanTerm, resultGuard, throwGuard } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-722: a closure has the type its place wants. A local that holds one is written with its type, and a declaration that puts the
 * closure a call gives into a field has the field's error type. Every function of the fixture is compiled by Lean, and each one that takes
 * a number and gives one is run in Node and becomes a `#guard`. */

const DIR = "packages/translate/test/fixtures/closure-at-its-place"
const REL = `${DIR}/input.ts`
/** What the two externals are, for the probe that runs them. */
const EXTERNALS = { flatMap_693ac5ff: "do return (← TsLean.Array.mapM p1 p0).flatten", from_163d3275: "TsLean.Array.mapM p1 p0" }
const NUMBERS = [0, 1, 2, 5]

async function fixture() {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  const translation = translate([mod])
  const errorType = (name: string) => (translation.declarations.get(`v:${REL}#${name}`) as { errorType?: unknown } | undefined)?.errorType
  const js = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (n: number) => number>
  const run = mod.functions.filter((f) => f.exported && f.result.k === "num")
  const guards = run.flatMap((fn) => NUMBERS.map((n) => {
    const call = `(${fn.name}${errorType(fn.name) === "generic" ? " (ε := Empty)" : ""} ${leanTerm(n, fn.params[0]!.type, mod)})`
    try {
      return { threw: false, text: resultGuard(call, js[fn.name]!(n), fn.result, mod) }
    } catch (thrown) {
      return { threw: true, text: throwGuard(call, thrown, null, mod) }
    }
  }))
  const probe = (rows: readonly string[]): string => [HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...rows].join("\n")
  return { mod, translation, errorType, run, guards, probe }
}

describe("a closure has the type its place wants (T-P6-722)", () => {
  it("Lean compiles every function of the fixture, and what they give is what Node gives", { timeout: 900000 }, async () => {
    const { mod, translation, run, guards, probe } = await fixture()
    expect(mod.constants.map((c) => [c.name, translation.declarations.get(c.id)?.status])).toEqual(["emptyConstant", "mappedConstant", "checkedConstant", "holdsIt"].map((name) => [name, "emitted"]))
    expect(mod.functions.filter((f) => translation.declarations.get(f.id)?.status !== "emitted").map((f) => f.name)).toEqual([])
    expect(run.length).toBeGreaterThan(20)
    // Both ends occur, so neither kind of guard is idle.
    expect(new Set(guards.map((g) => g.threw))).toEqual(new Set([true, false]))
    const outcome = await lean(probe(guards.map((g) => g.text)), { name: "ClosureAtItsPlace" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("a library function that is an external gives closures of the field's error type too", { timeout: 900000 }, async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const modules = program.modules.filter((m) => m.path === `${DIR}/externals.ts`)
    const { ran, agrees, wrong } = await runsAsNode(modules, DIR, ["externals"], { externals: ["flatMappedRead", "fromRead"] }, EXTERNALS)
    expect(ran).toHaveLength(2)
    expect(agrees).toMatchObject({ status: 0 })
    expect(agrees.output).not.toContain("error")
    expectRejected(wrong, FALSE_GUARD)
  })

  it("control: a guard with a wrong value is rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod, probe } = await fixture()
    const outcome = await lean(probe([resultGuard("(fieldRead (TsLean.JsNum.int 2))", 3, { k: "num" }, mod)]), { name: "ClosureAtItsPlaceControl" })
    expectRejected(outcome, FALSE_GUARD)
  })

  it("only a declaration that puts a closure of its own block into a field has the field's error type", async () => {
    const { mod, errorType } = await fixture()
    for (const { name } of mod.functions.filter((f) => /^make[A-Z](?!esult|akerOfModule|nreadInALambda)/.test(f.name))) expect({ name, errorType: errorType(name) }).toEqual({ name, errorType: "opaque" })
    // One that throws a record and gives a closure has that error type itself.
    expect(errorType("refusing")).toBe("opaque")
    for (const name of ["refusingNumber", "refusingAlone", "takesClosure", "alone"]) expect({ name, errorType: errorType(name) }).toMatchObject({ name, errorType: { declared: { k: "ref" } } })
    // Lean converts no error at a call: what such a declaration calls has its error type, and what calls that, and what this one calls.
    for (const name of ["checked", "checkedMaker", "checkedOne", "checkedCall", "besideACall", "inAnArgument", "afterACall", "checkedNine", "bothChecks", "second", "secondAlone", "inLambda", "byName", "byConstant", "aloneInLambda", "aloneByName", "aloneCaught", "aloneByConstant"]) expect({ name, errorType: errorType(name) }).toEqual({ name, errorType: "opaque" })
    // The name of a module function takes the field's error type where it stands, so these stay generic.
    for (const name of ["later", "deep", "many", "maybe", "sum", "makeResult", "makeMakerOfModule", "plainCall", "plainMap", "plainList", "eitherMaker", "makerOfMakers", "listOfMakers", "next"]) expect({ name, errorType: errorType(name) }).toEqual({ name, errorType: "generic" })
  })

  it("the name of a local function is written with its type", async () => {
    const text = moduleText((await fixture()).mod).join("\n")
    expect(text).toContain("let a : (Unit → TsLean.JsResult ε (Unit → TsLean.JsResult ε TsLean.JsNum)) := ")
    expect(text).not.toMatch(/let (?:mut )?\S+ := \(?fun /)
  })
})
