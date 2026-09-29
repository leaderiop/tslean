import { describe, expect, it } from "vitest"
import type { DeclId, TsirExpr, TsirFunction, TsirProgram, TsirStmt, TsirType } from "@ts-lean/tsir"
import { analyzeThrownTypes } from "../src/throws.ts"
import { LibraryRegistry } from "../src/registry/index.ts"

/** T-P0-33: the thrown-type analysis reaches a call in EVERY child position of
 * every TSIR statement and expression kind. The two case tables are mapped
 * types over the kinds, so a new `TsirStmt`/`TsirExpr` kind fails to COMPILE
 * here (as `tsir-walk.ts` fails on its `assertNever`) until it is listed. */

const span = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const BOOM: TsirType = { k: "lit", value: "boom" }
const meta = { type: NUM, span }
const lit = (value: number): TsirExpr => ({ k: "lit", value, ...meta })
const THROWER = "v:input.ts#thrower" as DeclId
const local = (name: string) => `l:${name}` as never

/** The call under test: reaching it makes the caller throw "boom". */
const callThrower: TsirExpr = { k: "call", callee: THROWER, args: [], ...meta }

type Wrap<K extends string> = { readonly [P in K]: (child: TsirExpr) => TsirExpr | null }
const exprCases: Wrap<TsirExpr["k"]> = {
  lit: () => null,
  libConst: () => null,
  var: () => null,
  field: (c) => ({ k: "field", obj: c, name: "n", optionalChain: false, ...meta }),
  index: (c) => ({ k: "index", arr: c, index: lit(0), ...meta }),
  call: (c) => ({ k: "call", callee: local("f"), args: [c], ...meta }),
  libCall: (c) => ({ k: "libCall", model: "lib:es/Probe#m" as never, receiver: c, args: [], ...meta }),
  extCall: (c) => ({ k: "extCall", ext: "x:e" as never, receiver: c, args: [], ...meta }),
  num: (c) => ({ k: "num", op: "add", args: [lit(1), c], ...meta }),
  strConcat: (c) => ({ k: "strConcat", parts: [c], ...meta }),
  eq: (c) => ({ k: "eq", strict: true, negate: false, l: lit(1), r: c, ...meta }),
  logic: (c) => ({ k: "logic", op: "and", l: lit(1), r: c, ...meta }),
  not: (c) => ({ k: "not", arg: c, ...meta }),
  cond: (c) => ({ k: "cond", test: lit(1), then: lit(2), else: c, ...meta }),
  object: (c) => ({ k: "object", decl: "t:r" as never, fields: [{ name: "n", value: c }], ...meta }),
  spreadUpdate: (c) => ({ k: "spreadUpdate", base: lit(0), fields: [{ name: "n", value: c }], ...meta }),
  spreadMerge: (c) => ({ k: "spreadMerge", sources: [{ k: "when", test: lit(1), then: [], else: [{ k: "props", fields: [{ name: "n", value: c }] }] }], ...meta }),
  array: (c) => ({ k: "array", items: [{ k: "spread", value: c }], ...meta }),
  lambda: (c) => ({ k: "lambda", params: [], body: c, captures: [], ...meta }),
  typeTest: (c) => ({ k: "typeTest", op: "isUndef", arg: c, value: null, ...meta }),
  assumeCast: (c) => ({ k: "assumeCast", arg: c, to: NUM, assumption: "a:1" as never, ...meta }),
  yieldStar: (c) => ({ k: "yieldStar", arg: c, ...meta }),
}
// Extra child positions of kinds that hold several.
const moreExprPositions: ReadonlyArray<readonly [string, (c: TsirExpr) => TsirExpr]> = [
  ["index.index", (c) => ({ k: "index", arr: lit(0), index: c, ...meta })],
  ["libCall.args", (c) => ({ k: "libCall", model: "lib:es/Probe#m" as never, receiver: null, args: [c], ...meta })],
  ["extCall.args", (c) => ({ k: "extCall", ext: "x:e" as never, args: [c], ...meta })],
  ["eq.l", (c) => ({ k: "eq", strict: true, negate: false, l: c, r: lit(1), ...meta })],
  ["logic.l", (c) => ({ k: "logic", op: "or", l: c, r: lit(1), ...meta })],
  ["cond.test", (c) => ({ k: "cond", test: c, then: lit(1), else: lit(2), ...meta })],
  ["cond.then", (c) => ({ k: "cond", test: lit(1), then: c, else: lit(2), ...meta })],
  ["spreadUpdate.base", (c) => ({ k: "spreadUpdate", base: c, fields: [], ...meta })],
  ["spreadMerge.spread", (c) => ({ k: "spreadMerge", sources: [{ k: "spread", value: c }], ...meta })],
  ["spreadMerge.when.test", (c) => ({ k: "spreadMerge", sources: [{ k: "when", test: c, then: [], else: [] }], ...meta })],
  ["spreadMerge.when.then", (c) => ({ k: "spreadMerge", sources: [{ k: "when", test: lit(1), then: [{ k: "spread", value: c }], else: [] }], ...meta })],
  ["spreadMerge.props", (c) => ({ k: "spreadMerge", sources: [{ k: "props", fields: [{ name: "n", value: c }] }], ...meta })],
  ["array.item", (c) => ({ k: "array", items: [{ k: "item", value: c }], ...meta })],
  ["lambda.stmt-body", (c) => ({ k: "lambda", params: [], body: [{ k: "return", value: c }], captures: [], ...meta })],
]

