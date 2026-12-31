import { expect, it } from "vitest"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { type Externals, runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-741: the limit of `split` that is `undefined`, or may be, is no number of the model: the call is an external, whose type Lean accepts. It
 * was taken for the modelled call, with a text that Lean rejects. The externals are defined here as Node's `split`. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/undefined-as-an-argument"
const EXTERNALS: Externals = {
  split_23784359: "TsLean.JsString.split p0 (some p1) p2",
  split_2e58616e: "TsLean.JsString.split p0 (some p1) (match p2 with | () => none)",
}

it("a call with `undefined` for an optional parameter is built by the real Lean compiler, and gives Node's value", { timeout: 900000 }, async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.status !== "extracted")).toEqual([])
  const { agrees, wrong } = await runsAsNode(program.modules, DIR, ["input"], { input: ["splitUpToNothing", "splitUpToMaybe", "splitUpToGiven"] }, EXTERNALS)
  expect(agrees.output).not.toContain("error")
  expect(agrees.status).toBe(0)
  expectRejected(wrong, FALSE_GUARD)
})
