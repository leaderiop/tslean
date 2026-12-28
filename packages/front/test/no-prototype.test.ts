import { readFileSync } from "node:fs"
import type { TsirExpr, TsirModule, TsirProgram, TsirStmt, TsirType } from "@ts-lean/tsir"
import { builtinCallOf } from "@ts-lean/tsir/builtins"
import { beforeEach, describe, expect, it } from "vitest"
import { noPrototypeRefusals, PROTOTYPE_PREFIX, prototypeAssumptions } from "../src/no-prototype.ts"
import * as input from "./fixtures/no-prototype/input.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-421 (EL-COMP-007 §10): `Object.groupBy` makes an object without a prototype. The model holds every plain object as one with
 * `Object.prototype`, so `"toString" in v` was `true` of it in Lean, proven, and is `false` in Node. */
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/no-prototype"
const FILE = `${DIR}/input.ts`
const source = readFileSync(`${ROOT}/${FILE}`, "utf8")
const lineOf = (text: string): number => source.split("\n").findIndex((line) => line.includes(text)) + 1

let program!: Extraction["program"]
let outcomes!: Extraction["outcomes"]
beforeEach(async () => {
  ;({ program, outcomes } = await extractCached(`${DIR}/tsconfig.json`, ROOT))
})
const outcome = (name: string): readonly [string | undefined, readonly string[] | undefined] => {
  const found = outcomes.find((o) => o.decl === `v:${FILE}#${name}`)
  return [found?.status, found?.codes]
}

const asked = ["inConst", "inArgument", "inDictionary", "inPartial", "ofSet", "inField", "inElement", "inTuple", "inUnion", "inAssignment", "inLoop", "inLocalFunction", "inCallbacks", "inBranch", "inMap"] as const

describe("an object without a prototype that the program makes (T-P6-421)", () => {
  it.each(asked)("%s: refused at the call that makes it", (name) => {
    expect(outcome(name)).toEqual(["refused", ["TSL-E214"]])
  })
  // Asked once for each path, the 29 levels take longer than the limit, and they do end.
  it("a type that repeats its part at every level is asked about once for each part (T-P6-382)", { timeout: 10_000 }, async () => {
    const deep = await extractCached("packages/front/test/fixtures/no-prototype-deep/tsconfig.json", ROOT)
    expect(deep.outcomes.filter((o) => o.status !== "typeOnly").map((o) => [o.decl.split("#")[1], o.status])).toEqual([["first", "extracted"], ["named", "extracted"]])
  })
  it("refused where it is made, and what uses that declaration with it", () => {
    expect(outcome("by__num")).toEqual(["refused", ["TSL-E214"]])
    expect(outcome("inConstant")).toEqual(["refused", ["TSL-E214"]])
    expect(outcome("inGeneric")).toEqual(["refused", ["TSL-E217"]])
    expect(outcome("ofConstant")).toEqual(["refused", ["TSL-E217"]])
  })
  it("the message names the call, the `in` it gets to and what to write", () => {
    const made = lineOf("const v: unknown = Object.groupBy(xs, all)")
    const messages = program.diagnostics.map((d) => d.message).filter((m) => m.includes(`line ${made}: the object`))
    expect(messages).toHaveLength(1)
    expect(messages[0]).toContain(`line ${made}: the object \`Object.groupBy\` makes has no prototype, and it can get to the \`in\` at ${FILE}:${made + 1},`)
    expect(messages[0]).toContain("Object.fromEntries(Object.entries(groups))")
  })
  it.each(["strIn", "byKey", "byEntries", "answered", "owned", "itsGroup", "anotherValue", "copied", "parsed", "literal"])("%s: extracted", (name) => {
    expect(outcome(name)).toEqual(["extracted", []])
  })
  it.each([
    ["inPush", "TSL-E305"],
    ["created", "TSL-E100"],
    ["createdFrom", "TSL-E100"],
    ["taken", "TSL-E310"],
    ["written", "TSL-E214"],
    ["matched", "TSL-E247"],
    ["space", "TSL-E213"],
    ["ofModule", "TSL-E214"],
  ])("%s: another way to one is refused too, %s", (name, code) => {
    expect(outcome(name)).toEqual(["refused", [code]])
  })

  it("the program lists what is assumed of a value from outside, and nothing for one that never gets to an `in`", () => {
    const named = program.modules.flatMap((m) => m.assumptions).filter((a) => a.id.startsWith(PROTOTYPE_PREFIX)).map((a) => a.id)
    expect(named).toEqual(["a:prototype.anotherValue.1", "a:prototype.strIn.1"])
  })

  it("Node: `false` for each that is refused, `true` for the copy, a parsed text and a literal", () => {
    const xs = [1, 2]
    for (const name of asked) {
      const answer = (input[name] as (...args: unknown[]) => boolean | readonly boolean[])(name === "ofSet" ? 1 : xs, false)
      expect([name, answer]).toEqual([name, name === "inCallbacks" ? [false] : false])
    }
    expect([input.inPush(xs), input.inGeneric(xs), input.ofConstant(), input.created(), input.taken(), input.written(), input.matched("a"), input.space()]).toEqual(Array(8).fill(false))
    expect([input.copied(xs), input.parsed("{}"), input.literal(), input.itsGroup(xs)]).toEqual([true, true, true, true])
  })
})

