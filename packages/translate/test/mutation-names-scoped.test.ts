import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirStmt } from "@ts-lean/tsir"
import { exprWithEmissionNames, withEmissionNames } from "../src/scoped-names.ts"
import { isEmitterVocabulary, DEFAULT_LEAN_ROOT } from "../src/lean-names.ts"
import { BOOL, e, exprStmt, fn, letStmt, lit, ret, variable } from "./fixtures/mutation-names/harness.ts"

/** In-process coverage of the scoped Lean names of TSIR locals (`src/scoped-names.ts`, T-P0-58, EL-COMP-005 §5.1) for
 * the Stryker run (T-P2-75). The rules of the module comment:
 * - a binding keeps its source name (`l:x`) when no binding visible where it is declared has that name; a sibling scope
 *   does not count;
 * - otherwise it keeps its unique id (`l:x#2`); a vocabulary spelling's first binding is `l:none#0`; a name still taken
 *   gets `0` appended until it is free;
 * - a repeated id (an earlier TSIR spelling) shadows its outer binding, whose Lean name stays taken;
 * - every reference is renamed to the binding it names, through every statement and expression kind; a scope's
 *   bindings end with it (a block, a branch, a loop, a `for…of` body, a handler, a lambda). */

const vocabulary = (name: string): boolean => isEmitterVocabulary(name, DEFAULT_LEAN_ROOT)
const P = "p.ts"
const stmt = (k: string, fields: Record<string, unknown>): TsirStmt => ({ k, ...fields }) as unknown as TsirStmt
const ifStmt = (thenList: readonly TsirStmt[], elseList: readonly TsirStmt[], cond: TsirExpr = variable("l:c")): TsirStmt => stmt("if", { cond, then: thenList, else: elseList })
/** The emitted body of `f(params) { body }`. */
const run = (params: readonly string[], body: readonly TsirStmt[], mutatesParams: readonly string[] = []): TsirFunction =>
  withEmissionNames(fn(P, "f", params, body, mutatesParams) as unknown as TsirFunction, vocabulary)
/** The ids a body binds and reads, in walk order (JSON order of the renamed function). */
const ids = (value: unknown): string[] => [...JSON.stringify(value).matchAll(/"(l:[^"]*)"/g)].map((m) => m[1]!)

