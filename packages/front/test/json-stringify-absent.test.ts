import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import type { TsirExpr } from "@ts-lean/tsir"
import { walkStmts } from "@ts-lean/tsir"
import { extractProgram, type ExtractResult } from "../src/extract.ts"
import * as on from "./fixtures/json-stringify-absent/input.ts"
import * as off from "./fixtures/json-stringify-absent/unchecked/input.ts"

/** T-P6-94: `JSON.stringify(v)` answers `undefined` for `undefined`, a function and a symbol (ECMA-262 §25.5.2.2), but the
 * ES library declares its result `string`, so the opaque external `x:es/JSON#stringify` was a `TsLean.JsString` and
 * `JSON.stringify(v) === undefined` the constant `false`. A call that may answer `undefined` is refused, located at the
 * argument that decides it; a call that always answers a string is unchanged. Each fixture also runs in Node, which is
 * what says which side of the line it is on. */

const FIXTURE = "packages/front/test/fixtures/json-stringify-absent"
const repoRoot = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

const cache = new Map<string, Promise<ExtractResult>>()
function extracted(directory: string): Promise<ExtractResult> {
  const found = cache.get(directory) ?? extractProgram(`${directory}/tsconfig.json`, { repoRoot })
  cache.set(directory, found)
  return found
}

/** A declaration's outcome, with the source text its `code` diagnostic is located at. */
async function refusal(directory: string, name: string): Promise<{ readonly status: string; readonly codes: readonly string[]; readonly at: string | undefined; readonly message: string }> {
  const result = await extracted(directory)
  const outcome = result.outcomes.find((o) => o.decl.endsWith(`#${name}`))
  if (outcome === undefined) throw new Error(`no outcome for ${name}`)
  const { span } = outcome
  const source = readFileSync(`${repoRoot}/${directory}/input.ts`, "utf8")
  const found = result.program.diagnostics.find((d) => outcome.codes.some((code) => code === d.code) && span !== undefined && d.span.file === span.file && d.span.start >= span.start && d.span.end <= span.end)
  return { status: outcome.status, codes: outcome.codes.map(String), at: found && source.slice(found.span.start, found.span.end).trim(), message: found?.message ?? "" }
}

/** How a function's `JSON.stringify` calls were lowered: the form's id, or the external's. */
async function calls(directory: string, name: string): Promise<readonly string[]> {
  const f = (await extracted(directory)).program.modules.flatMap((m) => m.functions).find((g) => g.name === name)
  if (f === undefined) throw new Error(`no function ${name}`)
  const out: string[] = []
  const expr = (e: TsirExpr): void => {
    if (e.k === "libCall" && e.model === "lib:es/JSON#stringify") out.push(String(e.form))
    if (e.k === "extCall") out.push(e.ext)
  }
  walkStmts(f.body, { expr })
  return out
}

const MAYBE = /argument of `JSON\.stringify` may be `undefined`: /
const ABSENT = /argument of `JSON\.stringify` is `undefined`: /
const FUNCTION = /argument of `JSON\.stringify` is a function: /
const TO_JSON = /argument of `JSON\.stringify` is an instance of a class with a `toJSON`/
const BY_NAME = /argument of `JSON\.stringify` has a type the model holds only by name/
const REPLACER = /replacer of `JSON\.stringify` is called on the whole value too, and its result /

