import { describe, expect, it } from "vitest"
import type { Place, TsirExpr, TsirFunction, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import {
  backwardCallee,
  backwardModeOf,
  callsOf,
  placeRootId,
  postTerm,
  refuseLateWriteLambdas,
  thrownErrName,
  withPost,
  writeBacksOf,
  type BackwardState,
} from "../src/backward-mode.ts"
import { DEFAULT_LEAN_ROOT, leanNames } from "../src/lean-names.ts"
import { indexProgram, type ProgramIndex } from "../src/program.ts"
import { TranslatorRefusal } from "../src/refusal.ts"
import type { DeclarationScope } from "../src/scope.ts"
import { probeScope } from "./support/probe-scope.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"

/** In-process coverage of backward mode (`src/backward-mode.ts`) for the Stryker run (T-P2-74). Each case states a rule
 * of T-OUT-03 / ADR-EL-012 / spec 007:
 * - the mode: forward when no parameter is written; refused (TSL-E501 detail) when the effect summary writes a
 *   non-parameter, or a written parameter escapes (§3) or is not proven uniquely owned (§4 R-UniqueParam); else
 *   backward over the written parameters in parameter order;
 * - a call writes back, per mutated position of a backward module callee, the place its argument is (a local or a
 *   field chain of one), `null` for a non-place; an optional chain, an array element or two overlapping places are
 *   refused (TSL-E500);
 * - a lambda that can throw is refused (TSL-E500) when a mutated parameter can be written after it is built. */

const T: TsirType = { k: "num" }
const SPAN = { file: "m.ts", start: { line: 1, column: 0 }, end: { line: 1, column: 1 } } as never
const v = (ref: string): TsirExpr => ({ k: "var", ref, type: T, span: SPAN }) as unknown as TsirExpr
const lit = (value: number): TsirExpr => ({ k: "lit", value, type: T, span: SPAN }) as TsirExpr
const field = (obj: TsirExpr, name: string, optionalChain = false): TsirExpr => ({ k: "field", obj, name, optionalChain, type: T, span: SPAN }) as TsirExpr
const index = (arr: TsirExpr, i: TsirExpr): TsirExpr => ({ k: "index", arr, index: i, type: T, span: SPAN }) as TsirExpr
const call = (callee: string, ...args: TsirExpr[]): Extract<TsirExpr, { readonly k: "call" }> =>
  ({ k: "call", callee, args, type: T, span: SPAN }) as unknown as Extract<TsirExpr, { readonly k: "call" }>
const lambda = (body: readonly TsirStmt[] | TsirExpr): TsirExpr => ({ k: "lambda", params: [], body, captures: [], type: T, span: SPAN }) as unknown as TsirExpr
const at = (id: string): Place => ({ k: "local", local: id }) as unknown as Place
const assign = (target: Place, value: TsirExpr = lit(1)): TsirStmt => ({ k: "assign", target, value })
const expr = (e: TsirExpr): TsirStmt => ({ k: "expr", expr: e }) as TsirStmt
const throw_ = (): TsirStmt => ({ k: "throw", value: lit(0) }) as TsirStmt

interface FnSpec {
  readonly id?: string
  readonly params: readonly string[]
  readonly writes?: readonly string[]
  readonly owned?: readonly string[] | null
  readonly escaping?: readonly string[]
  readonly body?: readonly TsirStmt[]
}
const fn = (spec: FnSpec): TsirFunction =>
  ({
    id: spec.id ?? "v:m.ts#f",
    name: "f",
    params: spec.params.map((name) => ({ id: `l:${name}`, name, type: T })),
    effects: { throws: false, mutatesParams: (spec.writes ?? []).map((n) => `l:${n}`), mutatesCaptures: false, async: false, libEffects: [] },
    ownership: spec.owned === null ? null : { ownedLocals: (spec.owned ?? []).map((n) => `l:${n}`), borrowedLocals: [], escapingLocals: (spec.escaping ?? []).map((n) => `l:${n}`) },
    body: spec.body ?? [],
  }) as unknown as TsirFunction

/** A program index double: the declarations by id, and the ids that throw. */
const programOf = (decls: Record<string, TsirFunction | "constant">, throwing: readonly string[] = []): ProgramIndex =>
  ({
    declaration: (id: string) => {
      const d = decls[id]
      if (d === undefined) return undefined
      return d === "constant" ? { kind: "constant", id, module: "m.ts", node: {} } : { kind: "function", id, module: "m.ts", node: d }
    },
    throws: (id: string) => throwing.includes(id),
  }) as unknown as ProgramIndex

const refusal = (run: () => unknown): TranslatorRefusal => {
  try {
    run()
  } catch (error) {
    if (error instanceof TranslatorRefusal) return error
    throw error
  }
  throw new Error("expected a TranslatorRefusal")
}

describe("backwardModeOf: the one place that decides a function's mode", () => {
  it("a function that writes no parameter is forward", () => {
    expect(backwardModeOf(fn({ params: ["a"] }))).toEqual({ k: "forward" })
  })

  it("written, owned, non-escaping parameters make it backward, in parameter order (not effect order)", () => {
    expect(backwardModeOf(fn({ params: ["a", "b", "c"], writes: ["c", "a"], owned: ["a", "c"] }))).toEqual({ k: "backward", mutated: ["l:a", "l:c"] })
  })

  it("an effect summary that writes a non-parameter is refused, naming every such id", () => {
    expect(backwardModeOf(fn({ params: ["a"], writes: ["a", "x", "y"], owned: ["a"] }))).toEqual({
      k: "refused",
      detail: "its effect summary writes `l:x`, `l:y`, which is not a parameter",
    })
  })

  it("a written parameter that escapes is refused, even when it is owned", () => {
    expect(backwardModeOf(fn({ params: ["a"], writes: ["a"], owned: ["a"], escaping: ["a"] }))).toEqual({
      k: "refused",
      detail: "writes its parameter `a` (l:a), which escapes (spec 007 §3): its update cannot be returned to one caller",
    })
  })

  it("a written parameter that is not proven uniquely owned is refused; missing ownership facts own nothing", () => {
    const detail = "writes its parameter `b` (l:b), which is not proven uniquely owned at every call site (spec 007 §4 R-UniqueParam)"
    expect(backwardModeOf(fn({ params: ["a", "b"], writes: ["a", "b"], owned: ["a"] }))).toEqual({ k: "refused", detail })
    expect(backwardModeOf(fn({ params: ["b"], writes: ["b"], owned: null }))).toEqual({ k: "refused", detail })
  })

  it("an escaping parameter is reported before an unowned one, whatever the parameter order", () => {
    const mode = backwardModeOf(fn({ params: ["a", "b"], writes: ["a", "b"], owned: ["b"], escaping: ["b"] }))
    expect(mode).toMatchObject({ k: "refused", detail: expect.stringContaining("`b` (l:b), which escapes") })
  })
})

describe("the post-state terms", () => {
  // Real scopes from the translator's one scope constructor (`probeScope`, D-05 Decision 6, T-FLOW-37): a backward
  // function over `p` (one mutated parameter), one over `p` and `my q` (a tuple whose second name is mangled), and a
  // forward function that throws a declared record, whose error type differs from the backward error base `ε`.
  const M = "m.ts"
  const BOX = `t:${M}#Box`
  const ERR = `t:${M}#Err`
  const TYPES = [
    { k: "record", id: BOX, name: "Box", fields: [{ name: "v", type: T, optional: false }], exact: false },
    { k: "record", id: ERR, name: "Err", fields: [{ name: "code", type: T, optional: false }], exact: false },
  ] as unknown as TsirTypeDecl[]
  const box = { k: "ref", decl: BOX } as TsirType
  const writing = (name: string, params: readonly string[]): TsirFunction => {
    const f = functionOf(M, name, { params: Object.fromEntries(params.map((p) => [p, box])), result: { k: "void" }, body: [] })
    const ids = params.map((p) => `l:${p}`)
    return { ...f, effects: { ...f.effects, mutatesParams: ids }, ownership: { ownedLocals: ids, borrowedLocals: [], escapingLocals: [] } } as unknown as TsirFunction
  }
  /** The scope of `decl`, the only function of a program of the two records (a declaration's names are handed out once). */
  const scopeOf = (decl: TsirFunction): DeclarationScope => {
    const program = indexProgram([moduleOf(M, { types: TYPES, functions: [decl], constants: [] })])
    return probeScope(program, leanNames(program, DEFAULT_LEAN_ROOT), decl.id as string)
  }
  const oneScope = scopeOf(writing("one", ["p"]))
  const twoScope = scopeOf(writing("two", ["p", "my q"]))
  const forward = scopeOf(functionOf(M, "fwd", { result: T, body: [], throws: { k: "ref", decl: ERR } as TsirType }))
  const backwardOf = (s: DeclarationScope): BackwardState => {
    if (s.backward === null) throw new Error("expected a backward scope")
    return s.backward
  }

  it("one mutated parameter is its own name; several are a tuple in parameter order, each name mangled", () => {
    expect(postTerm(backwardOf(oneScope), oneScope)).toBe("p")
    expect(postTerm(backwardOf(twoScope), twoScope)).toBe("(p, «my q»)")
    expect(withPost("v", backwardOf(twoScope), twoScope)).toBe("(v, (p, «my q»))")
  })

  it("a thrown value is encoded at the backward error base, or the forward error type", () => {
    expect(oneScope.errName).toMatch(/^\(ε × /)
    expect(thrownErrName(oneScope)).toBe("ε")
    expect(forward.backward).toBeNull()
    expect(forward.errName).not.toBe("ε")
    expect(thrownErrName(forward)).toBe(forward.errName)
    expect(thrownErrName(forward)).toBe(forward.lean.ref(ERR))
  })
})

describe("backwardCallee and writeBacksOf: what a call writes back", () => {
  const bump = fn({ id: "v:m.ts#bump", params: ["n", "o", "k"], writes: ["o", "k"], owned: ["o", "k"] })
  const program = programOf({
    "v:m.ts#bump": bump,
    "v:m.ts#fwd": fn({ id: "v:m.ts#fwd", params: ["a"] }),
    "v:m.ts#bad": fn({ id: "v:m.ts#bad", params: ["a"], writes: ["a"] }),
    "v:m.ts#c": "constant",
  })

  it("only a module function emitted in backward mode is a backward callee, with its mutated positions", () => {
    expect(backwardCallee("v:m.ts#bump", program)).toEqual({ fn: bump, mutated: [1, 2] })
    for (const callee of ["l:bump", "v:m.ts#missing", "v:m.ts#c", "v:m.ts#fwd", "v:m.ts#bad"]) expect(backwardCallee(callee, program), callee).toBeUndefined()
  })

  it("a local declared by `l:` (or a field chain below one) is a place; a module value, a literal, a call or a missing argument is not", () => {
    expect(writeBacksOf(call("v:m.ts#bump", lit(0), v("l:o"), field(field(v("l:r"), "a"), "b")), program)).toEqual([
      at("l:o"),
      { k: "field", base: { k: "field", base: at("l:r"), name: "a" }, name: "b" },
    ])
    expect(writeBacksOf(call("v:m.ts#bump", lit(0), v("v:m.ts#g"), call("v:m.ts#fwd")), program)).toEqual([null, null])
    expect(writeBacksOf(call("v:m.ts#bump", lit(0), field(lit(1), "a")), program)).toEqual([null, null])
    expect(writeBacksOf(call("v:m.ts#bump", lit(0), index(lit(1), lit(0))), program)).toEqual([null, null])
  })

  it("a local callee is never a backward callee, even when an index resolves its id to a backward function", () => {
    const shadowing = programOf({ "l:bump": bump })
    expect(backwardCallee("l:bump", shadowing)).toBeUndefined()
    expect(writeBacksOf(call("l:bump", lit(0), v("l:o"), v("l:k")), shadowing)).toEqual([])
  })

  it("a forward or local callee writes nothing back", () => {
    expect(writeBacksOf(call("v:m.ts#fwd", v("l:o")), program)).toEqual([])
    expect(writeBacksOf(call("l:bump", lit(0), v("l:o"), v("l:k")), program)).toEqual([])
  })

  it("an optional chain or an array element at a mutated position is refused (TSL-E500)", () => {
    const chain = refusal(() => writeBacksOf(call("v:m.ts#bump", lit(0), field(v("l:o"), "a", true)), program))
    expect([chain.code, chain.detail]).toEqual(["TSL-E500", "a backward call writes back through an optional chain (`o?.a`), which has no emission"])
    const element = refusal(() => writeBacksOf(call("v:m.ts#bump", lit(0), index(v("l:xs"), lit(0))), program))
    expect([element.code, element.detail]).toEqual(["TSL-E500", "a backward call writes back to an array element (`xs[i]`), which has no emission"])
  })

  it("an argument at a forward position is never inspected", () => {
    expect(writeBacksOf(call("v:m.ts#bump", field(v("l:o"), "a", true), v("l:o2"), v("l:k")), program)).toEqual([at("l:o2"), at("l:k")])
  })

  it("two mutated positions given the same place, or one inside the other, are refused (TSL-E500); disjoint places are not", () => {
    const same = refusal(() => writeBacksOf(call("v:m.ts#bump", lit(0), v("l:c"), v("l:c")), program))
    expect(same.code).toBe("TSL-E500")
    expect(same.detail).toBe(
      "a call of a backward function passes overlapping places (`c` and `c`) at two of its mutated positions: the two post-states would overwrite one another (spec 007 §4 R-UniqueParam)",
    )
    const nested = refusal(() => writeBacksOf(call("v:m.ts#bump", lit(0), field(v("l:o"), "inner"), v("l:o")), program))
    expect(nested.detail).toContain("(`o.inner` and `o`)")
    const deeper = refusal(() => writeBacksOf(call("v:m.ts#bump", lit(0), v("l:o"), field(field(v("l:o"), "a"), "b")), program))
    expect(deeper.detail).toContain("(`o` and `o.a.b`)")
    expect(writeBacksOf(call("v:m.ts#bump", lit(0), field(v("l:o"), "a"), field(v("l:o"), "b")), program)).toHaveLength(2)
    expect(writeBacksOf(call("v:m.ts#bump", lit(0), v("l:o"), v("l:p")), program)).toHaveLength(2)
    expect(writeBacksOf(call("v:m.ts#bump", lit(0), v("l:o"), lit(2)), program)).toEqual([at("l:o"), null])
  })
})

describe("callsOf and placeRootId", () => {
  it("collects the calls of a statement, a block or an expression, nested calls included; a lambda body only on request", () => {
    const inner = call("v:m.ts#g")
    const outer = call("v:m.ts#f", inner)
    const inLambda = call("v:m.ts#h")
    const stmt = expr(call("v:m.ts#k", outer, lambda([expr(inLambda)])))
    expect(callsOf(stmt).map((c) => c.callee)).toEqual(["v:m.ts#k", "v:m.ts#f", "v:m.ts#g"])
    expect(callsOf([stmt], true).map((c) => c.callee)).toEqual(["v:m.ts#k", "v:m.ts#f", "v:m.ts#g", "v:m.ts#h"])
    expect(callsOf(outer).map((c) => c.callee)).toEqual(["v:m.ts#f", "v:m.ts#g"])
    expect(callsOf(lambda(inLambda))).toEqual([])
    expect(callsOf(lambda(inLambda), true)).toEqual([inLambda])
    expect(callsOf(null)).toEqual([])
    expect(callsOf(undefined)).toEqual([])
  })

  it("the root of a place is the local below every field and index", () => {
    const place = { k: "index", base: { k: "field", base: at("l:o"), name: "a" }, index: lit(0) } as unknown as Place
    expect(placeRootId(place)).toBe("l:o")
  })

  it("an unknown place kind is refused, not given a root", () => {
    expect(() => placeRootId({ k: "nope" } as unknown as Place)).toThrow(/no emission for place "nope"/)
  })
})

describe("refuseLateWriteLambdas: a throwing lambda built before a write to a mutated parameter", () => {
  const p = at("l:p")
  const program = programOf(
    { "v:m.ts#bump": fn({ id: "v:m.ts#bump", params: ["x"], writes: ["x"], owned: ["x"] }) },
    ["v:m.ts#boom", "l:local"],
  )
  const host = (body: readonly TsirStmt[], params: readonly string[] = ["p", "q"]): TsirFunction => fn({ params, body })
  const check = (body: readonly TsirStmt[], mutated: readonly string[] = ["l:p"], params?: readonly string[]) => () =>
    refuseLateWriteLambdas(host(body, params), mutated, program)
  const throwing = (): TsirExpr => lambda([throw_()])
  const message = (names: string): string =>
    `a lambda that can throw is built inside a backward function before a write to its mutated parameter ${names}: the throw would carry the post-state at the lambda's creation, not the one JavaScript has when it is called`

  it("a later assignment to the parameter refuses the lambda, naming the parameter", () => {
    const error = refusal(check([expr(throwing()), assign(p)]))
    expect([error.code, error.detail]).toEqual(["TSL-E500", message("`p`")])
  })

  it("a lambda built after the last write is exact, and one that cannot throw captures nothing", () => {
    expect(check([assign(p), expr(throwing())])).not.toThrow()
    expect(check([expr(lambda([expr(lit(1))])), assign(p)])).not.toThrow()
    expect(check([expr(lambda(lit(1))), assign(p)])).not.toThrow()
  })

  it("a write to a parameter that is not mutated, or to a local, does not count", () => {
    expect(check([expr(throwing()), assign(at("l:q")), assign(at("l:z"))])).not.toThrow()
  })

  it("a call of a throwing module function makes the lambda throwing; a local callee or a non-throwing one does not", () => {
    expect(() => check([expr(lambda(call("v:m.ts#boom"))), assign(p)])()).toThrow(TranslatorRefusal)
    expect(check([expr(lambda(call("v:m.ts#calm"))), assign(p)])).not.toThrow()
    expect(check([expr(lambda(call("l:local"))), assign(p)])).not.toThrow()
  })

  it("a throw in a nested lambda counts for the outermost one", () => {
    expect(() => check([expr(lambda([expr(lambda([throw_()]))])), assign(p)])()).toThrow(TranslatorRefusal)
  })

  it("a backward call that writes the parameter back is a write", () => {
    expect(() => check([expr(throwing()), expr(call("v:m.ts#bump", v("l:p")))])()).toThrow(TranslatorRefusal)
    expect(check([expr(throwing()), expr(call("v:m.ts#bump", lit(1)))])).not.toThrow()
  })

  it("a write-back made by a call nested in another call's argument is a write", () => {
    expect(() => check([expr(throwing()), expr(call("v:m.ts#use", call("v:m.ts#bump", v("l:p"))))])()).toThrow(TranslatorRefusal)
  })

  it("a write in the same statement counts (the lambda may be called after it)", () => {
    expect(() => check([assign(p, call("v:m.ts#use", throwing()))])()).toThrow(TranslatorRefusal)
  })

  it("a write after an enclosing block counts", () => {
    const body: TsirStmt[] = [{ k: "if", cond: lit(1), then: [expr(throwing())], else: [] }, assign(p)]
    expect(() => check(body)()).toThrow(TranslatorRefusal)
  })

  it("a loop body re-runs: a write anywhere in the loop counts, even before the lambda", () => {
    const loop: TsirStmt = { k: "loop", kind: "while", init: [], cond: lit(1), update: [], body: [assign(p), expr(throwing())], label: null }
    expect(() => check([loop])()).toThrow(TranslatorRefusal)
  })

  it("an `if` branch runs once: a write only in the other branch, or before the lambda in its own, does not count", () => {
    const other: TsirStmt = { k: "if", cond: lit(1), then: [expr(throwing())], else: [assign(p)] }
    expect(check([other])).not.toThrow()
    const before: TsirStmt = { k: "if", cond: lit(1), then: [assign(p), expr(throwing())], else: [] }
    expect(check([before])).not.toThrow()
  })

  it("a lambda in an `if` condition is checked against the writes of its branches", () => {
    const cond: TsirStmt = { k: "if", cond: call("v:m.ts#use", throwing()), then: [assign(p)], else: [] }
    expect(() => check([cond])()).toThrow(TranslatorRefusal)
  })

  it("every later-written mutated parameter is named; an id that is not a parameter is named by its id", () => {
    const error = refusal(check([expr(throwing()), assign(at("l:q")), assign(p), assign(at("l:zz"))], ["l:p", "l:q", "l:zz"]))
    const list = /parameter (.*): the throw/.exec(error.detail)![1]!
    expect(error.detail).toBe(message(list))
    expect(list.split(", ").sort()).toEqual(["`l:zz`", "`p`", "`q`"])
  })
})
