import { describe, expect, it } from "vitest"
import type { FlowRule, TsirExpr, TsirFunction, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { FLOW_RULES, RESULT_LOCAL } from "@ts-lean/tsir"
import { encodeFunction } from "../src/encode.ts"
import { solveQueries } from "../src/solve.ts"
import { SOLVER_TEST_TIMEOUT_MS, SOLVER_TIMEOUT_MS } from "./support/solver-bound.ts"

/* T-FLOW-09 (D-02 Decision 3): the encoder checks sort agreement at EVERY flow site `functionFlows` enumerates,
 * not at `let`, `assign` and `return` only. One mismatch/control pair per `FlowRule`, at the encoder's interface
 * (`encodeFunction` on a synthetic module): the mismatch puts `flow <rule> at <path>: value sort <a> differs
 * from <b>` in `EncodeResult.unsupported`, the control (same shape, matching sorts) puts no `flow` entry there. */

const SP = { file: "m.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const REC: TsirType = { k: "ref", decl: "t:m#R" } as TsirType
const NUMS: TsirType = { k: "array", elem: NUM, readonly: false }
const fnOf = (params: TsirType[], result: TsirType): TsirType => ({ k: "fn", params, result, throws: null })

const JS_NUM = "JsNum"
const SEQ_STR = "(Seq (_ BitVec 16))"

const e = (k: string, fields: Record<string, unknown>, type: TsirType): TsirExpr => ({ k, ...fields, type, span: SP }) as unknown as TsirExpr
const x = e("var", { ref: "l:x" }, NUM)
const s = e("var", { ref: "l:s" }, STR)
const one = e("lit", { value: 1 }, NUM)
const ensures = [e("num", { op: "eq", args: [e("var", { ref: RESULT_LOCAL }, NUM), one] }, BOOL)]
const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value }) as TsirStmt
const stmtExpr = (expr: TsirExpr): TsirStmt => ({ k: "expr", expr }) as TsirStmt
const letOf = (id: string, type: TsirType, init: TsirExpr, mutable = false): TsirStmt => ({ k: "let", id: `l:${id}`, name: id, type, mutable, init }) as TsirStmt

interface Shape {
  readonly body: readonly TsirStmt[]
  readonly result?: TsirType
  readonly throws?: TsirType | null
  readonly ensures?: readonly TsirExpr[]
}

function moduleOf(shape: Shape): TsirModule {
  const effects = { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }
  const params = [
    { id: "l:x", name: "x", type: NUM },
    { id: "l:s", name: "s", type: STR },
  ]
  const probe = { id: "v:m#probe", name: "probe", exported: true, typeParams: [], params, result: shape.result ?? NUM, throws: shape.throws ?? null, effects, ownership: null, specs: shape.ensures === undefined ? null : { requires: [], ensures: shape.ensures }, span: SP, body: shape.body }
  const callee = { id: "v:m#g", name: "g", exported: false, typeParams: [], params: [{ id: "l:n", name: "n", type: NUM }], result: NUM, throws: null, effects, ownership: null, specs: null, span: SP, body: [ret(e("var", { ref: "l:n" }, NUM))] }
  return {
    path: "m.ts",
    types: [{ k: "record", id: "t:m#R", name: "R", fields: [{ name: "a", type: NUM, optional: false }], exact: true }],
    functions: [probe, callee] as unknown as TsirFunction[],
    constants: [],
    externals: [],
    assumptions: [],
  } as unknown as TsirModule
}

const flowEntries = (shape: Shape): string[] => encodeFunction(moduleOf(shape), "probe", 3).unsupported.filter((u) => u.startsWith("flow "))

interface Case {
  readonly rule: FlowRule
  /** The shape with a value of the wrong sort (the string `s`, or `x` where a string is the target). */
  readonly mismatch: Shape
  /** The expected entry, exactly. */
  readonly entry: string
  /** The same shape with a value of the right sort. */
  readonly control: Shape
}

