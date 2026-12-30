import { readFileSync, readdirSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { FIELD_ROLES, SCHEMA_VERSION, FIELD_SHAPES, NO_LIBRARY_FACTS, constantFlows, decodeTsirModule, exprParts, fieldShape, flowRules, functionFlows, programFlowContext, programFlows, stmtParts, typeTable } from "../src/index.ts"
import type { DeclFlows, FlowRule, FlowSite, LibraryFlowFacts, ProgramFlowContext, TsirConst, TsirExpr, TsirFunction, TsirProgram, TsirStmt, TsirType, TsirTypeDecl } from "../src/index.ts"
import { BOOL, BOOM, NUM, blockHosts, fieldPositions, lit, local, meta, roleFieldPaths, span } from "./support/positions.ts"

/* T-FLOW-03 (D-02 Decisions 3 and 4): `programFlows` / `functionFlows` /
 * `constantFlows` enumerate every flow site of a declaration with its target.
 * The sweep below is derived from FIELD_ROLES through the T-FLOW-02 position
 * tables: every non-`data` field of every kind, placed alone under every block
 * host, is enumerated exactly once with the expected rule and target (or, for
 * an operand, not at all). */

const STR: TsirType = { k: "str" }
const REC: TsirType = { k: "ref", decl: "t:r" as never }
const rec = (id: string): TsirType => ({ k: "ref", decl: id as never })
const arrayOf = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false })
const optionOf = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
const fnType = (params: TsirType[], result: TsirType): TsirType => ({ k: "fn", params, result, throws: null })

const probe: TsirExpr = { k: "var", ref: local("probe"), ...meta }
const exprStmt = (expr: TsirExpr): TsirStmt => ({ k: "expr", expr })
const ret = (value: TsirExpr | null): TsirStmt => ({ k: "return", value })
const varOf = (id: string, type: TsirType): TsirExpr => ({ k: "var", ref: local(id), type, span })
const typed = (id: string, type: TsirType) => ({ id: local(id), name: id, type })

const RECORD_R: TsirTypeDecl = { k: "record", id: "t:r" as never, name: "r", fields: [{ name: "a", type: STR, optional: false }, { name: "n", type: BOOL, optional: false }], exact: true }

const tableOf = (decls: readonly TsirTypeDecl[]) => typeTable(decls)
const contextOf = (decls: readonly TsirTypeDecl[], signatures: Readonly<Record<string, readonly TsirType[]>> = {}): ProgramFlowContext => ({
  types: tableOf(decls),
  signature: (callee) => signatures[callee],
})

function fn(spec: { params?: ReadonlyArray<{ id: string; type: TsirType }>; result?: TsirType; throws?: TsirType | null; body: readonly TsirStmt[] }): TsirFunction {
  return {
    id: "v:input.ts#probe" as never,
    name: "probe",
    exported: true,
    typeParams: [],
    params: (spec.params ?? []).map((p) => ({ id: p.id as never, name: p.id, type: p.type })),
    result: spec.result ?? NUM,
    throws: spec.throws === undefined ? BOOM : spec.throws,
    effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
    ownership: null,
    body: spec.body,
    span,
    specs: null,
  }
}

const flowsOf = (f: TsirFunction, decls: readonly TsirTypeDecl[] = [RECORD_R], library: LibraryFlowFacts = NO_LIBRARY_FACTS, signatures: Readonly<Record<string, readonly TsirType[]>> = {}): DeclFlows =>
  functionFlows(f, contextOf(decls, signatures), library)

const sitesAt = (flows: DeclFlows, value: TsirExpr): FlowSite[] => flows.sites.filter((s) => s.value === value)
const only = (flows: DeclFlows, value: TsirExpr): FlowSite => {
  const at = sitesAt(flows, value)
  expect(at).toHaveLength(1)
  return at[0] as FlowSite
}

// ---------------------------------------------------------------------------
// The per-field sweep
// ---------------------------------------------------------------------------

type Expect = "none" | { readonly rule: FlowRule; readonly to: (env: Env) => TsirType }

interface Env {
  /** The enclosing result of the host the probe sits in. */
  readonly result: TsirType
  /** The type of the local `v` in this position. */
  readonly v: TsirType
}

const same = (rule: FlowRule, to: TsirType): Expect => ({ rule, to: () => to })
const NUM_ARRAY = arrayOf(NUM)
/** Where the sweep expects the probe: ONE entry per builder in `positions.ts`. Container operands
 * (`object.fields`, `spreadUpdate.fields`, `array.items`, `props.fields`) hold the probe in their ELEMENT record,
 * whose role decides: the container itself is no site. */
const EXPECT: Readonly<Record<string, Expect>> = {
  "stmt.let.init": same("declared", NUM),
  "stmt.assign.target": "none",
  "stmt.assign.value": { rule: "place", to: (env) => env.v },
  "stmt.expr.expr": "none",
  "stmt.if.cond": "none",
  "stmt.if.then": "none",
  "stmt.if.else": "none",
  "stmt.switch.scrutinee": "none",
  "stmt.switch.cases": "none",
  "stmt.switch.default": "none",
  "stmt.forOf.iterable": "none",
  "stmt.forOf.body": "none",
  "stmt.loop.init": "none",
  "stmt.loop.cond": "none",
  "stmt.loop.update": "none",
  "stmt.loop.body": "none",
  "stmt.return.value": { rule: "result", to: (env) => env.result },
  "stmt.throw.value": same("thrown", BOOM),
  "stmt.try.body": "none",
  "stmt.try.handler": "none",
  "stmt.try.finalizer": "none",
  "stmt.genBlock.body": "none",
  "expr.field.obj": "none",
  "expr.index.arr": "none",
  "expr.index.index": "none",
  "expr.call.args": same("parameter", BOOL),
  "expr.libCall.receiver": "none",
  "expr.libCall.args": same("parameter", BOOL),
  "expr.extCall.receiver": "none",
  "expr.extCall.args": same("parameter", BOOL),
  "expr.num.args": "none",
  "expr.strConcat.parts": "none",
  "expr.eq.l": "none",
  "expr.eq.r": "none",
  "expr.rel.l": "none",
  "expr.rel.r": "none",
  "expr.logic.l": same("self", NUM),
  "expr.logic.r": same("self", NUM),
  "expr.not.arg": "none",
  "expr.cond.test": "none",
  "expr.cond.then": same("self", NUM),
  "expr.cond.else": same("self", NUM),
  "expr.object.fields": same("slot", BOOL),
  "expr.spreadUpdate.base": "none",
  "expr.spreadUpdate.fields": same("slot", BOOL),
  "expr.spreadMerge.sources": "none",
  "expr.array.items": same("element", NUM),
  "expr.lambda.body": { rule: "result", to: (env) => env.result },
  "expr.typeTest.arg": "none",
  "expr.assumeCast.arg": same("self", NUM),
  "expr.yieldStar.arg": "none",
  "place.field.base": "none",
  "place.index.base": "none",
  "place.index.index": "none",
  "source.props.fields": same("slot", BOOL),
  "source.spread.value": "none",
  "source.when.test": "none",
  "source.when.then": "none",
  "source.when.else": "none",
  "item.item.value": same("element", NUM),
  "item.spread.value": same("element", NUM_ARRAY),
  "exprField.value": same("slot", BOOL),
  "switchCase.body": "none",
}
// `item.spread.value` lands at the array type itself (spec 005 §6.x `element`), not at its element.

