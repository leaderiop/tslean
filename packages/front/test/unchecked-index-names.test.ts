import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import type { TsirFunction } from "@ts-lean/tsir"

import { extractProgram, extractTypeValid, type ExtractResult } from "../src/index.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-90, ADR-EL-006 clause (e): with `noUncheckedIndexedAccess` off, a name bound to an index read holds
 * `T | undefined`, and each use of it is judged: one that takes `undefined` reads the option, one that a test of the
 * program guards reads the element, any other is `TSL-E246`. The fixture is extracted twice, flag off and flag on: an
 * admitted function lowers to the flag-on TSIR, byte for byte. */

const FIXTURE = new URL("./fixtures/unchecked-index-names/", import.meta.url)
/** The functions that hand on what they read, which refuse the module state beside them (T-P6-461). */
const ANY_CODE = new URL("./fixtures/unchecked-index-names-any-code/", import.meta.url)

const SAME_AS_ON = [
  "fromISO", "fromISODate",
  "unused", "number", "template", "kind", "isUndefined", "equals", "equalsLiteral", "twoNames", "nullish", "tested", "negated", "returned", "argument", "asserted",
  "group", "property", "shared", "annotatedOption", "letName", "letShadowed", "letPattern", "forName", "oneValueConstant", "oneValueUndefined", "alias", "parameterPattern", "callback",
  "inThen", "inElse", "afterReturn", "afterElse", "afterBothReturn", "afterThrow", "afterContinue", "afterBreak", "inSwitch", "conditional", "conditionalElse",
  "rightOfAnd", "rightOfOr", "literalTest", "typeofTest", "typeofUndefined", "orTest", "bothTest", "closure", "called", "present",
  "afterLongBlock", "templateTest", "numberTest", "trueTest", "falseTest", "provenTest", "honestElement", "honestAlias", "honestTest", "unknownElement",
  "item",
]

/** Extracted, and different from the flag-on TSIR for the stated reason. */
const EXTRACTED: Readonly<Record<string, string>> = {
  offsetToSecs: "the library declares the element 0 of a match as a `string`, which the lowering does not use",
  annotated: "with the flag on the annotation `number` does not type-check",
  testedBox: "a tested `&&` is lowered over the truth of its operands (T-P6-88)",
  whileBody: "a tested `&&`",
  forBody: "a tested `&&`",
  andTest: "a tested `&&`",
}

/** Each refused function, with the text at its located refusal. */
const REFUSED: Readonly<Record<string, string>> = {
  returnedElement: "x }", member: "x.length", optionalMember: "x?.a", arithmetic: "x + 1", elementArgument: "x) }", orValue: "x ||",
  switchValue: "x) {", switchKind: "x) {", calledAbsent: "f(1)", calledOptional: "f?.(1)", closureElement: "x.length", patternElement: "y.length", aliasElement: "y.length",
  parameterElement: "a.length", fieldWrite: "x.n",
  rightOfNullish: "x }", afterElseOnly: "x.length", afterHalfLeaves: "x.length", afterOtherHalfLeaves: "x.length", whileTest: "x.length", rightOfEquals: "x.length",
  nullishTest: "x + 1", typeofOtherName: "x.length", eitherRight: "x.length", reassignedShorthand: "x = xs[0]",
  inElseOfThen: "x.length", afterThenOnly: "x.length", beforeTest: "x.length", leftOfAnd: "x.length", rightOfWrongOr: "x.length", eitherAnd: "x.length", eitherOr: "x.length",
  otherName: "x.length", comparedUnknown: "x.length", differsFromLiteral: "x.length", typeofOther: "x.length", negativeTest: "x + 1", differsFromInfinity: "x + 1", forInitializer: "x.length", doBody: "x.length", heldTest: "x.length",
  reassigned: "x = xs[i]", reassignedPattern: "a] = xs", reassignedInClosure: "x = xs[0]", wider: "x: number | string", nestedPattern: "[a]",
  nullishOther: "x ??", nullishRead: "xs[i] ??", oneValue: "x) {", oneValueRead: "xs[i])",
  nullRead: "xs[i] ===", nullName: "xs[i];", nullPattern: "x] = xs", nullMapRead: "m.k;", nullAliased: "xs[i];",
  nullableRead: "xs[i] ===", nullableName: "xs[i];",
}

