import type { TsirExpr, TsirModule, TsirProgram, TsirStmt, TsirType } from "@ts-lean/tsir"
import { beforeEach, describe, expect, it } from "vitest"
import { OWN_KEYS_PREFIX, ownKeyAssumptions, ownKeyRefusals } from "../src/own-keys.ts"
import * as input from "./fixtures/own-keys/input.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-839 (EL-COMP-007 §10): `"a".match(/a/)` has four keys in Node, and `ofMatch = 1` was proven. */
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/own-keys"

let program!: Extraction["program"]
let outcomes!: Extraction["outcomes"]
beforeEach(async () => {
  ;({ program, outcomes } = await extractCached(`${DIR}/tsconfig.json`, ROOT))
})
const outcome = (name: string): readonly [string | undefined, readonly string[] | undefined] => {
  const found = outcomes.find((o) => o.decl === `v:${DIR}/input.ts#${name}`)
  return [found?.status, found?.codes]
}

const asked = [
  "ofMatch", "ofExec", "ofValues", "ofHasOwn", "ofMatchAll", "ofSpreadMatchAll", "ofConst", "ofAssignment", "ofField", "ofTuple", "ofElement", "ofMap", "ofSet", "ofGeneric",
  "ofGenericQuestion", "ofClosure", "ofCallback", "ofBranch", "ofDictionary", "toModule", "ofConditional",
] as const

describe("a match of the program that a question about its keys can get (T-P6-839)", () => {
  it.each(asked)("%s: refused at the match; Node finds four keys", (name) => {
    expect(outcome(name)).toEqual(["refused", ["TSL-E214"]])
    expect((input[name] as (c: boolean) => number)(true)).toBe(4)
  })
  it("refused where it is made, through an answer and through a constant of another module, and what uses that declaration with it", () => {
    expect(outcome("found")).toEqual(["refused", ["TSL-E214"]])
    expect(outcome("ofAnswer")).toEqual(["refused", ["TSL-E217"]])
    expect(outcomes.find((o) => o.decl.endsWith("#MATCHED"))).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(outcome("ofModule")).toEqual(["refused", ["TSL-E217"]])
    expect([input.ofAnswer(), input.ofModule()]).toEqual([4, 4])
  })
  it("each says its own reason, where the question is and what to write", () => {
    const messages = program.diagnostics.map((d) => d.message).filter((m) => m.includes("the match that `"))
    expect(messages).toHaveLength(asked.length + 2)
    expect(messages.filter((m) => m.includes(`it can get to the \`Object.keys\` at ${DIR}/input.ts:4:`))).toHaveLength(asked.length + 2 - 3)
    for (const [name, line] of [["Object.values", 5], ["Object.hasOwn", 6]] as const) {
      expect(messages.filter((m) => m.includes(`it can get to the \`${name}\` at ${DIR}/input.ts:${line}:`))).toHaveLength(1)
    }
    expect(messages.every((m) => m.includes("`[...m]`"))).toBe(true)
  })
  it.each([["read", "aba3"], ["answered", ["a"]], ["asUnknown", ["a"]], ["copied", 1], ["itsText", 0], ["everyMatch", 2], ["split", 2], ["anotherValue", 0], ["ofIn", 4]] as const)("%s: extracted, and what Node answers", (name, answer) => {
    expect(outcome(name)).toEqual(["extracted", []])
    const given = (input[name] as (...args: unknown[]) => unknown)("ab", "ab")
    expect(name === "read" ? given : Array.isArray(given) ? [...given] : given).toEqual(name === "read" ? "aba3" : answer)
  })
})

describe("no other value with further own keys or a hidden one is made by an accepted program", () => {
  it.each([
    ["ofTemplate", "TSL-E206"],
    ["ofAssign", "TSL-E230"],
    ["ofDefined", "TSL-E310"],
    ["ofDefinedAll", "TSL-E310"],
    ["ofCreated", "TSL-E100"],
    ["ofCaughtError", "TSL-E101"],
    ["ofSubclass", "TSL-E205"],
    ["ofWrite", "TSL-E314"],
    ["ofFrozen", "TSL-E104"],
    ["ofCopy", "TSL-E213"],
    ["ofGroups", "TSL-E247"],
  ])("%s: refused, %s", (name, code) => {
    expect(outcome(name)).toEqual(["refused", [code]])
  })
})

