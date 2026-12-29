import type { Place, TsirExpr, TsirFunction, TsirModule, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../../src/lean-names.ts"
import { moduleOf } from "./translate-one.ts"

/** The synthetic TSIR of the backward-mode probes (T-OUT-03; shared with T-RUN-06's oracle test): one function per probe
 * row of `fixtures/backward/probes.ts`, built by hand with the effect and ownership facts the front end will produce
 * (T-P3-10: the front end does not admit a function that writes its parameter yet). `backward-mode.test.ts` translates it
 * and checks the Lean it emits; `oracle-post-state.test.ts` runs the generated oracle on it. */

export const REL = "packages/translate/test/fixtures/backward/probes.ts"
export const SPAN = { file: REL, start: 0, end: 0, line: 1, column: 1 }
export const NUM: TsirType = { k: "num" }
export const STR: TsirType = { k: "str" }
export const VOID: TsirType = { k: "void" }
export const BOOL: TsirType = { k: "bool" }
export const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/* ------------------------------------------------------------------ *
 * A small TSIR builder
 * ------------------------------------------------------------------ */

export const tid = (name: string): string => `t:${REL}#${name}`
export const rec = (name: string): TsirType => ({ k: "ref", decl: tid(name) }) as TsirType
export const COUNTER = rec("Counter")
export const OUTER = rec("Outer")
export const INNER = rec("Inner")
export const NUMS: TsirType = { k: "array", elem: NUM, readonly: false } as TsirType

export const record = (name: string, fields: readonly [string, TsirType][]): TsirTypeDecl =>
  ({ k: "record", id: tid(name), name, fields: fields.map(([n, type]) => ({ name: n, type, optional: false })), exact: true }) as TsirTypeDecl
export const PAIR = rec("Pair")
export const TYPES = [record("Counter", [["n", NUM]]), record("Inner", [["v", NUM]]), record("Outer", [["inner", INNER]]), record("Pair", [["l", INNER], ["r", INNER]])]

export const e = (k: string, type: TsirType, rest: Record<string, unknown>): TsirExpr => ({ k, type, span: SPAN, ...rest }) as unknown as TsirExpr
export const lit = (value: number | string | boolean): TsirExpr => e("lit", typeof value === "number" ? NUM : typeof value === "string" ? STR : BOOL, { value })
export const local = (name: string, type: TsirType): TsirExpr => e("var", type, { ref: `l:${name}` })
export const field = (obj: TsirExpr, name: string, type: TsirType): TsirExpr => e("field", type, { obj, name, optionalChain: false })
export const num = (op: string, ...args: TsirExpr[]): TsirExpr => e("num", ["lt", "le", "gt", "ge", "eq", "ne"].includes(op) ? BOOL : NUM, { op, args })
export const strictEq = (l: TsirExpr, r: TsirExpr): TsirExpr => e("eq", BOOL, { strict: true, negate: false, l, r })
export const call = (name: string, args: TsirExpr[], type: TsirType, scope: "v:" | "l:" = "v:"): TsirExpr =>
  e("call", type, { callee: scope === "v:" ? `v:${REL}#${name}` : `l:${name}`, args })
export const FN: TsirType = { k: "fn", params: [], result: NUM, throws: null }
export const lambda = (params: readonly never[], body: readonly TsirStmt[], captures: readonly string[]): TsirExpr =>
  e("lambda", FN, { params, body, captures: captures.map((c) => `l:${c}`) })
export const object = (decl: string, fields: readonly [string, TsirExpr][]): TsirExpr => e("object", rec(decl), { decl: tid(decl), fields: fields.map(([name, value]) => ({ name, value })) })

export const at = (name: string): Place => ({ k: "local", local: `l:${name}` }) as Place
export const sub = (base: Place, name: string): Place => ({ k: "field", base, name })
export const let_ = (name: string, type: TsirType, init: TsirExpr, mutable = false): TsirStmt => ({ k: "let", id: `l:${name}`, name, type, mutable, init }) as TsirStmt
export const assign = (target: Place, value: TsirExpr): TsirStmt => ({ k: "assign", target, value })
export const ret = (value: TsirExpr | null): TsirStmt => ({ k: "return", value })
export const thr = (value: TsirExpr): TsirStmt => ({ k: "throw", value })
export const run = (expr: TsirExpr): TsirStmt => ({ k: "expr", expr })
export const when = (cond: TsirExpr, then: readonly TsirStmt[], other: readonly TsirStmt[] = []): TsirStmt => ({ k: "if", cond, then, else: other })
export const loop = (cond: TsirExpr | null, body: readonly TsirStmt[]): TsirStmt => ({ k: "loop", kind: "while", init: [], cond, update: [], body, label: null })
export const attempt = (body: readonly TsirStmt[], binding: string | null, handler: readonly TsirStmt[]): TsirStmt =>
  ({ k: "try", body, catchBinding: binding === null ? null : `l:${binding}`, handler, finalizer: null }) as TsirStmt

export interface Facts {
  /** The parameters the function writes (`effects.mutatesParams`). */
  readonly mutates?: readonly string[]
  /** `ownership.ownedLocals` (default: the written parameters). `null`: no ownership facts. */
  readonly owned?: readonly string[] | null
  readonly escaping?: readonly string[]
  readonly throws?: TsirType | null
}

export function fn(name: string, params: readonly (readonly [string, TsirType])[], result: TsirType, body: readonly TsirStmt[], facts: Facts = {}): TsirFunction {
  const mutates = facts.mutates ?? []
  const owned = facts.owned === undefined ? mutates : facts.owned
  return {
    id: `v:${REL}#${name}`,
    name,
    exported: true,
    typeParams: [],
    params: params.map(([p, type]) => ({ id: `l:${p}`, name: p, type })),
    result,
    throws: facts.throws ?? null,
    effects: { throws: (facts.throws ?? null) !== null, mutatesParams: mutates.map((p) => `l:${p}`), mutatesCaptures: false, async: false, libEffects: [] },
    ownership: owned === null ? null : { ownedLocals: owned.map((p) => `l:${p}`), borrowedLocals: [], escapingLocals: (facts.escaping ?? []).map((p) => `l:${p}`) },
    body,
    span: SPAN,
    specs: null,
  } as unknown as TsirFunction
}

export const cn = (c: string): TsirExpr => field(local(c, COUNTER), "n", NUM)
export const bumpCounter = (c: string): TsirStmt => assign(sub(at(c), "n"), num("add", cn(c), lit(1)))
export const C = [["c", COUNTER]] as const
export const OPT: TsirType = { k: "option", some: NUM, none: "undef" } as TsirType
export const kk = (name: string): TsirExpr => local(name, NUM)
export const B = (name: string): TsirExpr => call("bump", [local(name, COUNTER)], NUM)
export const counterOf = (k: number): TsirExpr => object("Counter", [["n", lit(k)]])
export const innerOf = (k: number): TsirExpr => object("Inner", [["v", lit(k)]])

/** The hand-built TSIR of `fixtures/backward/probes.ts`, one function per probe row (see that file). */
export const FUNCTIONS: readonly TsirFunction[] = [
  // Row 1
  fn("bump", C, NUM, [bumpCounter("c"), ret(cn("c"))], { mutates: ["c"] }),
  fn("useBump", [], NUM, [
    let_("c", COUNTER, object("Counter", [["n", lit(41)]])),
    let_("r", NUM, call("bump", [local("c", COUNTER)], NUM)),
    ret(num("add", cn("c"), local("r", NUM))),
  ]),
  // Row 2
  fn("setInner", [["o", OUTER]], VOID, [assign(sub(sub(at("o"), "inner"), "v"), lit(7))], { mutates: ["o"] }),
  fn("useSetInner", [], NUM, [
    let_("o", OUTER, object("Outer", [["inner", object("Inner", [["v", lit(1)]])]])),
    run(call("setInner", [local("o", OUTER)], VOID)),
    ret(field(field(local("o", OUTER), "inner", INNER), "v", NUM)),
  ]),
  // Row 2, through a field chain at the call
  fn("setV", [["i", INNER]], VOID, [assign(sub(at("i"), "v"), lit(7))], { mutates: ["i"] }),
  fn("useSetV", [], NUM, [
    let_("o", OUTER, object("Outer", [["inner", object("Inner", [["v", lit(1)]])]])),
    run(call("setV", [field(local("o", OUTER), "inner", INNER)], VOID)),
    ret(field(field(local("o", OUTER), "inner", INNER), "v", NUM)),
  ]),
  // Row 3
  fn("setBoth", [["a", COUNTER], ["b", COUNTER]], NUM, [assign(sub(at("a"), "n"), lit(10)), assign(sub(at("b"), "n"), lit(20)), ret(lit(0))], { mutates: ["a", "b"] }),
  fn("useSetBoth", [], NUM, [
    let_("a", COUNTER, object("Counter", [["n", lit(1)]])),
    let_("b", COUNTER, object("Counter", [["n", lit(2)]])),
    run(call("setBoth", [local("a", COUNTER), local("b", COUNTER)], NUM)),
    ret(num("add", num("mul", cn("a"), lit(100)), cn("b"))),
  ]),
  // Row 4
  fn("useFresh", [], NUM, [ret(call("bump", [object("Counter", [["n", lit(1)]])], NUM))]),
  // Row 5
  fn("bumpThenThrow", C, VOID, [bumpCounter("c"), thr(lit("x"))], { mutates: ["c"], throws: STR }),
  fn("outer", C, VOID, [run(call("bumpThenThrow", [local("c", COUNTER)], VOID))], { mutates: ["c"] }),
  // Row 6
  fn("fail", [], NUM, [thr(lit("y"))], { throws: STR }),
  fn("bumpThenFail", C, NUM, [assign(sub(at("c"), "n"), num("add", cn("c"), lit(5))), ret(call("fail", [], NUM))], { mutates: ["c"] }),
  // Row 7
  fn("loopThrow", C, VOID, [
    let_("i", NUM, lit(0), true),
    loop(num("lt", local("i", NUM), lit(10)), [
      bumpCounter("c"),
      when(strictEq(cn("c"), lit(3)), [thr(lit("stop"))]),
      assign(at("i"), num("add", local("i", NUM), lit(1))),
    ]),
  ], { mutates: ["c"], throws: STR }),
  // Row 8
  fn("twice", C, NUM, [run(call("bump", [local("c", COUNTER)], NUM)), run(call("bump", [local("c", COUNTER)], NUM)), ret(cn("c"))], { mutates: ["c"] }),
  fn("useTwice", [], NUM, [
    let_("c", COUNTER, object("Counter", [["n", lit(5)]])),
    let_("r", NUM, call("twice", [local("c", COUNTER)], NUM)),
    ret(num("add", num("mul", cn("c"), lit(100)), local("r", NUM))),
  ]),
  // Row 9: not proven uniquely owned
  fn("bumpShared", C, NUM, [bumpCounter("c"), ret(cn("c"))], { mutates: ["c"], owned: [] }),
  // Row 10: escaping
  fn("bumpEscaping", C, NUM, [bumpCounter("c"), ret(cn("c"))], { mutates: ["c"], escaping: ["c"] }),
  // Row 11: an element write
  fn("setElement", [["xs", NUMS], ["i", NUM], ["v", NUM]], VOID, [assign({ k: "index", base: at("xs"), index: local("i", NUM) }, local("v", NUM))], { mutates: ["xs"] }),
  // Row 12: the write-back target is outside an enclosing `try`
  fn("useTry", [], NUM, [
    let_("c", COUNTER, object("Counter", [["n", lit(0)]])),
    attempt([run(call("bumpThenThrow", [local("c", COUNTER)], VOID))], "e", [ret(cn("c"))]),
    ret(lit(-1)),
  ]),
  // Row 13: a `try` inside a backward function
  fn("guarded", C, NUM, [
    bumpCounter("c"),
    attempt([run(call("fail", [], NUM))], "e", [ret(lit(9))]),
    ret(lit(0)),
  ], { mutates: ["c"] }),
  // Row 14: a `return` from inside a loop
  fn("returnFromLoop", C, NUM, [loop(null, [bumpCounter("c"), when(strictEq(cn("c"), lit(4)), [ret(cn("c"))])])], { mutates: ["c"] }),
  // Row 15: a forward caller lets the backward callee's throw through
  fn("useThrow", [], NUM, [
    let_("c", COUNTER, object("Counter", [["n", lit(0)]])),
    run(call("bumpThenThrow", [local("c", COUNTER)], VOID)),
    ret(cn("c")),
  ]),
  // Row 17: a recursive backward function
  fn("countdown", C, VOID, [when(num("gt", cn("c"), lit(0)), [assign(sub(at("c"), "n"), num("sub", cn("c"), lit(1))), run(call("countdown", [local("c", COUNTER)], VOID))])], { mutates: ["c"] }),
  // Row 18: a lambda inside a backward function
  fn("lambdaThrow", C, NUM, [
    bumpCounter("c"),
    let_("f", FN, lambda([], [thr(lit("z"))], ["c"])),
    ret(call("f", [], NUM, "l:")),
  ], { mutates: ["c"], throws: STR }),
  // Row 19: a backward call inside a lambda writes back to the enclosing scope
  fn("lambdaWriteBack", [], NUM, [
    let_("c", COUNTER, object("Counter", [["n", lit(0)]])),
    let_("f", FN, lambda([], [ret(call("bump", [local("c", COUNTER)], NUM))], ["c"])),
    ret(call("f", [], NUM, "l:")),
  ]),
  // Row 19: a backward call writes back to a PARAMETER of the lambda
  fn("lamParamBump", [], NUM, [
    let_("c", COUNTER, counterOf(0)),
    let_("f", { k: "fn", params: [COUNTER], result: NUM, throws: null } as TsirType, e("lambda", { k: "fn", params: [COUNTER], result: NUM, throws: null } as TsirType, { params: [{ id: "l:x", name: "x", type: COUNTER }], body: [ret(call("bump", [local("x", COUNTER)], NUM))], captures: [] })),
    run(call("f", [local("c", COUNTER)], NUM, "l:")),
    ret(cn("c")),
  ]),
  // Row 20: the argument at a mutated position is an array element
  fn("bumpElement", [["xs", { k: "array", elem: COUNTER, readonly: false } as TsirType]], NUM, [
    ret(call("bump", [e("index", COUNTER, { arr: local("xs", { k: "array", elem: COUNTER, readonly: false } as TsirType), index: lit(0) })], NUM)),
  ]),
  // Row 16: a forward function passes its own parameter at a mutated position
  fn("passThrough", C, NUM, [ret(call("bump", [local("c", COUNTER)], NUM))]),
  // Row 21: a lambda that throws is built before a write to the mutated parameter and called after it
  fn("lamLate", C, NUM, [
    let_("f", FN, lambda([], [thr(lit("z"))], [])),
    assign(sub(at("c"), "n"), num("add", cn("c"), lit(5))),
    ret(call("f", [], NUM, "l:")),
  ], { mutates: ["c"], throws: STR }),
  fn("lamLate2", C, NUM, [
    let_("f", FN, lambda([], [ret(call("fail", [], NUM))], [])),
    assign(sub(at("c"), "n"), num("add", cn("c"), lit(5))),
    ret(call("f", [], NUM, "l:")),
  ], { mutates: ["c"], throws: STR }),
  fn("lamLoop", C, NUM, [
    let_("i", NUM, lit(0), true),
    loop(num("lt", kk("i"), lit(3)), [
      let_("f", FN, lambda([], [thr(lit("w"))], [])),
      bumpCounter("c"),
      when(strictEq(cn("c"), lit(2)), [ret(call("f", [], NUM, "l:"))]),
      assign(at("i"), num("add", kk("i"), lit(1))),
    ]),
    ret(lit(0)),
  ], { mutates: ["c"], throws: STR }),
  fn("lamCarry", C, NUM, [
    let_("g", FN, lambda([], [ret(lit(0))], []), true),
    let_("i", NUM, lit(0), true),
    loop(num("lt", kk("i"), lit(3)), [
      bumpCounter("c"),
      when(strictEq(kk("i"), lit(1)), [ret(call("g", [], NUM, "l:"))]),
      assign(at("g"), lambda([], [thr(lit("w"))], [])),
      assign(at("i"), num("add", kk("i"), lit(1))),
    ]),
    ret(lit(0)),
  ], { mutates: ["c"], throws: STR }),
  fn("lamInside", C, NUM, [
    let_("f", FN, lambda([], [bumpCounter("c"), thr(lit("q"))], ["c"])),
    ret(call("f", [], NUM, "l:")),
  ], { mutates: ["c"], throws: STR }),
  fn("lamBackward", C, NUM, [
    let_("f", FN, lambda([], [run(call("bumpThenThrow", [counterOf(0)], VOID)), ret(lit(0))], [])),
    assign(sub(at("c"), "n"), num("add", cn("c"), lit(5))),
    ret(call("f", [], NUM, "l:")),
  ], { mutates: ["c"], throws: STR }),
  fn("lamBranchThen", C, NUM, [
    let_("g", FN, lambda([], [ret(lit(0))], []), true),
    when(num("ge", cn("c"), lit(0)), [assign(at("g"), lambda([], [thr(lit("z"))], []))]),
    assign(sub(at("c"), "n"), num("add", cn("c"), lit(5))),
    ret(call("g", [], NUM, "l:")),
  ], { mutates: ["c"], throws: STR }),
  fn("lamBranchElse", C, NUM, [
    let_("g", FN, lambda([], [ret(lit(0))], []), true),
    when(num("lt", cn("c"), lit(0)), [assign(sub(at("c"), "n"), lit(0))], [assign(at("g"), lambda([], [thr(lit("z"))], []))]),
    assign(sub(at("c"), "n"), num("add", cn("c"), lit(5))),
    ret(call("g", [], NUM, "l:")),
  ], { mutates: ["c"], throws: STR }),
  fn("lamSwitch", C, NUM, [
    let_("g", FN, lambda([], [ret(lit(0))], []), true),
    { k: "switch", scrutinee: cn("c"), cases: [{ match: { k: "literal", values: [0] }, body: [assign(at("g"), lambda([], [thr(lit("z"))], []))], fallsThrough: false }], default: [] } as unknown as TsirStmt,
    assign(sub(at("c"), "n"), num("add", cn("c"), lit(5))),
    ret(call("g", [], NUM, "l:")),
  ], { mutates: ["c"], throws: STR }),
  fn("lamIfAfter", C, NUM, [
    when(num("ge", cn("c"), lit(0)), [
      bumpCounter("c"),
      let_("f", FN, lambda([], [ret(call("fail", [], NUM))], [])),
      ret(call("f", [], NUM, "l:")),
    ]),
    ret(lit(0)),
  ], { mutates: ["c"] }),
  // Row 22: a throwing lambda built after the last write
  fn("lamAfter", C, NUM, [
    assign(sub(at("c"), "n"), num("add", cn("c"), lit(5))),
    assign(sub(at("c"), "n"), num("add", cn("c"), lit(1))),
    let_("f", FN, lambda([], [ret(call("fail", [], NUM))], [])),
    ret(call("f", [], NUM, "l:")),
  ], { mutates: ["c"] }),
  // Row 23: a lambda that cannot throw, built before a write
  fn("lamPureLate", C, NUM, [
    let_("f", FN, lambda([], [ret(lit(5))], [])),
    bumpCounter("c"),
    ret(num("add", call("f", [], NUM, "l:"), cn("c"))),
  ], { mutates: ["c"] }),
  // Row 24: a lambda's `return` inside a backward function
  fn("lambdaRet", C, NUM, [
    bumpCounter("c"),
    let_("f", FN, lambda([], [ret(lit(5))], [])),
    ret(num("add", call("f", [], NUM, "l:"), cn("c"))),
  ], { mutates: ["c"] }),
  // Row 25: `return;` with an optional result
  fn("optRet", C, OPT, [bumpCounter("c"), ret(null)], { mutates: ["c"] }),
  // Row 26: a backward call in a loop condition
  fn("whileCond", [], NUM, [
    let_("c", COUNTER, counterOf(0)),
    let_("i", NUM, lit(0), true),
    loop(num("lt", B("c"), lit(4)), [assign(at("i"), num("add", kk("i"), lit(1)))]),
    ret(num("add", num("mul", cn("c"), lit(100)), kk("i"))),
  ]),
  // Row 27: a backward call in a `let` initialiser inside a loop body
  fn("loopLet", [], NUM, [
    let_("c", COUNTER, counterOf(0)),
    let_("s", NUM, lit(0), true),
    let_("i", NUM, lit(0), true),
    loop(num("lt", kk("i"), lit(3)), [let_("r", NUM, B("c")), assign(at("s"), num("add", kk("s"), kk("r"))), assign(at("i"), num("add", kk("i"), lit(1)))]),
    ret(num("add", num("mul", kk("s"), lit(100)), cn("c"))),
  ]),
  // Row 28: overlapping write-back places
  fn("twoWrites", [["a", COUNTER], ["b", COUNTER]], VOID, [
    assign(sub(at("a"), "n"), num("add", cn("a"), lit(1))),
    assign(sub(at("b"), "n"), num("add", cn("b"), lit(10))),
  ], { mutates: ["a", "b"] }),
  fn("alias", [], NUM, [
    let_("c", COUNTER, counterOf(0)),
    run(call("twoWrites", [local("c", COUNTER), local("c", COUNTER)], VOID)),
    ret(cn("c")),
  ]),
  fn("threeWrites", [["a", COUNTER], ["b", COUNTER], ["d", COUNTER]], VOID, [
    assign(sub(at("a"), "n"), num("add", cn("a"), lit(1))),
    assign(sub(at("b"), "n"), num("add", cn("b"), lit(10))),
    assign(sub(at("d"), "n"), num("add", cn("d"), lit(100))),
  ], { mutates: ["a", "b", "d"] }),
  fn("alias3", [], NUM, [
    let_("c", COUNTER, counterOf(0)),
    let_("e", COUNTER, counterOf(0)),
    run(call("threeWrites", [local("c", COUNTER), local("e", COUNTER), local("c", COUNTER)], VOID)),
    ret(cn("c")),
  ]),
  fn("twoPlaces", [["o", OUTER], ["i", INNER]], VOID, [
    assign(sub(sub(at("o"), "inner"), "v"), num("add", field(field(local("o", OUTER), "inner", INNER), "v", NUM), lit(1))),
    assign(sub(at("i"), "v"), num("add", field(local("i", INNER), "v", NUM), lit(10))),
  ], { mutates: ["o", "i"] }),
  fn("nested", [], NUM, [
    let_("o", OUTER, object("Outer", [["inner", innerOf(0)]])),
    run(call("twoPlaces", [local("o", OUTER), field(local("o", OUTER), "inner", INNER)], VOID)),
    ret(field(field(local("o", OUTER), "inner", INNER), "v", NUM)),
  ]),
  fn("setTwoInner", [["a", INNER], ["b", INNER]], VOID, [assign(sub(at("a"), "v"), lit(1)), assign(sub(at("b"), "v"), lit(2))], { mutates: ["a", "b"] }),
  fn("usePair", [], NUM, [
    let_("p", PAIR, object("Pair", [["l", innerOf(0)], ["r", innerOf(0)]])),
    run(call("setTwoInner", [field(local("p", PAIR), "l", INNER), field(local("p", PAIR), "r", INNER)], VOID)),
    ret(num("add", num("mul", field(field(local("p", PAIR), "l", INNER), "v", NUM), lit(10)), field(field(local("p", PAIR), "r", INNER), "v", NUM))),
  ]),
  // Row 30: mutated parameters that are not the first, and not adjacent
  fn("mix", [["a", COUNTER], ["x", NUM], ["b", COUNTER]], NUM, [
    assign(sub(at("a"), "n"), num("add", cn("a"), kk("x"))),
    assign(sub(at("b"), "n"), num("add", cn("b"), num("mul", kk("x"), lit(100)))),
    ret(lit(7)),
  ], { mutates: ["a", "b"] }),
  fn("useMix", [], NUM, [
    let_("p", COUNTER, counterOf(1)),
    let_("q", COUNTER, counterOf(2)),
    run(call("mix", [local("q", COUNTER), lit(5), local("p", COUNTER)], NUM)),
    ret(num("add", num("mul", cn("p"), lit(1000)), cn("q"))),
  ]),
  fn("onlyB", [["a", COUNTER], ["b", COUNTER]], VOID, [assign(sub(at("a"), "n"), num("add", cn("a"), lit(0))), assign(sub(at("b"), "n"), lit(99))], { mutates: ["b"] }),
  fn("useOnlyB", [], NUM, [
    let_("p", COUNTER, counterOf(1)),
    let_("q", COUNTER, counterOf(2)),
    run(call("onlyB", [local("p", COUNTER), local("q", COUNTER)], VOID)),
    ret(num("add", num("mul", cn("p"), lit(1000)), cn("q"))),
  ]),
  // Row 31: a lambda that can throw, then a CALL of a backward function that writes the mutated parameter back
  fn("lamBumpLate", C, NUM, [
    let_("f", FN, lambda([], [thr(lit("z"))], [])),
    run(call("bump", [local("c", COUNTER)], NUM)),
    ret(call("f", [], NUM, "l:")),
  ], { mutates: ["c"], throws: STR }),
  // Row 32: a write to a local that is not a mutated parameter, after the lambda is built
  fn("lamLocalWrite", C, NUM, [
    bumpCounter("c"),
    let_("f", FN, lambda([], [thr(lit("z"))], [])),
    let_("i", NUM, lit(0), true),
    assign(at("i"), num("add", kk("i"), lit(1))),
    ret(num("add", call("f", [], NUM, "l:"), kk("i"))),
  ], { mutates: ["c"], throws: STR }),
  // Row 33: the argument at a mutated position is read through an optional chain: no write-back
  fn("setVOpt", [["o", OUTER]], VOID, [run(call("setV", [e("field", INNER, { obj: local("o", OUTER), name: "inner", optionalChain: true })], VOID))], { mutates: ["o"] }),
]

export const MODULE: TsirModule = moduleOf(REL, { types: TYPES, functions: FUNCTIONS })

/** `MODULE` with its locals respelled (ids and names), all at once. */
export function respelled(to: Readonly<Record<string, string>>): TsirModule {
  const visit = (value: unknown): unknown => {
    if (typeof value === "string") return value.startsWith("l:") ? `l:${to[value.slice(2)] ?? value.slice(2)}` : value
    if (Array.isArray(value)) return value.map(visit)
    if (value === null || typeof value !== "object") return value
    const node = Object.fromEntries(Object.entries(value).map(([key, child]) => [key, visit(child)]))
    // A binding (`let`, a parameter) spells its name next to its id.
    if (typeof node["id"] === "string" && node["id"].startsWith("l:")) node["name"] = node["id"].slice(2)
    return node
  }
  return { ...MODULE, functions: MODULE.functions.map((f) => visit(f) as TsirFunction) }
}