describe("a JSON.stringify call that may answer `undefined` is refused at the argument that decides it", () => {
  // name, the argument the diagnostic is located at, its reason, and a run in Node that answers `undefined`
  it.each<[string, string, RegExp, () => unknown]>([
    ["absentLiteral", "undefined", ABSENT, () => on.absentLiteral()],
    ["absentParam", "v", ABSENT, () => on.absentParam(undefined)],
    ["absentVoid", "f()", ABSENT, () => on.absentVoid(() => {})],
    ["absentAlias", "v", MAYBE, () => on.absentAlias(undefined)],
    ["absentBoth", "v", MAYBE, () => on.absentBoth(undefined)],
    ["absentCondition", "b ? 1 : undefined", MAYBE, () => on.absentCondition(false)],
    ["absentField", "p.a", MAYBE, () => on.absentField({})],
    ["absentChain", "p?.x", MAYBE, () => on.absentChain()],
    ["absentRecord", "p", MAYBE, () => on.absentRecord(false)],
    ["absentIndex", "xs[0]", MAYBE, () => on.absentIndex([])],
    ["absentUnion", "v", MAYBE, () => on.absentUnion(undefined)],
    ["absentEnum", "v", MAYBE, () => on.absentEnum()],
    ["absentFunction", "f", FUNCTION, () => on.absentFunction(() => 1)],
    ["absentMaybeFunction", "f", FUNCTION, () => on.absentMaybeFunction(() => 1)],
    ["absentInstance", "new Hidden(k)", TO_JSON, () => on.absentInstance(1)],
    ["absentInstanceLocal", "hidden", TO_JSON, () => on.absentInstanceLocal(1)],
    ["absentInstanceRemote", "makeRemote(k)", TO_JSON, () => on.absentInstanceRemote(1)],
    ["absentIndent", "v", MAYBE, () => on.absentIndent()],
    ["absentOptionalCall", "v", MAYBE, () => on.absentOptionalCall()],
    ["absentGlobalThis", "v", MAYBE, () => on.absentGlobalThis()],
    ["replacerUndefined", "() => undefined", REPLACER, () => on.replacerUndefined(1)],
    ["replacerMaybe", '(key: string, x: number): number | undefined => (key === "" ? undefined : x)', REPLACER, () => on.replacerMaybe(1)],
    ["replacerVoid", "r", REPLACER, () => on.replacerVoid(1, () => {})],
    ["replacerFunction", "() => () => 1", REPLACER, () => on.replacerFunction(1)],
    ["replacerOptional", "r", REPLACER, () => on.replacerOptional(1, () => undefined)],
    ["replacerUnknown", "r", REPLACER, () => on.replacerUnknown(1, () => undefined)],
  ])("%s", async (name, at, reason, run) => {
    expect(run()).toBeUndefined()
    const { message, ...rest } = await refusal(FIXTURE, name)
    expect(rest).toEqual({ status: "refused", codes: ["TSL-E214"], at })
    expect(message).toMatch(reason)
  })

  it("h, n and len of the finding: Node answers what no string would", async () => {
    expect(on.h()).toBe(true)
    expect(on.n()).toBe("undefined")
    expect(() => on.len()).toThrow(TypeError)
    for (const name of ["h", "n", "len"]) {
      expect(await refusal(FIXTURE, name), name).toMatchObject({ status: "refused", codes: ["TSL-E214"], at: "v" })
    }
  })

  it("a generic's instance at a type that may be `undefined` is refused, and so is its caller", async () => {
    expect(on.absentGeneric(undefined)).toBeUndefined()
    const { outcomes } = await extracted(FIXTURE)
    expect(outcomes.filter((o) => o.decl.includes("#generic__")).map((o) => [o.status, o.codes])).toEqual([["refused", ["TSL-E214"]]])
    expect((await refusal(FIXTURE, "absentGeneric")).codes).toEqual(["TSL-E217"])
  })

  it("a replacer does not make an absent value a string: the first argument decides first", async () => {
    // The replacer here answers for the absent value, so Node's text is `1`: refused by the rule for the first argument.
    expect(on.absentReplacer()).toBe("1")
    expect(await refusal(FIXTURE, "absentReplacer")).toMatchObject({ codes: ["TSL-E214"], at: "v" })
  })

  it("a record that holds a `toJSON` function is not exact (TSL-E305)", async () => {
    expect(on.absentToJson()).toBeUndefined()
    expect((await refusal(FIXTURE, "absentToJson")).codes).toEqual(["TSL-E305"])
  })

  it("a type the model holds only by name is refused, and a type refused by its own code keeps it", async () => {
    const library = await refusal(FIXTURE, "libraryValue")
    expect(library).toMatchObject({ codes: ["TSL-E214"], at: "new Date(0)" })
    expect(library.message).toMatch(BY_NAME)
    const option = await refusal(FIXTURE, "libraryOption")
    expect(option).toMatchObject({ codes: ["TSL-E214"], at: "v" })
    expect(option.message).toMatch(BY_NAME)
    expect((await refusal(FIXTURE, "absentFunctionMember")).codes).toEqual(["TSL-E103"])
    expect((await refusal(FIXTURE, "absentSymbol")).codes).toEqual(["TSL-E102"])
    expect((await refusal(FIXTURE, "absentUnknown")).codes).toEqual(["TSL-E101"])
    expect((await refusal(FIXTURE, "absentAny")).codes).toEqual(["TSL-E100"])
    expect((await refusal(FIXTURE, "absentParsed")).codes).toEqual(["TSL-E100"])
  })
})