/** The type of the local `v` each builder needs (its places index into it). */
const V_TYPE: Readonly<Record<string, TsirType>> = {
  "stmt.assign.target": NUM_ARRAY,
  "place.field.base": arrayOf(REC),
  "place.index.base": arrayOf(NUM_ARRAY),
  "place.index.index": arrayOf(NUM_ARRAY),
}

/** The builders type every node NUM; the nodes whose type decides a target get the type their kind needs. The
 * probe keeps its identity. */
function retype(node: unknown, probeNode: TsirExpr): unknown {
  if (node === probeNode) return node
  if (Array.isArray(node)) return node.map((x) => retype(x, probeNode))
  if (node === null || typeof node !== "object") return node
  const o = node as Record<string, unknown>
  const out = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, retype(v, probeNode)])) as Record<string, unknown>
  if (o.k === "array" && "items" in o) out.type = NUM_ARRAY
  if ((o.k === "spreadMerge" || o.k === "spreadUpdate") && "type" in o) out.type = REC
  return out
}

interface Host {
  readonly name: string
  readonly wrap: (inner: TsirStmt) => TsirStmt
  /** The result target of a `return` / lambda expression body directly inside. */
  readonly result: TsirType
}
const FN_LAMBDA_RESULT = BOOL
const lambdaStmt = (type: TsirType, inner: TsirStmt): TsirStmt => exprStmt({ k: "lambda", params: [], body: [inner], captures: [], type, span })
const HOSTS: readonly Host[] = [
  { name: "function body", wrap: (s) => s, result: NUM },
  ...blockHosts.map(([name, wrap]): Host => ({ name, wrap, result: NUM })),
  // a lambda whose type IS fn declares its own result; a non-fn lambda inherits the enclosing one
  { name: "fn-typed lambda block body", wrap: (s) => lambdaStmt(fnType([], FN_LAMBDA_RESULT), s), result: FN_LAMBDA_RESULT },
  { name: "non-fn lambda block body", wrap: (s) => lambdaStmt(NUM, s), result: NUM },
]

const flowPaths = fieldPositions.filter((p) => flowRules(p.role).length > 0).map((p) => p.path)

/** Role entries of FIELD_ROLES that are flows, counted without `fieldPositions`. */
const flowEntryCount = Object.entries(FIELD_ROLES)
  .flatMap(([table, entries]) =>
    table === "exprField" || table === "switchCase"
      ? Object.values(entries as Record<string, unknown>)
      : Object.values(entries as Record<string, Record<string, unknown>>).flatMap((roles) => Object.values(roles)),
  )
  .filter((role) => typeof role === "object" && role !== null && "flow" in role).length

function sweepFunction(path: string, host: Host, probeNode: TsirExpr): TsirFunction {
  const position = fieldPositions.find((p) => p.path === path)
  if (position === undefined) throw new Error(`no builder for ${path}`)
  const built = retype(position.build(probeNode), probeNode) as TsirExpr | TsirStmt
  const inner: TsirStmt = position.result === "stmt" ? (built as TsirStmt) : exprStmt(built as TsirExpr)
  return fn({ params: [typed("v", V_TYPE[path] ?? NUM), typed("f", fnType([STR, BOOL], NUM))], body: [host.wrap(inner)] })
}

const FACTS: LibraryFlowFacts = { parameterTypes: () => [STR, BOOL] }
const sweptFlowCases: string[] = []

describe("the per-field sweep (D-02 Decision 8a)", () => {
  it("has an expectation for every non-data field, and no stale one", () => {
    expect(Object.keys(EXPECT).sort()).toEqual([...roleFieldPaths].sort())
    expect(fieldPositions.map((p) => p.path).sort()).toEqual([...roleFieldPaths].sort())
  })

  it("the expectations agree with the role tables: a flow field is expected to be a site, an operand not (containers excepted)", () => {
    const containers = new Set(["expr.object.fields", "expr.spreadUpdate.fields", "expr.array.items", "source.props.fields"])
    for (const { path, role } of fieldPositions) {
      if (containers.has(path)) continue
      expect(EXPECT[path] !== "none", path).toBe(flowRules(role).length > 0)
    }
    expect(flowPaths).toHaveLength(flowEntryCount)
  })

  for (const path of Object.keys(EXPECT)) {
    const expected = EXPECT[path] as Expect
    for (const host of HOSTS) {
      it(`${path} under ${host.name}`, () => {
        if (flowPaths.includes(path)) sweptFlowCases.push(`${path}@${host.name}`)
        const target: TsirExpr = { ...probe }
        const flows = flowsOf(sweepFunction(path, host, target), [RECORD_R], FACTS)
        const at = sitesAt(flows, target)
        if (expected === "none") {
          expect(at, "an operand is no site").toEqual([])
          expect(flows.opaque.filter((o) => o.value === target)).toEqual([])
          expect(flows.targetOf(target)).toBeUndefined()
          return
        }
        expect(at, "enumerated exactly once").toHaveLength(1)
        const site = at[0] as FlowSite
        const env: Env = { result: host.result, v: V_TYPE[path] ?? NUM }
        expect(site.rule).toBe(expected.rule)
        expect(site.to).toEqual(expected.to(env))
        expect(site.checkOnly).toBe(false)
        expect(site.span).toBe(target.span)
        expect(flows.targetOf(target)).toEqual(expected.to(env))
      })
    }
  }

  it("covers every flow field of every kind under every host", () => {
    expect(sweptFlowCases).toHaveLength(flowEntryCount * HOSTS.length)
    expect(new Set(sweptFlowCases).size).toBe(sweptFlowCases.length)
  })

  it("an operand holding a node still enumerates that node's own children", () => {
    const leftArm: TsirExpr = { ...probe }
    const rightArm: TsirExpr = { ...probe }
    const holder: TsirExpr = { k: "cond", test: lit(0), then: leftArm, else: rightArm, ...meta }
    const flows = flowsOf(fn({ body: [exprStmt({ k: "not", arg: holder, ...meta })] }))
    expect(sitesAt(flows, holder)).toEqual([])
    expect(only(flows, leftArm).rule).toBe("self")
    expect(only(flows, rightArm).rule).toBe("self")
  })
})

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

const leaf = (type: TsirType = NUM): TsirExpr => ({ k: "var", ref: local("leaf"), type, span })
const letOf = (id: string, type: TsirType, init: TsirExpr | null): TsirStmt => ({ k: "let", id: local(id), name: id, type, mutable: true, init })
const lambdaOf = (type: TsirType, body: TsirExpr | readonly TsirStmt[]): TsirExpr => ({ k: "lambda", params: [], body, captures: [], type, span })

