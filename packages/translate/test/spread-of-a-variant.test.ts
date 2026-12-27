import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { REPO } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-341: the record of a variant has no field for its tag, so a spread of one into a record that has the field gave none: Lean
 * rejected the module, and with a second spread the translator threw. The spread takes the tag from the type, at each place among the
 * sources: before and after another, conditional or not, and under an optional one. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/spread-of-a-variant"

describe("the spread of a record whose type says the tag (T-P6-341)", () => {
  it("every function agrees with Node in the real Lean compiler, and a wrong answer is rejected", { timeout: 600000 }, async () => {
    const functions = [...readFileSync(join(REPO, DIR, "input.ts"), "utf8").matchAll(/^export function (\w+)\(/gm)].map((m) => m[1]!)
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
    const { ran, agrees, wrong } = await runsAsNode(program.modules, DIR, ["input"], { input: functions })
    expect(ran).toHaveLength(17)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expect(wrong.status).not.toBe(0)
    expect(wrong.output.match(/error/g)).toHaveLength(1)
  })
})
