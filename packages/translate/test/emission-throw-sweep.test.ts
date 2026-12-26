import { describe, expect, it } from "vitest"
import type { NumOp, TsirExpr, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { NUM_OP_TABLE } from "../src/expr.ts"
import { atHeldTypes } from "../src/held-types.ts"
import { indexProgram } from "../src/program.ts"
import { leanNames } from "../src/lean-names.ts"
import { programShapes, shapeOfRecord } from "../src/shapes.ts"
import { moduleOf, functionOf, translateOne } from "./support/translate-one.ts"

/** T-OUT-08, the sweep of every `throw new Error(` of `packages/translate/src`: the sites that are INVARIANTS (the front
 * cannot construct the input that violates them) are pinned here by building, by hand, the TSIR the invariant forbids and
 * asserting the exact `ts-lean internal error:` message, so the guard is real and a change that turns it into a silent
 * wrong emission fails. The sites a valid TypeScript program CAN reach are not here: they are rows of
 * `spread-merge-optional.test.ts` (the one reachable site, `emitSpreadMerge`) and their front-end exclusion is the
 * handoff's table. D-05: the exception is reserved for a violated internal invariant. */

const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const e = (fields: Record<string, unknown>, type: TsirType = NUM): TsirExpr => ({ type, span: SPAN, ...fields }) as unknown as TsirExpr
const num = (n: number): TsirExpr => e({ k: "lit", value: n })
const record = (name: string, fields: readonly { name: string; type: TsirType; optional: boolean }[]): TsirTypeDecl =>
  ({ k: "record", id: `t:input.ts#${name}`, name, fields, exact: true }) as TsirTypeDecl
const ref = (name: string): TsirType => ({ k: "ref", decl: `t:input.ts#${name}` })
const stmt = (fields: Record<string, unknown>): TsirStmt => ({ span: SPAN, ...fields }) as unknown as TsirStmt

const OPT = record("Opt", [{ name: "p", type: NUM, optional: true }])
const REQ = record("Req", [{ name: "p", type: NUM, optional: false }])
const OUT = record("Out", [{ name: "p", type: NUM, optional: false }])
const optVal = e({ k: "object", decl: "t:input.ts#Opt", fields: [] }, ref("Opt"))
const merge = (type: TsirType, ...sources: unknown[]): TsirExpr => e({ k: "spreadMerge", sources }, type)

describe("every remaining emission invariant of the translator is real (T-OUT-08)", () => {
  it("expr.ts NumOp: every NumOp of the schema has a TsLean.JsNum row; a TSIR op without one is an internal error", () => {
    const ops = { add: 1, sub: 1, mul: 1, div: 1, mod: 1, neg: 1, lt: 1, le: 1, gt: 1, ge: 1, eq: 1, ne: 1, floorDiv: 1 } satisfies Record<NumOp, 1>
    for (const op of Object.keys(ops)) expect(NUM_OP_TABLE[op], op).toBeDefined()
    expect(() => translateOne({ expr: e({ k: "num", op: "bogus", args: [num(1)] }) })).toThrow("ts-lean internal error: NumOp bogus has no TsLean.JsNum mapping")
  })

  it("expr.ts / types.ts option: the option whose none is both null and undefined is no invariant since T-P6-56 (`TsLean.Nilable`)", () => {
    // The invariant this row pinned (no Lean carrier, the front refuses it first) is retired: the type is emitted.
    const both: TsirType = { k: "option", some: NUM, none: "both" }
    expect(translateOne({ stmts: [] }, { params: { x: both } }).outcome.status).toBe("emitted")
    expect(translateOne({ expr: e({ k: "var", ref: "l:x" }, both) }, { params: { x: both }, result: both }).text).toContain("(x : (TsLean.Nilable TsLean.JsNum))")
  })

  it("expr.ts spreadMerge: a non-record literal type, a spread of a non-record, a required slot without a source or with only optional sources", () => {
    const types = [OPT, REQ, OUT]
    expect(() => translateOne({ expr: merge(NUM, { k: "props", fields: [] }) }, { types })).toThrow("ts-lean internal error: spreadMerge needs a record type")
    expect(() => translateOne({ expr: merge(ref("Out"), { k: "spread", value: num(1) }) }, { types })).toThrow("ts-lean internal error: spreadMerge spread of a non-record")
    expect(() => translateOne({ expr: merge(ref("Out"), { k: "props", fields: [] }) }, { types })).toThrow("ts-lean internal error: spreadMerge required field p has no source")
    expect(() => translateOne({ expr: merge(ref("Out"), { k: "spread", value: optVal }) }, { types })).toThrow("ts-lean internal error: spreadMerge required field p has only optional sources")
    // the reachable neighbour is no longer an exception: a later required source decides the slot
    const req = e({ k: "object", decl: "t:input.ts#Req", fields: [{ name: "p", value: num(2) }] }, ref("Req"))
    expect(translateOne({ expr: merge(ref("Out"), { k: "spread", value: optVal }, { k: "spread", value: req }) }, { types }).outcome.status).toBe("emitted")
  })

  it("refusal.ts assertNever: a node kind the schema does not have is an internal error, never a dropped node (D-05 Decision 1)", () => {
    expect(() => translateOne({ expr: e({ k: "bogusKind" }) })).toThrow('ts-lean internal error: no emission for TSIR expression "bogusKind"')
    expect(() => translateOne({ stmts: [stmt({ k: "bogusKind" })] })).toThrow('ts-lean internal error: no emission for TSIR statement "bogusKind"')
    // `held-types.ts` is the first reader of a program, and names the node itself: a later stage that does is no guard of it
    const pass = (...body: TsirStmt[]) => () => atHeldTypes([moduleOf("input.ts", { functions: [functionOf("input.ts", "f", { result: NUM, body })] })])
    expect(pass(stmt({ k: "return", value: e({ k: "bogusKind" }) }))).toThrow('ts-lean internal error: no emission for TSIR expression "bogusKind"')
    expect(pass(stmt({ k: "bogusKind" }))).toThrow('ts-lean internal error: no emission for TSIR statement "bogusKind"')
    // inside another node: a statement of a branch, an operand, a source of a literal, the base of a place
    expect(() => translateOne({ stmts: [stmt({ k: "if", cond: e({ k: "lit", value: true }, { k: "bool" }), then: [stmt({ k: "bogusKind" })], else: [] })] })).toThrow('ts-lean internal error: no emission for TSIR statement "bogusKind"')
    expect(() => translateOne({ expr: e({ k: "num", op: "neg", args: [e({ k: "bogusKind" })] }) })).toThrow('ts-lean internal error: no emission for TSIR expression "bogusKind"')
    expect(() => translateOne({ expr: merge(ref("Out"), { k: "bogusKind" }) }, { types: [OUT] })).toThrow('ts-lean internal error: no emission for object source "bogusKind"')
    const assign = (target: unknown): TsirStmt => stmt({ k: "assign", target, value: num(1) })
    for (const target of [{ k: "bogusKind" }, { k: "field", base: { k: "bogusKind" }, name: "p" }]) {
      expect(() => translateOne({ stmts: [assign(target)] })).toThrow('ts-lean internal error: no emission for assignment place "bogusKind"')
    }
  })

  it("stmt.ts: a `return` in a `for` update (an inline frame) has no Lean jump; the front lowers only expressions there", () => {
    const loop = (update: TsirStmt[]): TsirStmt => stmt({ k: "loop", kind: "for", init: [], cond: null, update, body: [], label: null })
    expect(() => translateOne({ stmts: [loop([stmt({ k: "return", value: null })])] })).toThrow("ts-lean internal error: `return` inside a `for` initialiser or update")
  })

  it("stmt.ts: a `break`/`continue` from a `for` update to an enclosing loop has no Lean jump; TypeScript has no statement in an update (reviewer addition)", () => {
    const outer = (word: string): TsirStmt =>
      stmt({
        k: "loop",
        kind: "for",
        init: [],
        cond: null,
        update: [],
        body: [stmt({ k: "loop", kind: "for", init: [], cond: null, update: [stmt({ k: word, label: "o" })], body: [], label: null })],
        label: "o",
      })
    for (const word of ["break", "continue"]) {
      expect(() => translateOne({ stmts: [outer(word)] }), word).toThrow(`ts-lean internal error: \`${word}\` to loop`)
    }
  })

  it("shapes.ts: one shape name for two different structures is an internal error (an 8-hex-digit collision), never a merge", () => {
    const mod = moduleOf("input.ts", { types: [record("Point", [{ name: "x", type: NUM, optional: false }])], functions: [functionOf("input.ts", "f", { result: NUM, body: [] })] })
    const names = leanNames(indexProgram([mod]), "TsLeanCorpus")
    const decls = new Map(mod.types.map((d) => [d.id as string, d]))
    const decl = mod.types[0] as Extract<TsirTypeDecl, { k: "record" }>
    const first = shapeOfRecord(decl, decls, names)!
    expect(first).toBeDefined()
    const seeded = (shape: typeof first): typeof decls => {
      const fresh = new Map(decls)
      programShapes(fresh, names).byName.set(shape.name, shape)
      return fresh
    }
    expect(() => shapeOfRecord(decl, seeded({ ...first, lines: [...first.lines, "  y : Unit"] }), names)).toThrow(`ts-lean internal error: record shape name ${first.name} denotes two different structures`)
    // the same structure under the same name is the same shape
    expect(shapeOfRecord(decl, seeded(first), names)).toBe(first)
  })
})