describe("the own keys of a value from outside", () => {
  const notes = (): ReadonlyMap<string, string> => new Map(program.modules.flatMap((m) => m.assumptions).filter((a) => a.id.startsWith(OWN_KEYS_PREFIX)).map((a) => [a.id.slice(OWN_KEYS_PREFIX.length), a.note]))
  const LISTS = "every list in it, however deep, is assumed to have no own key but its elements and `length`"
  const HIDDEN = "no own key of it is hidden (not enumerable)"

  it("one entry for each value that gets to a question, and none for a copy, a length, a text, a dictionary that is asked itself, or an `in`, at which the model stops for a list", () => {
    expect([...notes().keys()].filter((id) => !id.startsWith("askedBy")).sort()).toEqual(["anotherValue.1", "keyCount.1", "keysThere.1", "ofDictionaryOutside.1", "ofFunction.1", "ownsIndex.1", "typedKeys.1", "valueCount.1"])
  })
  it("says what is assumed: of a list, and of an object that `Object.hasOwn` asks", () => {
    expect(notes().get("typedKeys.1")).toContain(`the parameter \`xs\` can get to the \`Object.keys\` at ${DIR}/input.ts:4; ${LISTS}`)
    expect(notes().get("typedKeys.1")).not.toContain(HIDDEN)
    expect(notes().get("ownsIndex.1")).toContain(LISTS)
    expect(notes().get("ownsIndex.1")).toContain(HIDDEN)
    expect(notes().get("ofDictionaryOutside.1")).toContain(HIDDEN)
    expect(notes().get("ofDictionaryOutside.1")).not.toContain(LISTS)
    expect(notes().get("ofFunction.1")).toContain("what a function that the program does not show answers can get to")
  })
  it("the entry of the prototype says it of a hidden key that an `in` or a read by key asks for", () => {
    const found = program.modules.flatMap((m) => m.assumptions).filter((a) => a.id.startsWith("a:prototype."))
    expect(found.map((a) => a.id)).toEqual(["a:prototype.hasIndex.1", "a:prototype.readKey.1"])
    for (const { note } of found) expect(note).toContain(HIDDEN)
  })
})

