import { resolve } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import type { TsirFunction, TsirProgram } from "@ts-lean/tsir"
import { extractCached } from "./support/extract-cache.ts"

/** T-P6-261: `ns.map(() => 1)` is the call `ns.map((_) => 1)` is: JavaScript drops the arguments that a function does not declare. It was an
 * external, of whose result nothing is known. The values are in `packages/translate/test/callback-without-parameters.test.ts`. */
const DIR = "packages/front/test/fixtures/callback-without-parameters"
const REPO = resolve(import.meta.dirname, "../../..")

describe("a callback that declares fewer parameters than the call passes (T-P6-261)", () => {
  let program: TsirProgram
  let codes: ReadonlyMap<string, readonly string[]>
  beforeAll(async () => {
    const extracted = await extractCached(`${DIR}/tsconfig.json`, REPO)
    program = extracted.program
    codes = new Map(extracted.outcomes.filter((o) => o.status === "refused").map((o) => [o.decl.split("#")[1]!, o.codes]))
  }, 600000)
  const text = (name: string): string => JSON.stringify(program.modules.flatMap((m) => m.functions as readonly TsirFunction[]).find((f) => f.name === name)!.body)
  const forms = (name: string): readonly string[] => [...text(name).matchAll(/"form":"([^"]+)"/g)].map((m) => m[1]!)

  it.each([
    ["map", "Array.map", 0], ["filter", "Array.filter", 0], ["find", "Array.find", 0], ["some", "Array.some", 0], ["every", "Array.every", 0], ["reduce", "Array.reduce", 0], ["reduceOne", "Array.reduce", 1],
    ["sort", "Array.sort:cmp", 0], ["sortOne", "Array.sort:cmp", 1], ["sortRest", "Array.sort:cmp", 1], ["toSorted", "Array.toSorted:cmp", 0],
    ["named", "Array.map", undefined], ["expression", "Array.map", 0], ["byDefault", "Array.map", 1], ["held", "Array.map", 0],
  ] as const)("%s has the form %s, and the function keeps its own parameters", (name, form, parameters) => {
    expect(forms(name)).toEqual([form])
    expect(text(name)).not.toContain('"extCall"')
    const lambda = /"k":"lambda","params":\[([^\]]*)\]/.exec(text(name))
    expect(lambda === null ? undefined : lambda[1]!.split('"id":').length - 1).toBe(parameters)
  })

  it.each([["givenMap", "gives 3"], ["givenReduce", "gives 4"], ["givenSort", "gives 2"], ["givenChoice", "gives 3"]])("%s: that the function of the caller reads none of the others is stated", (name, gives) => {
    const stated = program.modules.flatMap((m) => m.assumptions).filter((a) => a.id.startsWith(`a:function-input.${name}.`))
    expect(stated.map((a) => a.note)).toEqual([expect.stringMatching(new RegExp(`(its type|the type of .g. in it) shows no parameter and the call ${gives}: it is assumed to read none of the arguments past them`))])
  })

  it.each(["findIndex", "array"])("%s stays an external", (name) => {
    expect(text(name)).toContain('"extCall"')
  })

  it("`arguments` is refused", () => {
    expect(Object.fromEntries(codes)).toEqual({ reads: ["TSL-E210"] })
  })
})
