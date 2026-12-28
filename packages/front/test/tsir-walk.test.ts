import { describe, expect, it } from "vitest"
import { walkStmts, type DeclId, type TsirExpr, type TsirFunction, type TsirProgram, type TsirStmt, type TsirType } from "@ts-lean/tsir"
import { analyzeThrownTypes } from "../src/throws.ts"
import { effectSummary } from "../src/lower/module.ts"
import { LibraryRegistry } from "../src/registry/index.ts"
import { blockHosts, BOOM, callThrower, exprPositions, lit, local, meta, NUM, span, stmtKindCovered, stmtPositions, THROWER } from "../../tsir/test/support/positions.ts"

/** T-P0-33: the thrown-type analysis reaches a call in EVERY child position of
 * every TSIR statement and expression kind. The two case tables are mapped
 * types over the kinds, so a new `TsirStmt`/`TsirExpr` kind fails to COMPILE
 * here (as `@ts-lean/tsir` (`walk.ts`) fails on its `assertNever`) until it is listed. */

function fn(id: string, body: readonly TsirStmt[]): TsirFunction {
  return {
    id: id as DeclId, name: id, exported: true, typeParams: [], params: [], result: NUM, throws: null,
    effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
    ownership: null, body, span, specs: null,
  }
}

function thrownBy(body: readonly TsirStmt[]): readonly TsirType[] | undefined {
  const thrower = fn(THROWER, [{ k: "throw", value: { k: "lit", value: "boom", type: BOOM, span } }])
  const caller = fn("v:input.ts#caller", body)
  const program = { modules: [{ path: "input.ts", functions: [thrower, caller], types: [], constants: [], externals: [], assumptions: [] }] } as unknown as TsirProgram
  return analyzeThrownTypes(program, new LibraryRegistry([])).thrownByFn.get(caller.id)
}

describe("thrown-type walk reaches every TSIR position (T-P0-33)", () => {
  it("every statement kind classified as having positions has a listed position", () => {
    for (const [kind, cover] of Object.entries(stmtKindCovered)) {
      if (cover === "positions") expect(stmtPositions.some(([name]) => name === kind || name.startsWith(`${kind}.`)), kind).toBe(true)
    }
  })

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("statement position %s", (_name, mk) => {
    expect(thrownBy([mk(callThrower)])).toContainEqual(BOOM)
  })

  it.each(exprPositions.map(([name, mk]) => [name, mk] as const))("expression position %s under an if condition", (_name, mk) => {
    expect(thrownBy([{ k: "if", cond: mk(callThrower), then: [], else: [] }])).toContainEqual(BOOM)
  })
  it.each(exprPositions.map(([name, mk]) => [name, mk] as const))("expression position %s under an assignment value", (_name, mk) => {
    expect(thrownBy([{ k: "assign", target: { k: "local", local: local("v") }, value: mk(callThrower) }])).toContainEqual(BOOM)
  })

  it("a `try` anywhere in the body (nested, in a loop, in a lambda) is a catch", () => {
    const tryStmt: TsirStmt = { k: "try", body: [], catchBinding: null, handler: [], finalizer: null }
    const unknownCall: TsirExpr = { k: "extCall", ext: "x:e" as never, args: [], ...meta }
    const nested: TsirStmt = { k: "if", cond: lit(1), then: [{ k: "loop", kind: "while", init: [], cond: lit(1), update: [], body: [tryStmt], label: null }], else: [] }
    const inLambda: TsirStmt = { k: "expr", expr: { k: "lambda", params: [], body: [tryStmt], captures: [], ...meta } }
    for (const body of [[nested], [inLambda]]) {
      const program = { modules: [{ path: "input.ts", functions: [fn("v:input.ts#c", [{ k: "expr", expr: unknownCall }, ...body])], types: [], constants: [], externals: [], assumptions: [] }] } as unknown as TsirProgram
      const analysis = analyzeThrownTypes(program, new LibraryRegistry([]))
      expect(analysis.violations.map((v) => v.code)).toEqual(["TSL-E239"])
    }
  })
})

describe("module effect summary reaches every TSIR position (T-P0-38)", () => {
  const libCall: TsirExpr = { k: "libCall", model: "lib:es/Probe#m" as never, form: null, receiver: null, args: [], ...meta }
  const P = "l:f_p" as never
  const writeTo = (root: string): TsirStmt => ({ k: "assign", target: { k: "field", base: { k: "local", local: root as never }, name: "a" }, value: lit(1) })

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("libEffects sees a lib call in statement position %s", (_name, mk) => {
    expect(effectSummary([mk(libCall)], []).libEffects).toEqual(["lib:es/Probe#m"])
  })
  it.each(exprPositions.map(([name, mk]) => [name, mk] as const))("libEffects sees a lib call in expression position %s", (_name, mk) => {
    expect(effectSummary([{ k: "expr", expr: mk(libCall) }], []).libEffects).toEqual(["lib:es/Probe#m"])
  })
  it.each(blockHosts.map(([name, host]) => [name, host] as const))("a parameter write in block position %s is a param mutation", (_name, host) => {
    expect(effectSummary([host(writeTo(P))], [P]).mutatesParams).toEqual([P])
  })
  it.each(blockHosts.map(([name, host]) => [name, host] as const))("a non-parameter write in block position %s is a capture/local mutation", (_name, host) => {
    const summary = effectSummary([host(writeTo("l:f_other"))], [P])
    expect(summary.mutatesCaptures).toBe(true)
    expect(summary.mutatesParams).toEqual([])
  })
  it.each(blockHosts.map(([name, host]) => [name, host] as const))("a throw in block position %s sets throws", (_name, host) => {
    expect(effectSummary([host({ k: "throw", value: lit(1) })], []).throws).toBe(true)
  })
  it("a lambda's own parameter write is not a capture mutation", () => {
    const lambda: TsirExpr = { k: "lambda", params: [{ id: "l:f_q" as never, name: "q", type: NUM }], body: [writeTo("l:f_q")], captures: [], ...meta }
    expect(effectSummary([{ k: "expr", expr: lambda }], []).mutatesCaptures).toBe(false)
  })
  it.each(blockHosts.map(([name, host]) => [name, host] as const))("a new value for a local declared in block position %s ends with the call (T-P6-565)", (_name, host) => {
    const O = "l:f_own" as never
    const declare: TsirStmt = { k: "let", id: O, name: "own", type: NUM, mutable: true, init: lit(0) }
    const rebind: TsirStmt = { k: "assign", target: { k: "local", local: O }, value: lit(1) }
    const captures = (body: readonly TsirStmt[]): boolean => effectSummary(body, []).mutatesCaptures
    expect(captures([host(declare), host(rebind)])).toBe(false)
    // Not declared here: it may be a value of the module.
    expect(captures([host(rebind)])).toBe(true)
    // The local may be another name for a value of the module, and one harmless write says nothing of the next.
    expect(captures([host(declare), host(writeTo(O))])).toBe(true)
    expect(captures([host(declare), host(rebind), host(writeTo("l:f_other"))])).toBe(true)
  })
  it("control: no lib call, no writes, no throw", () => {
    expect(effectSummary([{ k: "return", value: lit(1) }], [])).toEqual({ throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] })
  })
})