describe("a binding keeps its source name unless a visible binding has it", () => {
  it("parameters: the first binding of a spelling keeps it, a later one keeps its unique id", () => {
    const out = run(["l:x#2", "l:x"], [ret(variable("l:x"))])
    expect(out.params.map((p) => p.id)).toEqual(["l:x", "l:x#0"])
    expect(ids(out.body)).toEqual(["l:x#0"])
  })

  it("a later binding in the same scope keeps its unique id; references follow", () => {
    const out = run([], [letStmt("l:x", lit(1)), letStmt("l:x#2", variable("l:x")), ret(variable("l:x#2"))])
    expect(ids(out.body)).toEqual(["l:x", "l:x#2", "l:x", "l:x#2"])
  })

  it("bindings in sibling scopes keep the name; a binding after a block is free to take it again", () => {
    const out = run(["l:c"], [ifStmt([letStmt("l:y#2", lit(1)), ret(variable("l:y#2"))], [letStmt("l:y#3", lit(2)), ret(variable("l:y#3"))]), letStmt("l:y#4", lit(3)), ret(variable("l:y#4"))])
    expect(ids(out.body)).toEqual(["l:c", "l:y", "l:y", "l:y", "l:y", "l:y", "l:y"])
  })

  it("an inner binding under a visible outer one is named apart, and the outer name is back after the block", () => {
    const out = run(["l:c"], [letStmt("l:x", lit(1)), ifStmt([letStmt("l:x#2", lit(2)), ret(variable("l:x#2"))], [ret(variable("l:x"))]), ret(variable("l:x"))])
    expect(ids(out.body)).toEqual(["l:x", "l:c", "l:x#2", "l:x#2", "l:x", "l:x"])
  })

  it("a vocabulary spelling is named by its unique id, `#0` for a first binding", () => {
    const out = run([], [letStmt("l:none", lit(1)), letStmt("l:none#2", variable("l:none")), letStmt("l:some", lit(1)), ret(variable("l:none#2"))])
    expect(ids(out.body)).toEqual(["l:none#0", "l:none#2", "l:none#0", "l:some#0", "l:none#2"])
    // A non-vocabulary name next to it keeps its spelling.
    expect(ids(run([], [letStmt("l:nonce", lit(1))]).body)).toEqual(["l:nonce"])
    // The vocabulary is asked about the source name, not the id.
    expect(run(["l:Record_A#2"], []).params.map((p) => p.id)).toEqual(["l:Record_A#2"])
  })

  it("`0` is appended until the name is free", () => {
    const out = run(["l:x#3", "l:x#0", "l:x"], [ret(variable("l:x"))])
    expect(out.params.map((p) => p.id)).toEqual(["l:x", "l:x#0", "l:x#00"])
    expect(ids(out.body)).toEqual(["l:x#00"])
    const vocab = run(["l:none#2", "l:none"], [])
    expect(vocab.params.map((p) => p.id)).toEqual(["l:none#2", "l:none#0"])
    const taken = run(["l:none#0", "l:none"], [])
    expect(taken.params.map((p) => p.id)).toEqual(["l:none#0", "l:none#00"])
  })

  it("a repeated id (earlier spelling) shadows its outer binding, whose name stays taken for every later binding", () => {
    const out = run([], [letStmt("l:x", lit(1)), letStmt("l:x", variable("l:x")), letStmt("l:x", variable("l:x")), ret(variable("l:x"))])
    expect(ids(out.body)).toEqual(["l:x", "l:x#0", "l:x", "l:x#00", "l:x#0", "l:x#00"])
  })

  it("a repeated id inside a block ends with the block: the outer binding is visible again, its name taken only once", () => {
    const out = run(["l:c"], [letStmt("l:x", lit(1)), ifStmt([letStmt("l:x", lit(2)), ret(variable("l:x"))], []), ret(variable("l:x")), letStmt("l:x#2", lit(3)), ret(variable("l:x#2"))])
    expect(ids(out.body)).toEqual(["l:x", "l:c", "l:x#0", "l:x#0", "l:x", "l:x#2", "l:x#2"])
    // After the block, a sibling block may take the inner name again.
    const again = run(["l:c"], [letStmt("l:x", lit(1)), ifStmt([letStmt("l:x", lit(2))], []), ifStmt([letStmt("l:x", lit(2)), ret(variable("l:x"))], [])])
    expect(ids(again.body)).toEqual(["l:x", "l:c", "l:x#0", "l:c", "l:x#0", "l:x#0"])
  })

  it("a repeated id inside a nested block: once both blocks end, no name of them is taken any more", () => {
    const out = run([], [ifStmt([letStmt("l:x", lit(1)), ifStmt([letStmt("l:x", lit(2))], [])], []), letStmt("l:x#2", lit(3))])
    expect(ids(out.body)).toEqual(["l:c", "l:x", "l:c", "l:x#0", "l:x"])
  })

  it("a reference outside its binding's scope is not renamed (the binding ended with its block)", () => {
    const out = run([], [ifStmt([letStmt("l:q#5", lit(1))], []), ret(variable("l:q#5"))])
    expect(ids(out.body)).toEqual(["l:c", "l:q", "l:q#5"])
  })

  it("two repeated ids in one scope each keep their outer name taken", () => {
    const out = run([], [letStmt("l:x", lit(1)), letStmt("l:y", lit(1)), letStmt("l:x", lit(1)), letStmt("l:y", lit(1)), letStmt("l:x", lit(1)), letStmt("l:y", lit(1))])
    expect(ids(out.body)).toEqual(["l:x", "l:y", "l:x#0", "l:y#0", "l:x#00", "l:y#00"])
  })

  it("the effect summary's parameters are renamed; an id that is not bound is kept", () => {
    const out = run(["l:x#2", "l:y"], [], ["l:x#2", "l:y", "l:zz"])
    expect(out.effects.mutatesParams).toEqual(["l:x", "l:y", "l:zz"])
    expect(out.name).toBe("f")
    expect(out.id).toBe("v:p.ts#f")
  })
})

