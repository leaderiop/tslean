import type { Place, TsirExpr, TsirFunction, TsirModule, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"

/** The synthetic TSIR of `backward.ts` (T-RUN-06): the front end does not admit a function that writes its parameter
 * yet (T-P3-10, T-P0-48), so each function carries by hand the facts the front end will produce: `effects.mutatesParams`
 * and `ownership.ownedLocals` for a written parameter (spec 007 §2, §4). One function per function of `backward.ts`. */

export const PATH = "backward.ts"
const SPAN = { file: PATH, start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const VOID: TsirType = { k: "void" }
const BOOL: TsirType = { k: "bool" }
const tid = (name: string): string => `t:${PATH}#${name}`
const rec = (name: string): TsirType => ({ k: "ref", decl: tid(name) }) as TsirType
const COUNTER = rec("Counter")
const INNER = rec("Inner")
const OUTER = rec("Outer")

const record = (name: string, fields: readonly (readonly [string, TsirType])[]): TsirTypeDecl =>
  ({ k: "record", id: tid(name), name, fields: fields.map(([n, type]) => ({ name: n, type, optional: false })), exact: true }) as TsirTypeDecl
const TYPES = [record("Counter", [["n", NUM]]), record("Inner", [["v", NUM]]), record("Outer", [["inner", INNER]])]

const e = (k: string, type: TsirType, rest: Record<string, unknown>): TsirExpr => ({ k, type, span: SPAN, ...rest }) as unknown as TsirExpr
const lit = (value: number | string): TsirExpr => e("lit", typeof value === "number" ? NUM : STR, { value })
const local = (name: string, type: TsirType): TsirExpr => e("var", type, { ref: `l:${name}` })
const field = (obj: TsirExpr, name: string, type: TsirType): TsirExpr => e("field", type, { obj, name, optionalChain: false })
const num = (op: string, ...args: TsirExpr[]): TsirExpr => e("num", op === "gt" ? BOOL : NUM, { op, args })
const call = (name: string, args: TsirExpr[], type: TsirType): TsirExpr => e("call", type, { callee: `v:${PATH}#${name}`, args })
const object = (decl: string, fields: readonly (readonly [string, TsirExpr])[]): TsirExpr => e("object", rec(decl), { decl: tid(decl), fields: fields.map(([name, value]) => ({ name, value })) })

const at = (name: string): Place => ({ k: "local", local: `l:${name}` }) as Place
const sub = (base: Place, name: string): Place => ({ k: "field", base, name })
const let_ = (name: string, type: TsirType, init: TsirExpr): TsirStmt => ({ k: "let", id: `l:${name}`, name, type, mutable: false, init }) as TsirStmt
const assign = (target: Place, value: TsirExpr): TsirStmt => ({ k: "assign", target, value })
const ret = (value: TsirExpr | null): TsirStmt => ({ k: "return", value })
const thr = (value: TsirExpr): TsirStmt => ({ k: "throw", value })
const when = (cond: TsirExpr, then: readonly TsirStmt[]): TsirStmt => ({ k: "if", cond, then, else: [] })

interface Facts {
  /** The parameters the function writes (`effects.mutatesParams`); each is proven uniquely owned (`ownership.ownedLocals`). */
  readonly mutates?: readonly string[]
  readonly throws?: TsirType
}

function fn(name: string, params: readonly (readonly [string, TsirType])[], result: TsirType, body: readonly TsirStmt[], facts: Facts = {}): TsirFunction {
  const mutates = facts.mutates ?? []
  return {
    id: `v:${PATH}#${name}`,
    name,
    exported: true,
    typeParams: [],
    params: params.map(([p, type]) => ({ id: `l:${p}`, name: p, type })),
    result,
    throws: facts.throws ?? null,
    effects: { throws: facts.throws !== undefined, mutatesParams: mutates.map((p) => `l:${p}`), mutatesCaptures: false, async: false, libEffects: [] },
    ownership: { ownedLocals: mutates.map((p) => `l:${p}`), borrowedLocals: [], escapingLocals: [] },
    body,
    span: SPAN,
    specs: null,
  } as unknown as TsirFunction
}

const n = (c: string): TsirExpr => field(local(c, COUNTER), "n", NUM)

const FUNCTIONS: readonly TsirFunction[] = [
  fn("bump", [["c", COUNTER]], NUM, [assign(sub(at("c"), "n"), num("add", n("c"), lit(1))), ret(n("c"))], { mutates: ["c"] }),
  fn("bumpGuarded", [["c", COUNTER], ["limit", NUM]], NUM, [
    assign(sub(at("c"), "n"), num("add", n("c"), lit(1))),
    when(num("gt", n("c"), local("limit", NUM)), [thr(lit("limit"))]),
    ret(n("c")),
  ], { mutates: ["c"], throws: STR }),
  fn("drain", [["src", COUNTER], ["dst", COUNTER]], NUM, [
    assign(sub(at("dst"), "n"), num("add", n("dst"), n("src"))),
    assign(sub(at("src"), "n"), lit(0)),
    ret(n("dst")),
  ], { mutates: ["src", "dst"] }),
  fn("setLevel", [["o", OUTER], ["v", NUM]], VOID, [assign(sub(sub(at("o"), "inner"), "v"), local("v", NUM))], { mutates: ["o"] }),
  fn("peek", [["c", COUNTER]], NUM, [ret(n("c"))]),
  fn("useBump", [], NUM, [
    let_("c", COUNTER, object("Counter", [["n", lit(41)]])),
    let_("r", NUM, call("bump", [local("c", COUNTER)], NUM)),
    ret(num("add", n("c"), local("r", NUM))),
  ]),
]

/** The TSIR module of the fixture program. */
export const MODULE: TsirModule = {
  path: PATH,
  types: TYPES,
  functions: FUNCTIONS,
  constants: [],
  externals: [],
  assumptions: [],
  diagnostics: [],
  project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "7.0.2" },
  dependencies: {},
  contentHash: "test",
} as unknown as TsirModule