describe("context inheritance (C01.2: computed only here)", () => {
  it("a fn-typed lambda's return and expression body land at its own result", () => {
    const block = leaf()
    const expression = leaf()
    const flows = flowsOf(fn({ result: STR, body: [exprStmt(lambdaOf(fnType([], BOOL), [ret(block)])), exprStmt(lambdaOf(fnType([], BOOL), expression))] }))
    expect(only(flows, block)).toMatchObject({ rule: "result", to: BOOL })
    expect(only(flows, expression)).toMatchObject({ rule: "result", to: BOOL })
  })

  it("a lambda whose type is not fn inherits the enclosing result, through nesting", () => {
    const outer = leaf()
    const inner = leaf()
    const nested = lambdaOf(NUM, [ret(inner)])
    const flows = flowsOf(fn({ result: STR, body: [exprStmt(lambdaOf(NUM, [ret(outer), exprStmt(nested)]))] }))
    expect(only(flows, outer)).toMatchObject({ rule: "result", to: STR })
    expect(only(flows, inner)).toMatchObject({ rule: "result", to: STR })
    // fn inside non-fn: the fn lambda's own result wins, and a non-fn lambda inside it inherits THAT
    const deep = leaf()
    const flows2 = flowsOf(fn({ result: STR, body: [exprStmt(lambdaOf(NUM, [exprStmt(lambdaOf(fnType([], BOOL), [exprStmt(lambdaOf(NUM, [ret(deep)]))]))]))] }))
    expect(only(flows2, deep)).toMatchObject({ rule: "result", to: BOOL })
  })

  it("throw inside a lambda lands at the function's declared throws; throws: null gives no site", () => {
    const thrown = leaf()
    const flows = flowsOf(fn({ throws: STR, body: [exprStmt(lambdaOf(fnType([], BOOL), [{ k: "throw", value: thrown }]))] }))
    expect(only(flows, thrown)).toMatchObject({ rule: "thrown", to: STR })
    const none = leaf()
    const flowsNull = flowsOf(fn({ throws: null, body: [{ k: "throw", value: none }, exprStmt(lambdaOf(NUM, [{ k: "throw", value: leaf() }]))] }))
    expect(sitesAt(flowsNull, none)).toEqual([])
    expect(flowsNull.sites.filter((s) => s.rule === "thrown")).toEqual([])
  })

  it("a bare return has no value, hence no site", () => {
    expect(flowsOf(fn({ body: [ret(null)] })).sites).toEqual([])
  })
})

describe("logic, cond and assumeCast (self / castTo)", () => {
  const logic = (op: "and" | "or" | "nullish", l: TsirExpr, r: TsirExpr): TsirExpr => ({ k: "logic", op, l, r, type: STR, span })

  it("logic.l is a site for or and nullish and not for a non-boolean and; logic.r always is", () => {
    for (const op of ["or", "nullish"] as const) {
      const l = leaf()
      const r = leaf()
      const flows = flowsOf(fn({ body: [exprStmt(logic(op, l, r))] }))
      expect(only(flows, l)).toMatchObject({ rule: "self", to: STR })
      expect(only(flows, r)).toMatchObject({ rule: "self", to: STR })
    }
    const l = leaf()
    const r = leaf()
    const flows = flowsOf(fn({ body: [exprStmt(logic("and", l, r))] }))
    expect(sitesAt(flows, l)).toEqual([])
    expect(flows.targetOf(l)).toBeUndefined()
    expect(only(flows, r)).toMatchObject({ rule: "self", to: STR })
  })

  it("logic.l under and is a site exactly when it is a boolean and the result is not (T-FLOW-32, C01.26)", () => {
    // `c && p` (`c: boolean`, `p: boolean | undefined`) yields `c` when it is `false`: that value lands at the result.
    const andOf = (l: TsirExpr, type: TsirType): TsirExpr => ({ k: "logic", op: "and", l, r: leaf(type), type, span })
    for (const lType of [BOOL, { k: "lit", value: false } as TsirType, { k: "lit", value: true } as TsirType]) {
      const l = leaf(lType)
      const flows = flowsOf(fn({ body: [exprStmt(andOf(l, optionOf(BOOL)))] }))
      expect(only(flows, l)).toMatchObject({ rule: "self", to: optionOf(BOOL), path: "body[0].expr.l" })
      expect(flows.targetOf(l)).toEqual(optionOf(BOOL))
    }
    // The rule reads the left operand's and the result's kinds only: `false` lands at ANY non-boolean result (here a
    // `num`; a `false | number` union alike, `c && n`). Whether the translator can TEST the left operand there is its
    // own decision: `valueLogic` refuses a landing that is neither the left's Lean type nor an `Option` of it (review F1).
    const toUnion = leaf(BOOL)
    const unionFlows = flowsOf(fn({ body: [exprStmt(andOf(toUnion, NUM))] }))
    expect(only(unionFlows, toUnion)).toMatchObject({ rule: "self", to: NUM })
    // A boolean result: the left operand is already a value of it (and `boolLogic` emits it), no site.
    const same = leaf(BOOL)
    expect(sitesAt(flowsOf(fn({ body: [exprStmt(andOf(same, BOOL))] })), same)).toEqual([])
    // A non-boolean falsy left value (`0`, `""`, `NaN`) is not one constant: still no site, whatever the result.
    for (const [lType, result] of [[NUM, optionOf(NUM)], [STR, optionOf(STR)], [NUM, NUM]] as const) {
      const l = leaf(lType)
      const flows = flowsOf(fn({ body: [exprStmt(andOf(l, result))] }))
      expect(sitesAt(flows, l)).toEqual([])
      expect(flows.targetOf(l)).toBeUndefined()
    }
  })

  it("only the left operand of or and nullish chooses, and no field named `l` does (T-P6-451)", () => {
    const choosing = (e: TsirExpr): readonly string[] => flowsOf(fn({ body: [exprStmt(e)] })).sites.filter((s) => s.choosing === true).map((s) => s.path)
    expect(choosing(logic("or", leaf(), leaf()))).toEqual(["body[0].expr.l"])
    expect(choosing(logic("nullish", leaf(), leaf()))).toEqual(["body[0].expr.l"])
    const and: TsirExpr = { k: "logic", op: "and", l: leaf(BOOL), r: leaf(optionOf(BOOL)), type: optionOf(BOOL), span }
    expect(flowsOf(fn({ body: [exprStmt(and)] })).sites.map((s) => [s.path, s.choosing])).toEqual([["body[0].expr.l", undefined], ["body[0].expr.r", undefined]])
    expect(choosing({ k: "cond", test: leaf(BOOL), then: leaf(), else: leaf(), type: STR, span })).toEqual([])
  })

  it("an `and` whose left operand is itself a flow elsewhere keeps that other site", () => {
    const l = leaf()
    const flows = flowsOf(fn({ body: [letOf("x", BOOL, logic("and", l, leaf()))] }))
    expect(sitesAt(flows, l)).toEqual([])
    expect(flows.sites.map((s) => [s.rule, s.path])).toEqual([["declared", "body[0].init"], ["self", "body[0].init.r"]])
  })

  it("assumeCast.arg is `self`, plus a check-only `castTo` only when `to` differs from `type`", () => {
    const a = leaf()
    const same = flowsOf(fn({ body: [exprStmt({ k: "assumeCast", arg: a, to: NUM, assumption: "a:1" as never, type: NUM, span })] }))
    expect(sitesAt(same, a).map((s) => s.rule)).toEqual(["self"])

    const b = leaf()
    const widen = flowsOf(fn({ body: [exprStmt({ k: "assumeCast", arg: b, to: STR, assumption: "a:1" as never, type: NUM, span })] }))
    expect(sitesAt(widen, b).map((s) => [s.rule, s.to, s.checkOnly])).toEqual([["self", NUM, false], ["castTo", STR, true]])
    expect(widen.targetOf(b)).toEqual(NUM)

    const c = leaf()
    const readonlyOnly = flowsOf(fn({ body: [exprStmt({ k: "assumeCast", arg: c, to: { k: "array", elem: NUM, readonly: true }, assumption: "a:1" as never, type: NUM_ARRAY, span })] }))
    expect(sitesAt(readonlyOnly, c).map((s) => s.rule)).toEqual(["self"])
  })
})