/* Ways that the front end refuses today before this rule reads them, or that need a library: hand-made TSIR. */
describe("the ways of a match, on hand-made TSIR", () => {
  const span = { file: "m.ts", start: 0, end: 0, line: 1, column: 1 }
  const UNKNOWN = { k: "opaque", origin: { k: "lib", name: "unknown" } } as TsirType
  const STR = { k: "str" } as TsirType
  const LIST = { k: "array", elem: STR, readonly: true } as TsirType
  const at = <T extends object>(node: T, type: TsirType, line = 1): TsirExpr => ({ ...node, type, span: { ...span, line } }) as unknown as TsirExpr
  const v = (ref: string, type = UNKNOWN): TsirExpr => at({ k: "var", ref }, type)
  const pattern = (flags: string): TsirExpr => at({ k: "libCall", model: "lib:es/RegExp#constructor", form: "RegExp.literal", receiver: null, args: ["a", flags].map((value) => at({ k: "lit", value }, STR)) }, UNKNOWN)
  const match = (regexp: TsirExpr): TsirExpr => at({ k: "libCall", model: "lib:es/String#prototype.match", form: "String.match:regexp", receiver: at({ k: "lit", value: "a" }, STR), args: [regexp] }, LIST, 7)
  const made = match(pattern(""))
  /** `Object.keys` of `e` as an `unknown`, the one type that its form takes beside a dictionary. */
  const keys = (e: TsirExpr): TsirStmt => ({ k: "return", value: at({ k: "libCall", model: "lib:es/Object#keys", form: "Object.keys:unknown", receiver: null, args: [{ ...e, type: UNKNOWN }] }, LIST, 9) }) as TsirStmt
  const pkg = (args: readonly TsirExpr[], type = UNKNOWN): TsirExpr => at({ k: "extCall", ext: "x:pkg/index.js#keep", args }, type)
  const lambda = (param: string, body: TsirExpr | readonly TsirStmt[]): TsirExpr =>
    at({ k: "lambda", params: [{ id: param, name: param, type: UNKNOWN }], body, captures: [] }, { k: "fn", params: [UNKNOWN], result: UNKNOWN, throws: null } as TsirType)
  const expr = (e: TsirExpr): TsirStmt => ({ k: "expr", expr: e }) as TsirStmt
  const programOf = (body: readonly TsirStmt[], other: readonly TsirStmt[]): TsirProgram => {
    const fn = (name: string, statements: readonly TsirStmt[]) => ({ id: `v:m.ts#${name}`, name, span, params: [{ id: "l:p", name: "p", type: UNKNOWN }], body: statements })
    return { modules: [{ path: "m.ts", types: [], constants: [], functions: [fn("f", body), fn("g", other)] } as unknown as TsirModule] } as unknown as TsirProgram
  }
  const refused = (body: readonly TsirStmt[], other: readonly TsirStmt[] = []): readonly string[] => ownKeyRefusals(programOf(body, other)).map((r) => r.decl)
  const caught = (body: readonly TsirStmt[]): TsirStmt => ({ k: "try", body, catchBinding: "l:e", handler: [keys(v("l:e"))], finalizer: null }) as TsirStmt
  const F = ["v:m.ts#f"]

  it("a match without `g`, and one whose flags are not written there", () => {
    expect(refused([keys(made)])).toEqual(F)
    expect(refused([keys(match(v("l:r")))])).toEqual(F)
    expect(refused([keys(match(pattern("g")))])).toEqual([])
    expect(refused([expr(made), keys(v("l:p"))])).toEqual([])
  })
  it("thrown and caught, also in another function", () => {
    expect(refused([caught([{ k: "throw", value: made } as TsirStmt])])).toEqual(F)
    expect(refused([{ k: "throw", value: made } as TsirStmt], [caught([])])).toEqual(F)
  })
  it("kept by a function without a body and given back by another call, or handed to a callback", () => {
    expect(refused([expr(pkg([made])), keys(pkg([]))])).toEqual(F)
    expect(refused([expr(pkg([made]))], [expr(pkg([lambda("l:x", [keys(v("l:x"))])]))])).toEqual(F)
    expect(refused([keys(pkg([lambda("l:x", made)]))])).toEqual(F)
  })
  it("a spread hands on the elements alone: not the match, but a match in a list", () => {
    const spread = (value: TsirExpr, type: TsirType): TsirExpr => at({ k: "array", items: [{ k: "spread", value }] }, type)
    const item = at({ k: "array", items: [{ k: "item", value: made }] }, { k: "array", elem: LIST, readonly: true } as TsirType)
    expect(refused([keys(spread(made, LIST))])).toEqual([])
    expect(refused([keys(item)])).toEqual(F)
    expect(refused([keys(spread(item, item.type))])).toEqual(F)
  })
  it("a list that a library answers has the entry", () => {
    const entries = (body: readonly TsirStmt[]) => [...ownKeyAssumptions(programOf(body, [])).values()].flat()
    expect(entries([{ k: "let", id: "l:x", name: "x", type: LIST, mutable: false, init: pkg([], LIST) } as unknown as TsirStmt, keys(v("l:x"))]).map((a) => [a.id, a.note.includes("what a library function answers can get to the `Object.keys` at m.ts:9")])).toEqual([["a:own-keys.f.1", true]])
    expect(entries([expr(pkg([], LIST))])).toEqual([])
  })
})
