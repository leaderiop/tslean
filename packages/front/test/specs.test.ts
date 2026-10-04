import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { collectSpecAnnotations, materializeSpecFile } from "../src/specs.ts"
import { renderType, specsFixture } from "./support/specs-fixture.ts"

const FIXTURE_DIR = "packages/front/test/fixtures/specs"

describe("spec annotations (route a: synthetic file in project scope)", () => {
  it("collects the //@ requires and //@ ensures lines above a function", () => {
    const sourceText = readFileSync(sourcePathText(), "utf8")
    const annotations = collectSpecAnnotations(sourceText, "pos")
    expect(annotations.requires).toEqual(["n > 0"])
    expect(annotations.ensures).toEqual(["__result > 0"])
    expect(collectSpecAnnotations(sourceText, "nonexistent").requires).toEqual([])

    function sourcePathText(): string {
      return `${FIXTURE_DIR}/input.ts`
    }
  })

  it("materializes a synthetic spec file with typed wrapper functions", () => {
    const synthetic = materializeSpecFile(
      "pos",
      [{ name: "n", type: { k: "num" } }],
      { requires: ["n > 0"], ensures: ["__result > 0"] },
      renderType,
    )
    expect(synthetic.fileName).toBe("__specs_pos.ts")
    expect(synthetic.functions).toEqual(["__spec_pos_requires_0", "__spec_pos_ensures_0"])
    expect(synthetic.content).toContain(
      "export function __spec_pos_requires_0(__result: number, n: number): boolean { return (n > 0) }",
    )
  })

  it("lowers the materialized spec expressions through the expression lowering", async () => {
    await specsFixture("pos", ({ lowerSynthetic }) => {
      const requires = lowerSynthetic("requires")
      if ("refusal" in requires) {
        throw new Error(`requires refused: ${JSON.stringify(requires.refusal)}`)
      }
      expect((requires as { expr: { k: string; op: string } }).expr).toMatchObject({
        k: "num",
        op: "gt",
      })
      const ensures = lowerSynthetic("ensures")
      expect(ensures).toHaveProperty("expr")
    })
  })

  it("refuses calls inside spec expressions (side-effect free specs)", async () => {
    await specsFixture("specWithCall", ({ lowerSynthetic }) => {
      const refused = lowerSynthetic("requires") as { refusal?: { code: string } }
      expect(refused.refusal?.code).toBe("TSL-E213")
    })
  })
})