/* Ways that the front refuses today before this rule reads them, or that need a library: hand-made TSIR. */
describe("the ways of such an object, on hand-made TSIR", () => {
  const span = { file: "m.ts", start: 0, end: 0, line: 1, column: 1 }
  const UNKNOWN = { k: "opaque", origin: { k: "lib", name: "unknown" } } as TsirType
  const BOOL = { k: "bool" } as TsirType
  const at = <T extends object>(node: T, type: TsirType, line = 1): TsirExpr => ({ ...node, type, span: { ...span, line } }) as unknown as TsirExpr
  const v = (ref: string, type = UNKNOWN): TsirExpr => at({ k: "var", ref }, type)
  const made = at({ k: "extCall", ext: "x:es/ObjectConstructor#groupBy", args: [] }, { k: "map", key: { k: "str" }, value: UNKNOWN, plain: true }, 7)
  const ask = (e: TsirExpr): TsirStmt => ({ k: "return", value: at({ k: "libCall", model: "lib:es/Reflect#has", form: null, receiver: null, args: [e, at({ k: "lit", value: "a" }, { k: "str" })] }, BOOL, 9) }) as TsirStmt
  const pkg = (args: readonly TsirExpr[], type = UNKNOWN): TsirExpr => at({ k: "extCall", ext: "x:pkg/index.js#keep", args }, type)
  const FN = { k: "fn", params: [UNKNOWN], result: UNKNOWN, throws: null } as TsirType
  const lambda = (param: string, body: TsirExpr | readonly TsirStmt[]): TsirExpr => at({ k: "lambda", params: [{ id: param, name: param, type: UNKNOWN }], body, captures: [] }, FN)
  const expr = (e: TsirExpr): TsirStmt => ({ k: "expr", expr: e }) as TsirStmt
  const refused = (body: readonly TsirStmt[], others: readonly (readonly [string, readonly TsirStmt[]])[] = [], types: readonly object[] = []): readonly string[] => {
    const fn = (name: string, statements: readonly TsirStmt[]) => ({ id: `v:m.ts#${name}`, name, params: [{ id: "l:p", name: "p", type: UNKNOWN }], body: statements })
    const module = { path: "m.ts", types, constants: [], functions: [fn("f", body), ...others.map(([name, statements]) => fn(name, statements))] } as unknown as TsirModule
    return noPrototypeRefusals({ modules: [module] } as unknown as TsirProgram).map((r) => r.decl)
  }
  const F = ["v:m.ts#f"]

  it("the call is the one the catalogue marks", () => {
    expect(builtinCallOf(made)?.row.facts.nullPrototype).toBe(true)
    expect(builtinCallOf(at({ k: "extCall", ext: "x:es/ObjectConstructor#getOwnPropertyDescriptors", args: [] }, UNKNOWN))?.row.facts.nullPrototype).toBe(false)
    expect(builtinCallOf(at({ k: "extCall", ext: "x:es/MapConstructor#groupBy", args: [] }, UNKNOWN))?.row.facts.nullPrototype).toBe(false)
    expect(refused([ask(made)])).toEqual(F)
    expect(refused([ask(v("l:p")), expr(made)])).toEqual([])
  })
  it("thrown and caught", () => {
    expect(refused([{ k: "try", body: [{ k: "throw", value: made }], catchBinding: "l:e", handler: [ask(v("l:e"))], finalizer: null } as TsirStmt])).toEqual(F)
    expect(refused([{ k: "throw", value: made } as TsirStmt], [["g", [{ k: "try", body: [], catchBinding: "l:e", handler: [ask(v("l:e"))], finalizer: null } as TsirStmt]]])).toEqual(F)
  })
  it("kept by a package function and given back by another call of it, or handed to a callback", () => {
    expect(refused([expr(pkg([made])), ask(pkg([]))])).toEqual(F)
    expect(refused([expr(pkg([made])), expr(pkg([lambda("l:x", [ask(v("l:x"))])]))])).toEqual(F)
    expect(refused([ask(pkg([lambda("l:x", made)]))])).toEqual(F)
    expect(refused([expr(pkg([made])), ask(at({ k: "yieldStar", arg: at({ k: "lit", value: 1 }, { k: "num" }) }, UNKNOWN))])).toEqual(F)
  })
  it("given to a function value, and by one", () => {
    const h = "l:h" as const
    expect(refused([expr(at({ k: "call", callee: h, args: [made] }, UNKNOWN)), expr(lambda("l:x", [ask(v("l:x"))]))])).toEqual(F)
    expect(refused([expr(lambda("l:x", made)), ask(at({ k: "call", callee: h, args: [] }, UNKNOWN))])).toEqual(F)
    // A function of the program that is only ever a value.
    expect(refused([expr(at({ k: "call", callee: h, args: [made] }, UNKNOWN)), expr(v("v:m.ts#g", FN))], [["g", [ask(v("l:p"))]]])).toEqual(F)
    expect(refused([expr(at({ k: "call", callee: h, args: [made] }, UNKNOWN))], [["g", [ask(v("l:p"))]]])).toEqual([])
    // A built-in that calls a function held in a local.
    expect(refused([expr(at({ k: "libCall", model: "lib:es/Array#prototype.map", form: null, receiver: at({ k: "array", items: [{ k: "item", value: made }] }, { k: "array", elem: UNKNOWN, readonly: true }), args: [v(h, FN)] }, UNKNOWN)), expr(lambda("l:x", [ask(v("l:x"))]))])).toEqual(F)
  })
  it("answered by a function held in a local that a built-in calls", () => {
    const map = at({ k: "libCall", model: "lib:es/Array#prototype.map", form: null, receiver: at({ k: "array", items: [] }, { k: "array", elem: UNKNOWN, readonly: true }), args: [v("l:h", FN)] }, UNKNOWN)
    expect(refused([expr(lambda("l:x", made)), ask(map)])).toEqual(F)
  })
  it.each<readonly [string, readonly object[], boolean]>([
    ["a record that names itself first", [{ k: "record", id: "t:m.ts#T", fields: [{ name: "next", type: { k: "option", some: { k: "ref", decl: "t:m.ts#T" }, none: "undef" } }, { name: "v", type: UNKNOWN }] }], true],
    ["a record without a place for one", [{ k: "record", id: "t:m.ts#T", fields: [{ name: "next", type: { k: "ref", decl: "t:m.ts#T" } }, { name: "v", type: { k: "str" } }] }], false],
    ["an alias", [{ k: "alias", id: "t:m.ts#T", target: { k: "array", elem: UNKNOWN, readonly: true } }], true],
    ["an alias of a text", [{ k: "alias", id: "t:m.ts#T", target: { k: "str" } }], false],
    ["a union of records", [{ k: "union", id: "t:m.ts#T", variants: [{ record: "t:m.ts#A" }, { record: "t:m.ts#B" }] }, { k: "record", id: "t:m.ts#A", fields: [] }, { k: "record", id: "t:m.ts#B", fields: [{ name: "v", type: UNKNOWN }] }], true],
    ["a union by `typeof`", [{ k: "typeofUnion", id: "t:m.ts#T", members: [{ k: "str" }, UNKNOWN] }], true],
    ["a type nobody declared", [], true],
  ])("through a value of a declared type: %s", (_name, types, gets) => {
    const T = { k: "ref", decl: "t:m.ts#T" } as TsirType
    const holder = at({ k: "array", items: [{ k: "item", value: made }] }, T)
    expect(refused([ask(at({ k: "index", arr: holder, index: at({ k: "lit", value: 0 }, { k: "num" }) }, UNKNOWN))], [], types)).toEqual(gets ? F : [])
  })
  it("a declared type that holds one is asked about again at each place that names it (T-P6-484)", () => {
    const T = (): TsirType => ({ k: "ref", decl: "t:m.ts#T" }) as TsirType
    const plain = { k: "map", key: { k: "str" }, value: { k: "str" }, plain: true }
    for (const type of [UNKNOWN, plain]) {
      const types = [{ k: "record", id: "t:m.ts#T", fields: [{ name: "v", type }] }]
      expect(refused([expr(pkg([made], T())), ask(pkg([], T()))], [], types)).toEqual(F)
    }
  })
  it("a rest parameter takes every argument from its place on", () => {
    expect(refused([expr(at({ k: "call", callee: "v:m.ts#g", args: [v("l:p"), made] }, BOOL))], [["g", [ask(v("l:p"))]]])).toEqual(F)
  })
  it("stored in a part of a local", () => {
    const field = { k: "field", base: { k: "index", base: { k: "local", local: "l:o" }, index: at({ k: "lit", value: 0 }, { k: "num" }) }, name: "a" }
    expect(refused([{ k: "assign", target: field, value: made } as TsirStmt, ask(v("l:o"))])).toEqual(F)
    const push = (receiver: TsirExpr): TsirStmt => expr(at({ k: "libCall", model: "lib:es/Array#prototype.push", form: null, receiver, args: [made] }, { k: "num" }))
    expect(refused([push(at({ k: "field", obj: at({ k: "index", arr: v("l:o"), index: at({ k: "lit", value: 0 }, { k: "num" }) }, UNKNOWN), name: "a", optionalChain: false }, UNKNOWN)), ask(v("l:o"))])).toEqual(F)
    expect(refused([push(at({ k: "assumeCast", arg: v("l:o"), to: UNKNOWN, assumption: "a:cast.1" }, UNKNOWN)), ask(v("l:o"))])).toEqual(F)
    expect(refused([push(v("l:o")), ask(v("l:q"))])).toEqual([])
  })
  it("a local of another function with the same id is another place", () => {
    expect(refused([{ k: "let", id: "l:x", name: "x", type: UNKNOWN, mutable: false, init: made } as TsirStmt], [["g", [ask(v("l:x"))]]])).toEqual([])
  })

  /* What comes from outside is assumed (EL-COMP-007 §10): the entries of `f`, `g` or `K`, by the start of what each says. */
  type Entry = readonly [id: string, line: number, what: string]
  const LINE = (line: number, e: TsirExpr): TsirExpr => ({ ...e, span: { ...span, line, start: line } }) as TsirExpr
  const entries = (functions: readonly (readonly [string, readonly TsirStmt[], TsirType?])[], reached: readonly string[] = [], constants: readonly (readonly [string, TsirExpr])[] = []): readonly Entry[] => {
    const fns = functions.map(([name, statements, type = UNKNOWN]) => ({ id: `v:m.ts#${name}`, name, span, params: [{ id: "l:p", name: "p", type }], body: statements }))
    const module = { path: "m.ts", types: [], constants: constants.map(([name, value]) => ({ id: `v:m.ts#${name}`, name, span, value })), functions: fns } as unknown as TsirModule
    const found = prototypeAssumptions({ modules: [module] } as unknown as TsirProgram, (decl) => (reached.includes(decl.name) ? "another module can import it" : undefined))
    return [...found.values()].flat().map((a): Entry => {
      expect(a.k).toBe("external")
      return [a.id, a.span.line, /ASSUMED\): (.*) can get to the `in` at/.exec(a.note)![1]!]
    })
  }
  const DATE = { k: "opaque", origin: { k: "lib", name: "es/Date" } } as TsirType

  it("a parameter that code outside can hand something to, and no other", () => {
    expect(entries([["f", [ask(v("l:p"))]]], ["f"])).toEqual([["a:prototype.f.1", 1, "the parameter `p`"]])
    expect(entries([["f", [ask(v("l:p"))]]])).toEqual([])
    expect(entries([["f", [ask(v("l:q"))]]], ["f"])).toEqual([])
    expect(entries([["f", [ask(v("l:p"))], { k: "str" } as TsirType]], ["f"])).toEqual([])
    // A function of the program that is a value, whoever has it then.
    expect(entries([["f", [expr(v("v:m.ts#g", FN))]], ["g", [ask(v("l:p"))]]])).toEqual([["a:prototype.g.1", 1, "the parameter `p`"]])
    expect(entries([["f", [expr(v("v:m.ts#g", FN)), expr(v("v:m.ts#g", FN))]], ["g", [ask(v("l:p"))]]], ["g"])).toEqual([["a:prototype.g.1", 1, "the parameter `p`"]])
    expect(entries([["f", [expr(LINE(4, lambda("l:x", [ask(v("l:x"))])))]]])).toEqual([["a:prototype.f.1", 4, "the parameter `l:x`"]])
  })
  it("a `Date` holds no such object", () => {
    const inList = (type: TsirType): readonly Entry[] => entries([["f", [ask(at({ k: "array", items: [{ k: "item", value: v("l:p", type) }] }, UNKNOWN))], type]], ["f"])
    expect([inList(DATE).length, inList(UNKNOWN).length]).toEqual([0, 1])
  })
  it("a computation holds what it gives and what it fails with, not what it needs (T-P6-432)", () => {
    const never = { k: "lib", model: "lib:ts/never#type", args: [] } as unknown as TsirType
    const of = (...args: readonly TsirType[]): number => {
      const type = { k: "lib", model: "pkg:effect/Effect#Effect", args } as unknown as TsirType
      return entries([["f", [ask(at({ k: "array", items: [{ k: "item", value: v("l:p", type) }] }, UNKNOWN))], type]], ["f"]).length
    }
    const num = { k: "num" } as TsirType
    expect([of(UNKNOWN, never, never), of(num, UNKNOWN, never), of(num, never, UNKNOWN), of(num, never, never)]).toEqual([1, 1, 0, 0])
  })
  it("what code that is not shown answers, at the call", () => {
    const one = { k: "lit", value: 1 }
    const num = { k: "num" } as TsirType
    expect(entries([["f", [ask(LINE(3, at({ k: "call", callee: "l:h", args: [] }, UNKNOWN)))]]])).toEqual([["a:prototype.f.1", 3, "what a function that the program does not show answers"]])
    expect(entries([["f", [ask(LINE(3, pkg([])))]]])).toEqual([["a:prototype.f.1", 3, "what a library function answers"]])
    expect(entries([["f", [ask(LINE(3, at({ k: "yieldStar", arg: at(one, num) }, UNKNOWN)))]]])).toEqual([["a:prototype.f.1", 3, "what a computation gives"]])
    expect(entries([["f", [ask(LINE(3, at({ k: "libConst", model: "pkg:pkg/index.js#k" }, UNKNOWN)))]]])).toEqual([["a:prototype.f.1", 3, "a constant of a library"]])
    // A built-in answers what it is given: a text (`JSON.parse`), or what a function it calls answers.
    const map = (fn: TsirExpr): TsirExpr => LINE(3, at({ k: "libCall", model: "lib:es/Array#prototype.map", form: null, receiver: at({ k: "array", items: [] }, { k: "array", elem: num, readonly: true }), args: [fn] }, UNKNOWN))
    expect(entries([["f", [ask(map(v("l:h", FN)))]]])).toEqual([["a:prototype.f.1", 3, "what a library function answers"]])
    expect(entries([["f", [ask(map(lambda("l:x", at(one, num))))]]])).toEqual([])
    const parse = (...more: readonly TsirExpr[]): TsirExpr => LINE(3, at({ k: "libCall", model: "lib:es/JSON#parse", form: null, receiver: null, args: [at({ k: "lit", value: "1" }, { k: "str" }), ...more] }, UNKNOWN))
    expect(entries([["f", [ask(parse())]]])).toEqual([])
    // It may call a function that it keeps for all that is known (T-P6-440): one written here answers what its body says.
    expect(entries([["f", [ask(parse(v("l:h", FN)))]]])).toEqual([["a:prototype.f.1", 3, "what a library function answers"]])
    expect(entries([["f", [ask(parse(lambda("l:x", at(one, num))))]]])).toEqual([])
    expect(entries([["f", [ask(parse(v("v:m.ts#g", FN)))]], ["g", [{ k: "return", value: at(one, num) } as TsirStmt]]])).toEqual([])
    expect(entries([["f", [ask(parse(lambda("l:x", LINE(7, pkg([])))))]]])).toEqual([["a:prototype.f.1", 7, "what a library function answers"]])
  })
  it("in source order, one entry for each, also of a constant", () => {
    const both = LINE(2, at({ k: "array", items: [{ k: "item", value: LINE(5, pkg([])) }, { k: "item", value: LINE(3, pkg([])) }] }, UNKNOWN))
    expect(entries([["f", [ask(both)]]])).toEqual([["a:prototype.f.1", 3, "what a library function answers"], ["a:prototype.f.2", 5, "what a library function answers"]])
    expect(entries([["g", [ask(v("v:m.ts#K"))]]], [], [["K", LINE(6, pkg([]))]])).toEqual([["a:prototype.K.1", 6, "what a library function answers"]])
  })
  it("a read by key of a named dictionary type, and by the first part of what another built-in answers (T-P6-432)", () => {
    const T = { k: "ref", decl: "t:m.ts#T" } as TsirType
    const NUM = { k: "num" } as TsirType
    const DICT = { k: "map", key: { k: "str" }, value: NUM, plain: true } as TsirType
    const read = (type: TsirType, key: TsirExpr): TsirStmt => ({ k: "return", value: at({ k: "index", arr: v("l:p", type), index: key }, NUM, 9) }) as TsirStmt
    const count = (type: TsirType, body: readonly TsirStmt[]): number => {
      const module = { path: "m.ts", types: [{ k: "alias", id: "t:m.ts#T", target: DICT }], constants: [], functions: [{ id: "v:m.ts#f", name: "f", span, params: [{ id: "l:p", name: "p", type }], body }] } as unknown as TsirModule
      return [...prototypeAssumptions({ modules: [module] } as unknown as TsirProgram, () => "x").values()].flat().length
    }
    const text = at({ k: "lit", value: "x" }, { k: "str" })
    expect([count(T, [read(T, text)]), count(DICT, [read(DICT, text)]), count(T, [])]).toEqual([1, 1, 0])
    const loop = (member: string): TsirStmt =>
      ({ k: "forOf", binding: "l:e", iterable: at({ k: "libCall", model: `lib:es/ObjectConstructor#${member}`, form: `Object.${member}:record`, receiver: null, args: [v("l:p", DICT)] }, UNKNOWN), body: [read(DICT, at({ k: "index", arr: v("l:e"), index: at({ k: "lit", value: 0 }, NUM) }, { k: "str" }))], label: null }) as unknown as TsirStmt
    expect([count(DICT, [loop("entries")]), count(DICT, [loop("values")])]).toEqual([0, 1])
  })
  it("names each `in` it can get to", () => {
    const module = { path: "m.ts", types: [], constants: [], functions: [{ id: "v:m.ts#f", name: "f", span, params: [{ id: "l:p", name: "p", type: UNKNOWN }], body: [{ ...ask(v("l:p")), value: LINE(12, (ask(v("l:p")) as unknown as { value: TsirExpr }).value) }, ask(v("l:p"))] }] } as unknown as TsirModule
    const [note] = [...prototypeAssumptions({ modules: [module] } as unknown as TsirProgram, () => "x").values()].flat().map((a) => a.note)
    expect(note).toContain("can get to the `in` at m.ts:9, m.ts:12;")
  })
})