describe("place typing (D-02 found the field and index gap by reading)", () => {
  const OBJ: TsirTypeDecl = { k: "record", id: "t:o" as never, name: "o", fields: [{ name: "f", type: STR, optional: false }, { name: "g", type: NUM_ARRAY, optional: false }], exact: true }
  const holder = arrayOf(rec("t:o"))
  const target = (place: import("../src/index.ts").Place, value: TsirExpr): FlowSite => {
    const flows = flowsOf(fn({ params: [typed("o", rec("t:o")), typed("a", holder), typed("n", NUM), typed("m", { k: "map", key: STR, value: BOOL }), typed("t", { k: "tuple", elems: [STR, BOOL], readonly: false })], body: [{ k: "assign", target: place, value }] }), [OBJ])
    return only(flows, value)
  }

  it("a local lands at its declared type", () => {
    expect(target({ k: "local", local: local("n") }, leaf())).toMatchObject({ rule: "place", to: NUM })
  })
  it("a field place lands at the record slot of the base place's type", () => {
    expect(target({ k: "field", base: { k: "local", local: local("o") }, name: "f" }, leaf())).toMatchObject({ rule: "place", to: STR })
  })
  it("an index place lands at the element of the base place's array type", () => {
    expect(target({ k: "index", base: { k: "local", local: local("a") }, index: lit(0) }, leaf())).toMatchObject({ rule: "place", to: rec("t:o") })
  })
  it("nested places: a[i].f and o.g[i]", () => {
    const a = { k: "local", local: local("a") } as const
    const o = { k: "local", local: local("o") } as const
    expect(target({ k: "field", base: { k: "index", base: a, index: lit(0) }, name: "f" }, leaf())).toMatchObject({ to: STR })
    expect(target({ k: "index", base: { k: "field", base: o, name: "g" }, index: lit(0) }, leaf())).toMatchObject({ to: NUM })
  })
  it("map and tuple places", () => {
    expect(target({ k: "index", base: { k: "local", local: local("m") }, index: leaf(STR) }, leaf())).toMatchObject({ to: BOOL })
    expect(target({ k: "index", base: { k: "local", local: local("t") }, index: lit(1) }, leaf())).toMatchObject({ to: BOOL })
  })
  it("a place below a NARROWED option lands at the payload's slot or element (T-FLOW-04: `if (o.opt !== undefined) o.opt.n = 1`)", () => {
    const withOption = (place: import("../src/index.ts").Place, value: TsirExpr): FlowSite => {
      const holderRecord: TsirTypeDecl = { k: "record", id: "t:h" as never, name: "h", fields: [{ name: "opt", type: rec("t:o"), optional: true }, { name: "xs", type: NUM_ARRAY, optional: true }], exact: true }
      const flows = flowsOf(fn({ params: [typed("h", rec("t:h")), typed("maybe", optionOf(rec("t:o"))), typed("maybeArray", optionOf(NUM_ARRAY))], body: [{ k: "assign", target: place, value }] }), [OBJ, holderRecord])
      return only(flows, value)
    }
    const h = { k: "local", local: local("h") } as const
    // h.opt.f: the base `h.opt` is `o | undefined`, the slot is the payload's `f`.
    expect(withOption({ k: "field", base: { k: "field", base: h, name: "opt" }, name: "f" }, leaf())).toMatchObject({ rule: "place", to: STR })
    // A narrowed local option, an option of an array, and an option below an index place.
    expect(withOption({ k: "field", base: { k: "local", local: local("maybe") }, name: "f" }, leaf())).toMatchObject({ to: STR })
    expect(withOption({ k: "index", base: { k: "local", local: local("maybeArray") }, index: lit(0) }, leaf())).toMatchObject({ to: NUM })
    expect(withOption({ k: "index", base: { k: "field", base: h, name: "xs" }, index: lit(0) }, leaf())).toMatchObject({ to: NUM })
    // The assigned place itself keeps its option type: `h.opt = v` lands at `o | undefined`.
    expect(withOption({ k: "field", base: h, name: "opt" }, leaf())).toMatchObject({ to: optionOf(rec("t:o")) })
  })
  it("a property of a value that is no record: an array's `length` is a number, anything else lands at an opaque type (a site nothing converts at)", () => {
    const place = (name: string) => ({ k: "field", base: { k: "local", local: local("w") }, name }) as const
    const at = (type: TsirType, name: string, decls: readonly TsirTypeDecl[] = [OBJ]): TsirType => {
      const value = leaf()
      const flows = flowsOf(fn({ params: [typed("w", type)], body: [{ k: "assign", target: place(name), value }] }), decls)
      return only(flows, value).to
    }
    expect(at(NUM_ARRAY, "length")).toEqual(NUM)
    expect(at({ k: "tuple", elems: [STR, BOOL], readonly: false }, "length")).toEqual(NUM)
    expect(at(NUM_ARRAY, "other").k).toBe("opaque")
    expect(at({ k: "lib", model: "lib:es/Date#Date" as never, args: [] }, "x").k).toBe("opaque")
    expect(at({ k: "opaque", origin: { k: "lib", name: "unknown" } }, "x").k).toBe("opaque")
    // A record that LACKS the field stays a bug, not an opaque target.
    expect(() => at(rec("t:o"), "ghost")).toThrow(/internal error: record slot ghost not found/)
    // An index place into a string or a library value is opaque too; into a tuple it must resolve.
    const index = (type: TsirType): TsirType => {
      const value = leaf()
      return only(flowsOf(fn({ params: [typed("w", type)], body: [{ k: "assign", target: { k: "index", base: { k: "local", local: local("w") }, index: lit(0) }, value }] })), value).to
    }
    expect(index(STR).k).toBe("opaque")
    expect(index({ k: "lib", model: "lib:es/Date#Date" as never, args: [] }).k).toBe("opaque")
  })
  it("the index expression of a place is read, not a site", () => {
    const index = leaf()
    const flows = flowsOf(fn({ params: [typed("a", holder)], body: [{ k: "assign", target: { k: "index", base: { k: "local", local: local("a") }, index }, value: leaf() }] }), [OBJ])
    expect(sitesAt(flows, index)).toEqual([])
  })
  it("an assignment to an unknown local is an internal error, never `no site`", () => {
    expect(() => flowsOf(fn({ body: [{ k: "assign", target: { k: "local", local: local("ghost") }, value: leaf() }] }))).toThrow(/internal error: assignment to unknown local l:ghost/)
  })
  it("a local declared AFTER its use in a loop is typed (all locals are collected first)", () => {
    const value = leaf()
    const flows = flowsOf(fn({ body: [{ k: "loop", kind: "while", init: [], cond: null, update: [], body: [{ k: "assign", target: { k: "local", local: local("later") }, value }, letOf("later", STR, null)], label: null }] }))
    expect(only(flows, value)).toMatchObject({ rule: "place", to: STR })
  })
  it("for-of and catch bindings are typed: array element, set element, map entry, string; thrown type else opaque", () => {
    const each = (iterable: TsirType): TsirType => {
      const value = leaf()
      const flows = flowsOf(fn({ params: [typed("xs", iterable)], body: [{ k: "forOf", binding: local("y"), iterable: varOf("xs", iterable), body: [{ k: "assign", target: { k: "local", local: local("y") }, value }], label: null }] }))
      return only(flows, value).to
    }
    expect(each(NUM_ARRAY)).toEqual(NUM)
    expect(each({ k: "set", elem: STR })).toEqual(STR)
    expect(each({ k: "map", key: STR, value: BOOL })).toEqual({ k: "tuple", elems: [STR, BOOL], readonly: false })
    expect(each(STR)).toEqual(STR)
    const caught = leaf()
    const flows = flowsOf(fn({ throws: STR, body: [{ k: "try", body: [], catchBinding: local("e"), handler: [{ k: "assign", target: { k: "local", local: local("e") }, value: caught }], finalizer: null }] }))
    expect(only(flows, caught).to).toEqual(STR)
    const uncaught = leaf()
    const flowsNone = flowsOf(fn({ throws: null, body: [{ k: "try", body: [], catchBinding: local("e"), handler: [{ k: "assign", target: { k: "local", local: local("e") }, value: uncaught }], finalizer: null }] }))
    expect(only(flowsNone, uncaught).to.k).toBe("opaque")
  })
})

