import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

/* T-P6-13: the translator's half of generic type declarations. Each named instantiation the front end registers
 * (`Box__str`, `Box__num`, `Pair__num_str`, a recursive `Chain__num`) is an ordinary record declaration: it is emitted as
 * one, every extracted function over it is emitted, and the module compiles in the real Lean compiler. The DRT half
 * (values against Node) is packages/cli/test/drt-generic-type-declarations.test.ts. */

const recorded = recordings(import.meta.url)
const DIR = "packages/front/test/fixtures/generic-type-declarations"
const INPUT = `${DIR}/input.ts`

async function input(): Promise<{ readonly module: TsirModule; readonly extracted: ReadonlySet<string> }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  const module = program.modules.find((m) => m.path === INPUT) as TsirModule
  return { module, extracted: new Set(outcomes.filter((o) => o.status === "extracted").map((o) => o.decl)) }
}

describe("generic type declarations through the translator (T-P6-13)", () => {
  it("every instantiation is an emitted declaration, and every extracted function over one is emitted", { timeout: 120000 }, async () => {
    const { module, extracted } = await input()
    const translation = translate([module])
    expect(translation.projectRefusals).toEqual([])
    const instances = ["Box__str", "Box__num", "Pair__num_str", "Pair__bool_num", "Chain__num"].map((name) => `t:${INPUT}#${name}`)
    for (const id of instances) {
      expect(module.types.some((d) => d.id === id), id).toBe(true)
      expect(translation.declarations.get(id)?.status, id).toBe("emitted")
    }
    expect(module.functions.length).toBeGreaterThan(0)
    for (const fn of module.functions) {
      expect(extracted.has(fn.id as string), fn.name).toBe(true)
      expect(translation.declarations.get(fn.id as string)?.status, fn.name).toBe("emitted")
    }
  })

  it("the module compiles in the real Lean compiler, two instantiations of one generic as two types", { timeout: 600000 }, async () => {
    const { module } = await input()
    const translation = translate([module])
    const emitted = moduleText(module).join("\n")
    const ns = translation.modules.get(module.path)!.lean
    // Two instantiations of `Box` are two record types: the field `value` of each has its own argument's type.
    const checks = [
      `example (b : ${ns}.Record_Box__str) : TsLean.JsString := b.value`,
      `example (b : ${ns}.Record_Box__num) : TsLean.JsNum := b.value`,
      `example (c : ${ns}.Record_Chain__num) : Option ${ns}.Record_Chain__num := c.rest`,
    ]
    const result = await lean(`${HEADER([module])}\n${emitted}\n${checks.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })
})
