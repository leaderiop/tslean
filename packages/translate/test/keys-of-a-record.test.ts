import { describe, expect, it } from "vitest"
import { translate } from "../src/translation.ts"
import * as wide from "./fixtures/keys-of-a-record/refused.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-786: `Object.keys`, `Object.values` and `Object.hasOwn` of a string-keyed plain object. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/keys-of-a-record"

it("they give Node's value in the real Lean compiler", { timeout: 900000 }, async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.status === "refused").map((o) => o.decl)).toEqual([`v:${DIR}/refused.ts#wideOwn`])
  const module = program.modules.find((m) => m.path === `${DIR}/input.ts`)!
  const run = { input: module.functions.filter((fn) => fn.exported).map((fn) => fn.name) }
  expect(run.input.length).toBe(12)
  const { agrees, wrong } = await runsAsNode([module], DIR, ["input"], run)
  expect(agrees.output).not.toContain("error")
  expect(agrees.status).toBe(0)
  expectRejected(wrong, FALSE_GUARD)
})

describe("an object with more keys than its type, which becomes such an object, is refused", () => {
  it.each(["wideKeys", "wideValues", "wideEntries", "widePassed"])("%s: by the translator, which has no conversion", async (name) => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const found = translate(program.modules).declarations.get(`v:${DIR}/refused.ts#${name}`)
    expect(found?.status === "refused" ? found.code : found?.status).toBe("TSL-E512")
  })
  it("wideOwn: by the front end already", async () => {
    const { outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.find((o) => o.decl === `v:${DIR}/refused.ts#wideOwn`)?.codes).toEqual(["TSL-E305"])
  })
  it("Node sees the key that the type does not name", () => {
    expect([wide.wideKeys(), wide.wideValues(), wide.wideEntries(), wide.wideOwn(), wide.widePassed({ a: 1, ...{ b: 2 } })]).toEqual([2, 2, 2, true, 2])
  })
})