// Statement positions, each holding the call in ONE place (`c`).
const ret = (value: TsirExpr | null): TsirStmt => ({ k: "return", value })
const stmtPositionList: ReadonlyArray<readonly [string, (c: TsirExpr) => TsirStmt]> = [
  ["let.init", (c) => ({ k: "let", id: local("v"), name: "v", type: NUM, mutable: false, init: c })],
  ["assign.value", (c) => ({ k: "assign", target: { k: "local", local: local("v") }, value: c })],
  ["assign.target.index", (c) => ({ k: "assign", target: { k: "index", base: { k: "local", local: local("v") }, index: c }, value: lit(1) })],
  ["expr", (c) => ({ k: "expr", expr: c })],
  ["if.cond", (c) => ({ k: "if", cond: c, then: [], else: [] })],
  ["if.then", (c) => ({ k: "if", cond: lit(1), then: [{ k: "expr", expr: c }], else: [] })],
  ["if.else", (c) => ({ k: "if", cond: lit(1), then: [], else: [{ k: "expr", expr: c }] })],
  ["switch.scrutinee", (c) => ({ k: "switch", scrutinee: c, cases: [], default: null })],
  ["switch.case", (c) => ({ k: "switch", scrutinee: lit(1), cases: [{ match: { k: "literal", values: [1] }, body: [{ k: "expr", expr: c }], fallsThrough: false }], default: null })],
  ["switch.default", (c) => ({ k: "switch", scrutinee: lit(1), cases: [], default: [{ k: "expr", expr: c }] })],
  ["forOf.iterable", (c) => ({ k: "forOf", binding: local("y"), iterable: c, body: [], label: null })],
  ["forOf.body", (c) => ({ k: "forOf", binding: local("y"), iterable: lit(0), body: [{ k: "expr", expr: c }], label: null })],
  ["loop.init", (c) => ({ k: "loop", kind: "for", init: [{ k: "expr", expr: c }], cond: null, update: [], body: [], label: null })],
  ["loop.cond", (c) => ({ k: "loop", kind: "while", init: [], cond: c, update: [], body: [], label: null })],
  ["loop.update", (c) => ({ k: "loop", kind: "for", init: [], cond: null, update: [{ k: "expr", expr: c }], body: [], label: null })],
  ["loop.body", (c) => ({ k: "loop", kind: "doWhile", init: [], cond: null, update: [], body: [{ k: "expr", expr: c }], label: null })],
  ["return", (c) => ret(c)],
  ["throw", (c) => ({ k: "throw", value: c })],
  ["try.body", (c) => ({ k: "try", body: [{ k: "expr", expr: c }], catchBinding: null, handler: null, finalizer: [] })],
  ["try.handler", (c) => ({ k: "try", body: [], catchBinding: null, handler: [{ k: "expr", expr: c }], finalizer: null })],
  ["try.finalizer", (c) => ({ k: "try", body: [], catchBinding: null, handler: null, finalizer: [{ k: "expr", expr: c }] })],
  ["genBlock.body", (c) => ({ k: "genBlock", lib: "lib:es/Probe#gen" as never, body: [{ k: "expr", expr: c }] })],
]

// Every statement kind must own at least one listed position (or be a leaf):
// a new kind fails to compile until it is classified here.
const stmtKindCovered: { readonly [K in TsirStmt["k"]]: "leaf" | "positions" } = {
  let: "positions", assign: "positions", expr: "positions", if: "positions", switch: "positions", forOf: "positions",
  loop: "positions", break: "leaf", continue: "leaf", return: "positions", throw: "positions", try: "positions", genBlock: "positions",
}
const stmtPositions = stmtPositionList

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

  // Expression kinds in their (first) child position AND in the extra ones, under an
  // `if` condition (the position the old walk skipped) and under an assignment value.
  const exprPositions: ReadonlyArray<readonly [string, (c: TsirExpr) => TsirExpr]> = [
    ...Object.entries(exprCases).flatMap(([k, mk]) => (mk(lit(0)) === null ? [] : [[k, (c: TsirExpr) => mk(c)!] as const])),
    ...moreExprPositions,
  ]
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
void BOOL
