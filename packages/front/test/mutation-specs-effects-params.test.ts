// T-P2-132 (front mutation area specs-effects): the parameter-mutation summary of effects.ts (T-P0-40):
// `paramMutationFacts` (aliases to a fixpoint, stores, callbacks, mutation sites, call edges) and
// `refineMutationEffects` (the transitive step through same-program callees). In process; the TSIR is built by hand
// (value-sources.test.ts style): only the fields the analysis reads are set.

import { describe, expect, it } from "vitest"

import type { DeclId, LocalId, Place, TsirExpr, TsirFunction, TsirProgram, TsirStmt, TsirType } from "@ts-lean/tsir"
import { paramMutationFacts, refineMutationEffects } from "../src/effects.ts"

const span = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const ARR: TsirType = { k: "array", elem: NUM, readonly: false }
const FN: TsirType = { k: "fn", params: [], result: NUM, throws: null }

const id = (name: string): LocalId => `l:${name}` as LocalId
const P = id("p")
const Q = id("q")
const v = (local: LocalId): TsirExpr => ({ k: "var", ref: local as never, type: ARR, span })
const lit = (value: number): TsirExpr => ({ k: "lit", value, type: NUM, span })
const arrayOf = (...items: TsirExpr[]): TsirExpr => ({ k: "array", items: items.map((value) => ({ k: "item", value })), type: ARR, span })
const objectOf = (): TsirExpr => ({ k: "object", decl: "t:r" as never, fields: [], type: ARR, span })
const binding = (local: LocalId, init: TsirExpr | null): TsirStmt => ({ k: "let", id: local, name: String(local).slice(2), type: ARR, mutable: true, init })
const at = (local: LocalId, ...path: string[]): Place => path.reduce<Place>((base, name) => ({ k: "field", base, name }), { k: "local", local })
const assign = (target: Place, value: TsirExpr): TsirStmt => ({ k: "assign", target, value })
const exprStmt = (expr: TsirExpr): TsirStmt => ({ k: "expr", expr })
const forOf = (local: LocalId, iterable: TsirExpr, body: TsirStmt[]): TsirStmt => ({ k: "forOf", binding: local, iterable, body, label: null })
const push = (receiver: TsirExpr, arg: TsirExpr): TsirExpr => ({ k: "extCall", ext: "x:es/Array#prototype.push" as never, receiver, args: [arg], type: NUM, span })
/** `(x) => { x.n = 1 }`: a callback that writes a slot of its one parameter. */
const writer = (x: LocalId): TsirExpr => ({ k: "lambda", params: [{ id: x, name: String(x).slice(2), type: ARR }], body: [assign(at(x, "n"), lit(1))], captures: [], type: FN, span })
const call = (callee: string, ...args: TsirExpr[]): TsirExpr => ({ k: "call", callee: callee as never, args, type: NUM, span })

const sorted = (ids: readonly LocalId[] | ReadonlySet<LocalId>): string[] => [...ids].map(String).sort()

describe("paramMutationFacts: aliases are resolved to a fixpoint", () => {
  it("an alias the body only learns from a later statement still reaches the parameter (a second pass)", () => {
    // let a = []; let b = []; loop { b.n = 1; b = a; a = p }: on the third iteration b is p. The analysis is
    // flow-insensitive: `b = a` binds b to whatever a may hold, and a may hold p only after `a = p` is seen.
    const A = id("a")
    const B = id("b")
    const facts = paramMutationFacts([binding(A, arrayOf()), binding(B, arrayOf()), assign(at(B, "n"), lit(1)), assign(at(B), v(A)), assign(at(A), v(P))], [P])
    expect(facts.direct).toEqual([P])
  })

  it("an element is a part of what its container is given only later, through another local (T-P6-536)", () => {
    const [E, W, Y] = [id("e"), id("w"), id("y")]
    const facts = paramMutationFacts([binding(W, objectOf()), forOf(E, v(W), [assign(at(E, "n"), lit(1))]), assign(at(W, "inner"), v(Y)), assign(at(Y), v(P))], [P, Q])
    expect(facts.direct).toEqual([P])
  })

  it("a whole-local assignment makes the local the parameter; a write to its own slot mutates it", () => {
    const B = id("b")
    const facts = paramMutationFacts([binding(B, arrayOf()), assign(at(B), v(P)), assign(at(B, "n"), lit(1))], [P])
    expect(facts.direct).toEqual([P])
  })

  it("a store into a slot makes the container HOLD the parameter: a write one level deeper reaches it, its own slot does not", () => {
    const W = id("w")
    const deep = paramMutationFacts([binding(W, objectOf()), assign(at(W, "inner"), v(P)), assign(at(W, "inner", "n"), lit(1))], [P])
    expect(deep.direct).toEqual([P])
    const own = paramMutationFacts([binding(W, objectOf()), assign(at(W, "inner"), v(P)), assign(at(W, "n"), lit(1))], [P])
    expect(own.direct).toEqual([])
  })

  it("a built-in that writes its operand makes it hold the other operands: `xs.push(p)`, then a write to an element", () => {
    const XS = id("xs")
    const E = id("e")
    const facts = paramMutationFacts([binding(XS, arrayOf()), exprStmt(push(v(XS), v(P))), forOf(E, v(XS), [assign(at(E, "n"), lit(1))])], [P])
    expect(facts.direct).toEqual([P])
    // Without the push the element is a part of a fresh array only.
    const none = paramMutationFacts([binding(XS, arrayOf()), forOf(E, v(XS), [assign(at(E, "n"), lit(1))])], [P])
    expect(none.direct).toEqual([])
  })
})

