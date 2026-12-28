import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import type { DeclarationOutcome } from "../src/translation.ts"
import { HEADER, REPO, lean } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-350: Lean's evaluator does not reduce a recursive function (a `partial_fixpoint`), so a constant whose initialiser calls one has
 * no value. The reference run judges it at the call, whatever holds the function: a constant of this module or another, an optional one,
 * a function that calls it, a parameter. A constant that only holds the function, or does not reach the call, has a value. */

const DIR = "packages/translate/test/fixtures/recursive-function-through-a-constant"

const extracted = async (): Promise<ReadonlyMap<string, TsirModule>> => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.status !== "extracted" && o.status !== "typeOnly")).toEqual([])
  return new Map(program.modules.map((m) => [m.path.slice(DIR.length + 1), m]))
}

/** The recursive function each refused constant calls. */
const CALLS: Readonly<Record<string, string>> = {
  cDown: "down", cEven: "isEven", cEvenZero: "isEven", cOddZero: "isOdd", cElsewhere: "down", cAgain: "down", cMaybe: "down", cRuns: "down", cApplied: "down", cThrough: "down",
  cReduced: "down", cGuarded: "down", cDirect: "down",
}

describe("a constant whose initialiser runs a function that another constant holds (T-P6-350)", () => {
  it("is refused at the constant when a recursive function runs, and is Node's value in Lean when none does", { timeout: 900000 }, async () => {
    const modules = await extracted()
    const [held, input] = [modules.get("held.ts")!, modules.get("input.ts")!]
    const node = (await import(pathToFileURL(join(REPO, DIR, "input.ts")).href)) as Record<string, number>
    const { declarations, files, modules: emitted } = translate([held, input])
    const outcome = (name: string): DeclarationOutcome => declarations.get(`v:${DIR}/input.ts#${name}`)!
    for (const [name, callee] of Object.entries(CALLS)) {
      expect(outcome(name), name).toMatchObject({ status: "refused", code: "TSL-E502", detail: expect.stringContaining(`it calls \`${callee}\`, which is recursive (a \`partial_fixpoint\`, not reduced by Lean)`) })
    }
    // The other reasons through a constant; a function whose cycle goes through the constant is refused itself.
    expect(outcome("cLooping")).toMatchObject({ code: "TSL-E502", detail: expect.stringContaining("a `while`/`for(;;)`/`do…while` loop") })
    expect(outcome("cThrower")).toMatchObject({ code: "TSL-E502" })
    expect(outcome("cBox")).toMatchObject({ code: "TSL-E502" })
    expect(outcome("heldCircle")).toMatchObject({ code: "TSL-E500", detail: expect.stringContaining("reference cycle") })
    expect(outcome("cCircle")).toMatchObject({ status: "refused" })

    const names = Object.keys(node)
    const values = names.filter((n) => outcome(n).status === "emitted")
    expect(values.sort()).toEqual(["kAppliedInc", "kFirst", "kGuarded", "kInc", "kLength", "kNever", "kNeverDirect", "kTested"])
    expect(names.filter((n) => !values.includes(n)).sort()).toEqual([...Object.keys(CALLS), "cBox", "cCircle", "cLooping", "cThrower"].sort())
    const blocks = [held, input].map((m) => files[emitted.get(m.path)!.file]!).map((file) => file.slice(file.indexOf("\nnamespace ")))
    const guards = values.map((n) => `#guard ${n} == ${numberTerm(node[n])}`)
    const text = [HEADER([held, input]), ...blocks, `open ${namespacePrefix(input.path, DEFAULT_LEAN_ROOT)}`, ...guards]
    const result = await lean(text.join("\n") + "\n", { name: "RecursiveThroughConstant" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("that never ends is refused too, not run", async () => {
    const endless = (await extracted()).get("endless.ts")!
    expect(translate([endless]).declarations.get(`v:${DIR}/endless.ts#cSpin`)).toMatchObject({ code: "TSL-E502", detail: expect.stringContaining("it calls `spin`, which is recursive") })
  })
})
