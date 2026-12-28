import { describe, expect, it } from "vitest"
import { recordings } from "./support/recorded-tsir.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-488: a generic record that holds itself through a union (a list, a tree). The union met inside its own mapping was taken
 * back while the reference to it stayed, so valid functions were refused, and before that Lean rejected the module. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/generic-held-through-a-union"
const FORMS = ["union", "other-argument", "list", "tree", "children", "variants"]

describe("a generic that holds itself through a union (T-P6-488)", () => {
  it("each form is accepted, by Lean too, and what walks a list and a tree agrees with Node", { timeout: 600000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
    for (const form of FORMS) expect(outcomes, form).toContainEqual(expect.objectContaining({ decl: `v:${DIR}/${form}.ts#f`, status: "extracted" }))
    const { ran, agrees, wrong } = await runsAsNode(program.modules, DIR, [...FORMS, "walk"], { walk: ["sum", "depth", "order"] })
    expect(ran).toHaveLength(3)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expect(wrong.output.match(/did not evaluate to `true`/g)).toHaveLength(1)
  })
})