describe("paramMutationFacts: a callback passed directly to a call receives only what that call can reach", () => {
  const X = id("x")
  const hosts: ReadonlyArray<readonly [string, TsirExpr]> = [
    ["a same-program call", call("v:input.ts#apply", v(Q), writer(X))],
    ["an external call", { k: "extCall", ext: "x:pkg/lib#each" as never, args: [v(Q), writer(X)], type: NUM, span }],
    ["a built-in call", { k: "libCall", model: "lib:es/Array#prototype.forEach" as never, form: null, receiver: arrayOf(v(Q)), args: [writer(X)], type: NUM, span }],
  ]
  for (const [name, host] of hosts) {
    it(`${name}: the callback's write mutates q, never the unrelated p`, () => {
      const facts = paramMutationFacts([exprStmt(host)], [P, Q])
      expect(facts.direct).toEqual([Q])
    })
  }

  it("a lambda that is not a direct call operand may receive any parameter", () => {
    const F = id("f")
    const facts = paramMutationFacts([binding(F, writer(X)), exprStmt(call("l:f", v(Q)))], [P, Q])
    expect(sorted(facts.direct)).toEqual([P, Q].map(String).sort())
  })
})

describe("paramMutationFacts: sites and edges", () => {
  it("a write that reaches no parameter is not a mutation site; one that does is, with exactly the parameters it reaches", () => {
    const T = id("t")
    const write = assign(at(P, "n"), lit(1))
    const facts = paramMutationFacts([binding(T, arrayOf()), assign(at(T, "n"), lit(1)), write], [P, Q])
    expect(facts.sites.size).toBe(1)
    expect(sorted(facts.sites.get(write) ?? new Set())).toEqual([String(P)])
  })

  it("an edge per call of a program declaration, with the parameters each argument reaches; a local callee is no edge", () => {
    const site = call("v:input.ts#g", v(P), lit(1), v(Q))
    const facts = paramMutationFacts([exprStmt(site), exprStmt(call("l:h", v(P)))], [P, Q])
    expect(facts.edges).toHaveLength(1)
    expect(facts.edges[0]?.callee).toBe("v:input.ts#g")
    expect(facts.edges[0]?.site).toBe(site)
    expect(facts.edges[0]?.argParams.map(sorted)).toEqual([[String(P)], [], [String(Q)]])
    expect(facts.direct).toEqual([])
  })
})

describe("refineMutationEffects: mutation through callees, to a fixpoint", () => {
  const fn = (name: string, param: LocalId, body: TsirStmt[]): TsirFunction =>
    ({ id: `v:input.ts#${name}` as DeclId, name, params: [{ id: param, name: String(param).slice(2), type: ARR }], body, effects: { throws: false, mutatesParams: [] } }) as unknown as TsirFunction
  const program = (...functions: TsirFunction[]): TsirProgram => ({ modules: [{ functions }] }) as unknown as TsirProgram
  const mutates = (p: TsirProgram, name: string): readonly LocalId[] => p.modules[0]!.functions.find((f) => f.name === name)!.effects.mutatesParams

  it("a chain declared caller-first needs one pass per link: f → g → h, where only h writes", () => {
    const A = id("a")
    const B = id("b")
    const C = id("c")
    const p = program(
      fn("f", A, [exprStmt(call("v:input.ts#g", v(A)))]),
      fn("g", B, [exprStmt(call("v:input.ts#h", v(B)))]),
      fn("h", C, [assign(at(C, "n"), lit(1))]),
    )
    refineMutationEffects(p)
    expect(mutates(p, "h")).toEqual([C])
    expect(mutates(p, "g")).toEqual([B])
    expect(mutates(p, "f")).toEqual([A])
  })

  it("forwarding to a read-only callee leaves the caller read-only", () => {
    const A = id("a")
    const B = id("b")
    const p = program(fn("f", A, [exprStmt(call("v:input.ts#g", v(A)))]), fn("g", B, [exprStmt(call("l:noop", v(B)))]))
    refineMutationEffects(p)
    expect(mutates(p, "f")).toEqual([])
    expect(mutates(p, "g")).toEqual([])
  })
})