describe("record slots (required and optional alike)", () => {
  const NOTED: TsirTypeDecl = { k: "record", id: "t:noted" as never, name: "noted", fields: [{ name: "id", type: NUM, optional: false }, { name: "note", type: STR, optional: true }], exact: true }
  const ALIAS: TsirTypeDecl = { k: "alias", id: "t:alias" as never, name: "alias", target: rec("t:noted") }
  const VARIANT_A: TsirTypeDecl = { k: "record", id: "t:va" as never, name: "va", fields: [{ name: "n", type: NUM, optional: false }], exact: true }
  const VARIANT_B: TsirTypeDecl = { k: "record", id: "t:vb" as never, name: "vb", fields: [{ name: "n", type: NUM, optional: false }, { name: "m", type: STR, optional: true }], exact: true }
  const UNION: TsirTypeDecl = { k: "union", id: "t:u" as never, name: "u", tagField: "_tag", variants: [{ tag: "a", record: "t:va" as never }, { tag: "b", record: "t:vb" as never }] }
  const DECLS = [NOTED, ALIAS, VARIANT_A, VARIANT_B, UNION]
  const OPTIONAL_NOTE = optionOf(STR)

  it("object: a required slot at its type and an optional slot at Option T", () => {
    const id = leaf()
    const note = leaf()
    const flows = flowsOf(fn({ body: [exprStmt({ k: "object", decl: "t:noted" as never, fields: [{ name: "id", value: id }, { name: "note", value: note }], type: rec("t:noted"), span })] }), DECLS)
    expect(only(flows, id)).toMatchObject({ rule: "slot", to: NUM, path: "body[0].expr.fields.id" })
    expect(only(flows, note)).toMatchObject({ rule: "slot", to: OPTIONAL_NOTE, path: "body[0].expr.fields.note" })
  })

  it("spreadUpdate and spreadMerge props: the slot of the node's type, through an alias", () => {
    const update = leaf()
    const merge = leaf()
    const flows = flowsOf(
      fn({
        body: [
          exprStmt({ k: "spreadUpdate", base: leaf(), fields: [{ name: "note", value: update }], type: rec("t:alias"), span }),
          exprStmt({ k: "spreadMerge", sources: [{ k: "props", fields: [{ name: "note", value: merge }] }], type: rec("t:alias"), span }),
        ],
      }),
      DECLS,
    )
    expect(only(flows, update)).toMatchObject({ rule: "slot", to: OPTIONAL_NOTE })
    expect(only(flows, merge)).toMatchObject({ rule: "slot", to: OPTIONAL_NOTE })
  })

  it("an optional slot already declared as an option is not wrapped twice", () => {
    const already: TsirTypeDecl = { k: "record", id: "t:already" as never, name: "already", fields: [{ name: "x", type: optionOf(NUM), optional: true }], exact: true }
    const value = leaf()
    const flows = flowsOf(fn({ body: [exprStmt({ k: "object", decl: "t:already" as never, fields: [{ name: "x", value }], type: rec("t:already"), span })] }), [already])
    expect(only(flows, value).to).toEqual(optionOf(NUM))
  })

  it("spreadMerge: props of both `when` arms are sites, spread values and tests are not", () => {
    const test = leaf()
    const spread = leaf()
    const spreadInArm = leaf()
    const thenProp = leaf()
    const elseProp = leaf()
    const plain = leaf()
    const flows = flowsOf(
      fn({
        body: [
          exprStmt({
            k: "spreadMerge",
            type: rec("t:noted"),
            span,
            sources: [
              { k: "spread", value: spread },
              { k: "when", test, then: [{ k: "props", fields: [{ name: "note", value: thenProp }] }, { k: "spread", value: spreadInArm }], else: [{ k: "props", fields: [{ name: "id", value: elseProp }] }] },
              { k: "props", fields: [{ name: "id", value: plain }] },
            ],
          }),
        ],
      }),
      DECLS,
    )
    for (const operand of [test, spread, spreadInArm]) expect(sitesAt(flows, operand)).toEqual([])
    expect(only(flows, thenProp)).toMatchObject({ rule: "slot", to: OPTIONAL_NOTE, path: "body[0].expr.sources[1].then[0].fields.note" })
    expect(only(flows, elseProp)).toMatchObject({ rule: "slot", to: NUM, path: "body[0].expr.sources[1].else[0].fields.id" })
    expect(only(flows, plain)).toMatchObject({ rule: "slot", to: NUM, path: "body[0].expr.sources[2].fields.id" })
  })


  it("a union's discriminant is no slot (the variant constructor carries it); the other slots are", () => {
    const tag = leaf()
    const n = leaf()
    const mergedTag = leaf()
    const mergedM = leaf()
    const body: TsirStmt[] = [
      exprStmt({ k: "object", decl: "t:va" as never, fields: [{ name: "_tag", value: tag }, { name: "n", value: n }], type: rec("t:u"), span }),
      exprStmt({ k: "spreadMerge", sources: [{ k: "props", fields: [{ name: "_tag", value: mergedTag }, { name: "m", value: mergedM }] }], type: rec("t:u"), span }),
    ]
    const flows = programFlows(programOf(DECLS, [fn({ body })], []), NO_LIBRARY_FACTS).get("v:input.ts#probe") as DeclFlows
    expect(sitesAt(flows, tag)).toEqual([])
    expect(sitesAt(flows, mergedTag)).toEqual([])
    expect(only(flows, n).to).toEqual(NUM)
    expect(only(flows, mergedM).to).toEqual(optionOf(STR))
  })

  it("a write to a field that the variants have at different types lands at the one the program knows of, and is an internal error without it (T-P6-336)", () => {
    const variant = (tag: string, type: TsirType): TsirTypeDecl => ({ k: "record", id: `t:${tag}` as never, name: tag, fields: [{ name: "f", type, optional: false }], exact: true })
    const decls: readonly TsirTypeDecl[] = [
      variant("va", NUM),
      variant("vb", STR),
      { k: "union", id: "t:V" as never, name: "V", tagField: "k", variants: [{ tag: "a", record: "t:va" as never }, { tag: "b", record: "t:vb" as never }] },
    ]
    const value = leaf()
    const target = { k: "field", base: { k: "local", local: local("u") }, name: "f" } as const
    const program = programOf(decls, [fn({ params: [typed("u", rec("t:V"))], body: [{ k: "assign", target, value }] })], [])
    for (const [decl, to] of [["t:va", NUM], ["t:vb", STR]] as const) {
      const flows = programFlows(program, NO_LIBRARY_FACTS, (place) => (place === target ? rec(decl) : undefined)).get("v:input.ts#probe") as DeclFlows
      expect(only(flows, value)).toMatchObject({ rule: "place", to })
    }
    expect(() => programFlows(program, NO_LIBRARY_FACTS)).toThrow(/internal error: record slot f has different types in the variants/)
  })

  it("a slot that does not exist is an internal error, never `no site`", () => {
    expect(() => flowsOf(fn({ body: [exprStmt({ k: "object", decl: "t:noted" as never, fields: [{ name: "ghost", value: leaf() }], type: rec("t:noted"), span })] }), DECLS)).toThrow(/internal error: record slot ghost not found/)
  })
})