const mismatchEntry = (rule: FlowRule, path: string, from = SEQ_STR, to = JS_NUM): string => `flow ${rule} at ${path}: value sort ${from} differs from ${to}`
const lambdaOf = (body: TsirExpr, result: TsirType = NUM): TsirExpr => e("lambda", { params: [], body, captures: [] }, fnOf([], result))
const objectOf = (value: TsirExpr): TsirExpr => e("object", { decl: "t:m#R", fields: [{ name: "a", value }] }, REC)
const arrayOf = (value: TsirExpr): TsirExpr => e("array", { items: [{ k: "item", value }] }, NUMS)

const CASES: readonly Case[] = [
  {
    rule: "declared",
    mismatch: { body: [letOf("y", NUM, s), ret(x)] },
    entry: mismatchEntry("declared", "body[0].init"),
    control: { body: [letOf("y", NUM, x), ret(x)] },
  },
  {
    rule: "place",
    mismatch: { body: [letOf("y", NUM, x, true), { k: "assign", target: { k: "local", local: "l:y" }, value: s } as TsirStmt, ret(x)] },
    entry: mismatchEntry("place", "body[1].value"),
    control: { body: [letOf("y", NUM, x, true), { k: "assign", target: { k: "local", local: "l:y" }, value: x } as TsirStmt, ret(x)] },
  },
  {
    rule: "result",
    mismatch: { body: [ret(s)] },
    entry: mismatchEntry("result", "body[0].value"),
    control: { body: [ret(x)] },
  },
  {
    rule: "thrown",
    mismatch: { body: [{ k: "throw", value: s } as TsirStmt], throws: NUM },
    entry: mismatchEntry("thrown", "body[0].value"),
    control: { body: [{ k: "throw", value: x } as TsirStmt], throws: NUM },
  },
  {
    rule: "self",
    mismatch: { body: [ret(e("cond", { test: e("eq", { strict: true, negate: false, l: x, r: x }, BOOL), then: x, else: s }, NUM))] },
    entry: mismatchEntry("self", "body[0].value.else"),
    control: { body: [ret(e("cond", { test: e("eq", { strict: true, negate: false, l: x, r: x }, BOOL), then: x, else: x }, NUM))] },
  },
  {
    rule: "castTo",
    mismatch: { body: [ret(e("assumeCast", { arg: x, to: STR, assumption: "a:m#1" }, NUM))] },
    entry: mismatchEntry("castTo", "body[0].value.arg", JS_NUM, SEQ_STR),
    control: { body: [ret(e("assumeCast", { arg: x, to: NUM, assumption: "a:m#1" }, NUM))] },
  },
  {
    rule: "slot",
    mismatch: { body: [letOf("r", REC, objectOf(s)), ret(x)] },
    entry: mismatchEntry("slot", "body[0].init.fields.a"),
    control: { body: [letOf("r", REC, objectOf(x)), ret(x)] },
  },
  {
    rule: "element",
    mismatch: { body: [letOf("xs", NUMS, arrayOf(s)), ret(x)] },
    entry: mismatchEntry("element", "body[0].init.items[0]"),
    control: { body: [letOf("xs", NUMS, arrayOf(x)), ret(x)] },
  },
  {
    rule: "parameter",
    mismatch: { body: [stmtExpr(e("call", { callee: "v:m#g", args: [s] }, NUM)), ret(x)] },
    entry: mismatchEntry("parameter", "body[0].expr.args[0]"),
    control: { body: [stmtExpr(e("call", { callee: "v:m#g", args: [x] }, NUM)), ret(x)] },
  },
]

