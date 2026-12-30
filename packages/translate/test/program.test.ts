import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { TsirModule as TsirModuleSchema } from "@ts-lean/tsir"
import type { TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { readTsirGoldens } from "./support/golden-source.ts"
import { reader } from "./support/recorded-tsir.ts"
import { emissionLog, resetEmissionLog, translate } from "../src/translation.ts"
import { ID_FIELDS, indexProgram, mentionedIds, programReadsLocalTime } from "../src/program.ts"
import { buildSourceMap } from "../src/index.ts"
import { REPO } from "./support/lean-probe.ts"
import { DEFAULT_LEAN_ROOT } from "../src/lean-names.ts"

/** T-REF-01: the program reference graph (`program.ts`), at its own seam
 * (`indexProgram` / `link` on hand-built modules) and at `translate()`
 * (every declaration is emitted exactly once, and the oracle reads the same
 * emission). The TSIR is built by hand: what the front end names is not under
 * test. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const SPAN = { file: "p.ts", start: 0, end: 0, line: 1, column: 1 }

const e = (k: Record<string, unknown>, type: TsirType = NUM): TsirExpr => ({ type, span: SPAN, ...k }) as unknown as TsirExpr
const lit = (value: number): TsirExpr => e({ k: "lit", value })
const variable = (ref: string, type: TsirType = NUM): TsirExpr => e({ k: "var", ref }, type)
const call = (callee: string, args: readonly TsirExpr[] = []): TsirExpr => e({ k: "call", callee, args })
const ret = (value: TsirExpr): unknown => ({ k: "return", value })
const ref = (id: string): TsirType => ({ k: "ref", decl: id }) as TsirType
const arr = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false })
/** `rec(…)`: an `object` expression of the record `decl`. */
const object = (decl: string): TsirExpr => e({ k: "object", decl, fields: [] }, ref(decl))
/** An external call (a library operation named by id only). */
const ext = (id: string, args: readonly TsirExpr[] = []): TsirExpr => e({ k: "extCall", ext: id, args })
/** A higher-order library call: `apply(f)` passes a function VALUE on. */
const apply = (f: TsirExpr): TsirExpr => ext("x:es/Array#apply", [f])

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
function constant(path: string, name: string, value: TsirExpr, type: TsirType = NUM): Const {
  return { id: `v:${path}#${name}`, name, exported: true, type, value, span: SPAN } as unknown as Const
}
function record(path: string, name: string, fields: readonly [string, TsirType][] = []): TsirTypeDecl {
  return { k: "record", id: `t:${path}#${name}`, name, fields: fields.map(([n, type]) => ({ name: n, type, optional: false })), exact: true } as unknown as TsirTypeDecl
}
function mod(path: string, parts: { readonly functions?: readonly Fn[]; readonly constants?: readonly Const[]; readonly types?: readonly TsirTypeDecl[] } = {}): TsirModule {
  return { path, types: parts.types ?? [], functions: parts.functions ?? [], constants: parts.constants ?? [], externals: [], assumptions: [] } as unknown as TsirModule
}

/** `k(x)` the translator refuses: a library call with no facade row (TSL-E500). */
const refusedK = (path: string, name = "k"): Fn => fn(path, name, [ret(e({ k: "libCall", model: "lib:es/Math#nope", form: null, receiver: null, args: [variable("l:x")] }))], { params: [["x", NUM]] })
const ids = (refs: readonly { readonly target: string }[]): string[] => refs.map((r) => r.target)

describe("references: the one enumeration of what a declaration names", () => {
  const P = "p.ts"
  const Q = "q.ts"
  const FN_TYPE: TsirType = { k: "fn", params: [], result: NUM, throws: null }

  it("lists every edge kind with its target, in the order the declaration names them", () => {
    const big = fn(P, "big", [
      ret(e({ k: "num", op: "add", args: [call(`v:${Q}#callee`), variable(`v:${Q}#LIMIT`)] })),
      ret(object(`t:${P}#R`)),
      ret(ext("x:es/Math#floor")),
    ], { params: [["r", ref(`t:${Q}#T`)]] })
    const index = indexProgram([mod(P, { functions: [big], types: [record(P, "R")] }), mod(Q)])
    expect(index.references(big.id)).toEqual([
      { target: `t:${Q}#T`, edge: "type" },
      { target: `v:${Q}#callee`, edge: "call" },
      { target: `v:${Q}#LIMIT`, edge: "value" },
      { target: `t:${P}#R`, edge: "object" },
      { target: `t:${P}#R`, edge: "type" },
      { target: "x:es/Math#floor", edge: "external" },
    ])
  })

  it("a union's variants are variant edges, a record's fields type edges, an alias's target a type edge; a type never names itself", () => {
    const union = { k: "union", id: `t:${P}#U`, name: "U", tagField: "_tag", variants: [{ tag: "A", record: `t:${P}#A` }, { tag: "B", record: `t:${Q}#B` }] } as unknown as TsirTypeDecl
    const alias = { k: "alias", id: `t:${P}#Al`, name: "Al", target: arr(ref(`t:${Q}#B`)) } as unknown as TsirTypeDecl
    const selfish = record(P, "A", [["next", ref(`t:${P}#A`)], ["b", ref(`t:${Q}#B`)]])
    const index = indexProgram([mod(P, { types: [union, alias, selfish] }), mod(Q, { types: [record(Q, "B")] })])
    expect(index.references(`t:${P}#U`)).toEqual([{ target: `t:${P}#A`, edge: "variant" }, { target: `t:${Q}#B`, edge: "variant" }])
    expect(index.references(`t:${P}#Al`)).toEqual([{ target: `t:${Q}#B`, edge: "type" }])
    expect(index.references(`t:${P}#A`)).toEqual([{ target: `t:${Q}#B`, edge: "type" }])
  })

  it("a constant's type and value, and a function's result and thrown type, are named too", () => {
    const k = constant(P, "K", object(`t:${P}#R`), ref(`t:${P}#R`))
    const f = fn(P, "f", [ret(lit(1))], { result: ref(`t:${Q}#Out`), throws: ref(`t:${Q}#Err`) })
    const index = indexProgram([mod(P, { constants: [k], functions: [f] })])
    expect(index.references(k.id)).toEqual([{ target: `t:${P}#R`, edge: "type" }, { target: `t:${P}#R`, edge: "object" }])
    expect(ids(index.references(f.id))).toEqual([`t:${Q}#Out`, `t:${Q}#Err`])
  })

  it("a local callee (`l:…`) is a function value bound in the body: an edge to nothing, whatever the module declares under that name", () => {
    const user = fn(P, "user", [ret(call("l:k", [lit(1)]))], { params: [["k", { k: "fn", params: [NUM], result: NUM, throws: null }]] })
    const index = indexProgram([mod(P, { functions: [refusedK(P), user] })])
    expect(index.references(user.id)).toEqual([])
    expect(mentionedIds(user.body)).toEqual(new Set(["l:k"]))
  })

  it("a bare callee (hand-written TSIR) is normalised to a declaration of the module, here and nowhere else", () => {
    const user = fn(P, "user", [ret(call("k", [lit(1)]))])
    const index = indexProgram([mod(P, { functions: [refusedK(P), user] })])
    expect(index.references(user.id)).toEqual([{ target: `v:${P}#k`, edge: "call" }])
    expect(index.link(new Map()).refusal(user.id)).toBeUndefined()
  })

  it("a string literal spelled like an id is a value, not a reference", () => {
    const f = fn(P, "f", [ret(e({ k: "lit", value: `v:${Q}#evil` }, STR))], { result: STR })
    const index = indexProgram([mod(P, { functions: [f] })])
    expect(index.references(f.id)).toEqual([])
    expect(mentionedIds(f.body).size).toBe(0)
  })

  it("is total: a declaration the program does not hold has no references, and an unknown id has no declaration", () => {
    const index = indexProgram([mod(P, { functions: [fn(P, "f", [])] })])
    expect(index.references("v:nowhere.ts#x")).toEqual([])
    expect(index.declaration("v:nowhere.ts#x")).toBeUndefined()
    expect(index.declaration(`v:${P}#f`)).toMatchObject({ kind: "function", module: P })
  })

  it("mentionedIds (every id, locals included) and references (module-level declarations) are different questions", () => {
    const f = fn(P, "f", [
      { k: "let", id: "l:tmp", name: "tmp", type: NUM, mutable: false, init: call(`v:${Q}#g`, [variable("l:a")]) },
      ret(variable("l:tmp")),
    ], { params: [["a", NUM]] })
    expect(mentionedIds(f)).toEqual(new Set([`v:${P}#f`, "l:a", "l:tmp", `v:${Q}#g`]))
    expect(ids(indexProgram([mod(P, { functions: [f] })]).references(f.id))).toEqual([`v:${Q}#g`])
  })

  it("walks a declaration once for all questions about the whole of it, and for a second index of the program too (T-P6-711)", () => {
    let walks = 0
    // A field that only a walk of every node reads.
    const counted = Object.defineProperty({ ...ext("x:es/Math#f") }, "seen", { enumerable: true, get: () => void walks++ })
    const f = fn(P, "f", [ret(counted)])
    const modules = [mod(P, { functions: [f] })]
    for (const index of [indexProgram(modules), indexProgram(modules)]) {
      expect(index.references(f.id)).toEqual([{ target: "x:es/Math#f", edge: "external" }])
      expect(index.externalUses(P)).toHaveLength(1)
      expect([index.meetsFunctionField(f.id), index.reachesExternal(f.id), index.clockReaders.size]).toEqual([false, true, 0])
    }
    expect(programReadsLocalTime(modules)).toBe(false)
    expect(walks).toBe(1)
  })

  it("the specs of a function count for its external uses and for local time, after its body, and not for its references (T-P6-711)", () => {
    const parse = e({ k: "libCall", model: "lib:es/Date#parse", form: "Date.parse", receiver: null, args: [variable("l:s", STR)] })
    const plain = fn(P, "f", [ret(ext("x:es/Math#f"))])
    const f = { ...plain, specs: { requires: [ext("x:es/Math#g"), parse], ensures: [] } } as unknown as Fn
    const index = indexProgram([mod(P, { functions: [f] })])
    expect(index.externalUses(P).map((use) => use.ext)).toEqual(["x:es/Math#f", "x:es/Math#g"])
    expect(ids(index.references(f.id))).toEqual(["x:es/Math#f"])
    expect([plain, f].map((one) => programReadsLocalTime([mod(P, { functions: [one] })]))).toEqual([false, true])
  })

  it("a declaration that stands in two modules refers to the functions of each (T-P6-711)", () => {
    const f = fn(P, "f", [ret(call("g"))])
    for (const path of [P, Q, P]) expect(indexProgram([mod(path, { functions: [f] })]).references(f.id)).toEqual([{ target: `v:${path}#g`, edge: "call" }])
  })

  it("reads function values of any depth (a lambda body, a field, an argument) as value edges", () => {
    const seven = fn(P, "seven", [ret(lit(7))])
    const holder = fn(P, "holder", [
      ret(e({ k: "lambda", params: [], body: [ret(variable(`v:${P}#seven`, FN_TYPE))], captures: [] }, FN_TYPE)),
    ])
    const index = indexProgram([mod(P, { functions: [seven, holder] })])
    expect(index.references(holder.id)).toEqual([{ target: seven.id, edge: "value" }])
  })
})

describe("emitOrder: callee-first components over call and value edges", () => {
  const P = "p.ts"
  const order = (functions: readonly Fn[]) => indexProgram([mod(P, { functions })]).emitOrder(P).map((g) => ({ members: g.members.map((m) => m.slice(m.indexOf("#") + 1)), recursive: g.recursive }))

  it("puts a callee before its caller whatever the source order", () => {
    expect(order([fn(P, "caller", [ret(call(`v:${P}#callee`))]), fn(P, "callee", [ret(lit(1))])])).toEqual([
      { members: ["callee"], recursive: false },
      { members: ["caller"], recursive: false },
    ])
  })

  it("keeps source order between independent functions", () => {
    expect(order([fn(P, "a", [ret(lit(1))]), fn(P, "b", [ret(call(`v:${P}#a`))]), fn(P, "c", [ret(lit(3))])]).map((g) => g.members[0])).toEqual(["a", "b", "c"])
  })

  it("groups a mutually recursive pair (members sorted by id) and flags it recursive", () => {
    const groups = order([fn(P, "even", [ret(call(`v:${P}#odd`))]), fn(P, "odd", [ret(call(`v:${P}#even`))])])
    expect(groups).toEqual([{ members: ["even", "odd"], recursive: true }])
  })

  it("a self edge is recursion; a call to an unrelated function is not", () => {
    expect(order([fn(P, "loop", [ret(call(`v:${P}#loop`))]), fn(P, "plain", [ret(call(`v:${P}#loop`))])])).toEqual([
      { members: ["loop"], recursive: true },
      { members: ["plain"], recursive: false },
    ])
  })

  it("a function read as a value is an edge: it is defined first (T-P2-38)", () => {
    const groups = order([fn(P, "user", [ret(apply(variable(`v:${P}#five`)))]), fn(P, "five", [ret(lit(5))])])
    expect(groups.map((g) => g.members[0])).toEqual(["five", "user"])
  })

  it("only the module's own functions are nodes: a callee of another module, or a namesake local, is no edge", () => {
    const twice = fn(P, "twice", [ret(lit(2))])
    const viaOther = fn(P, "viaOther", [ret(call("v:q.ts#twice"))])
    const viaLocal = fn(P, "viaLocal", [ret(call("l:twice"))], { params: [["twice", { k: "fn", params: [], result: NUM, throws: null }]] })
    expect(order([viaOther, viaLocal, twice])).toEqual([
      { members: ["viaOther"], recursive: false },
      { members: ["viaLocal"], recursive: false },
      { members: ["twice"], recursive: false },
    ])
  })
})

describe("throws and reachesExternal: closed over call and value edges across modules", () => {
  const A = "a.ts"
  const B = "b.ts"
  const thrower = fn(A, "boom", [{ k: "throw", value: e({ k: "lit", value: "boom" }, STR) }, ret(lit(0))], { throws: STR })

  it("a caller of another module's thrower throws too", () => {
    const user = fn(B, "user", [ret(call(`v:${A}#boom`))])
    const index = indexProgram([mod(A, { functions: [thrower] }), mod(B, { functions: [user] })])
    expect(index.throws(thrower.id)).toBe(true)
    expect(index.throws(user.id)).toBe(true)
  })

  it("a function that only passes a thrower on as a VALUE throws too (its error type flows into the reader)", () => {
    const user = fn(B, "user", [ret(apply(variable(`v:${A}#boom`)))])
    const index = indexProgram([mod(B, { functions: [user] }), mod(A, { functions: [thrower] })])
    expect(index.throws(user.id)).toBe(true)
  })

  it("a local callee beside a throwing module function of the same name stays generic", () => {
    const user = fn(B, "user", [ret(call("l:boom"))], { params: [["boom", { k: "fn", params: [], result: NUM, throws: null }]] })
    const index = indexProgram([mod(A, { functions: [thrower] }), mod(B, { functions: [user] })])
    expect(index.throws(user.id)).toBe(false)
  })

  it("C02.4: a function that only passes `g` to a higher-order callee reaches an external when `g` calls one", () => {
    const g = fn(A, "g", [ret(ext("x:es/Math#floor", [lit(1)]))])
    const run = fn(B, "run", [ret(call(`v:${B}#each`, [variable(`v:${A}#g`)]))])
    const each = fn(B, "each", [ret(lit(0))], { params: [["f", { k: "fn", params: [], result: NUM, throws: null }]] })
    const index = indexProgram([mod(A, { functions: [g] }), mod(B, { functions: [run, each] })])
    expect(index.reachesExternal(g.id)).toBe(true)
    expect(index.reachesExternal(run.id)).toBe(true)
    expect(index.reachesExternal(each.id)).toBe(false)
  })

  it("reaches an external through a call across modules; a function without one does not", () => {
    const g = fn(A, "g", [ret(ext("x:es/Math#floor"))])
    const viaCall = fn(B, "viaCall", [ret(call(`v:${A}#g`))])
    const pure = fn(B, "pure", [ret(lit(1))])
    const index = indexProgram([mod(A, { functions: [g] }), mod(B, { functions: [viaCall, pure] })])
    expect([index.reachesExternal(viaCall.id), index.reachesExternal(pure.id)]).toEqual([true, false])
  })

  it("is independent of the order the modules came in", () => {
    const user = fn(B, "user", [ret(call(`v:${A}#boom`))])
    const forward = indexProgram([mod(A, { functions: [thrower] }), mod(B, { functions: [user] })])
    const backward = indexProgram([mod(B, { functions: [user] }), mod(A, { functions: [thrower] })])
    expect(backward.modules.map((m) => m.path)).toEqual(forward.modules.map((m) => m.path))
    expect([...backward.facts.throwers].sort()).toEqual([...forward.facts.throwers].sort())
  })
})

describe("externalUses: every extCall of a module's functions and constants", () => {
  it("lists the call's id, argument types, result and receiver", () => {
    const P = "p.ts"
    const f = fn(P, "f", [ret(e({ k: "extCall", ext: "x:es/Array#find", receiver: variable("l:xs", arr(STR)), args: [lit(1)] }, STR))], { params: [["xs", arr(STR)]], result: STR })
    const k = constant(P, "K", ext("x:es/Math#floor", [lit(2)]))
    const uses = indexProgram([mod(P, { functions: [f], constants: [k] })]).externalUses(P)
    expect(uses).toEqual([
      { ext: "x:es/Array#find", args: [NUM], type: STR, receiver: arr(STR) },
      { ext: "x:es/Math#floor", args: [NUM], type: NUM },
    ])
  })
})

describe("link: refusals closed over the whole program, by id", () => {
  const A = "a.ts"
  const B = "b.ts"
  const refusal = (code: "TSL-E500" | "TSL-E502" = "TSL-E500") => ({ code, detail: "no row" }) as const

  it("TSL-E507 across two modules: a user of another module's refused function or constant is refused, its detail naming the culprit", () => {
    const k = refusedK(A)
    const bad = constant(A, "BAD", lit(1))
    const user = fn(B, "user", [ret(call(`v:${A}#k`, [lit(1)]))])
    const reads = constant(B, "USES_BAD", variable(`v:${A}#BAD`))
    const linked = indexProgram([mod(A, { functions: [k], constants: [bad] }), mod(B, { functions: [user], constants: [reads] })])
      .link(new Map([[k.id, refusal()], [bad.id, refusal("TSL-E502")]]))
    expect(linked.refusal(user.id)).toEqual({ code: "TSL-E507", detail: "uses k of a.ts, which the translator refused (TSL-E500)", because: k.id })
    expect(linked.refusal(reads.id)).toEqual({ code: "TSL-E507", detail: "uses BAD of a.ts, which the translator refused (TSL-E502)", because: bad.id })
  })

  it("closes transitively, and is independent of the order the modules came in (the culprit named never changes)", () => {
    const k = refusedK(A)
    const mid = fn(A, "mid", [ret(call(`v:${A}#k`, [lit(1)]))])
    const top = fn(B, "top", [ret(call(`v:${A}#mid`)), ret(call(`v:${A}#k`, [lit(1)]))])
    const local = new Map([[k.id, refusal()]])
    const forward = indexProgram([mod(A, { functions: [k, mid] }), mod(B, { functions: [top] })]).link(local)
    const backward = indexProgram([mod(B, { functions: [top] }), mod(A, { functions: [mid, k] })]).link(local)
    for (const id of [k.id, mid.id, top.id]) expect(backward.refusal(id), id).toEqual(forward.refusal(id))
    expect(forward.refusal(mid.id)?.code).toBe("TSL-E507")
    // Both `mid` and `k` are refused when `top` is visited: ids are visited in sorted order, the used ids sorted.
    expect(forward.refusal(top.id)?.detail).toBe("uses k of a.ts, which the translator refused (TSL-E500)")
  })

  it("a local callee beside a refused module declaration of the same name refuses nobody", () => {
    const user = fn(B, "user", [ret(call("l:k", [lit(1)]))], { params: [["k", { k: "fn", params: [NUM], result: NUM, throws: null }]] })
    const k = refusedK(A)
    const linked = indexProgram([mod(A, { functions: [k] }), mod(B, { functions: [user] })]).link(new Map([[k.id, refusal()]]))
    expect(linked.refusal(user.id)).toBeUndefined()
  })

  it("a reference to a declaration the program does not hold is TSL-E507 ", () => {
    const user = fn(B, "user", [ret(call("v:gone.ts#g")), ret(object("t:gone.ts#T"))])
    const index = indexProgram([mod(B, { functions: [user] })])
    expect(index.link(new Map()).refusal(user.id)).toEqual({ code: "TSL-E507", detail: "uses g of gone.ts, which is not a declaration of the translated program", because: "v:gone.ts#g" })
    const onlyType = fn(B, "onlyType", [], { params: [["t", ref("t:gone.ts#T")]] })
    expect(indexProgram([mod(B, { functions: [onlyType] })]).link(new Map()).refusal(onlyType.id)).toEqual({
      code: "TSL-E507", detail: "uses the type T of gone.ts, which is not a declaration of the translated program", because: "t:gone.ts#T",
    })
  })

  it("TSL-E511 for a declaration cycle: every declaration that mentions the other module is refused, and its users outside the cycle after it (TSL-E507)", () => {
    const f = fn(A, "f", [ret(call(`v:${B}#g`))])
    const g = fn(B, "g", [ret(call(`v:${A}#f`))])
    const readK = fn(B, "readK", [ret(variable(`v:${A}#K`))])
    const k = constant(A, "K", lit(1))
    const user = fn(A, "user", [ret(call(`v:${B}#readK`))])
    const late = fn("c.ts", "late", [ret(call(`v:${A}#f`))])
    const linked = indexProgram([mod(A, { functions: [f, user], constants: [k] }), mod(B, { functions: [g, readK] }), mod("c.ts", { functions: [late] })]).link(new Map())
    expect(linked.refusal(f.id)).toEqual({ code: "TSL-E511", detail: "mentions g of b.ts: modules a.ts, b.ts import one another, and a Lean import cannot be cyclic", because: g.id })
    for (const id of [g.id, readK.id, user.id]) expect(linked.refusal(id)?.code, id).toBe("TSL-E511")
    expect(linked.refusal(late.id)).toMatchObject({ code: "TSL-E507", because: f.id })
    expect(linked.refusal(k.id)).toBeUndefined()
    expect(linked.typeOnlyCycles).toEqual([])
    // The refused declarations mention nothing: the imports are acyclic again.
    expect([linked.imports(A), linked.imports(B), linked.imports("c.ts")]).toEqual([[], [], []])
  })

  it("an import cycle made by type declarations alone cannot be broken by a refusal: it is reported", () => {
    const p = record(A, "P", [["q", { k: "option", some: ref(`t:${B}#Q`), none: "undef" } as TsirType]])
    const q = record(B, "Q", [["p", { k: "option", some: ref(`t:${A}#P`), none: "undef" } as TsirType]])
    const linked = indexProgram([mod(A, { types: [p] }), mod(B, { types: [q] })]).link(new Map())
    expect(linked.typeOnlyCycles).toEqual([[A, B]])
  })

  it("C02.2: a module that only READS another's constant imports it; every edge kind imports its owner; a refused declaration imports nothing", () => {
    const reads = fn(B, "reads", [ret(variable(`v:${A}#LIMIT`))])
    const objects = fn(B, "objects", [ret(object(`t:${A}#R`))])
    const typed = fn(B, "typed", [], { params: [["r", ref("t:c.ts#T")]] })
    const variant = { k: "union", id: `t:${B}#U`, name: "U", tagField: "_tag", variants: [{ tag: "X", record: "t:d.ts#X" }] } as unknown as TsirTypeDecl
    const calls = fn(B, "calls", [ret(call("v:e.ts#h"))])
    const world = [
      mod(A, { constants: [constant(A, "LIMIT", lit(3))], types: [record(A, "R")] }),
      mod("c.ts", { types: [record("c.ts", "T")] }), mod("d.ts", { types: [record("d.ts", "X")] }), mod("e.ts", { functions: [fn("e.ts", "h", [ret(lit(1))])] }),
    ]
    const index = indexProgram([...world, mod(B, { functions: [reads, objects, typed, calls], types: [variant] })])
    expect(index.link(new Map()).imports(B)).toEqual([A, "c.ts", "d.ts", "e.ts"])
    // Refusing `reads`, `objects` and `calls` (and nothing else) drops the owners only they named.
    const refused = new Map([[reads.id, refusal()], [objects.id, refusal()], [calls.id, refusal()]])
    expect(index.link(refused).imports(B)).toEqual(["c.ts", "d.ts"])
    expect(index.link(new Map()).imports("nowhere.ts")).toEqual([])
  })
})

describe("the id table covers the TSIR schema", () => {
  const ID_TITLES = new Set(["TSIR type id", "TSIR value declaration id", "TSIR local id", "TSIR external id"])

  /** The property names the schema declares with an id codec, found by walking the schema AST. */
  function idKeysOfSchema(): Set<string> {
    const found = new Set<string>()
    const visited = new Map<unknown, Set<string | undefined>>()
    const walk = (ast: any, key: string | undefined): void => {
      if (ast === undefined) return
      const keys = visited.get(ast) ?? new Set<string | undefined>()
      if (keys.has(key)) return
      keys.add(key)
      visited.set(ast, keys)
      const title = ast.annotations?.title
      if (key !== undefined && typeof title === "string" && ID_TITLES.has(title)) found.add(key)
      for (const p of ast.propertySignatures ?? []) walk(p.type, String(p.name))
      for (const t of ast.types ?? []) walk(t, key)
      for (const r of ast.rest ?? []) walk(r, key)
      for (const el of ast.elements ?? []) walk(el, key)
      if (ast._tag === "Suspend") walk(ast.thunk(), key)
    }
    walk((TsirModuleSchema as any).ast, undefined)
    return found
  }

  it("every property the schema types as a TSIR id is in the table, and every key of the table holds an id in the schema", () => {
    const schemaKeys = idKeysOfSchema()
    expect([...schemaKeys].filter((k) => ID_FIELDS[k] === undefined), "ids held under a key program.ts does not enumerate").toEqual([])
    expect(Object.keys(ID_FIELDS).filter((k) => !schemaKeys.has(k)), "keys of the table that hold no id in the schema").toEqual([])
  })

  it("on the whole golden corpus, every string that looks like an id sits under a listed key of a listed node kind", () => {
    const { modules } = readTsirGoldens(join(REPO, "fixtures/golden/tsir"))
    const looksLikeId = /^(?:[vt]:[^#]*#.+|l:.+|x:.+)$/
    const offenders = new Set<string>()
    let seen = 0
    const visit = (node: unknown): void => {
      if (node === null || typeof node !== "object") return
      if (Array.isArray(node)) return void node.forEach(visit)
      const object = node as Record<string, unknown>
      for (const [key, value] of Object.entries(object)) {
        const strings = typeof value === "string" ? [value] : Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []
        const spec = ID_FIELDS[key]
        for (const s of strings) {
          // A literal's value and a name are strings: only an id-shaped string under a key that is not listed counts.
          if (!looksLikeId.test(s) || key === "value" || key === "name" || key === "members" || key === "tag" || key === "note") continue
          seen++
          if (spec === undefined || (spec.kinds !== undefined && !spec.kinds.includes(String(object.k)))) offenders.add(`${String(object.k)}.${key}`)
        }
        visit(value)
      }
    }
    for (const m of modules) visit(m)
    expect(seen).toBeGreaterThan(1000)
    expect([...offenders]).toEqual([])
  })
})

describe("translate() emits every declaration exactly once", () => {
  const { modules } = readTsirGoldens(join(REPO, "fixtures/golden/tsir"))
  const apps = modules.filter((m) => m.path.startsWith("apps/"))

  it("one emission per declaration on the full golden corpus, and the oracle reads the same emission", () => {
    const translation = translate(apps, { root: DEFAULT_LEAN_ROOT })
    const declarations = apps.flatMap((m) => [...m.constants, ...m.functions].map((d) => d.id as string)).sort()
    expect(declarations.length).toBeGreaterThan(100)
    expect([...emissionLog].sort()).toEqual(declarations)
    // The oracle and everything else are rendered from that emission: nothing is attempted again.
    const files = Object.keys(translation.files).filter((f) => f.endsWith("Oracle.lean"))
    expect(files.length).toBeGreaterThan(10)
    expect(translation.oracle.length).toBeGreaterThan(100)
    expect([...emissionLog].sort()).toEqual(declarations)
  })

  /** What the index says of each declaration. */
  const answers = (program: readonly TsirModule[]) => {
    const index = indexProgram(program)
    return {
      declarations: program.flatMap((m) => [...m.functions, ...m.constants].map(({ id }) => ({
        id, references: index.references(id), external: index.reachesExternal(id), clock: index.clockReaders.has(id), field: index.meetsFunctionField(id),
      }))),
      uses: program.map((m) => index.externalUses(m.path)),
      localTime: programReadsLocalTime(program),
    }
  }
  /** The same declarations as new objects, for which nothing is kept. The nodes in them are the same ones, so a comparison ends at them and writes out no type that is shared. */
  const unkept = (program: readonly TsirModule[]): TsirModule[] => program.map((m) => ({ ...m, functions: m.functions.map((f) => ({ ...f })), constants: m.constants.map((c) => ({ ...c })) }))
  const clock = e({ k: "libCall", model: "lib:es/Date#now", form: "Date.now", receiver: null, args: [] })
  const local = e({ k: "libCall", model: "lib:es/Date#parse", form: "Date.parse", receiver: null, args: [variable("l:s", STR)] })

  it("no pass of the translator changes a declaration whose lists the index keeps (T-P6-726)", async () => {
    // Each program is recorded for the test of its own.
    const { recorded } = reader("packages/translate/test/program.test.ts")
    const programs: (readonly TsirModule[])[] = [apps]
    for (const name of ["clock-reads", "external-result-type", "effect-gen-emission", "record-fn-field-error-type", "date-objects"]) {
      programs.push((await recorded(`packages/translate/test/fixtures/${name}/tsconfig.json`, { walked: true })).program.modules)
    }
    const all = programs.map((program) => {
      const before = answers(program)
      const { oracle } = translate(program, { root: DEFAULT_LEAN_ROOT })
      const kept = answers(program)
      expect(kept).toEqual(answers(unkept(program)))
      expect(kept).toEqual(before)
      return { ...kept, oracle }
    })
    const count = (of: (one: (typeof all)[number]) => readonly unknown[]): number => all.flatMap(of).length
    const met = {
      references: count((one) => one.declarations.filter((d) => d.references.length > 0)), external: count((one) => one.uses.flat()), clock: count((one) => one.declarations.filter((d) => d.clock)),
      field: count((one) => one.declarations.filter((d) => d.field)), localTime: count((one) => (one.localTime ? [1] : [])), oracle: count((one) => one.oracle),
    }
    expect(Object.entries(met).filter(([, of]) => of === 0), "what these programs do not hold any more").toEqual([])
  })

  it("a declaration that is changed in place after the first index is seen by that comparison (T-P6-726)", () => {
    const f = fn("a.ts", "f", [ret(call("v:a.ts#g"))])
    const program = [mod("a.ts", { functions: [f, fn("a.ts", "g", [ret(lit(1))])] })]
    expect(answers(program)).toEqual(answers(unkept(program)))
    for (const body of [[ret(variable("v:a.ts#g"))], [ret(ext("x:es/Math#f"))], [ret(clock)], [ret(local)]]) {
      Object.assign(f, { body })
      expect(answers(program)).not.toEqual(answers(unkept(program)))
    }
  })

  it("one emission per declaration is also true of a program with refusals", () => {
    const k = refusedK("a.ts")
    const user = fn("b.ts", "user", [ret(call("v:a.ts#k", [lit(1)]))])
    resetEmissionLog()
    translate([mod("a.ts", { functions: [k] }), mod("b.ts", { functions: [user] })], { root: DEFAULT_LEAN_ROOT })
    expect([...emissionLog].sort()).toEqual([k.id, user.id])
  })
})

describe("T-P2-34: a refusal closes across modules and is counted", () => {
  it("a refused callee in a.ts, its user in b.ts: a TSL-E507 line in b.ts's Lean text, a `refused` source-map row reported by the translator, and a refused oracle entry", () => {
    const k = refusedK("a.ts")
    const user = fn("b.ts", "user", [ret(call("v:a.ts#k", [lit(1)]))])
    const modules = [mod("a.ts", { functions: [k] }), mod("b.ts", { functions: [user] })]
    const translation = translate(modules, { root: DEFAULT_LEAN_ROOT })
    const b = modules.find((m) => m.path === "b.ts")!
    const text = translation.files[translation.modules.get("b.ts")!.file]!
    expect(text).toContain("-- TSL-E507: function user: uses k of a.ts, which the translator refused (TSL-E500)")
    const map = buildSourceMap(translation, b.path, { refused: [] })
    expect(map.refused).toEqual([
      expect.objectContaining({ tsirId: user.id, reporter: "translator", codes: ["TSL-E507"], message: expect.stringContaining("uses k of a.ts") }),
    ])
    const entry = translation.oracle.find((t) => t.key === user.id)!
    expect(entry.refused).toContain("TSL-E507")
  })
})