describe("array and tuple elements", () => {
  const array = (type: TsirType, items: ReadonlyArray<{ k: "item" | "spread"; value: TsirExpr }>): TsirExpr => ({ k: "array", items, type, span })

  it("an array item lands at the element, a spread item at the array type (aliases resolved for the lookup, spelling kept)", () => {
    const item = leaf()
    const spread = leaf()
    const ALIAS: TsirTypeDecl = { k: "alias", id: "t:nums" as never, name: "nums", target: NUM_ARRAY }
    const flows = flowsOf(fn({ body: [exprStmt(array(rec("t:nums"), [{ k: "item", value: item }, { k: "spread", value: spread }]))] }), [ALIAS])
    expect(only(flows, item)).toMatchObject({ rule: "element", to: NUM, path: "body[0].expr.items[0]" })
    expect(only(flows, spread)).toMatchObject({ rule: "element", to: rec("t:nums"), path: "body[0].expr.items[1]" })
  })

  it("a tuple item lands at the element at its position", () => {
    const first = leaf()
    const second = leaf()
    const flows = flowsOf(fn({ body: [exprStmt(array({ k: "tuple", elems: [STR, BOOL], readonly: false }, [{ k: "item", value: first }, { k: "item", value: second }]))] }))
    expect(only(flows, first).to).toEqual(STR)
    expect(only(flows, second).to).toEqual(BOOL)
  })

  it("an array literal of a non-array type has no element site: no type-valid program holds one, an ill-typed argument does (T-CHK-16)", () => {
    const item = leaf()
    const flows = flowsOf(fn({ body: [exprStmt(array(NUM, [{ k: "item", value: item }]))] }))
    expect(flows.sites.filter((s) => s.rule === "element")).toEqual([])
    expect(flows.targetOf(item)).toBeUndefined()
  })
})

describe("parameters", () => {
  it("a v: callee lands each argument at the program's signature", () => {
    const a = leaf()
    const b = leaf()
    const flows = flowsOf(fn({ body: [exprStmt({ k: "call", callee: "v:input.ts#g" as never, args: [a, b], ...meta })] }), [RECORD_R], NO_LIBRARY_FACTS, { "v:input.ts#g": [STR, BOOL] })
    expect(only(flows, a)).toMatchObject({ rule: "parameter", to: STR, path: "body[0].expr.args[0]" })
    expect(only(flows, b)).toMatchObject({ rule: "parameter", to: BOOL, path: "body[0].expr.args[1]" })
  })

  it("an argument past the signature (an omitted optional) has no site", () => {
    const extra = leaf()
    const flows = flowsOf(fn({ body: [exprStmt({ k: "call", callee: "v:input.ts#g" as never, args: [leaf(), extra], ...meta })] }), [RECORD_R], NO_LIBRARY_FACTS, { "v:input.ts#g": [STR] })
    expect(sitesAt(flows, extra)).toEqual([])
  })

  it("an l: callee lands each argument at the local's fn params, through an alias", () => {
    const a = leaf()
    const ALIAS: TsirTypeDecl = { k: "alias", id: "t:cb" as never, name: "cb", target: fnType([STR], NUM) }
    const flows = flowsOf(fn({ params: [typed("cb", rec("t:cb"))], body: [exprStmt({ k: "call", callee: local("cb"), args: [a], ...meta })] }), [ALIAS])
    expect(only(flows, a)).toMatchObject({ rule: "parameter", to: STR })
  })

  it("an unknown callee is an internal error, never `no site`", () => {
    expect(() => flowsOf(fn({ body: [exprStmt({ k: "call", callee: local("ghost"), args: [leaf()], ...meta })] }))).toThrow(/internal error: call of unknown local l:ghost/)
    expect(() => flowsOf(fn({ body: [exprStmt({ k: "call", callee: "v:input.ts#nowhere" as never, args: [leaf()], ...meta })] }))).toThrow(/internal error: call of unknown function/)
  })

  const MODEL = "lib:es/Probe#m" as never
  const lib = (args: TsirExpr[]): TsirExpr => ({ k: "libCall", model: MODEL, form: null, receiver: leaf(), args, ...meta })

  it("libCall: a typed argument is a site, an untyped one is opaque, a typed callback keeps its fn calling type", () => {
    const typedArg = leaf()
    const callback = leaf()
    const untyped = leaf()
    const calling = fnType([NUM, NUM, NUM_ARRAY], STR)
    const facts: LibraryFlowFacts = { parameterTypes: () => [STR, calling, undefined] }
    const flows = flowsOf(fn({ body: [exprStmt(lib([typedArg, callback, untyped]))] }), [RECORD_R], facts)
    expect(only(flows, typedArg)).toMatchObject({ rule: "parameter", to: STR })
    expect(only(flows, callback)).toMatchObject({ rule: "parameter", to: calling })
    expect(sitesAt(flows, untyped)).toEqual([])
    expect(flows.opaque).toEqual([{ value: untyped, callee: MODEL, index: 2, path: "body[0].expr.args[2]" }])
  })

  it("libCall under NO_LIBRARY_FACTS: every argument is opaque; the receiver is neither", () => {
    const flows = flowsOf(fn({ body: [exprStmt(lib([leaf(), leaf()]))] }))
    expect(flows.sites).toEqual([])
    expect(flows.opaque.map((o) => [o.index, o.callee])).toEqual([[0, MODEL], [1, MODEL]])
  })

  it("extCall arguments are opaque under NO_LIBRARY_FACTS (the external's Lean signature follows the call site)", () => {
    const a = leaf()
    const flows = flowsOf(fn({ body: [exprStmt({ k: "extCall", ext: "x:e" as never, args: [a], ...meta })] }))
    expect(flows.sites).toEqual([])
    expect(flows.opaque).toEqual([{ value: a, callee: "x:e", index: 0, path: "body[0].expr.args[0]" }])
  })

  it("asks the facts once per call node, with the call", () => {
    const calls: TsirExpr[] = []
    const call = lib([leaf(), leaf()])
    flowsOf(fn({ body: [exprStmt(call)] }), [RECORD_R], { parameterTypes: (c) => { calls.push(c); return [STR, STR] } })
    expect(calls).toEqual([call])
  })
})

function programOf(types: readonly TsirTypeDecl[], functions: readonly TsirFunction[], constants: readonly TsirConst[], otherFunctions: readonly TsirFunction[] = []): TsirProgram {
  const module = (path: string, fns: readonly TsirFunction[], consts: readonly TsirConst[], decls: readonly TsirTypeDecl[]) => ({ path, types: decls, functions: fns, constants: consts, externals: [], assumptions: [] })
  return { modules: [module("input.ts", functions, constants, types), ...(otherFunctions.length > 0 ? [module("other.ts", otherFunctions, [], [])] : [])] } as unknown as TsirProgram
}

