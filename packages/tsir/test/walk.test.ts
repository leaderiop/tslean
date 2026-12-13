import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirStmt } from "../src/index.ts"
// walk.ts first: it must not read flows.ts at module top level (ESM import cycles).
import { exprParts, stmtParts, walkExpr, walkStmts } from "../src/walk.ts"
import { childFields } from "../src/flows.ts"
import { blockHosts, exprPositions, fieldPositions, lit, meta, stmtPositions } from "./support/positions.ts"

/** T-P0-38: the walker's own contract, independent of any analysis. The
 * analysis sweeps over the same position tables stay in `@ts-lean/front`. */

const probe: TsirExpr = { k: "var", ref: "l:probe" as never, ...meta }

describe("one-level child API and field roles (T-P0-38, T-FLOW-02)", () => {
  it("stmtParts / exprParts agree with walkStmts / walkExpr on every listed position", () => {
    const reaches = (roots: readonly TsirStmt[]): boolean => {
      let hit = false
      walkStmts(roots, { expr: (e) => { if (e === probe) hit = true } })
      return hit
    }
    for (const [name, mk] of stmtPositions) expect(reaches([mk(probe)]), name).toBe(true)
    for (const [name, mk] of exprPositions) {
      let hit = false
      walkExpr(mk(probe), { expr: (e) => { if (e === probe) hit = true } })
      expect(hit, name).toBe(true)
    }
  })

  it("the non-`data` roles of FIELD_ROLES are exactly what the one-level API exposes", () => {
    // A kind with a child field yields at least one part on a populated node,
    // a kind with none yields none; the probe is among the parts (flattening
    // one block level) of the node every child field's builder makes.
    const leafExprs: TsirExpr[] = [lit(0), { k: "libConst", model: "lib:es/Probe#c" as never, ...meta }, probe]
    for (const e of leafExprs) {
      expect(childFields("expr", e.k), e.k).toEqual([])
      expect(exprParts(e), e.k).toEqual([])
    }
    for (const k of ["break", "continue"] as const) {
      expect(childFields("stmt", k), k).toEqual([])
      expect(stmtParts({ k, label: null }), k).toEqual([])
    }
    for (const { path, build, result } of fieldPositions) {
      const [table, kind] = path.split(".") as [string, string]
      if (table !== "stmt" && table !== "expr") continue
      const node = build(probe)
      const parts = result === "stmt" ? stmtParts(node as TsirStmt) : exprParts(node as TsirExpr)
      expect(parts.length, path).toBeGreaterThan(0)
      expect(childFields(table, kind).length, path).toBeGreaterThan(0)
      const flat = parts.flatMap((part) => (Array.isArray(part) ? (part as readonly TsirStmt[]).flatMap((s) => (s.k === "expr" ? [s.expr] : [])) : [part as TsirExpr]))
      expect(flat, path).toContain(probe)
    }
  })

  it("expressions inside the structural records are parts of their node, in key order", () => {
    const [a, b] = [lit(1), lit(2)]
    expect(exprParts({ k: "object", decl: "t:r" as never, fields: [{ name: "x", value: a }, { name: "y", value: b }], ...meta })).toEqual([a, b])
    expect(exprParts({ k: "array", items: [{ k: "item", value: a }, { k: "spread", value: b }], ...meta })).toEqual([a, b])
    expect(exprParts({ k: "spreadMerge", sources: [{ k: "when", test: a, then: [{ k: "props", fields: [{ name: "x", value: b }] }], else: [] }], ...meta })).toEqual([a, b])
    expect(exprParts({ k: "libCall", model: "lib:es/Probe#m" as never, form: null, receiver: null, args: [a], ...meta })).toEqual([a])
    expect(exprParts({ k: "extCall", ext: "x:e" as never, args: [a], ...meta })).toEqual([a])
    expect(stmtParts({ k: "assign", target: { k: "index", base: { k: "index", base: { k: "local", local: "l:v" as never }, index: a }, index: b }, value: lit(3) })).toEqual([a, b, lit(3)])
    expect(stmtParts({ k: "switch", scrutinee: a, cases: [{ match: { k: "literal", values: [1] }, body: [], fallsThrough: false }], default: null }).length).toBe(2)
  })

  it("an unknown kind is an internal error, not a silent skip", () => {
    expect(() => exprParts({ k: "foreign" } as never)).toThrow(/unhandled node/)
    expect(() => stmtParts({ k: "foreign" } as never)).toThrow(/unhandled node/)
  })
})

