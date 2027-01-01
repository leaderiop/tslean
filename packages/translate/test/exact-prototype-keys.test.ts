import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { REPO } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

const recorded = recordings(import.meta.url)

/** T-P6-812: an object of a class at an interface, converted to a type with an optional name. What is accepted gives in real Lean what
 * Node gives; each program of `refused.ts` finds the name in Node, where the model has none. */

const DIR = "packages/translate/test/fixtures/exact-prototype-keys"
const INPUT = ["plain", "otherMethod", "otherGetter", "onClass", "literal", "copied", "copiedLocal", "ofFunction", "givenFunction", "asked"]

describe("an object of a class that is held at an interface (T-P6-812)", () => {
  it("has in Lean no name that it has not in Node", { timeout: 900000 }, async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const { ran, agrees, wrong } = await runsAsNode(program.modules.filter((m) => m.path !== `${DIR}/refused.ts`), DIR, ["classes", "input"], { input: INPUT })
    expect(ran).toHaveLength(10)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expectRejected(wrong, FALSE_GUARD, { times: 1 })
  })

  it("is refused where Node finds the name on the prototype", async () => {
    const { outcomes } = await recorded(`${DIR}/tsconfig.json`)
    const functions = Object.entries((await import(pathToFileURL(join(REPO, DIR, "refused.ts")).href)) as Record<string, (arg: number) => number>)
    expect(functions.length).toBe(21)
    for (const [name, run] of functions) {
      expect({ name, found: run(1) !== 7 }).toEqual({ name, found: true })
      expect({ name, ...outcomes.find((o) => o.decl === `v:${DIR}/refused.ts#${name}`) }).toMatchObject({ name, status: "refused", codes: ["TSL-E305"] })
    }
  })
})
