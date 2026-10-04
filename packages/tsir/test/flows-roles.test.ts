// flows.ts first: it must not read walk.ts at module top level (ESM import cycles).
import { describe, expect, it } from "vitest"
import { FIELD_ROLES, FLOW_RULES, flowRules, NO_LIBRARY_FACTS, OPERAND_REASONS, programFlows, type FieldRole, type FlowRule } from "../src/flows.ts"
import type { TsirExpr, TsirStmt } from "../src/index.ts"
import { walkExpr, walkStmts } from "../src/walk.ts"
import { blockHosts, fieldPositions, FIELD_BUILDERS, meta, roleFieldPaths, syntheticProgram } from "./support/positions.ts"

/** T-FLOW-02: the role table is total, justified and reachable. (Totality over
 * the node types themselves is the compiler's job: `FIELD_ROLES` is
 * `satisfies` a mapped type over `keyof` every node kind.) */

const probe: TsirExpr = { k: "var", ref: "l:probe" as never, ...meta }

/** Every (path, role) of the table, including `data`. */
function allRoles(): Array<readonly [path: string, role: FieldRole]> {
  const out: Array<readonly [string, FieldRole]> = []
  for (const [table, entries] of Object.entries(FIELD_ROLES)) {
    if (table === "exprField" || table === "switchCase") {
      for (const [field, role] of Object.entries(entries)) out.push([`${table}.${field}`, role as FieldRole])
    } else {
      for (const [kind, fields] of Object.entries(entries)) for (const [field, role] of Object.entries(fields as Record<string, FieldRole>)) out.push([`${table}.${kind}.${field}`, role])
    }
  }
  return out
}

describe("FIELD_ROLES (T-FLOW-02)", () => {
  it("(a) every non-data field has a builder in fieldPositions, and no builder is orphaned", () => {
    expect(fieldPositions.map((f) => f.path).sort()).toEqual([...roleFieldPaths].sort())
    expect(Object.keys(FIELD_BUILDERS).sort()).toEqual([...roleFieldPaths].sort())
    expect(roleFieldPaths.length).toBeGreaterThan(60)
  })

  it("(b) every operand has a one-line reason, and no reason exists for a non-operand", () => {
    const operands = allRoles().filter(([, role]) => role === "operand").map(([path]) => path)
    expect(Object.keys(OPERAND_REASONS).sort()).toEqual(operands.sort())
    for (const [path, reason] of Object.entries(OPERAND_REASONS)) {
      expect(reason.trim(), path).not.toBe("")
      expect(reason, path).not.toContain("\n")
    }
  })

  it("(c) every builder's probe is reached, directly and under every block host", () => {
    for (const { path, build, result } of fieldPositions) {
      const built = build(probe)
      const asStmt: TsirStmt = result === "stmt" ? (built as TsirStmt) : { k: "expr", expr: built as TsirExpr }
      let direct = false
      walkStmts([asStmt], { expr: (e) => { if (e === probe) direct = true } })
      expect(direct, path).toBe(true)
      if (result === "expr") {
        let bare = false
        walkExpr(built as TsirExpr, { expr: (e) => { if (e === probe) bare = true } })
        expect(bare, `${path} (walkExpr)`).toBe(true)
      }
      for (const [host, wrap] of blockHosts) {
        let hit = false
        walkStmts([wrap(asStmt)], { expr: (e) => { if (e === probe) hit = true } })
        expect(hit, `${path} under ${host}`).toBe(true)
      }
    }
  })

  it("(d) the rules named by the table are exactly the nine FlowRule literals", () => {
    const named = new Set<FlowRule>(allRoles().flatMap(([, role]) => flowRules(role)))
    expect([...named].sort()).toEqual([...FLOW_RULES].sort())
    expect(FLOW_RULES).toHaveLength(9)
  })

  it("(e) logic.l and logic.r are `self` flows", () => {
    expect(FIELD_ROLES.expr.logic.l).toEqual({ flow: "self" })
    expect(FIELD_ROLES.expr.logic.r).toEqual({ flow: "self" })
  })
  // The decline of `logic.l` when op = "and" (`a && b` yields `a` only when it
  // is falsy, a primitive) is behaviour of the site enumeration (T-FLOW-03).
  it("(e') the enumeration declines logic.l when op = and, and only then", () => {
    const sitesOf = (op: "and" | "or" | "nullish") => {
      const l: TsirExpr = { ...probe }
      const r: TsirExpr = { ...probe }
      const program = syntheticProgram([{ name: "f", body: [{ k: "expr", expr: { k: "logic", op, l, r, ...meta } }] }])
      const flows = programFlows(program, NO_LIBRARY_FACTS).get("v:input.ts#f")
      return { l: flows?.sites.filter((s) => s.value === l).length, r: flows?.sites.filter((s) => s.value === r).length }
    }
    expect(sitesOf("and")).toEqual({ l: 0, r: 1 })
    expect(sitesOf("or")).toEqual({ l: 1, r: 1 })
    expect(sitesOf("nullish")).toEqual({ l: 1, r: 1 })
  })

  it("containers are operands: only element records carry the container's flow roles", () => {
    expect(FIELD_ROLES.expr.object.fields).toBe("operand")
    expect(FIELD_ROLES.expr.spreadUpdate.fields).toBe("operand")
    expect(FIELD_ROLES.expr.array.items).toBe("operand")
    expect(FIELD_ROLES.expr.spreadMerge.sources).toBe("operand")
    expect(FIELD_ROLES.exprField.value).toEqual({ flow: "slot" })
    expect(FIELD_ROLES.item.item.value).toEqual({ flow: "element" })
    expect(FIELD_ROLES.item.spread.value).toEqual({ flow: "element" })
  })

  it("assumeCast.arg is the one two-site field: self plus castTo", () => {
    expect(flowRules(FIELD_ROLES.expr.assumeCast.arg)).toEqual(["self", "castTo"])
    const twoSite = allRoles().filter(([, role]) => flowRules(role).length > 1).map(([path]) => path)
    expect(twoSite).toEqual(["expr.assumeCast.arg"])
  })
})