describe("every statement kind renames its references and scopes its bindings", () => {
  // `l:a#2` is the only binding of `a`, so it is named `l:a`: every reference to it in the output must read `l:a`.
  const A = variable("l:a#2")
  const renamed = (body: readonly TsirStmt[]): void => {
    const out = run(["l:a#2"], body)
    expect(out.params.map((p) => p.id)).toEqual(["l:a"])
    expect(JSON.stringify(out.body)).toBe(JSON.stringify(body).replaceAll('"l:a#2"', '"l:a"'))
  }

  it("let (initialiser read before the binding), expr, return, throw, break, continue, genBlock", () => {
    renamed([letStmt("l:b", A), letStmt("l:u", null), exprStmt(A), stmt("throw", { value: A }), stmt("break", { label: null }), stmt("continue", { label: null }), ret(null), ret(A)])
    renamed([stmt("genBlock", { body: [exprStmt(A), ret(A)] })])
    // The initialiser of `let a` reads the outer `a`, the binding is named after it.
    const out = run(["l:a"], [letStmt("l:a#2", variable("l:a")), ret(variable("l:a#2"))])
    expect(ids(out.body)).toEqual(["l:a#2", "l:a", "l:a#2"])
  })

  it("assign: a local place, a field place, an index place with its index", () => {
    const local = { k: "local", local: "l:a#2" }
    renamed([stmt("assign", { target: local, value: A })])
    renamed([stmt("assign", { target: { k: "field", base: local, field: "f" }, value: lit(1) })])
    renamed([stmt("assign", { target: { k: "index", base: { k: "field", base: local, field: "f" }, index: A }, value: A })])
    // A place local that is not bound keeps its id.
    renamed([stmt("assign", { target: { k: "local", local: "l:free" }, value: A })])
  })

  it("if and switch: condition, scrutinee, every case body, the default (or none)", () => {
    renamed([ifStmt([exprStmt(A)], [ret(A)], A)])
    renamed([stmt("switch", { scrutinee: A, cases: [{ match: { k: "lit", value: 1 }, body: [exprStmt(A)], fallsThrough: false }, { match: { k: "lit", value: 2 }, body: [ret(A)], fallsThrough: false }], default: [ret(A)] })])
    renamed([stmt("switch", { scrutinee: A, cases: [{ match: { k: "lit", value: 1 }, body: [ret(A)], fallsThrough: false }], default: null })])
  })

  it("switch cases and the default are sibling scopes", () => {
    const out = run(["l:c"], [stmt("switch", { scrutinee: variable("l:c"), cases: [{ match: { k: "lit", value: 1 }, body: [letStmt("l:y#2", lit(1))], fallsThrough: false }], default: [letStmt("l:y#3", lit(1))] })])
    expect(ids(out.body)).toEqual(["l:c", "l:y", "l:y"])
  })

  it("for…of: the iterable in the outer scope, the binding over the body only", () => {
    renamed([stmt("forOf", { binding: "l:v", iterable: A, body: [exprStmt(A)] })])
    const out = run(["l:x"], [stmt("forOf", { binding: "l:x#2", iterable: variable("l:x"), body: [ret(variable("l:x#2"))] }), ret(variable("l:x")), letStmt("l:v#2", lit(1))])
    expect(ids(out.body)).toEqual(["l:x#2", "l:x", "l:x#2", "l:x", "l:v"])
    const after = run([], [stmt("forOf", { binding: "l:v#2", iterable: lit(1), body: [] }), letStmt("l:v#3", lit(1))])
    expect(ids(after.body)).toEqual(["l:v", "l:v"])
  })

  it("loop: the init's bindings over the condition, the update and the body, not after; no condition", () => {
    renamed([stmt("loop", { init: [letStmt("l:i", A)], cond: A, update: [exprStmt(A)], body: [exprStmt(A)] })])
    renamed([stmt("loop", { init: [], cond: null, update: [], body: [ret(A)] })])
    const out = run(["l:i"], [
      stmt("loop", { init: [letStmt("l:i#2", lit(0))], cond: variable("l:i#2"), update: [exprStmt(variable("l:i#2"))], body: [exprStmt(variable("l:i#2"))] }),
      ret(variable("l:i")),
    ])
    expect(ids(out.body)).toEqual(["l:i#2", "l:i#2", "l:i#2", "l:i#2", "l:i"])
    const after = run([], [stmt("loop", { init: [letStmt("l:j#2", lit(0))], cond: null, update: [], body: [] }), letStmt("l:j#3", lit(1))])
    expect(ids(after.body)).toEqual(["l:j", "l:j"])
  })

  it("try: body, a catch binding over the handler only, the finalizer in the outer scope; no binding, no handler, no finalizer", () => {
    renamed([stmt("try", { body: [exprStmt(A)], catchBinding: "l:err", handler: [exprStmt(A)], finalizer: [exprStmt(A)] })])
    renamed([stmt("try", { body: [ret(A)], catchBinding: null, handler: [ret(A)], finalizer: null })])
    renamed([stmt("try", { body: [ret(A)], catchBinding: null, handler: null, finalizer: [ret(A)] })])
    const out = run(["l:e"], [stmt("try", { body: [], catchBinding: "l:e#2", handler: [ret(variable("l:e#2"))], finalizer: [ret(variable("l:e"))] })])
    expect(ids(out.body)).toEqual(["l:e#2", "l:e#2", "l:e"])
    const free = run([], [stmt("try", { body: [letStmt("l:e#2", lit(1))], catchBinding: "l:e#3", handler: [ret(variable("l:e#3"))], finalizer: [letStmt("l:e#4", lit(1))] })])
    expect(ids(free.body)).toEqual(["l:e", "l:e", "l:e", "l:e"])
  })
})

