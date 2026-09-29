import type { DeclId, TsirExpr, TsirProgram, TsirStmt, TsirType } from "@ts-lean/tsir"

/** Shared TSIR position tables (T-P0-33, T-P0-38): every child position of every
 * statement and expression kind, as builders that place ONE probe expression
 * (`c`) in that position. The tables are mapped types over the node kinds, so a
 * new `TsirStmt` / `TsirExpr` kind fails to COMPILE here until it is listed.
 * Every analysis over a lowered body (thrown types, effect summary, exactness,
 * parameter ownership, local mutation) is tested against the same tables, so
 * no analysis can see fewer positions than another. */

export const span = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
export const NUM: TsirType = { k: "num" }
export const BOOL: TsirType = { k: "bool" }
export const BOOM: TsirType = { k: "lit", value: "boom" }
export const meta = { type: NUM, span }
export const lit = (value: number): TsirExpr => ({ k: "lit", value, ...meta })
export const THROWER = "v:input.ts#thrower" as DeclId
export const local = (name: string) => `l:${name}` as never

/** The call under test: reaching it makes the caller throw "boom". */
export const callThrower: TsirExpr = { k: "call", callee: THROWER, args: [], ...meta }

export type Wrap<K extends string> = { readonly [P in K]: (child: TsirExpr) => TsirExpr | null }
export const exprCases: Wrap<TsirExpr["k"]> = {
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
export const moreExprPositions: ReadonlyArray<readonly [string, (c: TsirExpr) => TsirExpr]> = [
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


const ret = (value: TsirExpr | null): TsirStmt => ({ k: "return", value })
const exprStmt = (expr: TsirExpr): TsirStmt => ({ k: "expr", expr })

/** Positions that host a STATEMENT (a nested block): `host(inner)` wraps one
 * statement. */
export const blockHosts: ReadonlyArray<readonly [string, (inner: TsirStmt) => TsirStmt]> = [
  ["if.then", (s) => ({ k: "if", cond: lit(1), then: [s], else: [] })],
  ["if.else", (s) => ({ k: "if", cond: lit(1), then: [], else: [s] })],
  ["switch.case", (s) => ({ k: "switch", scrutinee: lit(1), cases: [{ match: { k: "literal", values: [1] }, body: [s], fallsThrough: false }], default: null })],
  ["switch.default", (s) => ({ k: "switch", scrutinee: lit(1), cases: [], default: [s] })],
  ["forOf.body", (s) => ({ k: "forOf", binding: local("y"), iterable: lit(0), body: [s], label: null })],
  ["loop.init", (s) => ({ k: "loop", kind: "for", init: [s], cond: null, update: [], body: [], label: null })],
  ["loop.update", (s) => ({ k: "loop", kind: "for", init: [], cond: null, update: [s], body: [], label: null })],
  ["loop.body", (s) => ({ k: "loop", kind: "doWhile", init: [], cond: null, update: [], body: [s], label: null })],
  ["try.body", (s) => ({ k: "try", body: [s], catchBinding: null, handler: null, finalizer: [] })],
  ["try.handler", (s) => ({ k: "try", body: [], catchBinding: null, handler: [s], finalizer: null })],
  ["try.finalizer", (s) => ({ k: "try", body: [], catchBinding: null, handler: null, finalizer: [s] })],
  ["genBlock.body", (s) => ({ k: "genBlock", lib: "lib:es/Probe#gen" as never, body: [s] })],
  ["lambda.stmt-body", (s) => exprStmt({ k: "lambda", params: [], body: [s], captures: [], type: { k: "fn", params: [], result: NUM, throws: null }, span })],
]

/** Statement positions, each holding the probe expression in ONE place. */
export const stmtPositions: ReadonlyArray<readonly [string, (c: TsirExpr) => TsirStmt]> = [
  ["let.init", (c) => ({ k: "let", id: local("v"), name: "v", type: NUM, mutable: false, init: c })],
  ["assign.value", (c) => ({ k: "assign", target: { k: "local", local: local("v") }, value: c })],
  ["assign.target.index", (c) => ({ k: "assign", target: { k: "index", base: { k: "local", local: local("v") }, index: c }, value: lit(1) })],
  ["expr", (c) => exprStmt(c)],
  ["if.cond", (c) => ({ k: "if", cond: c, then: [], else: [] })],
  ["switch.scrutinee", (c) => ({ k: "switch", scrutinee: c, cases: [], default: null })],
  ["forOf.iterable", (c) => ({ k: "forOf", binding: local("y"), iterable: c, body: [], label: null })],
  ["loop.cond", (c) => ({ k: "loop", kind: "while", init: [], cond: c, update: [], body: [], label: null })],
  ["do-while.cond", (c) => ({ k: "loop", kind: "doWhile", init: [], cond: c, update: [], body: [], label: null })],
  ["for.cond", (c) => ({ k: "loop", kind: "for", init: [], cond: c, update: [], body: [], label: null })],
  ["return", (c) => ret(c)],
  ["throw", (c) => ({ k: "throw", value: c })],
  ...blockHosts.map(([name, host]) => [name, (c: TsirExpr) => host(exprStmt(c))] as const),
]

// Every statement kind must own at least one listed position (or be a leaf):
// a new kind fails to compile until it is classified here.
export const stmtKindCovered: { readonly [K in TsirStmt["k"]]: "leaf" | "positions" } = {
  let: "positions", assign: "positions", expr: "positions", if: "positions", switch: "positions", forOf: "positions",
  loop: "positions", break: "leaf", continue: "leaf", return: "positions", throw: "positions", try: "positions", genBlock: "positions",
}

/** Expression kinds in their first child position AND in the extra ones. */
export const exprPositions: ReadonlyArray<readonly [string, (c: TsirExpr) => TsirExpr]> = [
  ...Object.entries(exprCases).flatMap(([k, mk]) => (mk(lit(0)) === null ? [] : [[k, (c: TsirExpr) => mk(c)!] as const])),
  ...moreExprPositions,
]

export type { DeclId, TsirType }

export interface SyntheticFn {
  readonly name: string
  readonly params?: ReadonlyArray<{ readonly name: string; readonly type?: TsirType }>
  readonly mutated?: readonly string[]
  readonly exported?: boolean
  readonly throws?: boolean
  readonly body: readonly TsirStmt[]
}

/** A one-module program of hand-authored functions: `l:<fn>_<param>` param ids,
 * `v:input.ts#<fn>` decl ids. */
export function syntheticProgram(fns: readonly SyntheticFn[]): TsirProgram {
  return {
    modules: [
      {
        schemaVersion: "tsir/0",
        path: "input.ts",
        types: [],
        functions: fns.map((spec) => ({
          id: `v:input.ts#${spec.name}`,
          name: spec.name,
          exported: spec.exported ?? true,
          typeParams: [],
          params: (spec.params ?? []).map((p) => ({ id: `l:${spec.name}_${p.name}`, name: p.name, type: p.type ?? { k: "ref", decl: "t:input.ts#Rec" } })),
          result: NUM,
          throws: spec.throws === true ? BOOM : null,
          effects: {
            throws: spec.throws === true,
            mutatesParams: (spec.mutated ?? []).map((p) => `l:${spec.name}_${p}`),
            mutatesCaptures: false,
            async: false,
            libEffects: [],
          },
          ownership: null,
          body: spec.body,
          span,
          specs: null,
        })),
        constants: [],
        externals: [],
        assumptions: [],
        diagnostics: [],
        project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "7.0.2" },
        dependencies: {},
        contentHash: "test",
      },
    ],
  } as unknown as TsirProgram
}