describe("the encoder checks sort agreement at every flow site (T-FLOW-09)", () => {
  it("has one case per FlowRule", () => {
    expect(CASES.map((c) => c.rule).sort()).toEqual([...FLOW_RULES].sort())
  })

  for (const c of CASES) {
    it(`${c.rule}: a mismatched sort is reported at its path, the matched control is not`, () => {
      expect(flowEntries(c.mismatch)).toEqual([c.entry])
      expect(flowEntries(c.control)).toEqual([])
    })
  }

  it("a logic operand: both operands of `||` and the right operand of `&&` land at the expression's type", () => {
    const logic = (op: "and" | "or", l: TsirExpr, r: TsirExpr): Shape => ({ body: [ret(e("logic", { op, l, r }, NUM))] })
    expect(flowEntries(logic("or", x, s))).toEqual([mismatchEntry("self", "body[0].value.r")])
    expect(flowEntries(logic("or", s, x))).toEqual([mismatchEntry("self", "body[0].value.l")])
    expect(flowEntries(logic("and", x, s))).toEqual([mismatchEntry("self", "body[0].value.r")])
    // `a && b` yields `a` only when it is falsy, a primitive: the left operand of `&&` is no flow.
    expect(flowEntries(logic("and", s, x))).toEqual([])
    expect(flowEntries(logic("or", x, x))).toEqual([])
  })

  it("a lambda's result lands at the callback's own result type", () => {
    const lambda = (body: TsirExpr): Shape => ({ body: [letOf("f", fnOf([], NUM), lambdaOf(body)), ret(x)] })
    expect(flowEntries(lambda(s))).toEqual([mismatchEntry("result", "body[0].init.body")])
    expect(flowEntries(lambda(x))).toEqual([])
  })

  it("an array item inside a record slot and a record slot inside an array are both sites", () => {
    const nested = e("object", { decl: "t:m#R", fields: [{ name: "a", value: e("array", { items: [{ k: "item", value: s }] }, NUMS) }] }, REC)
    // the array literal's value (an array of num) lands at slot `a: num` too: two defects, two entries
    const entries = flowEntries({ body: [letOf("r", REC, nested), ret(x)] })
    expect(entries).toEqual([mismatchEntry("slot", "body[0].init.fields.a", "(Seq JsNum)", JS_NUM), mismatchEntry("element", "body[0].init.fields.a.items[0]")])
  })

  it("a site with no sort on either side is not reported here (it is reported where the value is used)", () => {
    const OPT: TsirType = { k: "option", some: NUM, none: "undef" }
    expect(flowEntries({ body: [letOf("o", OPT, s), ret(x)] })).toEqual([])
    expect(flowEntries({ body: [letOf("n", NUM, e("var", { ref: "l:o" }, OPT)), ret(x)] })).toEqual([])
  })

  it("each mismatched site is its own entry: two sites of one rule are two entries, in source order", () => {
    const cond = e("eq", { strict: true, negate: false, l: x, r: x }, BOOL)
    const branch = { k: "if", cond, then: [ret(s)], else: [ret(s)] } as unknown as TsirStmt
    expect(flowEntries({ body: [branch] })).toEqual([mismatchEntry("result", "body[0].then[0].value"), mismatchEntry("result", "body[0].else[0].value")])
  })

  it("expression forms with no single term stay unsupported where no site can say so", () => {
    const UNION: TsirType = { k: "union", members: [NUM, STR] } as unknown as TsirType
    const test = e("eq", { strict: true, negate: false, l: x, r: x }, BOOL)
    // arms of two sorts against a type without a sort: no `self` site has both sorts, and no `ite` can be built
    const cond = e("cond", { test, then: e("var", { ref: "l:x" }, NUM), else: e("var", { ref: "l:s" }, STR) }, UNION)
    expect(encodeFunction(moduleOf({ body: [stmtExpr(cond), ret(x)] }), "probe", 3).unsupported).toEqual([expect.stringContaining("branches of different sorts")])
    // a cast to a type outside the subset
    const OPT: TsirType = { k: "option", some: NUM, none: "undef" }
    const cast = e("assumeCast", { arg: e("var", { ref: "l:x" }, NUM), to: OPT, assumption: "a:m#1" }, OPT)
    expect(encodeFunction(moduleOf({ body: [stmtExpr(cast), ret(x)] }), "probe", 3).unsupported).toEqual([expect.stringContaining("type assertion outside the encoded subset")])
  })

  it("a mismatched return builds no equation between the sorts, so the script stays well-sorted", () => {
    expect(encodeFunction(moduleOf({ body: [ret(s)] }), "probe", 3).script).not.toContain("(= result")
    expect(encodeFunction(moduleOf({ body: [ret(x)] }), "probe", 3).script).toContain("(= result")
  })

  it("a body whose flows cannot be enumerated is unsupported, never silently unchecked", () => {
    const assignUnknown = { k: "assign", target: { k: "local", local: "l:nowhere" }, value: x } as unknown as TsirStmt
    const encoded = encodeFunction(moduleOf({ body: [assignUnknown, ret(x)] }), "probe", 3)
    expect(encoded.unsupported.filter((u) => u.startsWith("flow enumeration failed"))).toHaveLength(1)
    expect(encoded.script).toContain("(assert bound-exceeded)")
  })

  it("a call into another module is unsupported as a call, and the other sites are still checked (T-P6-700)", () => {
    const call = (callee: string): TsirExpr => e("call", { callee, args: [x, s] }, NUM)
    expect(encodeFunction(moduleOf({ body: [ret(call("v:other.ts#h"))] }), "probe", 3).unsupported.filter((u) => /flow|call/.test(u))).toEqual(["call to v:other.ts#h"])
    expect(flowEntries({ body: [letOf("r", REC, objectOf(s)), ret(call("v:other.ts#h"))] })).toHaveLength(1)
    // One of this module that nothing declares is an error of ours.
    expect(flowEntries({ body: [ret(call("v:m.ts#h"))] })).toEqual(["flow enumeration failed: ts-lean internal error: call of unknown function v:m.ts#h"])
  })

  it("the encoded term's own sort is checked too: a type that lies about its term is a flow entry", () => {
    // `x < 1` is typed num but encodes to Bool; its result site is num
    const lying = e("num", { op: "lt", args: [x, e("lit", { value: 1 }, NUM)] }, NUM)
    expect(flowEntries({ body: [ret(lying)] })).toEqual([mismatchEntry("result", "body[0].value", "Bool", JS_NUM)])
  })

  it("a function whose only defect is a mismatched record slot or array item has no BOUNDED verdict", async () => {
    // returns 1 on every path and ensures __result === 1: without the unsupported entry this would be BOUNDED
    for (const body of [[letOf("r", REC, objectOf(s)), ret(one)], [letOf("xs", NUMS, arrayOf(s)), ret(one)]]) {
      const module = moduleOf({ body, ensures })
      const encoded = encodeFunction(module, "probe", 3)
      expect(encoded.unsupported.some((u) => u.startsWith("flow "))).toBe(true)
      expect(encoded.script).toContain("(assert bound-exceeded)")
      const verdicts = await solveQueries(module, "probe", 3, { timeoutMs: SOLVER_TIMEOUT_MS })
      expect(verdicts.length).toBeGreaterThan(0)
      expect(verdicts.map((v) => v.kind)).not.toContain("bounded")
    }
  }, SOLVER_TEST_TIMEOUT_MS)

  it("the control for that guard is BOUNDED, so the guard has teeth: only the mismatched sort changes the verdict", async () => {
    const kinds = async (init: TsirExpr) => (await solveQueries(moduleOf({ body: [letOf("y", NUM, init), ret(one)], ensures }), "probe", 3, { timeoutMs: SOLVER_TIMEOUT_MS })).map((v) => v.kind)
    expect(await kinds(x)).toContain("bounded")
    expect(await kinds(s)).not.toContain("bounded")
  }, SOLVER_TEST_TIMEOUT_MS)

  it("the former statement-level checks are flow entries now: let, assign and return keep their coverage", () => {
    expect(flowEntries({ body: [letOf("y", NUM, s), ret(x)] })).toHaveLength(1)
    expect(flowEntries({ body: [ret(s)] })).toHaveLength(1)
  })
})
