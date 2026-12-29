import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import { NEVER } from "../src/adapters/effect-types.ts"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-224: `t[k]` with `k: "a" | "b"` on a `const` object literal is a match on the key whose arms each read one field. A
 * field declared `unknown` is read at the type `t.a` has there, any other at what it holds of the kinds the test left in the read.
 * The value of each read, against Node: `packages/translate/test/unknown-field-by-union-key.test.ts`. */

const DIR = "packages/front/test/fixtures/unknown-field-by-union-key"
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

const extracted = memoInTests(() => extractCached(`${DIR}/tsconfig.json`, ROOT))
type Extraction = Awaited<ReturnType<typeof extracted>>
type Match = Extract<TsirExpr, { readonly k: "cond" }>

const outcomes = (e: Extraction, file: string): Record<string, string> =>
  Object.fromEntries(e.outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/${file}#`)).map((o) => [o.decl.split("#")[1]!, [o.status, ...o.codes].join(" ")]))

/** The matches on the key in the function `name`, in source order: the arms (field, type it is read at) and the last `else`. */
function matches(e: Extraction, name: string): readonly { readonly type: TsirType; readonly arms: readonly (readonly [string, TsirType])[]; readonly first: TsirExpr; readonly last: TsirExpr }[] {
  const body = e.program.modules.flatMap((m) => m.functions).find((f) => f.name === name)!.body
  const found: Match[] = []
  const inner = new Set<unknown>()
  JSON.stringify(body, (_, v: Match | null) => {
    if (v !== null && typeof v === "object" && v.k === "cond" && v.test.k === "eq" && v.test.l.k === "var" && String(v.test.l.ref) === "l:k") {
      inner.add(v.else)
      if (!inner.has(v)) found.push(v)
    }
    return v
  })
  return found.map((match) => {
    const arms: (readonly [string, TsirType])[] = []
    let at: TsirExpr = match
    for (; at.k === "cond"; at = at.else) arms.push([((at.then.k === "cond" ? at.then.then : at.then) as Extract<TsirExpr, { readonly k: "field" }>).name, at.then.type])
    return { type: match.type, arms, first: match.then, last: at }
  })
}

const LIST: TsirType = { k: "array", elem: UNKNOWN_TYPE, readonly: false }
const STR: TsirType = { k: "str" }
const NUM: TsirType = { k: "num" }
const BIG: TsirType = { k: "bigint" }
const UNDEF: TsirType = { k: "undef" }
const TEXT: TsirType = { k: "option", some: STR, none: "undef" }

describe("a field declared `unknown` read by a key of a union of literals (T-P6-224)", () => {
  it("every declaration of the fixture is admitted", async () => {
    expect(Object.entries(outcomes(await extracted(), "input.ts")).filter(([, status]) => status !== "extracted")).toEqual([])
  })

  it.each([
    ["text", STR],
    ["notUndefined", UNKNOWN_TYPE],
    ["notNull", UNKNOWN_TYPE],
    ["absent", UNDEF],
    ["size", LIST],
    ["mapped", LIST],
  ] as const)("%s: the test reads the carrier, and each arm of the read after it the narrowed kind", async (name, narrowed) => {
    const read = (type: TsirType) => ({ type, arms: [["a", type], ["b", type]] })
    expect(matches(await extracted(), name)).toMatchObject([read(UNKNOWN_TYPE), read(narrowed)])
  })

  it.each([
    ["mixedText", UNKNOWN_TYPE, STR, [["a", STR], ["b", STR]]],
    ["mixedNumber", UNKNOWN_TYPE, NUM, [["a", NUM]]],
    ["mixedAbsent", UNKNOWN_TYPE, UNDEF, [["a", UNDEF], ["b", UNDEF]]],
    ["plainText", undefined, STR, [["a", STR]]],
    ["plainMember", undefined, NUM, [["a", NUM]]],
    ["plainNil", undefined, { k: "null" }, [["a", { k: "null" }]]],
  ] as const)("%s: an arm reads what its field holds of the kind, and a field that holds none has no arm", async (name, tested, narrowed, arms) => {
    const [test, read] = matches(await extracted(), name)
    if (tested !== undefined) expect(test).toMatchObject({ type: tested, arms: [["a", UNKNOWN_TYPE], ["b", TEXT]] })
    expect(test!.arms).toHaveLength(2)
    expect(read).toMatchObject({ type: narrowed, arms })
    expect(read!.arms).toHaveLength(arms.length)
  })

  it("a read that no test narrowed keeps the declared type of each field", async () => {
    const e = await extracted()
    expect(matches(e, "plainWhole")[0]!.arms).toEqual([["a", TEXT], ["b", NUM]])
    expect(matches(e, "chainedNil")[0]!.arms).toEqual([["a", { k: "option", some: STR, none: "both" }], ["b", UNDEF]])
    expect(matches(e, "chained")[0]).toMatchObject({ type: TEXT, arms: [["a", TEXT], ["b", TEXT]] })
  })

  it("an object is no value of a primitive kind or a nil: a function or a tagged union has no arm after a test that leaves those", async () => {
    const e = await extracted()
    expect(matches(e, "undecided")[1]!.arms).toEqual([["a", STR]])
    expect(matches(e, "undecidedMember")[1]!.arms).toEqual([["a", UNDEF], ["b", UNDEF]])
    expect(matches(e, "objectNone")[1]!.arms).toEqual([["a", UNDEF], ["b", UNDEF]])
  })

  it.each([
    ["leftEach", STR, NUM],
    ["leftTwo", "string or number", NUM],
    ["leftOfThree", "string or number", STR],
    ["leftNull", { k: "option", some: STR, none: "null" }, STR],
    ["leftUndefined", TEXT, TEXT],
    ["leftBeside", "string or number", BIG],
    ["leftBesideNil", "string or number, or undefined", BIG],
    ["leftBesideNull", "string or number, or null", BIG],
    ["leftBesideNils", "string or number, or both", BIG],
  ] as const)("%s: an arm reads the members of its field of the kinds the test left", async (name, a, b) => {
    const e = await extracted()
    const [test, read] = matches(e, name)
    // `string | number`, by the declaration that the read `t.a` names after the same test.
    const pair = e.program.modules.flatMap((m) => m.functions).find((f) => f.name === "leftByName")!.result
    expect(e.program.modules.flatMap((m) => m.types).find((d) => pair.k === "ref" && d.id === pair.decl)).toMatchObject({ k: "typeofUnion", name: "StringOrNumber", members: [STR, NUM] })
    const named = (type: TsirType | string): TsirType => (typeof type !== "string" ? type : type === "string or number" ? pair : { k: "option", some: pair, none: type.endsWith("both") ? "both" : type.endsWith("null") ? "null" : "undef" })
    expect(read!.arms).toEqual([["a", named(a)], ["b", b]])
    expect(test!.arms).toHaveLength(2)
  })

  it("both nils of a field, and no value beside them, are two reads that a test of the field tells apart", async () => {
    const e = await extracted()
    const [, read] = matches(e, "leftNilsOnly")
    expect(read!.arms).toEqual([["a", { k: "option", some: NUM, none: "both" }], ["b", NUM]])
    const field = (type: TsirType) => ({ k: "field", name: "a", type })
    expect(read!.first).toMatchObject({ k: "cond", test: { k: "eq", strict: true, negate: false, l: field({ k: "option", some: STR, none: "both" }), r: { k: "libConst" } }, then: field(UNDEF), else: field({ k: "null" }) })
  })

  it("an object that a test leaves is read as the field's own member, also where a predicate claims another form of it", async () => {
    const e = await extracted()
    for (const name of ["objectUnion", "objectVariant", "objectTuple", "objectSet", "objectLibrary", "objectExpression", "claimedUnion", "claimedTuple"]) {
      const [test, read] = matches(e, name)
      const present = (test!.arms[0]![1] as Extract<TsirType, { readonly k: "option" }>).some
      expect(read!.arms, name).toEqual([["a", present], ["b", test!.arms[1]![1]]])
    }
  })

  it("a test of the tag leaves the variants of the field, and a field that holds none of them has no arm", async () => {
    const e = await extracted()
    const decl = (name: string) => {
      const found = e.program.modules.flatMap((m) => m.types).find((d) => d.name === name)!
      return { found, ref: { k: "ref", decl: found.id } as TsirType }
    }
    const variant = (tag: string): TsirType => {
      const { found } = decl("Shapes")
      return { k: "ref", decl: (found as Extract<typeof found, { readonly k: "union" }>).variants.find((v) => v.tag === tag)!.record }
    }
    const last = (name: string) => matches(e, name).at(-1)!
    expect(last("tagOne").arms).toEqual([["a", variant("circle")], ["b", variant("circle")]])
    expect(last("tagTwo").arms).toEqual([["a", decl("Shape").ref], ["b", matches(e, "tagTwo")[0]!.arms[1]![1]]])
    expect(last("tagNone").arms).toEqual([["a", variant("square")]])
    expect(last("tagOther").type).not.toEqual(decl("Codes").ref)
    expect(last("tagOther").arms).toEqual([["a", decl("Codes").ref], ["b", decl("Codes").ref]])
  })

  it("a list of `unknown` beside the carrier is narrowed with it, and a callback over the read takes the carrier", async () => {
    expect(matches(await extracted(), "mixedMapped")[1]).toMatchObject({ type: LIST, arms: [["a", LIST], ["b", { k: "array", elem: UNKNOWN_TYPE }]] })
  })

  it("a key no arm reads is `undefined` asserted a `never`: a failure at every type, `unknown` included", async () => {
    const e = await extracted()
    for (const name of ["whole", "text", "absent", "mapped", "mixedNumber", "plainWhole"]) {
      for (const { last } of matches(e, name)) expect(last, name).toMatchObject({ k: "assumeCast", to: NEVER, type: NEVER, arg: { k: "libConst", type: { k: "option", some: NEVER, none: "undef" } } })
    }
  })
})

describe("what stays refused (T-P6-224)", () => {
  it.each([
    ["numbers", "TSL-E101"],
    ["union", "TSL-E101"],
    ["truthy", "TSL-E101"],
    ["any", "TSL-E100"],
    ["optional", "TSL-E214"],
    ["mixedSize", "TSL-E101"],
    ["mixedMapped", "TSL-E100"],
  ])("%s: %s", async (name, code) => {
    expect(outcomes(await extracted(), "refused.ts")[name]).toBe(`refused ${code}`)
  })
})