/** The sequence of nodes `walkStmts` visits for every position builder
 * (statement positions, expression positions, one probe per non-`data` field,
 * every block host). Recorded from the switch-based walker BEFORE the walker
 * was derived from FIELD_ROLES (T-FLOW-02 Instruction 4) and never regenerated:
 * the derived walker must reproduce it exactly. `probe` is the probe
 * expression; `litN` a literal with value N; `s:`/`e:` a statement/expression
 * kind. */
const TRAVERSAL_ORDER: Readonly<Record<string, string>> = {
  "stmt let.init": "s:let probe",
  "stmt assign.value": "s:assign probe",
  "stmt assign.target.index": "s:assign probe lit1",
  "stmt assign.target.field.base": "s:assign probe lit1",
  "stmt assign.target.index.base": "s:assign probe lit2 lit1",
  "stmt expr": "s:expr probe",
  "stmt if.cond": "s:if probe",
  "stmt switch.scrutinee": "s:switch probe",
  "stmt forOf.iterable": "s:forOf probe",
  "stmt loop.cond": "s:loop probe",
  "stmt do-while.cond": "s:loop probe",
  "stmt for.cond": "s:loop probe",
  "stmt return": "s:return probe",
  "stmt throw": "s:throw probe",
  "stmt if.then": "s:if lit1 s:expr probe",
  "stmt if.else": "s:if lit1 s:expr probe",
  "stmt switch.case": "s:switch lit1 s:expr probe",
  "stmt switch.default": "s:switch lit1 s:expr probe",
  "stmt forOf.body": "s:forOf lit0 s:expr probe",
  "stmt loop.init": "s:loop s:expr probe",
  "stmt loop.update": "s:loop s:expr probe",
  "stmt loop.body": "s:loop s:expr probe",
  "stmt try.body": "s:try s:expr probe",
  "stmt try.handler": "s:try s:expr probe",
  "stmt try.handler.binding": "s:try s:expr probe",
  "stmt try.finalizer": "s:try s:expr probe",
  "stmt genBlock.body": "s:genBlock s:expr probe",
  "stmt lambda.stmt-body": "s:expr e:lambda s:expr probe",
  "expr field": "s:expr e:field probe",
  "expr index": "s:expr e:index probe lit2",
  "expr index.index": "s:expr e:index lit1 probe",
  "expr call": "s:expr e:call lit1 probe",
  "expr libCall": "s:expr e:libCall probe lit2",
  "expr libCall.args": "s:expr e:libCall lit1 lit2 probe",
  "expr extCall": "s:expr e:extCall probe lit2",
  "expr extCall.args": "s:expr e:extCall lit1 lit2 probe",
  "expr num": "s:expr e:num lit1 probe",
  "expr strConcat": "s:expr e:strConcat lit1 probe",
  "expr eq.l": "s:expr e:eq probe lit2",
  "expr eq": "s:expr e:eq lit1 probe",
  "expr rel.l": "s:expr e:rel probe lit2",
  "expr rel": "s:expr e:rel lit1 probe",
  "expr logic.l": "s:expr e:logic probe lit2",
  "expr logic": "s:expr e:logic lit1 probe",
  "expr not": "s:expr e:not probe",
  "expr cond.test": "s:expr e:cond probe lit2 lit3",
  "expr cond.then": "s:expr e:cond lit1 probe lit3",
  "expr cond": "s:expr e:cond lit1 lit2 probe",
  "expr object": "s:expr e:object probe",
  "expr spreadUpdate.base": "s:expr e:spreadUpdate probe lit2",
  "expr spreadUpdate": "s:expr e:spreadUpdate lit1 probe",
  "expr spreadMerge": "s:expr e:spreadMerge lit1 probe",
  "expr expr.array.items": "s:expr e:array lit1 probe",
  "expr lambda": "s:expr e:lambda probe",
  "expr typeTest": "s:expr e:typeTest probe",
  "expr assumeCast": "s:expr e:assumeCast probe",
  "expr yieldStar": "s:expr e:yieldStar probe",
  "expr spreadMerge.props": "s:expr e:spreadMerge lit1 probe",
  "expr spreadMerge.spread": "s:expr e:spreadMerge probe",
  "expr spreadMerge.when.test": "s:expr e:spreadMerge probe lit2 lit3",
  "expr spreadMerge.when.then": "s:expr e:spreadMerge lit1 probe lit3",
  "expr source.when.else": "s:expr e:spreadMerge lit1 lit2 probe",
  "expr array.item": "s:expr e:array probe",
  "expr array": "s:expr e:array probe",
  "expr exprField.value": "s:expr e:object probe",
  "expr lambda.stmt-body": "s:expr e:lambda s:return probe",
  "field stmt.let.init": "s:let probe",
  "field stmt.assign.target": "s:assign probe lit99",
  "field stmt.assign.value": "s:assign probe",
  "field stmt.expr.expr": "s:expr probe",
  "field stmt.if.cond": "s:if probe s:expr lit2 s:expr lit3",
  "field stmt.if.then": "s:if lit1 s:expr probe s:expr lit3",
  "field stmt.if.else": "s:if lit1 s:expr lit2 s:expr probe",
  "field stmt.switch.scrutinee": "s:switch probe",
  "field stmt.switch.cases": "s:switch lit1 s:expr probe",
  "field stmt.switch.default": "s:switch lit1 s:expr lit2 s:expr probe",
  "field stmt.forOf.iterable": "s:forOf probe s:expr lit2",
  "field stmt.forOf.body": "s:forOf lit1 s:expr probe",
  "field stmt.loop.init": "s:loop s:expr probe lit2 s:expr lit3 s:expr lit4",
  "field stmt.loop.cond": "s:loop s:expr lit1 probe s:expr lit3 s:expr lit4",
  "field stmt.loop.update": "s:loop s:expr lit1 lit2 s:expr probe s:expr lit4",
  "field stmt.loop.body": "s:loop s:expr lit1 lit2 s:expr lit3 s:expr probe",
  "field stmt.return.value": "s:return probe",
  "field stmt.throw.value": "s:throw probe",
  "field stmt.try.body": "s:try s:expr probe s:expr lit2 s:expr lit3",
  "field stmt.try.handler": "s:try s:expr lit1 s:expr probe s:expr lit3",
  "field stmt.try.finalizer": "s:try s:expr lit1 s:expr lit2 s:expr probe",
  "field stmt.genBlock.body": "s:genBlock s:expr probe",
  "field expr.field.obj": "s:expr e:field probe",
  "field expr.index.arr": "s:expr e:index probe lit2",
  "field expr.index.index": "s:expr e:index lit1 probe",
  "field expr.call.args": "s:expr e:call lit1 probe",
  "field expr.libCall.receiver": "s:expr e:libCall probe lit2",
  "field expr.libCall.args": "s:expr e:libCall lit1 lit2 probe",
  "field expr.extCall.receiver": "s:expr e:extCall probe lit2",
  "field expr.extCall.args": "s:expr e:extCall lit1 lit2 probe",
  "field expr.num.args": "s:expr e:num lit1 probe",
  "field expr.strConcat.parts": "s:expr e:strConcat lit1 probe",
  "field expr.eq.l": "s:expr e:eq probe lit2",
  "field expr.eq.r": "s:expr e:eq lit1 probe",
  "field expr.rel.l": "s:expr e:rel probe lit2",
  "field expr.rel.r": "s:expr e:rel lit1 probe",
  "field expr.logic.l": "s:expr e:logic probe lit2",
  "field expr.logic.r": "s:expr e:logic lit1 probe",
  "field expr.not.arg": "s:expr e:not probe",
  "field expr.cond.test": "s:expr e:cond probe lit2 lit3",
  "field expr.cond.then": "s:expr e:cond lit1 probe lit3",
  "field expr.cond.else": "s:expr e:cond lit1 lit2 probe",
  "field expr.object.fields": "s:expr e:object probe",
  "field expr.spreadUpdate.base": "s:expr e:spreadUpdate probe lit2",
  "field expr.spreadUpdate.fields": "s:expr e:spreadUpdate lit1 probe",
  "field expr.spreadMerge.sources": "s:expr e:spreadMerge lit1 probe",
  "field expr.array.items": "s:expr e:array lit1 probe",
  "field expr.lambda.body": "s:expr e:lambda probe",
  "field expr.typeTest.arg": "s:expr e:typeTest probe",
  "field expr.assumeCast.arg": "s:expr e:assumeCast probe",
  "field expr.yieldStar.arg": "s:expr e:yieldStar probe",
  "field place.field.base": "s:assign probe lit99",
  "field place.index.base": "s:assign probe lit2 lit99",
  "field place.index.index": "s:assign lit1 probe lit99",
  "field source.props.fields": "s:expr e:spreadMerge lit1 probe",
  "field source.spread.value": "s:expr e:spreadMerge probe",
  "field source.when.test": "s:expr e:spreadMerge probe lit2 lit3",
  "field source.when.then": "s:expr e:spreadMerge lit1 probe lit3",
  "field source.when.else": "s:expr e:spreadMerge lit1 lit2 probe",
  "field item.item.value": "s:expr e:array probe",
  "field item.spread.value": "s:expr e:array probe",
  "field exprField.value": "s:expr e:object probe",
  "field switchCase.body": "s:switch lit1 s:expr probe",
  "host if.then": "s:if lit1 s:expr probe",
  "host if.else": "s:if lit1 s:expr probe",
  "host switch.case": "s:switch lit1 s:expr probe",
  "host switch.default": "s:switch lit1 s:expr probe",
  "host forOf.body": "s:forOf lit0 s:expr probe",
  "host loop.init": "s:loop s:expr probe",
  "host loop.update": "s:loop s:expr probe",
  "host loop.body": "s:loop s:expr probe",
  "host try.body": "s:try s:expr probe",
  "host try.handler": "s:try s:expr probe",
  "host try.handler.binding": "s:try s:expr probe",
  "host try.finalizer": "s:try s:expr probe",
  "host genBlock.body": "s:genBlock s:expr probe",
  "host lambda.stmt-body": "s:expr e:lambda s:expr probe"
}

