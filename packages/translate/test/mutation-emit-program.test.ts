import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { indexProgram, mentionedIds, mentionsFunction, referencedTypes } from "../src/program.ts"
import type { DeclRefusal } from "../src/program.ts"
import type { TranslatorCode } from "../src/refusal.ts"
import type { TypeDecls } from "../src/types.ts"

/** In-process coverage of the program reference graph (`src/program.ts`, T-REF-01, D-05 Decision 3) for the Stryker run
 * of the `emit` area (T-P2-76); `program.test.ts` covers the main paths, this file each rule its doc comments state:
 * - the one walk reads only the listed id keys of the listed node kinds; a bare callee is a declaration of the module;
 * - `references` is total, never names the declaration itself, lists each (edge, target) once in naming order;
 * - `emitOrder`: callee-first components over call and value edges, constants that reach no function first in source
 *   order, those that do after the functions; a mutual group's members by id; recursion by a self edge or a group;
 * - `throws`, `reachesExternal`, `fixedError`, `meetsFunctionField`: closed over call and value edges across modules
 *   (`fixedError` over constants too); a function field read or a record literal that stores an `ε`-typed function
 *   meets a field;
 * - `externalUses`: functions then constants, with argument types, result and receiver;
 * - `link`: `TSL-E507` for a missing value or type and for a use of a refused declaration, `TSL-E511` for a declaration
 *   across an import cycle, type-only cycles reported; `imports` are the owners of the emitted declarations' references. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const SPAN = { file: "p.ts", start: 0, end: 0, line: 1, column: 1 }
const FN: TsirType = { k: "fn", params: [NUM], result: NUM, throws: null } as TsirType

const e = (k: Record<string, unknown>, type: TsirType = NUM): TsirExpr => ({ type, span: SPAN, ...k }) as unknown as TsirExpr
const lit = (value: number | string): TsirExpr => e({ k: "lit", value }, typeof value === "string" ? STR : NUM)
const v = (ref: string, type: TsirType = NUM): TsirExpr => e({ k: "var", ref }, type)
const call = (callee: string, args: readonly TsirExpr[] = []): TsirExpr => e({ k: "call", callee, args })
const ext = (id: string, args: readonly TsirExpr[] = [], type: TsirType = NUM, receiver?: TsirExpr): TsirExpr => e({ k: "extCall", ext: id, args, ...(receiver === undefined ? {} : { receiver }) }, type)
const ret = (value: TsirExpr): unknown => ({ k: "return", value, span: SPAN })
const ref = (id: string): TsirType => ({ k: "ref", decl: id }) as TsirType
const field = (obj: TsirExpr, name: string, type: TsirType): TsirExpr => e({ k: "field", obj, name }, type)
const object = (decl: string, fields: readonly [string, TsirExpr][]): TsirExpr => e({ k: "object", decl, fields: fields.map(([name, value]) => ({ name, value })) }, ref(decl))
const lambda = (body: TsirExpr, type: TsirType = FN): TsirExpr => e({ k: "lambda", params: [{ id: "l:a", name: "a", type: NUM }], body, captures: [] }, type)

type Fn = TsirModule["functions"][number]
type Const = TsirModule["constants"][number]
function fn(path: string, name: string, body: readonly unknown[], opts: { readonly params?: readonly [string, TsirType][]; readonly throws?: TsirType | null; readonly result?: TsirType } = {}): Fn {
  const throws = opts.throws ?? null
  return {
    id: `v:${path}#${name}`, name, exported: true, typeParams: [],
    params: (opts.params ?? []).map(([p, type]) => ({ id: `l:${p}`, name: p, type })),
    result: opts.result ?? NUM, throws,
    effects: { throws: throws !== null, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
    ownership: null, body, span: SPAN, specs: null,
  } as unknown as Fn
}
const constant = (path: string, name: string, value: TsirExpr, type: TsirType = NUM): Const => ({ id: `v:${path}#${name}`, name, exported: true, type, value, span: SPAN }) as unknown as Const
const record = (path: string, name: string, fields: readonly [string, TsirType][] = []): TsirTypeDecl =>
  ({ k: "record", id: `t:${path}#${name}`, name, fields: fields.map(([n, type]) => ({ name: n, type, optional: false })), exact: true }) as unknown as TsirTypeDecl
const alias = (path: string, name: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id: `t:${path}#${name}`, name, target }) as unknown as TsirTypeDecl
const mod = (path: string, parts: { readonly functions?: readonly Fn[]; readonly constants?: readonly Const[]; readonly types?: readonly TsirTypeDecl[] } = {}): TsirModule =>
  ({ path, types: parts.types ?? [], functions: parts.functions ?? [], constants: parts.constants ?? [], externals: [], assumptions: [] }) as unknown as TsirModule
const targets = (refs: readonly { readonly target: string; readonly edge: string }[]): string[] => refs.map((r) => `${r.edge} ${r.target}`)

describe("the walk", () => {
  it("mentionedIds: a bare id string is itself; every listed key under a value, locals and own ids included", () => {
    expect([...mentionedIds("v:p.ts#f")]).toEqual(["v:p.ts#f"])
    expect([...mentionedIds("plain")]).toEqual([])
    expect([...mentionedIds("q:p.ts#f")]).toEqual([])
    const body = [ret(call("l:g", [v("l:x"), v("v:p.ts#c"), lit("t:p.ts#Fake")]))]
    const f = fn("p.ts", "f", body, { params: [["x", ref("t:p.ts#R")]] })
    expect([...mentionedIds(f)].sort()).toEqual(["l:g", "l:x", "t:p.ts#R", "v:p.ts#c", "v:p.ts#f"].sort())
    const out = new Set(["seed"])
    expect(mentionedIds(v("l:y"), out)).toBe(out)
    expect([...out]).toEqual(["seed", "l:y"])
  })
  it("mentionedIds reads the id arrays (captures, ownership facts) of every node", () => {
    const lam = e({ k: "lambda", params: [], body: lit(1), captures: ["l:a", "l:b", "not-an-id", 3] }, FN)
    expect([...mentionedIds(lam)].sort()).toEqual(["l:a", "l:b"])
  })
  it("referencedTypes: the type declarations a type mentions, in order, once", () => {
    const t: TsirType = { k: "fn", params: [ref("t:p.ts#B"), { k: "array", elem: ref("t:p.ts#A"), readonly: true } as TsirType, ref("t:p.ts#B")], result: ref("t:q.ts#C"), throws: null } as TsirType
    expect(referencedTypes(t)).toEqual(["t:p.ts#B", "t:p.ts#A", "t:q.ts#C"])
    expect(referencedTypes(NUM)).toEqual([])
    expect(referencedTypes({ k: "ref", decl: "v:p.ts#f" })).toEqual([])
  })
  it("a key outside its listed node kinds names nothing", () => {
    const f = fn("p.ts", "f", [ret(e({ k: "lit", value: 1, ref: "v:p.ts#g", callee: "v:p.ts#h", decl: "t:p.ts#R", ext: "x:p#e" }))])
    expect(targets(indexProgram([mod("p.ts", { functions: [f] })]).references("v:p.ts#f"))).toEqual([])
  })
})

describe("mentionsFunction: through containers and aliases, never through a declaration", () => {
  const types: TypeDecls = new Map([
    ["t:p.ts#F", alias("p.ts", "F", FN)],
    ["t:p.ts#Loop", alias("p.ts", "Loop", { k: "array", elem: ref("t:p.ts#Loop"), readonly: true } as TsirType)],
    ["t:p.ts#LoopF", alias("p.ts", "LoopF", { k: "tuple", elems: [ref("t:p.ts#LoopF"), FN], readonly: true } as TsirType)],
    ["t:p.ts#R", record("p.ts", "R", [["f", FN]])],
  ])
  it.each([
    [FN, true],
    [{ k: "array", elem: FN, readonly: true }, true],
    [{ k: "array", elem: NUM, readonly: true }, false],
    [{ k: "tuple", elems: [NUM, FN], readonly: true }, true],
    [{ k: "tuple", elems: [NUM, STR], readonly: true }, false],
    [{ k: "option", some: FN, none: "undef" }, true],
    [{ k: "option", some: NUM, none: "undef" }, false],
    [{ k: "map", key: STR, value: FN }, true],
    [{ k: "map", key: STR, value: NUM }, false],
    [{ k: "set", elem: NUM }, false],
    [ref("t:p.ts#F"), true],
    [ref("t:p.ts#R"), false],
    [ref("t:p.ts#Loop"), false],
    [ref("t:p.ts#LoopF"), true],
    [ref("t:p.ts#Missing"), false],
    [NUM, false],
  ] as [TsirType, boolean][])("%j → %s", (type, answer) => {
    expect(mentionsFunction(type, types)).toBe(answer)
  })
  it("a reference already entered mentions nothing", () => {
    expect(mentionsFunction(ref("t:p.ts#F"), types, new Set(["t:p.ts#F"]))).toBe(false)
  })
})

describe("the index", () => {
  it("sorts the modules by path and answers declarations by id", () => {
    const b = mod("b.ts", { functions: [fn("b.ts", "f", [ret(lit(1))])] })
    const a = mod("a.ts", { constants: [constant("a.ts", "c", lit(1))], types: [record("a.ts", "R")] })
    const index = indexProgram([b, a])
    expect(index.modules.map((m) => m.path)).toEqual(["a.ts", "b.ts"])
    expect(index.declaration("v:b.ts#f")).toMatchObject({ kind: "function", id: "v:b.ts#f", module: "b.ts" })
    expect(index.declaration("v:a.ts#c")).toMatchObject({ kind: "constant", id: "v:a.ts#c", module: "a.ts" })
    expect(index.declaration("t:a.ts#R")).toMatchObject({ kind: "type", id: "t:a.ts#R", module: "a.ts" })
    expect(index.declaration("v:a.ts#nope")).toBeUndefined()
  })
  it("references: each edge and target once, in naming order, never the declaration itself", () => {
    const body = [
      ret(call("v:p.ts#g", [v("v:p.ts#c"), call("v:p.ts#g"), v("v:p.ts#f"), call("f"), object("t:p.ts#R", [["x", ext("x:p/m#e", [v("v:p.ts#g")])]])])),
    ]
    const f = fn("p.ts", "f", body, { params: [["r", ref("t:p.ts#R")]], throws: ref("t:p.ts#E") })
    const index = indexProgram([mod("p.ts", { functions: [f] })])
    expect(targets(index.references("v:p.ts#f"))).toEqual([
      "type t:p.ts#R",
      "type t:p.ts#E",
      "call v:p.ts#g",
      "value v:p.ts#c",
      "object t:p.ts#R",
      "external x:p/m#e",
      "value v:p.ts#g",
    ])
    expect(index.references("v:p.ts#missing")).toEqual([])
  })
  it("a value edge needs a v: id, a call edge a v: or bare callee, a type edge a t: id", () => {
    const f = fn("p.ts", "f", [ret(call("l:loc", [v("l:x"), v("x:not-a-value"), e({ k: "object", decl: "v:p.ts#bad", fields: [] }, NUM), call("x:p#weird")]))])
    expect(targets(indexProgram([mod("p.ts", { functions: [f] })]).references("v:p.ts#f"))).toEqual([])
  })
  it("a constant's type and value are named; a type declaration's fields, target or variants", () => {
    const c = constant("p.ts", "c", call("v:p.ts#g"), ref("t:p.ts#A"))
    const u = { k: "union", id: "t:p.ts#U", name: "U", tagField: "k", variants: [{ tag: "a", record: "t:p.ts#R" }] } as unknown as TsirTypeDecl
    const en = { k: "enum", id: "t:p.ts#E", name: "E", members: ["t:p.ts#R"] } as unknown as TsirTypeDecl
    const tu = { k: "typeofUnion", id: "t:p.ts#T", name: "T", members: [ref("t:p.ts#R")] } as unknown as TsirTypeDecl
    const index = indexProgram([mod("p.ts", { constants: [c], types: [record("p.ts", "R", [["n", ref("t:p.ts#B")]]), alias("p.ts", "A", ref("t:p.ts#B")), u, en, tu] })])
    expect(targets(index.references("v:p.ts#c"))).toEqual(["type t:p.ts#A", "call v:p.ts#g"])
    expect(targets(index.references("t:p.ts#R"))).toEqual(["type t:p.ts#B"])
    expect(targets(index.references("t:p.ts#A"))).toEqual(["type t:p.ts#B"])
    expect(targets(index.references("t:p.ts#U"))).toEqual(["variant t:p.ts#R"])
    expect(targets(index.references("t:p.ts#E"))).toEqual([])
    expect(targets(index.references("t:p.ts#T"))).toEqual(["type t:p.ts#R"])
  })
})

describe("emitOrder", () => {
  it("constants that reach no function come first in source order, functions next, the others after", () => {
    const m = mod("p.ts", {
      constants: [
        constant("p.ts", "late", call("v:p.ts#f")),
        constant("p.ts", "early", lit(1)),
        constant("p.ts", "later", v("v:p.ts#late")),
        constant("p.ts", "reads", v("v:p.ts#early")),
      ],
      functions: [fn("p.ts", "f", [ret(lit(1))]), fn("p.ts", "g", [ret(lit(2))])],
    })
    const order = indexProgram([m]).emitOrder("p.ts")
    expect(order.map((g) => g.members)).toEqual([["v:p.ts#early"], ["v:p.ts#reads"], ["v:p.ts#f"], ["v:p.ts#g"], ["v:p.ts#late"], ["v:p.ts#later"]])
    expect(order.every((g) => !g.recursive)).toBe(true)
  })
  it("a constant reaching a function of another module stays first", () => {
    const a = mod("a.ts", { functions: [fn("a.ts", "h", [ret(lit(1))])] })
    const b = mod("b.ts", { constants: [constant("b.ts", "c", call("v:a.ts#h"))], functions: [fn("b.ts", "f", [ret(lit(1))])] })
    expect(indexProgram([a, b]).emitOrder("b.ts").map((g) => g.members)).toEqual([["v:b.ts#c"], ["v:b.ts#f"]])
  })
  it("a mutual group: members sorted by id, recursive; a self call is recursive; the result is memoised", () => {
    const m = mod("p.ts", {
      functions: [
        fn("p.ts", "z", [ret(call("v:p.ts#a"))]),
        fn("p.ts", "a", [ret(call("v:p.ts#z"))]),
        fn("p.ts", "self", [ret(call("v:p.ts#self"))]),
        fn("p.ts", "user", [ret(call("v:p.ts#self"))]),
      ],
    })
    const index = indexProgram([m])
    const order = index.emitOrder("p.ts")
    expect(order).toEqual([
      { members: ["v:p.ts#a", "v:p.ts#z"], recursive: true },
      { members: ["v:p.ts#self"], recursive: true },
      { members: ["v:p.ts#user"], recursive: false },
    ])
    expect(index.emitOrder("p.ts")).toBe(order)
  })
  it("a three-member cycle with a tail is one group, its callee-first caller after", () => {
    const m = mod("p.ts", {
      functions: [
        fn("p.ts", "top", [ret(call("v:p.ts#b"))]),
        fn("p.ts", "b", [ret(call("v:p.ts#c"))]),
        fn("p.ts", "c", [ret(call("v:p.ts#d"))]),
        fn("p.ts", "d", [ret(call("v:p.ts#b", [call("v:p.ts#leaf")]))]),
        fn("p.ts", "leaf", [ret(lit(1))]),
      ],
    })
    expect(indexProgram([m]).emitOrder("p.ts")).toEqual([
      { members: ["v:p.ts#leaf"], recursive: false },
      { members: ["v:p.ts#b", "v:p.ts#c", "v:p.ts#d"], recursive: true },
      { members: ["v:p.ts#top"], recursive: false },
    ])
  })
  it("a module the program does not hold has no groups", () => {
    expect(indexProgram([]).emitOrder("nope.ts")).toEqual([])
  })
})

describe("throws, reachesExternal, fixedError and meetsFunctionField", () => {
  const m = mod("p.ts", {
    functions: [
      fn("p.ts", "thrower", [ret(lit(1))], { throws: STR }),
      fn("p.ts", "callsThrower", [ret(call("v:p.ts#thrower"))]),
      fn("p.ts", "passesThrower", [ret(call("v:p.ts#hof", [v("v:p.ts#callsThrower", FN)]))]),
      fn("p.ts", "hof", [ret(lit(1))]),
      fn("p.ts", "external", [ret(ext("x:p/m#e"))]),
      fn("p.ts", "callsExternal", [ret(call("v:p.ts#external"))]),
      fn("p.ts", "readsField", [ret(call("l:g", [field(v("l:o", ref("t:p.ts#R")), "f", FN)]))], { params: [["o", ref("t:p.ts#R")]] }),
      fn("p.ts", "readsPlainField", [ret(field(v("l:o", ref("t:p.ts#R")), "n", NUM))], { params: [["o", ref("t:p.ts#R")]] }),
      fn("p.ts", "storesLocal", [ret(object("t:p.ts#R", [["f", v("l:g", FN)]]))], { params: [["g", FN]] }),
      fn("p.ts", "storesLambdaCallingLocal", [ret(object("t:p.ts#R", [["f", lambda(call("l:g"))]]))], { params: [["g", FN]] }),
      fn("p.ts", "storesModuleFn", [ret(object("t:p.ts#R", [["f", v("v:p.ts#hof", FN)]]))]),
      fn("p.ts", "storesLocalNumber", [ret(object("t:p.ts#R", [["n", v("l:x", NUM)]]))], { params: [["x", NUM]] }),
      fn("p.ts", "readsFixedConstant", [ret(v("v:p.ts#fixedConst", FN))]),
      fn("p.ts", "plain", [ret(lit(1))]),
    ],
    constants: [constant("p.ts", "fixedConst", field(v("v:p.ts#rc", ref("t:p.ts#R")), "f", FN), FN), constant("p.ts", "rc", lit(0), ref("t:p.ts#R"))],
    types: [record("p.ts", "R", [["f", FN], ["n", NUM]])],
  })
  // Indexed inside each test: the mutation run activates a mutant per test, not while the suite is collected.
  const indexed = () => indexProgram([m])
  const id = (name: string): string => `v:p.ts#${name}`
  it("throws: declared, closed over calls and values", () => {
    const index = indexed()
    expect(["thrower", "callsThrower", "passesThrower"].map((n) => index.throws(id(n)))).toEqual([true, true, true])
    expect(["hof", "plain", "external", "readsField"].map((n) => index.throws(id(n)))).toEqual([false, false, false, false])
  })
  it("reachesExternal: an extCall, closed over calls", () => {
    const index = indexed()
    expect(["external", "callsExternal"].map((n) => index.reachesExternal(id(n)))).toEqual([true, true])
    expect(["plain", "thrower", "hof"].map((n) => index.reachesExternal(id(n)))).toEqual([false, false, false])
  })
  it("meetsFunctionField: a function field read, a stored ε-typed function, closed over calls and constant reads", () => {
    const index = indexed()
    const yes = ["readsField", "storesLocal", "storesLambdaCallingLocal", "readsFixedConstant"]
    const no = ["readsPlainField", "storesModuleFn", "storesLocalNumber", "plain", "thrower", "callsThrower"]
    expect(yes.map((n) => index.meetsFunctionField(id(n)))).toEqual(yes.map(() => true))
    expect(no.map((n) => index.meetsFunctionField(id(n)))).toEqual(no.map(() => false))
    expect(index.meetsFunctionField(id("fixedConst"))).toBe(true)
  })
  it("fixedError: a thrower or a field meeter, closed over calls and reads", () => {
    const index = indexed()
    const yes = ["thrower", "callsThrower", "passesThrower", "readsField", "storesLocal", "readsFixedConstant"]
    const no = ["plain", "hof", "external", "storesModuleFn", "readsPlainField"]
    expect(yes.map((n) => index.fixedError(id(n)))).toEqual(yes.map(() => true))
    expect(no.map((n) => index.fixedError(id(n)))).toEqual(no.map(() => false))
  })
  it("closes across modules, whatever order they come in", () => {
    const a = mod("a.ts", { functions: [fn("a.ts", "t", [ret(lit(1))], { throws: STR }), fn("a.ts", "x", [ret(ext("x:p#e"))])] })
    const b = mod("b.ts", { functions: [fn("b.ts", "u", [ret(call("v:a.ts#t"))]), fn("b.ts", "w", [ret(call("v:b.ts#u", [call("v:a.ts#x")]))])] })
    for (const program of [[a, b], [b, a]]) {
      const ix = indexProgram(program)
      expect([ix.throws("v:b.ts#u"), ix.throws("v:b.ts#w"), ix.reachesExternal("v:b.ts#w"), ix.reachesExternal("v:b.ts#u"), ix.fixedError("v:b.ts#w")]).toEqual([true, true, true, false, true])
    }
  })
  it("the facts: the program's types, constant types, signatures and throwers by id", () => {
    const index = indexed()
    expect([...index.facts.types.keys()]).toEqual(["t:p.ts#R"])
    expect(index.facts.constants.get(id("rc"))).toEqual(ref("t:p.ts#R"))
    expect(index.facts.functions.get(id("readsField"))).toEqual({ params: [ref("t:p.ts#R")], result: NUM })
    expect([...index.facts.throwers].sort()).toEqual([id("callsThrower"), id("passesThrower"), id("thrower")])
    expect(index.facts.codec.form(NUM)).toBeDefined()
  })
})

describe("externalUses", () => {
  it("functions first, then constants, with argument types, result and receiver; memoised; none for an unknown module", () => {
    const recv = v("l:xs", { k: "array", elem: NUM, readonly: true } as TsirType)
    const m = mod("p.ts", {
      constants: [constant("p.ts", "c", ext("x:p/m#fromConst", [lit("s")], STR), STR)],
      functions: [fn("p.ts", "f", [ret(ext("x:p/m#one", [lit(1)], BOOL, recv))]), fn("p.ts", "g", [ret(ext("x:p/m#two"))])],
    })
    const index = indexProgram([m])
    const uses = index.externalUses("p.ts")
    expect(uses).toEqual([
      { ext: "x:p/m#one", args: [NUM], type: BOOL, receiver: { k: "array", elem: NUM, readonly: true } },
      { ext: "x:p/m#two", args: [], type: NUM },
      { ext: "x:p/m#fromConst", args: [STR], type: STR },
    ])
    expect(index.externalUses("p.ts")).toBe(uses)
    expect(index.externalUses("nope.ts")).toEqual([])
  })
})

describe("link", () => {
  const refused = (code: TranslatorCode = "TSL-E500", detail = "why"): DeclRefusal => ({ code, detail })
  it("TSL-E507 for a use of a value the program does not hold, or a type it does not declare", () => {
    const m = mod("p.ts", {
      functions: [
        fn("p.ts", "f", [ret(call("v:q.ts#gone"))]),
        fn("p.ts", "g", [ret(lit(1))], { params: [["x", ref("t:q.ts#Gone")]] }),
        fn("p.ts", "h", [ret(call("v:p.ts#gone"))]),
        fn("p.ts", "ok", [ret(lit(1))]),
      ],
    })
    const linked = indexProgram([m]).link(new Map())
    expect(linked.refusal("v:p.ts#f")).toEqual({ code: "TSL-E507", detail: "uses gone of q.ts, which is not a declaration of the translated program", because: "v:q.ts#gone" })
    expect(linked.refusal("v:p.ts#g")).toEqual({ code: "TSL-E507", detail: "uses the type Gone of q.ts, which is not a declaration of the translated program", because: "t:q.ts#Gone" })
    expect(linked.refusal("v:p.ts#h")).toEqual({ code: "TSL-E507", detail: "uses gone, which is not a declaration of the translated program", because: "v:p.ts#gone" })
    expect(linked.refusal("v:p.ts#ok")).toBeUndefined()
  })
  it("a missing value is named before a refused one, and before a missing type", () => {
    const m = mod("p.ts", {
      functions: [fn("p.ts", "f", [ret(call("v:p.ts#bad", [call("v:p.ts#zz")]))], { params: [["x", ref("t:p.ts#Gone")]] }), fn("p.ts", "bad", [ret(lit(1))])],
    })
    expect(indexProgram([m]).link(new Map([["v:p.ts#bad", refused()]])).refusal("v:p.ts#f")).toMatchObject({ because: "v:p.ts#zz" })
  })
  it("TSL-E507 closes over uses, naming the refused declaration and its code", () => {
    const m = mod("p.ts", {
      functions: [fn("p.ts", "a", [ret(call("v:p.ts#b"))]), fn("p.ts", "b", [ret(call("v:p.ts#c"))]), fn("p.ts", "c", [ret(lit(1))])],
      constants: [constant("p.ts", "k", v("v:p.ts#a", FN), FN)],
    })
    const linked = indexProgram([m]).link(new Map([["v:p.ts#c", refused("TSL-E502", "x")]]))
    expect(linked.refusal("v:p.ts#c")).toEqual({ code: "TSL-E502", detail: "x" })
    expect(linked.refusal("v:p.ts#b")).toEqual({ code: "TSL-E507", detail: "uses c, which the translator refused (TSL-E502)", because: "v:p.ts#c" })
    expect(linked.refusal("v:p.ts#a")).toEqual({ code: "TSL-E507", detail: "uses b, which the translator refused (TSL-E507)", because: "v:p.ts#b" })
    expect(linked.refusal("v:p.ts#k")).toMatchObject({ code: "TSL-E507", because: "v:p.ts#a" })
  })
  it("TSL-E507 goes through a chain of uses of any length, in id order and against it", () => {
    const names = ["a", "b", "c", "d", "e", "f"]
    for (const chain of [names, names.toReversed()]) {
      const m = mod("p.ts", { functions: chain.map((name, i) => fn("p.ts", name, [ret(i === chain.length - 1 ? lit(1) : call(`v:p.ts#${chain[i + 1]!}`))])) })
      const linked = indexProgram([m]).link(new Map([[`v:p.ts#${chain.at(-1)!}`, refused("TSL-E502", "x")]]))
      expect(chain.map((name) => (linked.refusal(`v:p.ts#${name}`) as { readonly because?: string } | undefined)?.because)).toEqual([...chain.slice(1).map((name) => `v:p.ts#${name}`), undefined])
    }
  })
  it("an external is never a missing declaration", () => {
    const m = mod("p.ts", { functions: [fn("p.ts", "f", [ret(ext("x:p/m#e"))])] })
    expect(indexProgram([m]).link(new Map()).refusal("v:p.ts#f")).toBeUndefined()
  })
  it("a type that a module of a cycle names of a module that is not there is missing, and moves nothing", () => {
    const a = mod("a.ts", { types: [record("a.ts", "R", [["q", ref("t:gone.ts#Q")]])], functions: [fn("a.ts", "f", [ret(call("v:b.ts#g"))])] })
    const b = mod("b.ts", { functions: [fn("b.ts", "g", [ret(lit(1))], { params: [["r", ref("t:a.ts#R")]] })] })
    const linked = indexProgram([a, b]).link(new Map())
    expect(linked.sharedTypes).toEqual(["a.ts"])
    expect(linked.typeOnlyCycles).toEqual([])
  })
  it("TSL-E511: a declaration that mentions the other module of an import cycle; its users outside are TSL-E507", () => {
    const a = mod("a.ts", { functions: [fn("a.ts", "f", [ret(call("v:b.ts#g"))]), fn("a.ts", "solo", [ret(lit(1))])] })
    const b = mod("b.ts", { functions: [fn("b.ts", "g", [ret(lit(1))]), fn("b.ts", "h", [ret(call("v:a.ts#solo"))])] })
    const c = mod("c.ts", { functions: [fn("c.ts", "user", [ret(call("v:a.ts#f"))])] })
    const linked = indexProgram([c, b, a]).link(new Map())
    const described = "modules a.ts, b.ts import one another, and a Lean import cannot be cyclic"
    expect(linked.refusal("v:a.ts#f")).toEqual({ code: "TSL-E511", detail: `mentions g of b.ts: ${described}`, because: "v:b.ts#g" })
    expect(linked.refusal("v:b.ts#h")).toEqual({ code: "TSL-E511", detail: `mentions solo of a.ts: ${described}`, because: "v:a.ts#solo" })
    expect(linked.refusal("v:a.ts#solo")).toBeUndefined()
    expect(linked.refusal("v:b.ts#g")).toBeUndefined()
    expect(linked.refusal("v:c.ts#user")).toMatchObject({ code: "TSL-E507", because: "v:a.ts#f" })
    expect(linked.typeOnlyCycles).toEqual([])
    expect(linked.imports("a.ts")).toEqual([])
    expect(linked.imports("c.ts")).toEqual([])
  })
  it("a refused declaration makes no import edge, so it closes no cycle", () => {
    const a = mod("a.ts", { functions: [fn("a.ts", "f", [ret(call("v:b.ts#g"))])] })
    const b = mod("b.ts", { functions: [fn("b.ts", "g", [ret(lit(1))]), fn("b.ts", "h", [ret(call("v:a.ts#f"))])] })
    const linked = indexProgram([a, b]).link(new Map([["v:b.ts#h", refused()]]))
    expect(linked.refusal("v:a.ts#f")).toBeUndefined()
    expect(linked.imports("a.ts")).toEqual(["b.ts"])
    expect(linked.imports("b.ts")).toEqual([])
  })
  it("a three-module cycle: every member that mentions another member is refused", () => {
    const a = mod("a.ts", { functions: [fn("a.ts", "f", [ret(call("v:b.ts#g"))])] })
    const b = mod("b.ts", { functions: [fn("b.ts", "g", [ret(call("v:c.ts#h"))])] })
    const c = mod("c.ts", { functions: [fn("c.ts", "h", [ret(call("v:a.ts#k"))])] })
    const a2 = mod("a.ts", { functions: [...a.functions, fn("a.ts", "k", [ret(lit(1))])] })
    const linked = indexProgram([b, c, a2]).link(new Map())
    const described = "modules a.ts, b.ts, c.ts import one another, and a Lean import cannot be cyclic"
    expect(linked.refusal("v:a.ts#f")?.detail).toBe(`mentions g of b.ts: ${described}`)
    expect(linked.refusal("v:b.ts#g")?.code).toBe("TSL-E511")
    expect(linked.refusal("v:c.ts#h")?.code).toBe("TSL-E511")
    expect(linked.refusal("v:a.ts#k")).toBeUndefined()
  })
  it("type declarations alone in a cycle are reported, sorted; a type's references import its owner", () => {
    const a = mod("a.ts", { types: [record("a.ts", "A", [["b", ref("t:b.ts#B")]])] })
    const b = mod("b.ts", { types: [record("b.ts", "B", [["a", ref("t:a.ts#A")]])] })
    const c = mod("c.ts", { types: [record("c.ts", "C", [["a", ref("t:a.ts#A")]])] })
    const linked = indexProgram([c, b, a]).link(new Map())
    expect(linked.typeOnlyCycles).toEqual([["a.ts", "b.ts"]])
    expect(linked.imports("c.ts")).toEqual(["a.ts"])
    expect(linked.imports("a.ts")).toEqual(["b.ts"])
  })
  it("imports: the sorted owners of every edge kind of the emitted declarations, never the module itself", () => {
    const a = mod("a.ts", { types: [record("a.ts", "R")], constants: [constant("a.ts", "k", lit(1))], functions: [fn("a.ts", "f", [ret(lit(1))])] })
    const z = mod("z.ts", { functions: [fn("z.ts", "zz", [ret(lit(1))])] })
    const b = mod("b.ts", {
      functions: [
        fn("b.ts", "u", [ret(call("v:z.ts#zz", [v("v:a.ts#k"), object("t:a.ts#R", []), call("v:b.ts#w"), ext("x:p/m#e")]))]),
        fn("b.ts", "w", [ret(call("v:a.ts#f"))]),
      ],
    })
    const linked = indexProgram([b, a, z]).link(new Map())
    expect(linked.imports("b.ts")).toEqual(["a.ts", "z.ts"])
    expect(linked.imports("nope.ts")).toEqual([])
    const withRefusal = indexProgram([b, a, z]).link(new Map([["v:b.ts#u", refused()]]))
    expect(withRefusal.imports("b.ts")).toEqual(["a.ts"])
  })
  it("a local refusal is kept as given", () => {
    const m = mod("p.ts", { functions: [fn("p.ts", "f", [ret(lit(1))])] })
    expect(indexProgram([m]).link(new Map([["v:p.ts#f", refused("TSL-E501", "d")]])).refusal("v:p.ts#f")).toEqual({ code: "TSL-E501", detail: "d" })
  })
})

describe("walk details", () => {
  it("a bare callee is a call of the module's declaration of that name; a bare value or type is nothing", () => {
    const f = fn("p.ts", "f", [ret(call("h", [v("plain"), e({ k: "object", decl: "R", fields: [] }, NUM)]))])
    expect(targets(indexProgram([mod("p.ts", { functions: [f] })]).references("v:p.ts#f"))).toEqual(["call v:p.ts#h"])
    expect([...mentionedIds(call("g"))]).toEqual(["v:#g"])
  })
  it("a listed key holding no id, a null or a nested array, mentions nothing", () => {
    expect([...mentionedIds(v("plain"))]).toEqual([])
    expect([...mentionedIds({ k: "try", catchBinding: null, binding: 3, captures: [["l:z"], "l:y"] })]).toEqual(["l:y"])
  })
})

describe("closures that need more than one pass", () => {
  it("throws and reachesExternal: a caller declared before its callee", () => {
    const m = mod("p.ts", {
      functions: [fn("p.ts", "a", [ret(call("v:p.ts#b"))]), fn("p.ts", "b", [ret(call("v:p.ts#c"))]), fn("p.ts", "c", [ret(ext("x:p#e"))], { throws: STR })],
    })
    const index = indexProgram([m])
    expect(["a", "b", "c"].map((n) => [index.throws(`v:p.ts#${n}`), index.reachesExternal(`v:p.ts#${n}`), index.fixedError(`v:p.ts#${n}`)])).toEqual([[true, true, true], [true, true, true], [true, true, true]])
  })
  it("meetsFunctionField and fixedError over a reader declared before what it reads", () => {
    const m = mod("p.ts", {
      functions: [
        fn("p.ts", "a", [ret(call("v:p.ts#b"))]),
        fn("p.ts", "b", [ret(v("v:p.ts#k", FN))]),
        fn("p.ts", "storesCall", [ret(object("t:p.ts#R", [["f", e({ k: "call", callee: "v:p.ts#mk", args: [] }, FN)]]))]),
        fn("p.ts", "mk", [ret(lit(1))], { result: FN }),
      ],
      constants: [constant("p.ts", "k", v("v:p.ts#j", FN), FN), constant("p.ts", "j", field(v("v:p.ts#rc", ref("t:p.ts#R")), "f", FN), FN), constant("p.ts", "rc", lit(0), ref("t:p.ts#R"))],
      types: [record("p.ts", "R", [["f", FN]])],
    })
    const index = indexProgram([m])
    expect(["a", "b", "k", "j"].map((n) => index.meetsFunctionField(`v:p.ts#${n}`))).toEqual([true, true, true, true])
    expect(["a", "b"].map((n) => index.fixedError(`v:p.ts#${n}`))).toEqual([true, true])
    // The call runs in the block of `storesCall`, so what it gives is typed there (T-P6-722).
    expect(index.meetsFunctionField("v:p.ts#storesCall")).toBe(true)
  })
  it("emitOrder: a constant reaching a function through a constant declared after it", () => {
    const m = mod("p.ts", {
      constants: [constant("p.ts", "first", v("v:p.ts#second")), constant("p.ts", "second", call("v:p.ts#f"))],
      functions: [fn("p.ts", "f", [ret(lit(1))]), fn("p.ts", "g", [ret(lit(2))])],
    })
    expect(indexProgram([m]).emitOrder("p.ts").map((g) => g.members)).toEqual([["v:p.ts#f"], ["v:p.ts#g"], ["v:p.ts#second"], ["v:p.ts#first"]])
  })
  it("link: a use refused through a declaration visited later", () => {
    const m = mod("p.ts", { functions: [fn("p.ts", "a", [ret(call("v:p.ts#b"))]), fn("p.ts", "b", [ret(call("v:p.ts#c"))]), fn("p.ts", "c", [ret(call("v:p.ts#gone"))])] })
    const linked = indexProgram([m]).link(new Map())
    expect(linked.refusal("v:p.ts#a")).toMatchObject({ code: "TSL-E507", because: "v:p.ts#b" })
    expect(linked.refusal("v:p.ts#b")).toMatchObject({ code: "TSL-E507", because: "v:p.ts#c" })
  })
  it("link: missing ids are named in id order, and the declarations visited in id order", () => {
    const m = mod("p.ts", { functions: [fn("p.ts", "f", [ret(call("v:p.ts#zz", [call("v:p.ts#aa")]))])] })
    expect(indexProgram([m]).link(new Map()).refusal("v:p.ts#f")).toMatchObject({ because: "v:p.ts#aa" })
    // a (function) is visited before b (constant), whatever the order the module lists them in: it names h, not b.
    const n = mod("p.ts", {
      constants: [constant("p.ts", "b", v("v:p.ts#h", FN), FN)],
      functions: [fn("p.ts", "a", [ret(call("v:p.ts#h", [v("v:p.ts#b", FN)]))]), fn("p.ts", "h", [ret(lit(1))])],
    })
    const linked = indexProgram([n]).link(new Map([["v:p.ts#h", { code: "TSL-E500", detail: "x" }]]))
    expect(linked.refusal("v:p.ts#a")).toMatchObject({ code: "TSL-E507", because: "v:p.ts#h" })
    expect(linked.refusal("v:p.ts#b")).toMatchObject({ code: "TSL-E507", because: "v:p.ts#h" })
  })
  it("link: an id with no module is named as it is spelled", () => {
    const m = mod("p.ts", { functions: [fn("p.ts", "f", [ret(call("v:weird"))])] })
    expect(indexProgram([m]).link(new Map()).refusal("v:p.ts#f")).toEqual({ code: "TSL-E507", detail: "uses v:weird, which is not a declaration of the translated program", because: "v:weird" })
  })
})

describe("import cycles", () => {
  it("a declaration refused for a missing use makes no edge, so it closes no cycle", () => {
    const a = mod("a.ts", { functions: [fn("a.ts", "f", [ret(call("v:a.ts#gone", [call("v:b.ts#g")]))]), fn("a.ts", "k", [ret(lit(1))])] })
    const b = mod("b.ts", { functions: [fn("b.ts", "g", [ret(lit(1))]), fn("b.ts", "h", [ret(call("v:a.ts#k"))])] })
    const linked = indexProgram([a, b]).link(new Map())
    expect(linked.refusal("v:a.ts#f")).toMatchObject({ code: "TSL-E507", because: "v:a.ts#gone" })
    expect(linked.refusal("v:b.ts#h")).toBeUndefined()
  })
  it("only the mentions of another member of the cycle refuse a declaration", () => {
    const a = mod("a.ts", {
      functions: [
        fn("a.ts", "f", [ret(call("v:b.ts#g"))]),
        fn("a.ts", "local", [ret(call("v:a.ts#solo"))]),
        fn("a.ts", "outside", [ret(call("v:c.ts#x"))]),
        fn("a.ts", "solo", [ret(lit(1))]),
      ],
    })
    const b = mod("b.ts", { functions: [fn("b.ts", "g", [ret(call("v:a.ts#solo"))])] })
    const c = mod("c.ts", { functions: [fn("c.ts", "x", [ret(lit(1))])] })
    const linked = indexProgram([a, b, c]).link(new Map())
    expect(linked.refusal("v:a.ts#f")?.code).toBe("TSL-E511")
    expect(linked.refusal("v:a.ts#local")).toBeUndefined()
    expect(linked.refusal("v:a.ts#outside")).toBeUndefined()
    expect(linked.imports("a.ts")).toEqual(["c.ts"])
  })
  it("an external whose id spells a module path is no import edge", () => {
    const a = mod("a.ts", { functions: [fn("a.ts", "f", [ret(ext("x:b.ts#e"))])] })
    const b = mod("b.ts", { functions: [fn("b.ts", "g", [ret(call("v:a.ts#f"))])] })
    const linked = indexProgram([a, b]).link(new Map())
    expect(linked.refusal("v:a.ts#f")).toBeUndefined()
    expect(linked.refusal("v:b.ts#g")).toBeUndefined()
  })
  it("type-only cycles are reported sorted, whatever order they are found in", () => {
    const rec2 = (path: string, name: string, others: string[]) => record(path, name, others.map((o, i) => [`f${i}`, ref(o)]))
    const a = mod("a.ts", { types: [rec2("a.ts", "A", ["t:b.ts#B", "t:c.ts#C"])] })
    const b = mod("b.ts", { types: [rec2("b.ts", "B", ["t:a.ts#A"])] })
    const c = mod("c.ts", { types: [rec2("c.ts", "C", ["t:d.ts#D"])] })
    const d = mod("d.ts", { types: [rec2("d.ts", "D", ["t:c.ts#C"])] })
    expect(indexProgram([d, c, b, a]).link(new Map()).typeOnlyCycles).toEqual([["a.ts", "b.ts"], ["c.ts", "d.ts"]])
  })
})

describe("uses are closed before the import cycles are found", () => {
  // a.ts f mentions b.ts (an edge a → b) and a declaration of its own module that is refused only after a pass; b.ts k
  // mentions a.ts (b → a). Refused first, f makes no edge, so there is no cycle and k stands.
  const programWith = (gBody: unknown[]) => {
    const a = mod("a.ts", {
      functions: [fn("a.ts", "f", [ret(call("v:a.ts#g", [call("v:b.ts#h")]))]), fn("a.ts", "g", gBody as never), fn("a.ts", "h2", [ret(lit(1))]), fn("a.ts", "x", [ret(lit(1))])],
    })
    const b = mod("b.ts", { functions: [fn("b.ts", "h", [ret(lit(1))]), fn("b.ts", "k", [ret(call("v:a.ts#x"))])] })
    return [a, b]
  }
  it("through a missing use", () => {
    const linked = indexProgram(programWith([ret(call("v:a.ts#gone"))])).link(new Map())
    expect(linked.refusal("v:a.ts#f")).toMatchObject({ code: "TSL-E507", because: "v:a.ts#g" })
    expect(linked.refusal("v:b.ts#k")).toBeUndefined()
  })
  it("through a refused use", () => {
    const linked = indexProgram(programWith([ret(call("v:a.ts#h2"))])).link(new Map([["v:a.ts#h2", { code: "TSL-E500", detail: "x" }]]))
    expect(linked.refusal("v:a.ts#f")).toMatchObject({ code: "TSL-E507", because: "v:a.ts#g" })
    expect(linked.refusal("v:b.ts#k")).toBeUndefined()
  })
})
