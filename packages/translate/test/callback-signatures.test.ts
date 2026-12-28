import { describe, expect, it } from "vitest"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode, type Externals } from "./support/runs-as-node.ts"

const recorded = recordings(import.meta.url)

/** T-P6-303: a function of the program at a type that shows fewer parameters than it takes. Its name keeps them, so its calls and the
 * library functions that call it give it what JavaScript gives. Before, `const f: (a: number) => number = (...a) => a.length;
 * [5, 5].map(f)` was `[1, 1]` in Lean and `[3, 3]` in Node, and a function with a default or an optional parameter was refused. */
const DIR = "packages/translate/test/fixtures/callback-signatures"

const CALLED = ["own", "widened", "withTail", "constant", "imported", "defaultCalled", "optionalCalled", "constantDefault", "between", "plain", "short"]
const HANDED = ["mapDefault", "mapConstant", "mapImported", "mapOptional", "mapDirect", "declared", "parens", "expression", "flatDefault", "filterDefault", "reduceDefault", "fromRest", "fromDefault", "sortRest"]

/** The members as JavaScript runs them: each gives its callback the index too. */
const eachOf = (what: string): string => `(p0.zipIdx.mapM fun x => ${what})`
const ANSWERS = eachOf("p1 x.1 (.int x.2)")
const EXTERNALS: Externals = {
  map_9cdc0827: ANSWERS,
  from_9cdc0827: ANSWERS,
  flatMap_9742699d: `do return (← ${ANSWERS}).flatten`,
  filter_3703744c: `do return (← ${eachOf("do return if ← p1 x.1 (.int x.2) then [x.1] else []")}).flatten`,
  reduce_acba0e54: "p0.zipIdx.foldlM (fun s x => p1 s x.1 (.int x.2)) p2",
  // The callback answers a length: a sort of two elements that asks it once.
  sort_9cdc0827: "do return if (← p1 (.int 0) (.int 0)) = .int (-1) then p0 else []",
}

describe("a function that is given more arguments than its type shows (T-P6-303)", () => {
  it("a name keeps the parameters of its function: Lean gives what Node gives", { timeout: 300_000 }, async () => {
    const { modules } = (await recorded(`${DIR}/tsconfig.json`)).program
    const { ran, agrees, wrong } = await runsAsNode(modules, DIR, ["lib", "input"], { input: [...CALLED, ...HANDED] }, EXTERNALS)
    expect(ran).toHaveLength(CALLED.length + HANDED.length)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expectRejected(wrong, FALSE_GUARD, { times: 1 })
  })
})
