import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import type { TsirFunction } from "@ts-lean/tsir"

import { extractProgram, type ExtractResult } from "../src/index.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-88, ADR-EL-006 clause (e): with `noUncheckedIndexedAccess` off, an index read is lowered as `T | undefined` at every
 * use JavaScript defines on `undefined` whose surrounding types are not computed from the element. The fixture is
 * extracted twice, flag off and flag on: an admitted read lowers to the flag-on TSIR, byte for byte. */

const FIXTURE = new URL("./fixtures/unchecked-index-uses/", import.meta.url)
/** The functions that hand on what they read, which refuse the module state beside them (T-P6-461). */
const ANY_CODE = new URL("./fixtures/unchecked-index-uses-any-code/", import.meta.url)

const SAME_AS_ON = [
  "iso8601",
  "numberOfString", "numberOfNumber", "numberOfUnit", "numberOfUnion", "unknownArgument", "numberOfOptional",
  "template", "templateOfNumber", "kindOf", "isNumber", "kindIsNotUndefinedValue",
  "switchKindDefault", "switchKindDefaultFirst", "switchKindLocal", "switchKindParenthesized",
  "ifTest", "ifTestOfBox", "conditionalTest", "whileTest", "forTest", "doTest",
  "negation", "negationOfBox", "negationArgument", "negationTest", "doubleNegationTest", "negatedLocal",
  "tupleTest", "optionalElementValue", "nullishTest", "negationOfRecord",
  "groupNumber", "groupTemplate", "groupKind", "groupTest", "groupNegation", "groupIsUndefined", "unknownResult",
]

/** A tested `&&` / `||` of an element read: the flag-on checker types the node with the operands' values, the flag-off
 * lowering with their truth, since the flag-off checker's type comes from the weakened element. */
const TESTED_LOGIC = ["andTest", "andTestOfBox", "orTestOfBox", "negatedAndTest", "nestedTest", "innerLeftTest", "innerRightTest", "recordTest", "recordNameTest", "unionTest"]

const REFUSED: Readonly<Record<string, string>> = {
  numberParameter: "TSL-E246", genericParameter: "TSL-E246", unaryPlus: "TSL-E246", minusTest: "TSL-E246", relationTest: "TSL-E246", relation: "TSL-E246", member: "TSL-E246",
  optionalMember: "TSL-E246", literalTemplate: "TSL-E246", orValue: "TSL-E246", andValue: "TSL-E246", negationLocal: "TSL-E246", negationAnnotated: "TSL-E246", negationUnknown: "TSL-E246",
  doubleNegationValue: "TSL-E246", negatedAndValue: "TSL-E246", conditionalResult: "TSL-E246", switchValue: "TSL-E246", switchKind: "TSL-E246", switchKindInner: "TSL-E246",
  numberOfBoolean: "TSL-E214", numberOfNullable: "TSL-E214", stringOf: "TSL-E214", booleanOf: "TSL-E214",
}

