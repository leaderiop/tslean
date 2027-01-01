import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"

/** T-P6-269: with `noUncheckedIndexedAccess` off, an index read inside a literal or a conditional is the option of the element where
 * its place is typed `T | undefined`, as it is at a returned value and an argument. What the checker says with the flag on is the
 * measure. The values are judged in `packages/translate/test/unchecked-element-in-a-literal.test.ts`. */

const DIR = "packages/front/test/fixtures/unchecked-element-in-a-literal"
const REPO = resolve(import.meta.dirname, "../../..")
const unchecked = extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
const checked = extractTypeValid(`${DIR}/tsconfig.checked.json`, { repoRoot: REPO })

const exportedOf = (file: string): string[] => [...readFileSync(resolve(REPO, DIR, file), "utf8").matchAll(/^export (?:function|const) (\w+)/gm)].map((m) => m[1]!)

describe("an element inside a literal or a conditional, `noUncheckedIndexedAccess` off (T-P6-269)", () => {
  it("is lowered as with the flag on, where its place is typed `T | undefined`", async () => {
    const [off, on] = [await unchecked, await checked]
    const functionsOf = ({ program }: typeof off): Map<string, string> => new Map(program.modules.find((m) => m.path === `${DIR}/input.ts`)!.functions.map((f) => [f.name, JSON.stringify(f)]))
    const [without, flagged] = [functionsOf(off), functionsOf(on)]
    const names = exportedOf("input.ts")
    expect(names.length).toBe(31)
    for (const name of names) {
      expect(flagged.get(name), name).toBeDefined()
      expect(without.get(name), name).toBe(flagged.get(name))
    }
  })

  it("is refused where the checker reads its own type of what holds it", async () => {
    const { outcomes } = await unchecked
    const refused = outcomes.flatMap((o) => (o.status === "refused" && o.decl.startsWith(`v:${DIR}/refused.ts#`) ? [[o.decl.split("#").pop()!, ...o.codes]] : []))
    const names = exportedOf("refused.ts")
    expect(names.length).toBe(23)
    expect(refused.sort()).toEqual(names.sort().map((name) => [name, "TSL-E246"]))
  })
})
