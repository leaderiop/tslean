import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirStmt } from "../src/index.ts"
import { exprParts, EXPR_FIELDS, stmtParts, STMT_FIELDS, walkExpr, walkStmts } from "../src/walk.ts"
import { exprPositions, lit, meta, stmtPositions } from "./support/positions.ts"

/** T-P0-38: the walker's own contract, independent of any analysis. The
 * analysis sweeps over the same position tables stay in `@ts-lean/front`. */

describe("one-level child API and field-role tables (T-P0-38)", () => {
  it("stmtParts / exprParts agree with walkStmts / walkExpr on every listed position", () => {
    const probe: TsirExpr = { k: "var", ref: "l:probe" as never, ...meta }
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

  it("`child` fields are exactly what the one-level API exposes for a fully populated node", () => {
    // A node kind with a `child`-role field must yield at least one part on a
    // populated example, and a kind with none must yield none.
    for (const [name, mk] of exprPositions) {
      const node = mk(lit(0))
      const kind = node.k
      const hasChild = Object.values(EXPR_FIELDS[kind]).includes("child")
      expect(hasChild, name).toBe(true)
      expect(exprParts(node).length, name).toBeGreaterThan(0)
    }
    for (const [name, mk] of stmtPositions) {
      const node = mk(lit(0))
      expect(Object.values(STMT_FIELDS[node.k]).includes("child"), name).toBe(true)
      expect(stmtParts(node).length, name).toBeGreaterThan(0)
    }
    expect(stmtParts({ k: "break", label: null })).toEqual([])
    expect(exprParts(lit(0))).toEqual([])
  })
})