describe("declarations and the program", () => {
  it("a constant's value lands at its declared type at path `value`", () => {
    const value = leaf()
    const constant: TsirConst = { id: "v:input.ts#K" as never, name: "K", exported: true, type: STR, value, span }
    const flows = constantFlows(constant, contextOf([]), NO_LIBRARY_FACTS)
    expect(flows.sites).toEqual([{ value, to: STR, rule: "declared", path: "value", span, checkOnly: false }])
    expect(flows.targetOf(value)).toEqual(STR)
  })

  it("a constant has no enclosing result or throws: a lambda's return in it lands at the lambda's own fn result only", () => {
    const own = leaf()
    const constant: TsirConst = { id: "v:input.ts#K" as never, name: "K", exported: true, type: fnType([], BOOL), value: lambdaOf(fnType([], BOOL), [ret(own), { k: "throw", value: leaf() }]), span }
    const flows = constantFlows(constant, contextOf([]), NO_LIBRARY_FACTS)
    expect(only(flows, own)).toMatchObject({ rule: "result", to: BOOL })
    expect(flows.sites.filter((s) => s.rule === "thrown")).toEqual([])
  })

  it("programFlows keys functions and constants by id and resolves same-program signatures across modules", () => {
    const a = leaf()
    const g = fn({ params: [typed("x", STR), typed("y", BOOL)], body: [] })
    const caller = { ...fn({ body: [exprStmt({ k: "call", callee: "v:input.ts#probe" as never, args: [a, leaf()], ...meta })] }), id: "v:other.ts#caller" as never }
    const constant: TsirConst = { id: "v:input.ts#K" as never, name: "K", exported: true, type: NUM, value: leaf(), span }
    const handler: TsirConst = { id: "v:input.ts#H" as never, name: "H", exported: true, type: fnType([STR], NUM), value: lambdaOf(fnType([STR], NUM), leaf()), span }
    const viaConstant = { ...fn({ body: [exprStmt({ k: "call", callee: "v:input.ts#H" as never, args: [leaf()], ...meta })] }), id: "v:other.ts#viaConstant" as never }
    const all = programFlows(programOf([], [g], [constant, handler], [caller, viaConstant]), NO_LIBRARY_FACTS)
    expect([...all.keys()].sort()).toEqual(["v:input.ts#H", "v:input.ts#K", "v:input.ts#probe", "v:other.ts#caller", "v:other.ts#viaConstant"])
    expect(only(all.get("v:other.ts#caller") as DeclFlows, a)).toMatchObject({ rule: "parameter", to: STR })
    expect((all.get("v:other.ts#viaConstant") as DeclFlows).sites[0]).toMatchObject({ rule: "parameter", to: STR })
  })

  it("programFlowContext is the one builder: signatures of functions and fn-typed constants across modules, and variant tag fields", () => {
    const g = fn({ params: [typed("x", STR), typed("y", BOOL)], body: [] })
    const other = { ...fn({ params: [typed("z", NUM)], body: [] }), id: "v:other.ts#h" as never }
    const handler: TsirConst = { id: "v:input.ts#H" as never, name: "H", exported: true, type: fnType([STR], NUM), value: lambdaOf(fnType([STR], NUM), leaf()), span }
    const plain: TsirConst = { id: "v:input.ts#K" as never, name: "K", exported: true, type: NUM, value: leaf(), span }
    const union: TsirTypeDecl = { k: "union", id: "t:u" as never, name: "u", tagField: "_tag", variants: [{ tag: "a", record: "t:va" as never }] }
    const program = programOf([RECORD_R, union], [g], [handler, plain], [other])
    const context = programFlowContext(program.modules)
    expect(context.signature("v:input.ts#probe")).toEqual([STR, BOOL])
    expect(context.signature("v:other.ts#h")).toEqual([NUM])
    expect(context.signature("v:input.ts#H")).toEqual([STR])
    // A constant that is no function declares no parameter (T-P6-336); only an id that no declaration carries has no signature.
    expect(context.signature("v:input.ts#K")).toEqual([])
    expect(context.signature("v:nowhere.ts#f")).toBeUndefined()
    expect(context.variantTags?.("t:va")).toEqual(new Set(["_tag"]))
    expect(context.variantTags?.("t:r")).toBeUndefined()
    // a single module (the SMT encoder's view) sees no cross-module signature, and an explicit table is used as given
    const single = programFlowContext([program.modules[0] as never], context.types)
    expect(single.types).toBe(context.types)
    expect(single.signature("v:input.ts#probe")).toEqual([STR, BOOL])
    expect(programFlowContext([program.modules[0] as never]).signature("v:other.ts#h")).toBeUndefined()
  })

  it("is deterministic: the same declaration enumerates to equal site lists", () => {
    const build = (): DeclFlows => flowsOf(fn({ body: [letOf("x", NUM, leaf()), ret(leaf())] }))
    expect(build().sites.map((s) => [s.rule, s.path])).toEqual(build().sites.map((s) => [s.rule, s.path]))
    expect(build().sites.map((s) => [s.rule, s.path])).toEqual([["declared", "body[0].init"], ["result", "body[1].value"]])
  })
})

describe("path grammar (diagnostics name it)", () => {
  it("pins body[i], .then[i], .value, .args[i], .fields.<name>, .items[i], .sources[i]", () => {
    const retValue = leaf()
    const arg = leaf()
    const field = leaf()
    const item = leaf()
    const prop = leaf()
    const caseValue = leaf()
    const flows = flowsOf(
      fn({
        params: [typed("f", fnType([STR, BOOL], NUM))],
        body: [
          { k: "if", cond: lit(1), then: [exprStmt(lit(0)), ret(retValue)], else: [] },
          exprStmt({ k: "call", callee: local("f"), args: [lit(1), arg], ...meta }),
          exprStmt({ k: "object", decl: "t:r" as never, fields: [{ name: "n", value: field }], type: REC, span }),
          exprStmt({ k: "array", items: [{ k: "item", value: lit(0) }, { k: "item", value: item }], type: NUM_ARRAY, span }),
          exprStmt({ k: "spreadMerge", sources: [{ k: "spread", value: lit(1) }, { k: "props", fields: [{ name: "n", value: prop }] }], type: REC, span }),
          { k: "switch", scrutinee: lit(1), cases: [{ match: { k: "literal", values: [1] }, body: [ret(caseValue)], fallsThrough: false }], default: null },
        ],
      }),
    )
    const pathOf = (v: TsirExpr): string => only(flows, v).path
    expect(pathOf(retValue)).toBe("body[0].then[1].value")
    expect(pathOf(arg)).toBe("body[1].expr.args[1]")
    expect(pathOf(field)).toBe("body[2].expr.fields.n")
    expect(pathOf(item)).toBe("body[3].expr.items[1]")
    expect(pathOf(prop)).toBe("body[4].expr.sources[1].fields.n")
    expect(pathOf(caseValue)).toBe("body[5].cases[0].body[0].value")
  })

  it("sites are in walk order: a field's site precedes the sites inside its value", () => {
    const flows = flowsOf(fn({ body: [letOf("x", NUM, { k: "cond", test: lit(0), then: leaf(), else: leaf(), ...meta })] }))
    expect(flows.sites.map((s) => s.path)).toEqual(["body[0].init", "body[0].init.then", "body[0].init.else"])
  })
})

