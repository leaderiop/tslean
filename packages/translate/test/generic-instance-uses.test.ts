import { expect, it } from "vitest"
import { FORM_IDS } from "@ts-lean/tsir/builtins"
import { RESULT_FOLLOWS } from "../src/facade.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-773: every use of a value in an instance of a generic function is at the type the body has for it, whatever a test before it, the member that
 * gives it, or the type argument left of that type. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/generic-instance-uses"
const FILES = ["narrowed", "claimed", "members", "options", "rest", "elements", "nils"]

it("the uses of a value in an instance give Node's value in the real Lean compiler", { timeout: 900000 }, async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
  const modules = FILES.map((name) => program.modules.find((m) => m.path === `${DIR}/${name}.ts`)!)
  const run = Object.fromEntries(modules.map((module, i) => [FILES[i]!, module.functions.filter((fn) => fn.exported && fn.instanceOf === undefined).map((fn) => fn.name)]))
  expect(Object.values(run).map((names) => names.length)).toEqual([16, 10, 8, 15, 3, 9, 14])
  // A false claim fails the model: its value is a text, which is not one of the type claimed.
  const { agrees, wrong } = await runsAsNode(modules, DIR, FILES, run, undefined, { "options.lied": [2] })
  expect(agrees.output).not.toContain("error")
  expect(agrees.status).toBe(0)
  expectRejected(wrong, FALSE_GUARD)
})

it("each form of the library says what the type of its result follows", () => {
  expect(Object.keys(RESULT_FOLLOWS).sort()).toEqual([...FORM_IDS].sort())
})
