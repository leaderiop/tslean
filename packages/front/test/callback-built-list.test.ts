import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { elementOrigins, originsOf, type Origin } from "../src/ownership/exact.ts"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-344: what a call of the library builds of what the program writes in its arguments is known as if the program had written it
 * in place (`BuiltinFacts.elements`). A key that a callback, a receiver or an argument may give without a value stays refused where
 * the elements flow into records with no tag. `packages/translate/test/callback-built-list.test.ts` runs what is admitted. */

const DIR = "packages/translate/test/fixtures/callback-built-list"
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const REASON = "the key may be there and hold `undefined` or `null`"

/** The refused functions, with the path the finding names. */
const LOST: Readonly<Record<string, string>> = {
  ...Object.fromEntries([
    "map", "mapOptional", "flatMapLists", "flatMapOnes", "filter", "slice", "sorted", "flat", "flatDepth", "concatReceiver", "concatArgument", "concatOne",
    "withReceiver", "withOne", "ofOnes", "fromCallback", "fromList", "filled", "named", "frozenOnes",
  ].map((name) => [name, "`[].b`"])),
  ...Object.fromEntries(["entries", "entriesMapped", "entriesCopied", "setLater"].map((name) => [name, "`(value).b`"])),
  mapNested: "`[].[].b`",
}

describe("what a library call builds, at a union of records with no tag (T-P6-344)", () => {
  const extracted = memoInTests(() => extractCached(`${DIR}/tsconfig.json`, ROOT))

  it.each(Object.entries(LOST))("%s is refused TSL-E305, at %s", async (name, path) => {
    const { program, outcomes } = await extracted()
    const outcome = outcomes.find((o) => o.decl === `v:${DIR}/refused.ts#${name}`)!
    expect(outcome).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    const found = program.diagnostics.filter((d) => d.span.file === outcome.span!.file && d.span.start >= outcome.span!.start && d.span.end <= outcome.span!.end)
    expect(found.map((d) => d.message)).toEqual([expect.stringContaining(`${path}: ${REASON}`)])
  })

  it("lists every refused function, and every other one is extracted", async () => {
    const { outcomes } = await extracted()
    const refused = outcomes.filter((o) => o.status === "refused").map((o) => o.decl)
    expect(refused.sort()).toEqual(Object.keys(LOST).map((name) => `v:${DIR}/refused.ts#${name}`).sort())
  })
})

/** The sources that no program of the fixture shows apart. */
describe("the origins of the elements of a call's result (T-P6-344)", () => {
  const span = { file: "input.ts", line: 1, column: 1, start: 0, end: 1 } as never
  const NUM: TsirType = { k: "num" }
  const STR: TsirType = { k: "str" }
  const UNDEF: TsirType = { k: "undef" }
  const list = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true })
  const typed = (type: TsirType): TsirExpr => ({ k: "var", ref: "l:x", type, span }) as never
  const call = (member: string, receiver: TsirExpr | null, args: readonly TsirExpr[], elem: TsirType): TsirExpr =>
    ({ k: "libCall", model: `lib:es/${member}`, form: null, receiver, args, type: list(elem), span }) as never
  const NONE: ReadonlyMap<string, TsirTypeDecl> = new Map()
  const typesOf = (origins: readonly Origin[]): readonly TsirType[] => origins.map((o) => o.type)
  const elements = (expr: TsirExpr, elem: TsirType, decls = NONE): readonly TsirType[] => typesOf(elementOrigins(originsOf(expr, decls), undefined, elem, decls))
  const BOTH: TsirType = { k: "option", some: STR, none: "undef" }

  it("a callback that may be absent leaves the elements known by their type", () => {
    const mapper: TsirType = { k: "fn", params: [NUM], result: STR, throws: null } as never
    expect(elements(call("ArrayConstructor#from", null, [typed(list(NUM)), typed(mapper)], BOTH), BOTH)).toEqual([STR])
    expect(elements(call("ArrayConstructor#from", null, [typed(list(NUM)), typed({ k: "option", some: mapper, none: "undef" })], NUM), NUM)).toEqual([NUM])
    expect(elements(call("ArrayConstructor#from", null, [typed(list(NUM)), typed(UNDEF)], NUM), NUM)).toEqual([NUM])
    expect(elements(call("ArrayConstructor#from", null, [typed(list(NUM))], NUM), NUM)).toEqual([NUM])
  })

  it("a value that is one element or a list of them gives both", () => {
    const union = { k: "typeofUnion", id: "t:m#U", name: "U", members: [STR, list(NUM)] } as unknown as TsirTypeDecl
    const mapper: TsirType = { k: "fn", params: [NUM], result: { k: "ref", decl: "t:m#U" }, throws: null } as never
    const flat = call("ReadonlyArray#prototype.flatMap", typed(list(NUM)), [typed(mapper)], UNDEF)
    expect(elements(flat, UNDEF, new Map([["t:m#U", union]]))).toEqual([STR, NUM])
  })

  it("a tuple is opened member by member", () => {
    const pair: TsirType = { k: "tuple", elems: [STR, NUM], readonly: true }
    expect(elements(call("Array#prototype.flat", typed(list(pair)), [], UNDEF), UNDEF)).toEqual([STR, NUM])
    expect(elements(call("Array#prototype.flat", typed(list(pair)), [typed(NUM)], UNDEF), UNDEF)).toEqual([UNDEF])
  })

  it("an argument that is an element, and one that is a list of them, are both sources beside the receiver", () => {
    expect(elements(call("Array#prototype.toSpliced", typed(list(NUM)), [typed(UNDEF), typed(UNDEF), typed(STR)], BOTH), BOTH)).toEqual([NUM, STR])
    expect(elements(call("Array#prototype.concat", typed(list(NUM)), [typed(list(STR)), typed(UNDEF)], BOTH), BOTH)).toEqual([NUM, STR, UNDEF])
  })

  it("a container built of nothing holds nothing", () => {
    const empty = { k: "libCall", model: "lib:es/Map#constructor", form: "Map.new", receiver: null, args: [], type: { k: "map", key: STR, value: NUM }, span } as never
    expect(elements(empty, UNDEF)).toEqual([])
  })
})
