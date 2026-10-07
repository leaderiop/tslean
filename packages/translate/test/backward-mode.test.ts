import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { Place, TsirExpr, TsirFunction, TsirModule, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { namespacePrefix as prefixUnder, DEFAULT_LEAN_ROOT } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import type { DeclarationOutcome } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { moduleOf } from "./support/translate-one.ts"

/** Backward functions are a mode of the main emitter (T-OUT-03, D-10 §9, ADR-EL-012; spec 007 §4 R-UniqueParam, §8
 * R-ThrowPath): a function whose written parameters are all proven uniquely owned returns them with its result and on
 * its throw channel, and its caller writes them back.
 *
 * The front end does not admit a function that writes its parameter yet (T-P3-10, T-P0-48, T-P2-31), so the TSIR of each
 * probe is built by hand, with the effect and ownership facts the front end will produce, and translated through
 * `translate()`. The same functions are TypeScript in `fixtures/backward/probes.ts`: Node runs them, and the Lean
 * compiler checks what the translation computes against what Node observed (rows 1 to 8 and the throw rows).
 * Rows 9 to 12 are the refusals. */

const REL = "packages/translate/test/fixtures/backward/probes.ts"
const SPAN = { file: REL, start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const VOID: TsirType = { k: "void" }
const BOOL: TsirType = { k: "bool" }
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/* ------------------------------------------------------------------ *
 * A small TSIR builder
 * ------------------------------------------------------------------ */

const tid = (name: string): string => `t:${REL}#${name}`
const rec = (name: string): TsirType => ({ k: "ref", decl: tid(name) }) as TsirType
const COUNTER = rec("Counter")
const OUTER = rec("Outer")
const INNER = rec("Inner")
const NUMS: TsirType = { k: "array", elem: NUM, readonly: false } as TsirType

const record = (name: string, fields: readonly [string, TsirType][]): TsirTypeDecl =>
  ({ k: "record", id: tid(name), name, fields: fields.map(([n, type]) => ({ name: n, type, optional: false })), exact: true }) as TsirTypeDecl
const PAIR = rec("Pair")
const TYPES = [record("Counter", [["n", NUM]]), record("Inner", [["v", NUM]]), record("Outer", [["inner", INNER]]), record("Pair", [["l", INNER], ["r", INNER]])]

const e = (k: string, type: TsirType, rest: Record<string, unknown>): TsirExpr => ({ k, type, span: SPAN, ...rest }) as unknown as TsirExpr
const lit = (value: number | string | boolean): TsirExpr => e("lit", typeof value === "number" ? NUM : typeof value === "string" ? STR : BOOL, { value })
const local = (name: string, type: TsirType): TsirExpr => e("var", type, { ref: `l:${name}` })
const field = (obj: TsirExpr, name: string, type: TsirType): TsirExpr => e("field", type, { obj, name, optionalChain: false })
const num = (op: string, ...args: TsirExpr[]): TsirExpr => e("num", ["lt", "le", "gt", "ge", "eq", "ne"].includes(op) ? BOOL : NUM, { op, args })
const strictEq = (l: TsirExpr, r: TsirExpr): TsirExpr => e("eq", BOOL, { strict: true, negate: false, l, r })
const call = (name: string, args: TsirExpr[], type: TsirType, scope: "v:" | "l:" = "v:"): TsirExpr =>
  e("call", type, { callee: scope === "v:" ? `v:${REL}#${name}` : `l:${name}`, args })
const FN: TsirType = { k: "fn", params: [], result: NUM, throws: null }
const lambda = (params: readonly never[], body: readonly TsirStmt[], captures: readonly string[]): TsirExpr =>
  e("lambda", FN, { params, body, captures: captures.map((c) => `l:${c}`) })
const object = (decl: string, fields: readonly [string, TsirExpr][]): TsirExpr => e("object", rec(decl), { decl: tid(decl), fields: fields.map(([name, value]) => ({ name, value })) })

const at = (name: string): Place => ({ k: "local", local: `l:${name}` }) as Place
const sub = (base: Place, name: string): Place => ({ k: "field", base, name })
const let_ = (name: string, type: TsirType, init: TsirExpr, mutable = false): TsirStmt => ({ k: "let", id: `l:${name}`, name, type, mutable, init }) as TsirStmt
const assign = (target: Place, value: TsirExpr): TsirStmt => ({ k: "assign", target, value })
const ret = (value: TsirExpr | null): TsirStmt => ({ k: "return", value })
const thr = (value: TsirExpr): TsirStmt => ({ k: "throw", value })
const run = (expr: TsirExpr): TsirStmt => ({ k: "expr", expr })
const when = (cond: TsirExpr, then: readonly TsirStmt[], other: readonly TsirStmt[] = []): TsirStmt => ({ k: "if", cond, then, else: other })
const loop = (cond: TsirExpr | null, body: readonly TsirStmt[]): TsirStmt => ({ k: "loop", kind: "while", init: [], cond, update: [], body, label: null })
const attempt = (body: readonly TsirStmt[], binding: string | null, handler: readonly TsirStmt[]): TsirStmt =>
  ({ k: "try", body, catchBinding: binding === null ? null : `l:${binding}`, handler, finalizer: null }) as TsirStmt

interface Facts {
  /** The parameters the function writes (`effects.mutatesParams`). */
  readonly mutates?: readonly string[]
  /** `ownership.ownedLocals` (default: the written parameters). `null`: no ownership facts. */
  readonly owned?: readonly string[] | null
  readonly escaping?: readonly string[]
  readonly throws?: TsirType | null
}

function fn(name: string, params: readonly (readonly [string, TsirType])[], result: TsirType, body: readonly TsirStmt[], facts: Facts = {}): TsirFunction {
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

const cn = (c: string): TsirExpr => field(local(c, COUNTER), "n", NUM)
const bumpCounter = (c: string): TsirStmt => assign(sub(at(c), "n"), num("add", cn(c), lit(1)))
const C = [["c", COUNTER]] as const
const OPT: TsirType = { k: "option", some: NUM, none: "undef" } as TsirType
const kk = (name: string): TsirExpr => local(name, NUM)
const B = (name: string): TsirExpr => call("bump", [local(name, COUNTER)], NUM)
const counterOf = (k: number): TsirExpr => object("Counter", [["n", lit(k)]])
const innerOf = (k: number): TsirExpr => object("Inner", [["v", lit(k)]])

/** The hand-built TSIR of `fixtures/backward/probes.ts`, one function per probe row (see that file). */
const FUNCTIONS: readonly TsirFunction[] = [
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

const MODULE: TsirModule = moduleOf(REL, { types: TYPES, functions: FUNCTIONS })
const translation = translate([MODULE])
const outcome = (name: string): DeclarationOutcome => translation.declarations.get(`v:${REL}#${name}`)!
const emitted = (name: string): Extract<DeclarationOutcome, { readonly status: "emitted" }> => {
  const o = outcome(name)
  if (o.status !== "emitted") throw new Error(`${name} is refused: ${o.code} ${o.detail}`)
  return o
}
const refusal = (name: string): { readonly code: string; readonly detail: string } => {
  const o = outcome(name)
  if (o.status !== "refused") throw new Error(`${name} is emitted`)
  return o
}
const file = translation.files[translation.modules.get(REL)!.file]!
/** The Lean text of one declaration, from its `def` line to the next top-level `def` / `end`. */
const declText = (name: string): string => {
  const lines = file.split("\n")
  const start = lines.findIndex((l) => l.startsWith(`def ${name} `) || l === `def ${name}`)
  if (start < 0) throw new Error(`no def ${name}`)
  let end = start + 1
  while (end < lines.length && (lines[end]!.startsWith(" ") || lines[end]!.startsWith("partial_fixpoint"))) end++
  return lines.slice(start, end).join("\n")
}

type Fn = (...args: unknown[]) => unknown
const node = async (): Promise<Record<string, Fn>> => (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
/** What Node observes of a call: its value, or what it threw. */
const observe = (f: Fn, ...args: unknown[]): { readonly value?: unknown; readonly thrown?: unknown } => {
  try {
    return { value: f(...args) }
  } catch (error) {
    return { thrown: error }
  }
}

describe("backward mode: which functions, and what is emitted", () => {
  it("emits a function whose written parameters are all proven uniquely owned, and records it in the outcome", () => {
    expect(emitted("bump").backward).toEqual({ mutated: ["l:c"] })
    expect(emitted("setBoth").backward).toEqual({ mutated: ["l:a", "l:b"] })
    expect(emitted("outer").backward).toEqual({ mutated: ["l:c"] })
    // A forward function has no `backward` field at all.
    expect("backward" in emitted("useBump")).toBe(false)
    expect("backward" in emitted("fail")).toBe(false)
  })

  it("the signature returns the result with the mutated parameters, on the throw channel too; each is rebound `let mut`", () => {
    const bump = declText("bump")
    expect(bump).toMatch(/^def bump \{ε : Type\} \(c : [\w.]*Record_Counter\) : TsLean\.JsResult \(ε × [\w.]*Record_Counter\) \(TsLean\.JsNum × [\w.]*Record_Counter\) :=$/m)
    expect(bump).toContain("let mut c := c")
    expect(bump).toContain("return (c.n, c)")
    // Two parameters: the tuple is in parameter order.
    expect(declText("setBoth")).toMatch(/JsResult \(ε × \(?[\w.]*Record_Counter\)? × \(?[\w.]*Record_Counter\)?\) \(TsLean\.JsNum × /)
    expect(declText("setBoth")).toContain("return ((TsLean.JsNum.int 0), (a, b))")
    // A void body completes with `((), post)`; a throw carries the post-state; a thrower's error type is the opaque carrier.
    expect(declText("setInner")).toContain("pure ((), o)")
    expect(declText("bumpThenThrow")).toMatch(/JsResult \(TsLean\.TslValue × /)
    expect(declText("bumpThenThrow")).toMatch(/throwJs \(.*, c\)/)
  })

  it("every name of a backward function comes from the one speller (the `LeanNames` site name, qualified for callers)", () => {
    expect(declText("bump")).toMatch(/^def bump /m)
    expect(emitted("bump").lean).toBe(`${namespacePrefix(REL)}.bump`)
    expect(file).toContain(`TsLean.Backward.settle (${namespacePrefix(REL)}.bump `)
    // no per-function thrown-type name (the deleted emitter spelled one, non-injectively)
    expect(file).not.toMatch(/\bThrown\x5f/)
  })

  it("a caller settles the call, writes each place argument back, and continues with the result", () => {
    const text = declText("useBump")
    expect(text).toMatch(/let out_\d+ ← TsLean\.Backward\.settle \([\w.]*bump c\)/)
    expect(text).toMatch(/\| \.ok \(res_\d+, post_\d+\) => do\n\s+c := post_\d+\n\s+pure res_\d+/)
    // The error arm writes back too, and then rethrows (a forward caller: the error alone).
    expect(text).toMatch(/\| \.error \(err_\d+, post_\d+\) => do\n\s+c := post_\d+\n\s+throwJs err_\d+/)
    // The TSIR `let c` is `mutable: false`; Lean needs it `let mut`.
    expect(text).toMatch(/let mut c := /)
    // A write below a field chain is a record update of the root.
    expect(declText("useSetV")).toMatch(/o := \{ o with inner := post_\d+ \}/)
    // Row 2 (the argument is the whole local): the local itself is rebound.
    expect(declText("useSetInner")).toMatch(/o := post_\d+/)
    // Row 3: both places, in parameter order.
    expect(declText("useSetBoth")).toMatch(/\| \.ok \(res_\d+, \(post_(\d+), post_(\d+)\)\) => do\n\s+a := post_\1\n\s+b := post_\2/)
  })

  it("an argument that is not a place is not written back (a fresh allocation: row 4)", () => {
    const text = declText("useFresh")
    expect(text).toMatch(/\| \.ok \(res_\d+, _\) => do\n\s+pure res_\d+/)
    expect(text).not.toMatch(/post_\d+ =>|:= post_/)
  })

  it("a backward caller rethrows with its own post-state, and a forward call that can throw is lifted with it", () => {
    expect(declText("outer")).toMatch(/\| \.error \(err_\d+, post_(\d+)\) => do\n\s+c := post_\1\n\s+throwJs \(err_\d+, c\)/)
    expect(declText("bumpThenFail")).toMatch(/TsLean\.Backward\.lift \([\w.]*fail\) c/)
    // A forward callee that cannot throw is called as it is.
    expect(declText("twice")).not.toContain("lift")
  })

  it("a loop and a try inside a backward function carry the post-state: returns leave with the pair", () => {
    const loopText = declText("returnFromLoop")
    expect(loopText).toMatch(/Loop\.run \(ε := \(ε × [\w.]*Record_Counter\)\) \(ρ := \(TsLean\.JsNum × [\w.]*Record_Counter\)\)/)
    expect(loopText).toMatch(/\(\.ret \(c\.n, c\)\)/)
    const tryText = declText("guarded")
    expect(tryText).toMatch(/fun \(e, _\) => do/)
    expect(tryText).toMatch(/Ctl\.ret \(\(TsLean\.JsNum\.int 9\), c\)/)
    expect(tryText).toMatch(/lift \([\w.]*fail\) c/)
  })

  it("a lambda inside a backward function: its `return` is its own, its `throw` carries the post-state at its creation (row 18)", () => {
    const text = declText("lambdaThrow")
    expect(text).toMatch(/let f := \(fun \(\) => do\n\s+throwJs \(\(TsLean\.Oracle\.encStr \(TsLean\.JsString\.ofUtf16 "z"\)\), c\)\)/)
    expect(text).toMatch(/return \(f_\d+, c\)|let f_\d+ ← f \(\)/)
  })

  it("a recursive backward function is a `partial_fixpoint` whose recursive call is settled", () => {
    const text = declText("countdown")
    expect(text).toContain("TsLean.Backward.settle")
    expect(text.trimEnd().endsWith("partial_fixpoint")).toBe(true)
    expect(emitted("countdown").recursive).toBe(true)
  })

  it("the oracle answers a refused entry for a backward function (the protocol has no post-state)", () => {
    const entry = translation.oracle.find((o) => o.key === `v:${REL}#bump`)!
    expect(entry.refused).toBe("backward function: the tsl-oracle protocol answers no post-state (EL-COMP-009 §7.2, ADR-EL-014)")
    expect(translation.oracle.find((o) => o.key === `v:${REL}#useBump`)!.refused).toBeNull()
    const oracleFile = Object.entries(translation.files).find(([path]) => path.endsWith("/Oracle.lean") && path.split("/").length > 2)![1]
    expect(oracleFile).toContain(`no oracle for v:${REL}#bump: backward function: the tsl-oracle protocol answers no post-state`)
  })

  it("is deterministic", () => {
    expect(translate([MODULE]).files).toEqual(translation.files)
  })
})

describe("backward mode: what stays refused", () => {
  it("row 9: a written parameter that is not proven uniquely owned is TSL-E501, naming the parameter and the rule", () => {
    const r = refusal("bumpShared")
    expect(r.code).toBe("TSL-E501")
    expect(r.detail).toContain("`c`")
    expect(r.detail).toContain("not proven uniquely owned at every call site (spec 007 §4 R-UniqueParam)")
  })

  it("row 9 (variant): a function with no ownership facts at all is refused the same way", () => {
    const m = moduleOf(REL, { types: TYPES, functions: [fn("bump", C, NUM, [bumpCounter("c"), ret(cn("c"))], { mutates: ["c"], owned: null })] })
    const o = translate([m]).declarations.get(`v:${REL}#bump`)!
    expect(o.status === "refused" && o.code).toBe("TSL-E501")
  })

  it("row 10: a written parameter that escapes is TSL-E501, naming the parameter and spec 007 §3", () => {
    const r = refusal("bumpEscaping")
    expect(r.code).toBe("TSL-E501")
    expect(r.detail).toContain("`c`")
    expect(r.detail).toContain("escapes (spec 007 §3)")
  })

  it("row 11: a write into an element of a mutated array parameter is TSL-E500 (unchanged)", () => {
    expect(refusal("setElement").code).toBe("TSL-E500")
    expect(refusal("setElement").detail).toContain("`xs[i] = v`")
  })

  it("row 12: the write-back target declared outside an enclosing try is TSL-E505", () => {
    const r = refusal("useTry")
    expect(r.code).toBe("TSL-E505")
    expect(r.detail).toContain("`c`")
  })

  it("row 16: a forward function that passes its own parameter at a mutated position is TSL-E501 (its update would not reach its caller)", () => {
    const r = refusal("passThrough")
    expect(r.code).toBe("TSL-E501")
    expect(r.detail).toContain("not itself a backward function over it")
  })

  it("row 19: a call of a backward function inside a lambda would write back to the enclosing scope: TSL-E500", () => {
    const r = refusal("lambdaWriteBack")
    expect(r.code).toBe("TSL-E500")
    expect(r.detail).toContain("inside a lambda")
    expect(r.detail).toContain("`c`")
  })

  it("row 19 (variant): a call of a backward function inside a lambda that writes back to the lambda's own parameter is TSL-E500 too", async () => {
    const r = refusal("lamParamBump")
    expect(r.code).toBe("TSL-E500")
    expect(r.detail).toContain("a parameter of the lambda")
    expect(r.detail).toContain("`x`")
    // What the refusal protects: JavaScript updates the caller's object (Lean would update the lambda's copy: 0).
    expect((await node()).lamParamBump!()).toBe(1)
  })

  it("row 20: a mutated argument that is an array element has no write-back: TSL-E500", () => {
    const r = refusal("bumpElement")
    expect(r.code).toBe("TSL-E500")
    expect(r.detail).toContain("array element")
  })

  it("row 21: a lambda that can throw, built before a write to a mutated parameter, is TSL-E500 (it would carry the creation-time post-state)", async () => {
    for (const name of ["lamLate", "lamLate2", "lamLoop", "lamCarry", "lamInside", "lamBackward", "lamBranchThen", "lamBranchElse", "lamSwitch"]) {
      const r = refusal(name)
      expect(r.code, name).toBe("TSL-E500")
      expect(r.detail, name).toContain("a lambda that can throw is built inside a backward function before a write to its mutated parameter `c`")
    }
    // What the refusal protects: Node keeps the mutation made after the closure is built (a Lean closure would carry 0, 0 and 1).
    const js = await node()
    const thrown = { lamLate: "z", lamLate2: "y", lamLoop: "w", lamCarry: "w", lamInside: "q", lamBackward: "x", lamBranchThen: "z", lamBranchElse: "z", lamSwitch: "z" }
    for (const [name, expected] of [["lamLate", 5], ["lamLate2", 5], ["lamLoop", 2], ["lamCarry", 2], ["lamInside", 1], ["lamBackward", 5], ["lamBranchThen", 5], ["lamBranchElse", 5], ["lamSwitch", 5]] as const) {
      const c = { n: 0 }
      expect(observe(js[name]!, c).thrown, name).toBe(thrown[name])
      expect(c.n, name).toBe(expected)
    }
  })

  it("row 21 (limits): a lambda that cannot throw, or one built after the last write, is not refused", () => {
    for (const name of ["lamPureLate", "lamAfter", "lamIfAfter", "lambdaThrow", "lambdaRet"]) expect(outcome(name).status, name).toBe("emitted")
  })

  it("row 28: a call passing the same local, or a place inside another, at two mutated positions is TSL-E500; disjoint places are not", () => {
    for (const name of ["alias", "nested", "alias3"]) {
      const r = refusal(name)
      expect(r.code, name).toBe("TSL-E500")
      expect(r.detail, name).toContain("overlapping places")
    }
    expect(refusal("alias").detail).toContain("`c` and `c`")
    expect(refusal("nested").detail).toContain("`o` and `o.inner`")
    // The callee itself is a perfectly good backward function; only the call site is refused (and so is its user: TSL-E507 is for users of a refused callee).
    expect(outcome("twoWrites").status).toBe("emitted")
    expect(outcome("usePair").status).toBe("emitted")
  })

  it("row 31: a lambda that can throw, built before a CALL of a backward function that writes the mutated parameter back, is TSL-E500 (review)", async () => {
    const r = refusal("lamBumpLate")
    expect(r.code).toBe("TSL-E500")
    expect(r.detail).toContain("a lambda that can throw is built inside a backward function before a write to its mutated parameter `c`")
    // What the refusal protects: Node throws with the write-back already made.
    const c = { n: 0 }
    expect(observe((await node()).lamBumpLate!, c).thrown).toBe("z")
    expect(c.n).toBe(1)
  })

  it("row 33: a mutated argument read through an optional chain has no write-back: TSL-E500 (review)", () => {
    const r = refusal("setVOpt")
    expect(r.code).toBe("TSL-E500")
    expect(r.detail).toContain("optional chain")
  })

  it("row 29: an effect summary that writes something that is not a parameter is TSL-E501", () => {
    const m = moduleOf(REL, { types: TYPES, functions: [fn("stray", C, NUM, [ret(lit(0))], { mutates: ["zz"], owned: ["zz"] })] })
    const o = translate([m]).declarations.get(`v:${REL}#stray`)!
    expect(o.status === "refused" && o.code).toBe("TSL-E501")
    expect(o.status === "refused" && o.detail).toContain("which is not a parameter")
  })

  it("a user of a refused backward function is refused with it (TSL-E507), never emitted against a forward shape", () => {
    const m = moduleOf(REL, {
      types: TYPES,
      functions: [fn("bump", C, NUM, [bumpCounter("c"), ret(cn("c"))], { mutates: ["c"], owned: [] }), FUNCTIONS.find((f) => f.name === "useBump")!],
    })
    const o = translate([m]).declarations.get(`v:${REL}#useBump`)!
    expect(o.status).toBe("refused")
    expect(o.status === "refused" && o.code).toBe("TSL-E507")
  })
})

/** `#guard`s about what a call computes, in the Lean of the translation. */
const guardOf = (call: string, test: string): string => `#guard (match (${call}).run with | ${test} | _ => false)`

describe("backward mode: the translation agrees with Node in the real Lean compiler", () => {
  const header = (): string => HEADER([MODULE]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")
  const prelude = [
    `open ${namespacePrefix(REL)}`,
    "def s (x : String) : JsString := JsString.ofUtf16 x",
    "def n (k : Int) : JsNum := JsNum.int k",
    "def counter (k : Int) : Record_Counter := { n := n k }",
  ]

  it("rows 1-4 and 8: the caller sees the update (results and write-backs), and a fresh argument has none", { timeout: 600000 }, async () => {
    const js = await node()
    const guards: string[] = []
    const ok = (call: string, expected: unknown): number => guards.push(guardOf(call, `some (.ok v) => v == n (${expected})`))
    // Row 1: bump(c) with c.n = 41 returns 42 and leaves c.n = 42, so `c.n + r` is 84.
    expect(js.useBump!()).toBe(84)
    ok("useBump (ε := Empty)", js.useBump!())
    // Row 2: o.inner.v after setInner(o).
    expect(js.useSetInner!()).toBe(7)
    ok("useSetInner (ε := Empty)", js.useSetInner!())
    expect(js.useSetV!()).toBe(7)
    ok("useSetV (ε := Empty)", js.useSetV!())
    // Row 3: both parameters, the result ignored.
    expect(js.useSetBoth!()).toBe(1020)
    ok("useSetBoth (ε := Empty)", js.useSetBoth!())
    // Row 4: a fresh allocation: bump({ n: 1 }) is 2.
    expect(js.useFresh!()).toBe(2)
    ok("useFresh (ε := Empty)", js.useFresh!())
    // Row 8: twice(c) calls bump twice on its own parameter; the caller sees c.n = 7 and the result 7.
    expect(js.useTwice!()).toBe(707)
    ok("useTwice (ε := Empty)", js.useTwice!())
    // Row 17: the recursion decrements the caller's parameter down to zero.
    for (const k of [0, 3]) {
      const c = { n: k }
      js.countdown!(c)
      guards.push(guardOf(`countdown (ε := Empty) (counter (${k}))`, `some (.ok (_, p)) => p.n == n (${c.n})`))
    }
    // The callee itself, on several inputs: the result and the post-state of the parameter.
    for (const k of [0, 41, -5]) {
      const c = { n: k }
      const r = js.bump!(c) as number
      guards.push(guardOf(`bump (ε := Empty) (counter (${k}))`, `some (.ok (v, p)) => v == n (${r}) && p.n == n (${c.n})`))
    }
    {
      const a = { n: 1 }
      const b = { n: 2 }
      js.setBoth!(a, b)
      guards.push(guardOf("setBoth (ε := Empty) (counter 1) (counter 2)", `some (.ok (v, (p, q))) => v == n 0 && p.n == n ${a.n} && q.n == n ${b.n}`))
    }
    {
      const o = { inner: { v: 1 } }
      js.setInner!(o)
      guards.push(guardOf("setInner (ε := Empty) { inner := { v := n 1 } }", `some (.ok (_, p)) => p.inner.v == n ${o.inner.v}`))
    }
    // The proof that the caller sees the update (T-P3-05): the settled call of `bump` on 41 is the pair (42, {n := 42}),
    // and `useBump` is therefore 42 + 42. A fact about the model, not a computation by `#guard`.
    const proof = [
      "example : run (useBump (ε := Empty)) = some (.ok (n 84)) := by",
      "  simp [useBump, bump, TsLean.Backward.run_settle_ok, n, counter]",
      "  rfl",
    ]
    const text = [header(), moduleText(MODULE).join("\n"), ...prelude, ...guards, ...proof].join("\n")
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(guards.length).toBeGreaterThan(10)
  })

  it("post-state on the throw path: rows 5, 6, 7, 13, 14 and 15 (JavaScript preserves a partial mutation)", { timeout: 600000 }, async () => {
    const js = await node()
    const guards: string[] = []
    const throwsWith = (call: string, thrown: string, n: number): number =>
      guards.push(guardOf(call, `some (.error (.thrown (.str t, p))) => t == s "${thrown}" && p.n == n (${n})`))
    // Row 5: bumpThenThrow(c) throws "x" with c.n = 1; `outer` is a backward caller and rethrows with its own post-state.
    {
      const c = { n: 0 }
      const seen = observe(js.outer!, c)
      expect([seen.thrown, c.n]).toEqual(["x", 1])
      throwsWith("outer (counter 0)", "x", c.n)
      const d = { n: 40 }
      expect(observe(js.bumpThenThrow!, d).thrown).toBe("x")
      throwsWith("bumpThenThrow (counter 40)", "x", d.n)
    }
    // Row 6: a throw from a FORWARD callee after a mutation: the post-state is the mutated value.
    {
      const c = { n: 1 }
      expect([observe(js.bumpThenFail!, c).thrown, c.n]).toEqual(["y", 6])
      throwsWith("bumpThenFail (counter 1)", "y", c.n)
    }
    // Row 7: a mutation inside a loop, then a throw from the loop body: the value at the throw.
    {
      const c = { n: 0 }
      expect([observe(js.loopThrow!, c).thrown, c.n]).toEqual(["stop", 3])
      throwsWith("loopThrow (counter 0)", "stop", c.n)
      // The loop is left by its test before the throw (n = -20 needs 10 iterations, never reaching 3 from below).
      const d = { n: -20 }
      expect(observe(js.loopThrow!, d)).toEqual({ value: undefined })
      guards.push(guardOf("loopThrow (counter (-20))", `some (.ok (_, p)) => p.n == n (${d.n})`))
    }
    // Row 13: a `try` inside a backward function: the handler returns 9 and the post-state is the entry value.
    {
      const c = { n: 0 }
      expect(observe(js.guarded!, c).value).toBe(9)
      guards.push(guardOf("guarded (counter 0)", `some (.ok (v, p)) => v == n 9 && p.n == n (${c.n})`))
    }
    // Row 14: a `return` from inside a loop leaves with the post-state at that point.
    {
      const c = { n: 0 }
      expect(observe(js.returnFromLoop!, c).value).toBe(4)
      guards.push(guardOf("returnFromLoop (ε := Empty) (counter 0)", `some (.ok (v, p)) => v == n 4 && p.n == n (${c.n})`))
    }
    // Row 18: a lambda inside a backward function throws with the post-state at its creation.
    {
      const c = { n: 0 }
      expect([observe(js.lambdaThrow!, c).thrown, c.n]).toEqual(["z", 1])
      throwsWith("lambdaThrow (counter 0)", "z", c.n)
    }
    // Row 22: a throwing lambda built after the last write carries the final post-state.
    {
      const c = { n: 0 }
      expect([observe(js.lamAfter!, c).thrown, c.n]).toEqual(["y", 6])
      throwsWith("lamAfter (counter 0)", "y", c.n)
    }
    // Row 22, in a branch: built after the branch's own write, nothing written after it.
    {
      const c = { n: 0 }
      expect([observe(js.lamIfAfter!, c).thrown, c.n]).toEqual(["y", 1])
      throwsWith("lamIfAfter (counter 0)", "y", c.n)
    }
    // Row 15: a forward caller lets the throw through (the post-state has nobody to reach).
    expect(observe(js.useThrow!).thrown).toBe("x")
    guards.push(guardOf("useThrow", `some (.error (.thrown (.str t))) => t == s "x"`))
    // A model fault carries no post-state: it is not rethrown with one.
    const text = [header(), moduleText(MODULE).join("\n"), ...prelude, ...guards].join("\n")
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(guards.length).toBe(11)
  })

  it("rows 23-27 and 28 (control): lambdas, an optional `return;`, backward calls in a loop condition and a loop `let`, disjoint places", { timeout: 600000 }, async () => {
    const js = await node()
    const guards: string[] = []
    const ok = (call: string, expected: unknown): number => guards.push(guardOf(call, `some (.ok v) => v == n (${expected})`))
    // Row 23: a lambda that cannot throw, built before a write: f() + c.n = 5 + 1, post-state 1.
    {
      const c = { n: 0 }
      const r = js.lamPureLate!(c) as number
      expect(r).toBe(6)
      guards.push(guardOf("lamPureLate (ε := Empty) (counter 0)", `some (.ok (v, p)) => v == n (${r}) && p.n == n (${c.n})`))
    }
    // Row 24: a lambda's `return` is its own: the result pairs with the post-state once, at the function's return.
    {
      const c = { n: 0 }
      const r = js.lambdaRet!(c) as number
      expect(r).toBe(6)
      guards.push(guardOf("lambdaRet (ε := Empty) (counter 0)", `some (.ok (v, p)) => v == n (${r}) && p.n == n (${c.n})`))
    }
    // Row 25: `return;` with an optional result is `none`, and the post-state is the mutated one.
    {
      const c = { n: 4 }
      expect(js.optRet!(c)).toBeUndefined()
      guards.push(guardOf("optRet (ε := Empty) (counter 4)", `some (.ok (v, p)) => v.isNone && p.n == n (${c.n})`))
    }
    // Row 26: bump(c) < 4 as a loop condition: the write-back reaches the next test and the loop body: n = 4, i = 3.
    expect(js.whileCond!()).toBe(403)
    ok("whileCond (ε := Empty)", js.whileCond!())
    // Row 27: `const r = bump(c)` in a loop body: s = 1 + 2 + 3, c.n = 3.
    expect(js.loopLet!()).toBe(603)
    ok("loopLet (ε := Empty)", js.loopLet!())
    // Row 28 (control): disjoint places of one local are both written back.
    expect(js.usePair!()).toBe(12)
    ok("usePair (ε := Empty)", js.usePair!())
    // Row 28 (what the refusal protects): one object reached twice is 11 in JavaScript; two write-backs would give 10.
    expect(js.alias!()).toBe(11)
    expect(js.nested!()).toBe(11)
    expect(js.alias3!()).toBe(101)
    const text = [header(), moduleText(MODULE).join("\n"), ...prelude, ...guards].join("\n")
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(guards.length).toBe(6)
  })

  it("rows 30 and 32 (review): mutated parameters not first and not adjacent; a write to an unrelated local after a throwing lambda is not refused", { timeout: 600000 }, async () => {
    const js = await node()
    const guards: string[] = []
    // Row 30: `mix(q, 5, p)` writes q (position 0) and p (position 2); `onlyB(p, q)` writes only q (position 1).
    const mix = js.useMix!() as number
    expect(mix).toBe(501007)
    guards.push(guardOf("useMix (ε := Empty)", `some (.ok v) => v == n (${mix})`))
    const only = js.useOnlyB!() as number
    expect(only).toBe(1099)
    guards.push(guardOf("useOnlyB (ε := Empty)", `some (.ok v) => v == n (${only})`))
    // Row 32: Node throws "z" with the mutation made before the lambda: n = 1.
    const c = { n: 0 }
    expect(observe(js.lamLocalWrite!, c).thrown).toBe("z")
    guards.push(guardOf("lamLocalWrite (counter 0)", `some (.error (.thrown (.str t, p))) => t == s "z" && p.n == n (${c.n})`))
    expect(c.n).toBe(1)
    const result = await lean([header(), moduleText(MODULE).join("\n"), ...prelude, ...guards].join("\n"))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that contradicts Node fails (the throw path carries the mutated value, not the entry value)", { timeout: 600000 }, async () => {
    const wrong = [...prelude, guardOf("outer (counter 0)", `some (.error (.thrown (.str t, p))) => t == s "x" && p.n == n 0`)]
    const result = await lean([header(), moduleText(MODULE).join("\n"), ...wrong].join("\n"))
    expect(result.status).not.toBe(0)
  })
})