describe("an index read with noUncheckedIndexedAccess off", () => {
  const UNCHECKED = `${FIXTURE}/unchecked`

  it.each<[string, string, () => unknown]>([
    ["absentIndex", "xs[i]", () => off.absentIndex([1], 1)],
    ["absentIndexIndent", "xs[i]", () => off.absentIndexIndent([1], 1)],
    ["absentKey", "r[k]", () => off.absentKey({ a: 1 }, "b")],
  ])("%s is refused as with the flag on", async (name, at, run) => {
    expect(run()).toBeUndefined()
    const { message, ...rest } = await refusal(UNCHECKED, name)
    expect(rest).toEqual({ status: "refused", codes: ["TSL-E214"], at })
    expect(message).toMatch(MAYBE)
  })

  it("a replacer that returns the read is refused at its return (TSL-E246), and a defaulted read is modelled", async () => {
    expect(off.replacerIndex([1], 1)).toBeUndefined()
    expect((await refusal(UNCHECKED, "replacerIndex")).codes).toEqual(["TSL-E246"])
    expect(off.textIndexed([1], 1)).toBe("0")
    expect(await calls(UNCHECKED, "textIndexed")).toEqual(["JSON.stringify"])
  })
})

describe("a call that always answers a string is unchanged", () => {
  const FORM = ["JSON.stringify"]
  const EXTERNAL = ["x:es/JSON#stringify"]

  it.each<[string, readonly string[], readonly unknown[]]>([
    ["textElement", FORM, [on.textElement(), on.textElement(1)]],
    ["textField", FORM, [on.textField(), on.textField(1)]],
    ["textNarrowed", FORM, [on.textNarrowed(), on.textNarrowed(1)]],
    ["textNullable", FORM, [on.textNullable(null), on.textNullable(1)]],
    ["textData", FORM, [on.textData(1)]],
    ["textIndent", EXTERNAL, [on.textIndent(), on.textIndent(1)]],
    ["textNullableIndent", EXTERNAL, [on.textNullableIndent(null), on.textNullableIndent(1)]],
    ["textPlain", EXTERNAL, [on.textPlain(1)]],
    ["textUnion", EXTERNAL, [on.textUnion(true), on.textUnion(false)]],
    ["textKeys", EXTERNAL, [on.textKeys(1)]],
    ["textMaybeKeys", EXTERNAL, [on.textMaybeKeys(1, null), on.textMaybeKeys(1, ["a"])]],
  ])("%s", async (name, lowered, texts) => {
    for (const text of texts) expect(text).toBeTypeOf("string")
    const outcome = (await extracted(FIXTURE)).outcomes.find((o) => o.decl.endsWith(`#${name}`))
    expect([outcome?.status, outcome?.codes]).toEqual(["extracted", []])
    expect(await calls(FIXTURE, name)).toEqual(lowered)
  })
  it.each(["textReplacer", "textReplacerNull"])("%s: the calls of a replacer are not known, so it is refused TSL-E214 (T-P6-293)", async (name) => {
    const outcome = (await extracted(FIXTURE)).outcomes.find((o) => o.decl.endsWith(`#${name}`))
    expect([outcome?.status, outcome?.codes]).toEqual(["refused", ["TSL-E214"]])
  })
})