describe("every expression kind renames its sub-expressions", () => {
  const A = variable("l:a#2")
  const renamed = (expr: TsirExpr): void => {
    const out = run(["l:a#2"], [exprStmt(expr)])
    expect(JSON.stringify(out.body)).toBe(JSON.stringify([exprStmt(expr)]).replaceAll('"l:a#2"', '"l:a"'))
  }
  const fields = [{ name: "p", value: A }, { name: "q", value: A }]

  it("leaves, references and calls", () => {
    renamed(lit(1))
    renamed(e({ k: "libConst", model: "lib:es/Math#PI" }))
    renamed(A)
    renamed(variable("v:p.ts#k"))
    renamed(e({ k: "call", callee: "l:a#2", args: [A, A] }))
    renamed(e({ k: "call", callee: "v:p.ts#g", args: [A] }))
    renamed(e({ k: "field", obj: A, field: "x" }))
    renamed(e({ k: "index", arr: A, index: A }))
  })

  it("library and external calls, with and without a receiver", () => {
    renamed(e({ k: "libCall", model: "lib:es/Math#abs", form: null, receiver: null, args: [A] }))
    renamed(e({ k: "libCall", model: "lib:es/Array#map", form: null, receiver: A, args: [A] }))
    renamed(e({ k: "extCall", ext: "x:e#f", args: [A, A] }))
    renamed(e({ k: "extCall", ext: "x:e#f", receiver: A, args: [A] }))
    const out = run(["l:a#2"], [exprStmt(e({ k: "extCall", ext: "x:e#f", args: [] }))])
    expect(Object.keys((out.body[0] as unknown as { expr: object }).expr)).not.toContain("receiver")
  })

  it("arithmetic, strings, equality, logic, negation, conditionals, type tests and casts, yield*", () => {
    renamed(e({ k: "num", op: "add", args: [A, A] }))
    renamed(e({ k: "strConcat", parts: [A, A] }))
    renamed(e({ k: "eq", op: "===", l: A, r: A }, BOOL))
    renamed(e({ k: "logic", op: "&&", l: A, r: A }, BOOL))
    renamed(e({ k: "not", arg: A }, BOOL))
    renamed(e({ k: "cond", test: A, then: A, else: A }))
    renamed(e({ k: "typeTest", arg: A, test: "number" }, BOOL))
    renamed(e({ k: "assumeCast", arg: A }))
    renamed(e({ k: "yieldStar", arg: A }))
  })

  it("objects, spread updates and merges (props, spread, a nested `when`), arrays", () => {
    renamed(e({ k: "object", fields }))
    renamed(e({ k: "spreadUpdate", base: A, fields }))
    renamed(
      e({
        k: "spreadMerge",
        sources: [
          { k: "props", fields },
          { k: "spread", value: A },
          { k: "when", test: A, then: [{ k: "spread", value: A }, { k: "when", test: A, then: [], else: [{ k: "props", fields }] }], else: [{ k: "props", fields }] },
        ],
      }),
    )
    renamed(e({ k: "array", items: [{ spread: false, value: A }, { spread: true, value: A }] }))
  })

  it("a lambda: captures renamed, parameters bound over an expression or a block body, not after it", () => {
    renamed(e({ k: "lambda", params: [{ id: "l:p", name: "p", type: { k: "num" } }], captures: ["l:a#2"], body: A }))
    renamed(e({ k: "lambda", params: [], captures: [], body: [ret(A)] }))
    const shadow = e({ k: "lambda", params: [{ id: "l:a#3", name: "a", type: { k: "num" } }, { id: "l:a#4", name: "a", type: { k: "num" } }], captures: ["l:a#2"], body: e({ k: "num", op: "add", args: [variable("l:a#3"), variable("l:a#4")] }) })
    const out = run(["l:a#2"], [exprStmt(shadow), ret(A)])
    expect(ids(out.body)).toEqual(["l:a#3", "l:a#4", "l:a", "l:a#3", "l:a#4", "l:a"])
    const block = e({ k: "lambda", params: [{ id: "l:a#3", name: "a", type: { k: "num" } }], captures: [], body: [letStmt("l:b", variable("l:a#3")), ret(variable("l:b"))] })
    expect(ids(run(["l:a#2"], [exprStmt(block)]).body)).toEqual(["l:a#3", "l:b", "l:a#3", "l:b"])
    // A block body is walked under the parameters' bindings: a renamed parameter renames the body's references.
    const renamedParam = e({ k: "lambda", params: [{ id: "l:a#3", name: "a", type: { k: "num" } }], captures: [], body: [letStmt("l:b", variable("l:a#3")), ret(variable("l:b"))] })
    expect(ids(run([], [exprStmt(renamedParam)]).body)).toEqual(["l:a", "l:b", "l:a", "l:b"])
    const vocabularyParam = e({ k: "lambda", params: [{ id: "l:none", name: "none", type: { k: "num" } }], captures: [], body: [ret(variable("l:none"))] })
    expect(ids(run([], [exprStmt(vocabularyParam)]).body)).toEqual(["l:none#0", "l:none#0"])
  })
})