describe("one node at two positions", () => {
  it("throws when the same object is reached at two positions with different targets", () => {
    const shared = leaf()
    expect(() => flowsOf(fn({ body: [letOf("a", NUM, shared), letOf("b", STR, shared)] }))).toThrow(
      /ts-lean internal error: TSIR node reached at two flow positions \(body\[0\]\.init, body\[1\]\.init\)/,
    )
  })

  it("is fine at two positions with the same target", () => {
    const shared = leaf()
    const flows = flowsOf(fn({ body: [letOf("a", NUM, shared), letOf("b", NUM, shared)] }))
    expect(flows.targetOf(shared)).toEqual(NUM)
    expect(sitesAt(flows, shared)).toHaveLength(2)
  })

  it("is fine at one position with `self` and `castTo` (two rules, one position)", () => {
    const shared = leaf()
    const flows = flowsOf(fn({ body: [exprStmt({ k: "assumeCast", arg: shared, to: STR, assumption: "a:1" as never, type: NUM, span })] }))
    expect(sitesAt(flows, shared)).toHaveLength(2)
    expect(flows.targetOf(shared)).toEqual(NUM)
  })

  it("a shared lambda reached in two contexts with different inherited results is a conflict (its return value is the same node)", () => {
    const value = leaf()
    const shared = lambdaOf(NUM, [ret(value)])
    const nestedInFn = lambdaOf(fnType([], BOOL), [exprStmt(shared)])
    expect(() => flowsOf(fn({ result: STR, body: [exprStmt(shared), exprStmt(nestedInFn)] }))).toThrow(/reached at two flow positions/)
  })
})

describe("real TSIR", () => {
  const GOLDEN_DIR = new URL("../../../fixtures/golden/tsir/", import.meta.url)
  const names = readdirSync(fileURLToPath(GOLDEN_DIR)).filter((f) => f.endsWith(".tsir.json")).sort()
  const modules = names.map((name) => decodeTsirModule(SCHEMA_VERSION, JSON.parse(readFileSync(new URL(name, GOLDEN_DIR), "utf8"))))

  it("there are goldens to read", () => {
    expect(names.length).toBeGreaterThan(40)
  })

  it("no shared-node conflict, unknown local, unknown callee or missing slot in any TSIR golden (NO_LIBRARY_FACTS)", () => {
    const all = programFlows({ modules } as unknown as TsirProgram, NO_LIBRARY_FACTS)
    expect(all.size).toBe(modules.reduce((n, m) => n + m.functions.length + m.constants.length, 0))
    expect([...all.values()].reduce((n, flows) => n + flows.sites.length, 0)).toBeGreaterThan(0)
  })

  it("every non-check-only site has a target, and no argument is both opaque and typed", () => {
    const all = programFlows({ modules } as unknown as TsirProgram, NO_LIBRARY_FACTS)
    for (const [id, flows] of all) {
      for (const site of flows.sites) if (!site.checkOnly) expect(flows.targetOf(site.value), `${id} ${site.path}`).toBeDefined()
      for (const o of flows.opaque) expect(flows.sites.some((s) => s.path === o.path), `${id} ${o.path}`).toBe(false)
    }
  })
})

describe("the one container-shape table (T-FLOW-12)", () => {
  type Table = Readonly<Record<string, unknown>>
  /** Every (table, kind, field) of the role table that is not `data`. */
  const childPaths = (): Array<readonly [table: string, kind: string | undefined, field: string]> => {
    const out: Array<readonly [string, string | undefined, string]> = []
    for (const [table, entries] of Object.entries(FIELD_ROLES as unknown as Table)) {
      const untagged = table === "exprField" || table === "switchCase"
      for (const [kind, fields] of untagged ? [[undefined, entries] as const] : Object.entries(entries as Table))
        for (const [field, role] of Object.entries(fields as Table)) if (role !== "data") out.push([table, kind, field])
    }
    return out
  }
  const shapesOf = (table: string, kind: string | undefined): Table => (kind === undefined ? (FIELD_SHAPES as unknown as Table)[table] : ((FIELD_SHAPES as unknown as Table)[table] as Table)[kind]) as Table
  const sample = (spec: unknown): unknown => (spec === "expr" || spec === "place" ? probe : spec === "bodyOrExpr" ? probe : [])

  it("every non-data field of FIELD_ROLES has exactly one shape, and no shape names a data field", () => {
    const fromRoles = childPaths().map(([t, k, f]) => `${t}.${k ?? "-"}.${f}`).sort()
    const fromShapes: string[] = []
    for (const [table, entries] of Object.entries(FIELD_SHAPES as unknown as Table)) {
      const untagged = table === "exprField" || table === "switchCase"
      for (const [kind, fields] of untagged ? [[undefined, entries] as const] : Object.entries(entries as Table))
        for (const field of Object.keys(fields as Table)) fromShapes.push(`${table}.${kind ?? "-"}.${field}`)
    }
    expect(fromShapes.sort()).toEqual(fromRoles)
    expect(fromRoles.length).toBeGreaterThan(60)
  })

  it("fieldShape answers every non-data field, and rejects a value that disagrees with it", () => {
    for (const [table, kind, field] of childPaths()) {
      const spec = shapesOf(table, kind)[field]
      const value = sample(spec)
      const shape = fieldShape(table as never, kind, field, value)
      expect(shape, `${table}.${kind}.${field}`).toBe(spec === "bodyOrExpr" ? "expr" : spec)
      // The opposite container (a list where one node is declared, a node where a list is) is refused (a lambda body is either).
      if (spec !== "bodyOrExpr") expect(() => fieldShape(table as never, kind, field, Array.isArray(value) ? probe : []), `${table}.${kind}.${field} wrong value`).toThrow(/ts-lean internal error/)
    }
    expect(fieldShape("expr", "lambda", "body", [])).toBe("block")
  })

  it("fieldShape throws on an unknown table, kind or field, and on a data field", () => {
    expect(() => fieldShape("nope" as never, "x", "y", probe)).toThrow(/unknown role table/)
    expect(() => fieldShape("expr", "nope", "arg", probe)).toThrow(/no container shape/)
    expect(() => fieldShape("expr", "not", "nope", probe)).toThrow(/no container shape/)
    expect(() => fieldShape("expr", "not", "type", probe)).toThrow(/no container shape/)
    expect(() => fieldShape("expr", "toString", "arg", probe)).toThrow(/no container shape/)
    expect(() => fieldShape("expr", undefined, "arg", probe)).toThrow(/no container shape/)
    expect(() => fieldShape("exprField", "x", "value", probe)).toThrow(/no container shape/)
  })

  it("a child field added to the role table without a shape throws in BOTH traversals, never defaults", () => {
    const roles = FIELD_ROLES.expr as unknown as Record<string, unknown>
    const { not } = roles
    const notExpr: TsirExpr = { k: "not", arg: probe, ...meta }
    const target: TsirExpr = { ...notExpr, ...({ extra: [probe] } as object) } as TsirExpr
    // A new entry, not a changed one: the child fields of an entry are read once (`childFields`).
    roles.not = { ...(not as object), extra: "operand" }
    try {
      expect(() => exprParts(target)).toThrow(/no container shape for expr\.not\.extra/)
      expect(() => stmtParts({ k: "expr", expr: target })).not.toThrow() // the statement itself is unaffected: its child is not descended here
      expect(() => flowsOf(fn({ body: [ret(target)] }))).toThrow(/no container shape for expr\.not\.extra/)
    } finally {
      roles.not = not
    }
    expect(exprParts(notExpr)).toEqual([probe])
  })
})