function trace(roots: readonly TsirStmt[]): string {
  const out: string[] = []
  walkStmts(roots, {
    stmt: (s) => out.push(`s:${s.k}`),
    expr: (e) => out.push(e === probe ? "probe" : e.k === "lit" ? `lit${String(e.value)}` : `e:${e.k}`),
  })
  return out.join(" ")
}

describe("traversal order is pinned (T-FLOW-02 Instruction 4)", () => {
  const current: Record<string, string> = {}
  for (const [n, mk] of stmtPositions) current[`stmt ${n}`] = trace([mk(probe)])
  for (const [n, mk] of exprPositions) current[`expr ${n}`] = trace([{ k: "expr", expr: mk(probe) }])
  for (const f of fieldPositions) {
    const built = f.build(probe)
    current[`field ${f.path}`] = trace([f.result === "stmt" ? (built as TsirStmt) : { k: "expr", expr: built as TsirExpr }])
  }
  for (const [n, host] of blockHosts) current[`host ${n}`] = trace([host({ k: "expr", expr: probe })])

  it.each(Object.entries(TRAVERSAL_ORDER))("%s", (name, expected) => {
    expect(current[name], name).toBe(expected)
  })

  it("no recorded position disappeared and every current position is recorded", () => {
    expect(Object.keys(current).sort()).toEqual(Object.keys(TRAVERSAL_ORDER).sort())
  })
})