describe("a kind the walk does not know is an internal error, never a silent pass-through", () => {
  it("a statement, an assignment place, an object source", () => {
    expect(() => run([], [stmt("bogus", {})])).toThrow(new Error('ts-lean internal error: no emission for TSIR statement "bogus"'))
    expect(() => run([], [stmt("assign", { target: { k: "bogus" }, value: lit(1) })])).toThrow(new Error('ts-lean internal error: no emission for assignment place "bogus"'))
    expect(() => run([], [exprStmt(e({ k: "spreadMerge", sources: [{ k: "bogus" }] }))])).toThrow(new Error('ts-lean internal error: no emission for object source "bogus"'))
    expect(() => run([], [exprStmt(e({ k: "bogus" }))])).toThrow(new Error('ts-lean internal error: no emission for TSIR expression "bogus"'))
  })
})

describe("exprWithEmissionNames (a constant's initialiser)", () => {
  it("names a lambda's parameters for emission, a vocabulary one by its unique id", () => {
    const value = e({ k: "lambda", params: [{ id: "l:none", name: "none", type: { k: "num" } }, { id: "l:x", name: "x", type: { k: "num" } }], captures: [], body: e({ k: "num", op: "add", args: [variable("l:none"), variable("l:x")] }) })
    expect(ids(exprWithEmissionNames(value, vocabulary))).toEqual(["l:none#0", "l:x", "l:none#0", "l:x"])
    expect(ids(exprWithEmissionNames(value, () => false))).toEqual(["l:none", "l:x", "l:none", "l:x"])
  })

  it("leaves a lambda-free initialiser as it is", () => {
    const value = e({ k: "num", op: "add", args: [variable("v:p.ts#k"), lit(1)] })
    expect(exprWithEmissionNames(value, vocabulary)).toEqual(value)
  })
})