const directories: string[] = []
afterAll(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

const source = readFileSync(new URL("input.ts", FIXTURE), "utf8")
const anyCodeSource = readFileSync(new URL("input.ts", ANY_CODE), "utf8")

async function extract(noUncheckedIndexedAccess: boolean, text = source): Promise<ExtractResult> {
  const directory = mkdtempSync(join(tmpdir(), "tsl-unchecked-names-"))
  directories.push(directory)
  const tsconfig = JSON.parse(readFileSync(new URL("tsconfig.json", FIXTURE), "utf8")) as { compilerOptions: object }
  writeFileSync(join(directory, "tsconfig.json"), programConfig({ ...tsconfig, compilerOptions: { ...tsconfig.compilerOptions, noUncheckedIndexedAccess } }))
  writeFileSync(join(directory, "input.ts"), text)
  // Flag off, the fixture type-checks: a use the checker itself refuses would show nothing.
  return (noUncheckedIndexedAccess ? extractProgram : extractTypeValid)("tsconfig.json", { repoRoot: directory })
}

let off: ExtractResult
let on: ExtractResult
let anyCode: ExtractResult
let anyCodeOn: ExtractResult
const extracted = memoInTests(async () => ({ off: await extract(false), on: await extract(true), anyCode: await extract(false, anyCodeSource), anyCodeOn: await extract(true, anyCodeSource) }))
beforeEach(async () => {
  ;({ off, on, anyCode, anyCodeOn } = await extracted())
}, 120000)

const outcome = (result: ExtractResult, name: string) => result.outcomes.find((o) => o.decl === `v:input.ts#${name}`)
const body = (result: ExtractResult, name: string): TsirFunction["body"] | undefined => result.program.modules[0]!.functions.find((f) => f.name === name)?.body
const text = (result: ExtractResult, name: string): string => JSON.stringify(body(result, name), (key, value: unknown) => (key === "span" ? undefined : value))
const OPTION = (some: string): string => `"type":{"k":"option","some":${some},"none":"undef"}`

describe("names bound to an index read, `noUncheckedIndexedAccess` off (T-P6-90)", () => {
  it.each(SAME_AS_ON)("%s: extracted, the flag-on TSIR", (name) => {
    const [without, flagged] = outcome(off, name) === undefined ? [anyCode, anyCodeOn] : [off, on]
    expect(outcome(without, name)).toMatchObject({ status: "extracted", codes: [] })
    expect(outcome(flagged, name)).toMatchObject({ status: "extracted", codes: [] })
    expect(JSON.stringify(body(without, name))).toBe(JSON.stringify(body(flagged, name)))
  })

  it.each(Object.entries(EXTRACTED))("%s: extracted; %s", (name) => {
    expect(outcome(off, name)).toMatchObject({ status: "extracted", codes: [] })
    // The name is declared at what it holds.
    expect(text(off, name)).toMatch(/"k":"let","id":"l:(x|sign)","name":"(x|sign)","type":\{"k":"option","some":\{[^{}]*\},"none":"undef"\}/)
  })

  it.each(Object.entries(REFUSED))("%s: refused TSL-E246 at `%s`", (name, at) => {
    const [result, from] = outcome(off, name) === undefined ? [anyCode, anyCodeSource] : [off, source]
    expect(outcome(result, name)).toMatchObject({ status: "refused", codes: ["TSL-E246"] })
    const lines = from.split("\n")
    const line = lines.findIndex((l) => l.startsWith(`export function ${name}(`))
    const located = result.program.diagnostics.filter((d) => d.code === "TSL-E246" && d.span.line === line + 1)
    expect(located.map((d) => lines[line]!.slice(d.span.column - 1).startsWith(at))).toEqual([true])
  })

  it("shorthand: extracted, as the record its place declares", () => {
    // With the flag on the checker's own type of the literal has the option, and is kept.
    expect(outcome(anyCode, "shorthand")).toMatchObject({ status: "extracted", codes: [] })
    expect(text(anyCode, "shorthand")).toContain(`"fields":[{"name":"x","value":{"k":"var","ref":"l:x",${OPTION('{"k":"num"}')}}}]`)
  })

  it("a write below a name: refused as with the flag on where a test proves it present, an update refused where none does", () => {
    for (const result of [off, on]) expect(outcome(result, "guardedWrite")).toMatchObject({ status: "refused", codes: ["TSL-E314"] })
    expect(outcome(off, "fieldUpdate")).toMatchObject({ status: "refused", codes: ["TSL-E215"] })
  })

  it("the fixture's functions are exactly the listed ones and their callees", () => {
    const listed = new Set([...SAME_AS_ON, ...Object.keys(EXTRACTED), ...Object.keys(REFUSED), "shorthand", "fieldUpdate", "guardedWrite", "orZero", "increment", "isTrue", "isString", "Box", "Nothing", "iso"])
    expect([...off.outcomes, ...anyCode.outcomes].map((o) => o.decl.replace(/^.*#/, "")).filter((name) => !listed.has(name))).toEqual([])
  })

  it("a use that takes `undefined` reads the option, a guarded one the element", () => {
    expect(text(off, "template")).toContain(`{"k":"var","ref":"l:x",${OPTION('{"k":"num"}')}}`)
    expect(text(off, "inThen")).toContain(`{"k":"var","ref":"l:x",${OPTION('{"k":"str"}')}}`)
    expect(text(off, "inThen")).toContain('"obj":{"k":"var","ref":"l:x","type":{"k":"str"}}')
  })

  it("a name is judged in its own declaration only: a parameter of the same name elsewhere is not one", async () => {
    const result = await extract(false, "export function a(xs: number[]): boolean { const x = xs[0]; return x === undefined }\nexport function b(x: number): number { return x + 1 }\n")
    expect([outcome(result, "a"), outcome(result, "b")]).toMatchObject([{ status: "extracted" }, { status: "extracted" }])
  })

  it("a `T | null` element, refused with the flag off, is lowered with the flag on, at an option that holds both", () => {
    for (const name of ["nullableRead", "nullableName"]) {
      expect(outcome(on, name)).toMatchObject({ status: "extracted", codes: [] })
      expect(text(on, name)).toContain('"type":{"k":"option","some":{"k":"num"},"none":"both"}')
    }
  })

  it("a module constant bound to an index read stays refused", async () => {
    const result = await extract(false, "const xs: readonly number[] = [1]\nexport const x = xs[0]\nexport function f(): boolean { return x === undefined }\n")
    expect(outcome(result, "x")).toMatchObject({ status: "refused", codes: ["TSL-E246"] })
  })
})