const directories: string[] = []
afterAll(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

async function extract(noUncheckedIndexedAccess: boolean, fixture = FIXTURE): Promise<ExtractResult> {
  const directory = mkdtempSync(join(tmpdir(), "tsl-unchecked-uses-"))
  directories.push(directory)
  const tsconfig = JSON.parse(readFileSync(new URL("tsconfig.json", fixture), "utf8")) as { compilerOptions: object }
  writeFileSync(join(directory, "tsconfig.json"), programConfig({ ...tsconfig, compilerOptions: { ...tsconfig.compilerOptions, noUncheckedIndexedAccess } }))
  writeFileSync(join(directory, "input.ts"), readFileSync(new URL("input.ts", fixture), "utf8"))
  return extractProgram("tsconfig.json", { repoRoot: directory })
}

let off: ExtractResult
let on: ExtractResult
let anyCode: ExtractResult
const extracted = memoInTests(async () => ({ off: await extract(false), on: await extract(true), anyCode: await extract(false, ANY_CODE) }))
beforeEach(async () => {
  ;({ off, on, anyCode } = await extracted())
}, 120000)

const outcome = (result: ExtractResult, name: string) => result.outcomes.find((o) => o.decl === `v:input.ts#${name}`)
const body = (result: ExtractResult, name: string): TsirFunction["body"] | undefined => result.program.modules[0]!.functions.find((f) => f.name === name)?.body
const text = (result: ExtractResult, name: string): string => JSON.stringify(body(result, name), (key, value: unknown) => (key === "span" ? undefined : value))

describe("index reads at uses that take `undefined`, `noUncheckedIndexedAccess` off (T-P6-88)", () => {
  it.each(SAME_AS_ON)("%s: extracted, the flag-on TSIR", (name) => {
    expect(outcome(off, name)).toMatchObject({ status: "extracted", codes: [] })
    expect(outcome(on, name)).toMatchObject({ status: "extracted", codes: [] })
    expect(JSON.stringify(body(off, name))).toBe(JSON.stringify(body(on, name)))
  })

  it.each(TESTED_LOGIC)("%s: a tested `&&` / `||` is lowered over the truth of its operands, no weakened type in it", (name) => {
    expect(outcome(off, name)).toMatchObject({ status: "extracted", codes: [] })
    // Of each `&&` / `||`: its type and its operands' types.
    const kinds = (result: ExtractResult): readonly string[] => {
      const found: string[] = []
      const visit = (value: unknown): void => {
        if (typeof value !== "object" || value === null) return
        const node = value as { k?: string; type?: { k: string }; l?: { type: { k: string } }; r?: { type: { k: string } } }
        if (node.k === "logic") found.push(node.type!.k, node.l!.type.k, node.r!.type.k)
        for (const child of Object.values(value)) visit(child)
      }
      visit(body(result, name))
      return found
    }
    expect(new Set(kinds(off))).toEqual(new Set(["bool"]))
    // With the flag on the checker's types are evidence and stay.
    expect(new Set(kinds(on))).not.toEqual(new Set(["bool"]))
    // The element read itself is option-typed.
    expect(text(off, name)).toMatch(/"type":\{"k":"option","some":\{[^{}]*\},"none":"undef"\}/)
  })

  it.each(Object.entries(REFUSED))("%s: refused %s", (name, code) => {
    expect(outcome(off, name) ?? outcome(anyCode, name)).toMatchObject({ status: "refused", codes: [code] })
  })

  it("the fixture's functions are exactly the listed ones and their callees", () => {
    const listed = new Set([...SAME_AS_ON, ...TESTED_LOGIC, ...Object.keys(REFUSED), "isAbsent", "same", "identity__num", "Box", "pattern"])
    expect([...off.outcomes, ...anyCode.outcomes].map((o) => o.decl.replace(/^.*#/, "")).filter((name) => !listed.has(name))).toEqual([])
  })

  it("`Number` of an absent value is NaN: `v ?? NaN` over a number, `v ?? \"NaN\"` over a string, before the one conversion form", () => {
    expect(text(off, "numberOfNumber")).toContain('"r":{"k":"libConst","model":"lib:es/NaN#value","type":{"k":"num"}}')
    expect(text(off, "numberOfString")).toContain('"r":{"k":"lit","value":"NaN","type":{"k":"lit","value":"NaN"}}')
    for (const name of ["numberOfNumber", "numberOfString"]) expect(text(off, name)).toContain('"form":"globalThis.Number"')
  })

  it("a boolean operand of a tested `&&` is itself, any other its truth `!!e`", () => {
    const test = (body(off, "andTestOfBox") as unknown as [{ cond: { l: object; r: object } }])[0].cond
    expect(test.l).toMatchObject({ k: "var", ref: "l:c" })
    expect(test.r).toMatchObject({ k: "not", arg: { k: "not", arg: { k: "index" } } })
  })

  it("`!b` of a record keeps the checker's `false`: only an element read that may be absent is retyped", () => {
    expect(text(off, "negationOfRecord")).toContain('"type":{"k":"lit","value":false}')
  })

  it("`!xs[i]` of an object element is a boolean, not the `false` the flag-off checker gives it", () => {
    for (const name of ["negationOfBox", "negationTest", "negationArgument"]) {
      expect(text(off, name)).toMatch(/"k":"not",.*"type":\{"k":"bool"\}/)
      expect(text(off, name)).not.toContain('"value":false')
    }
  })
})
