import { expect, it } from "vitest"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-327: generic functions that call themselves, and interfaces with a string index signature. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/record-keys-and-index-signatures"
const FILES = ["self-calls", "dictionaries", "other", "third"]

it("they give Node's value in the real Lean compiler", { timeout: 900000 }, async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
  const modules = FILES.map((name) => program.modules.find((m) => m.path === `${DIR}/${name}.ts`)!)
  const run = Object.fromEntries(modules.map((module, i) => [FILES[i]!, module.functions.filter((fn) => fn.exported && fn.instanceOf === undefined).map((fn) => fn.name)]))
  expect(Object.values(run).map((names) => names.length)).toEqual([11, 8, 2, 1])
  const { agrees, wrong } = await runsAsNode(modules, DIR, FILES, run)
  expect(agrees.output).not.toContain("error")
  expect(agrees.status).toBe(0)
  expectRejected(wrong, FALSE_GUARD)
})
