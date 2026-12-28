import { resolve } from "node:path"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { probeNativeReads } from "../src/tsapi.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"
import { closeKeptChecker, onKeptChecker } from "./support/kept-checker.ts"
import { stackOfNames } from "./support/whole-stack.ts"

/** T-P6-205: whether a use of an enum is refused depends on the declaration of the enum, never on a name that another enum, or a
 * member of another, shares with it. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/refused-enum-member-names"

afterAll(closeKeptChecker)

const outcomeIn = (extraction: Extraction, file: string, name: string): string => {
  const row = extraction.outcomes.find((o) => o.decl === `v:${DIR}/${file}#${name}` || o.decl === `t:${DIR}/${file}#${name}`)
  return row === undefined ? "absent" : [row.status, ...row.codes].join(" ")
}

describe("a refused enum refuses its own uses alone (T-P6-205)", () => {
  let extraction!: Extraction
  beforeEach(async () => {
    extraction = await extractCached(`${DIR}/tsconfig.json`, REPO)
  })
  const outcome = (name: string) => outcomeIn(extraction, "input.ts", name)
  const parameterOf = (name: string) => extraction.program.modules[0]!.functions.find((f) => f.name === name)?.params[0]?.type

  it.each([
    "one", "oneOption", "oneMember", "oneUnion", "oneList", "oneKeys", "oneField", "oneAlias", "oneC",
    "twoMember", "twoAlias", "holderMember", "named", "innerMember", "innerUnion", "innerAlias", "AliasRecord", "recordAlias", "AliasInnerMap", "innerMapAlias",
  ])("extracts %s, whose enum shares a name with a refused one or with a member of it", (name) => {
    expect(outcome(name)).toBe(name.startsWith("Alias") ? "typeOnly" : "extracted")
  })

  it("maps a member of such an enum to its value", () => {
    expect(parameterOf("one")).toEqual({ k: "lit", value: "one" })
    expect(parameterOf("oneAlias")).toEqual({ k: "lit", value: "one" })
    expect(parameterOf("twoAlias")).toEqual({ k: "lit", value: "x" })
    expect(parameterOf("innerAlias")).toEqual({ k: "lit", value: "ic" })
    expect(parameterOf("recordAlias")).toEqual({ k: "lit", value: "record" })
    expect(parameterOf("innerMapAlias")).toEqual({ k: "str" })
  })

  it.each([
    "Num", "Mixed", "HasNum", "AliasNum", "AliasMixedC", "Set", "AliasSet", "setAlias",
    "num", "numMember", "numOption", "numField", "numAlias", "mixed", "mixedMember", "mixedNumber", "mixedUnion", "mixedAlias",
    "before", "beforeUnion", "after", "afterUnion",
  ])("refuses %s TSL-E114, as it is of a refused enum", (name) => {
    expect(outcome(name)).toBe("refused TSL-E114")
  })

  // The refusal is of the alias alone, and refuses too much: T-P6-233.
  it("reads an alias of the library's `Record` from its written arguments", () => {
    expect(outcome("AliasKeys")).toBe("refused TSL-E113")
    expect(outcome("keysAlias")).toBe("extracted")
  })

  it("names the enum, and the member with its enum", () => {
    const messages = extraction.program.diagnostics.map((d) => d.message)
    expect(messages).toContainEqual(expect.stringMatching(/: enum Mixed$/))
    expect(messages).toContainEqual(expect.stringMatching(/: enum member Mixed\.C$/))
    expect(messages).toContainEqual(expect.stringMatching(/: enum member Num\.A$/))
  })
})

describe("a panic at an enum refuses the members of its parts in other files (T-P6-205)", () => {
  /** Extract the parts with one panic, at the `n`-th read the collection makes with `query` (0: none). */
  async function extractWithPanic(query: string, n: number): Promise<{ readonly extraction: Extraction; readonly reads: number }> {
    const read = new RegExp(`at (?:Object\\.)?${query} `)
    let reads = 0
    probeNativeReads(() => {
      // For speed only: after the panic no other read can be the `n`-th.
      if (n > 0 && reads === n) return
      const stack = stackOfNames()
      if (!stack.includes("collectTypeDeclsOnce") || !read.test(stack)) return
      if (++reads === n) throw new Error("injected checker panic")
    })
    try {
      return { extraction: await onKeptChecker(() => extractProgram(`${DIR}/tsconfig.panic.json`, { repoRoot: REPO })), reads }
    } finally {
      probeNativeReads(undefined)
    }
  }
  const ENUMS = [
    ["part-a.ts", "Global", ["globalA", "globalB", "globalC"]],
    ["part-module.ts", "Aug", ["augA", "augB"]],
  ] as const
  const APART = ["nested", "apart"]

  it("without a panic every use is extracted", async () => {
    const { extraction } = await extractWithPanic("typeAt", 0)
    for (const [file, , uses] of ENUMS) for (const use of uses) expect(outcomeIn(extraction, file, use), use).toBe("extracted")
    for (const use of APART) expect(outcomeIn(extraction, "part-a.ts", use), use).toBe("extracted")
    expect(outcomeIn(extraction, "part-module.ts", "other")).toBe("extracted")
  })

  // `symbolAt` and `declarationsOf`: the parts are not read when it panics. `typeAt`: they are.
  it.each(["symbolAt", "declarationsOf", "typeAt"])("whichever `%s` read of the enum panics, once, no member of a part is admitted, and no other enum is refused", async (query) => {
    const hit = new Set<string>()
    let unread = 0
    const { reads } = await extractWithPanic(query, 0)
    for (let n = 1; n <= reads; n++) {
      const { extraction } = await extractWithPanic(query, n)
      // The panic is in `part-other.ts`, read for the types that `part-module.ts` imports (T-P6-413): which types stay there is not known,
      // so each use of a type that is declared outside `part-module.ts` is refused for the panic. No other module imports one.
      const other = outcomeIn(extraction, "part-module.ts", "other")
      const imported = other === "refused TSL-E241"
      if (imported) unread++
      for (const [file, name, uses] of ENUMS) {
        const refused = outcomeIn(extraction, file, name) === "refused TSL-E241"
        if (refused) hit.add(name)
        for (const use of uses) expect(outcomeIn(extraction, file, use), `${query} ${n} ${use}`).toBe(refused ? "refused TSL-E114" : imported && name === "Aug" ? "refused TSL-E241" : "extracted")
      }
      for (const use of APART) expect(outcomeIn(extraction, "part-a.ts", use), `${query} ${n} ${use}`).toBe("extracted")
      // Told from a part by the parts alone, so only when they are read.
      if (query === "typeAt") expect(other, `${query} ${n}`).toBe(imported ? "refused TSL-E241" : "extracted")
    }
    expect([...hit].sort()).toEqual(["Aug", "Global"])
    expect(unread).toBe(query === "typeAt" ? 2 : 1)
  })
})
