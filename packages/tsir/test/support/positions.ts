import type { DeclId, FieldRole, Place, RoleTable, TsirExpr, TsirProgram, TsirStmt, TsirType } from "../../src/index.ts"
import { childFields, FIELD_ROLES } from "../../src/index.ts"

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

const MODEL = "lib:es/Probe#m" as never
const place0: Place = { k: "local", local: local("v") }
/** A place with the probe as the index of its innermost index step: `v[c]`. */
const placeWith = (c: TsirExpr): Place => ({ k: "index", base: place0, index: c })
const assignTo = (target: Place): TsirStmt => ({ k: "assign", target, value: lit(99) })
const inObject = (c: TsirExpr): TsirExpr => ({ k: "object", decl: "t:r" as never, fields: [{ name: "n", value: c }], ...meta })
const inCase = (s: TsirStmt): TsirStmt => ({ k: "switch", scrutinee: lit(1), cases: [{ match: { k: "literal", values: [1] }, body: [s], fallsThrough: false }], default: null })

/** What a field builder places the probe into: an expression, or a statement
 * (a statement field, or a place, which only a statement can hold). */
export type FieldBuild = (probe: TsirExpr) => TsirExpr | TsirStmt

/** ONE hand-written builder per non-`data` field of `FIELD_ROLES`, keyed
 * "<table>.<kind>.<field>" ("<table>.<field>" for the two untagged records).
 * `flows-roles.test.ts` requires this key set to EQUAL the set of non-`data`
 * fields, so a new field fails there until a builder exists. Sibling
 * expressions carry distinct literals so the traversal-order snapshot in
 * `walk.test.ts` sees any reordering. */
export const FIELD_BUILDERS: Readonly<Record<string, FieldBuild>> = {
  "stmt.let.init": (c) => ({ k: "let", id: local("v"), name: "v", type: NUM, mutable: false, init: c }),
  "stmt.assign.target": (c) => assignTo(placeWith(c)),
  "stmt.assign.value": (c) => ({ k: "assign", target: place0, value: c }),
  "stmt.expr.expr": (c) => exprStmt(c),
  "stmt.if.cond": (c) => ({ k: "if", cond: c, then: [exprStmt(lit(2))], else: [exprStmt(lit(3))] }),
  "stmt.if.then": (c) => ({ k: "if", cond: lit(1), then: [exprStmt(c)], else: [exprStmt(lit(3))] }),
  "stmt.if.else": (c) => ({ k: "if", cond: lit(1), then: [exprStmt(lit(2))], else: [exprStmt(c)] }),
  "stmt.switch.scrutinee": (c) => ({ k: "switch", scrutinee: c, cases: [], default: null }),
  "stmt.switch.cases": (c) => inCase(exprStmt(c)),
  "stmt.switch.default": (c) => ({ k: "switch", scrutinee: lit(1), cases: [{ match: { k: "literal", values: [1] }, body: [exprStmt(lit(2))], fallsThrough: false }], default: [exprStmt(c)] }),
  "stmt.forOf.iterable": (c) => ({ k: "forOf", binding: local("y"), iterable: c, body: [exprStmt(lit(2))], label: null }),
  "stmt.forOf.body": (c) => ({ k: "forOf", binding: local("y"), iterable: lit(1), body: [exprStmt(c)], label: null }),
  "stmt.loop.init": (c) => ({ k: "loop", kind: "for", init: [exprStmt(c)], cond: lit(2), update: [exprStmt(lit(3))], body: [exprStmt(lit(4))], label: null }),
  "stmt.loop.cond": (c) => ({ k: "loop", kind: "for", init: [exprStmt(lit(1))], cond: c, update: [exprStmt(lit(3))], body: [exprStmt(lit(4))], label: null }),
  "stmt.loop.update": (c) => ({ k: "loop", kind: "for", init: [exprStmt(lit(1))], cond: lit(2), update: [exprStmt(c)], body: [exprStmt(lit(4))], label: null }),
  "stmt.loop.body": (c) => ({ k: "loop", kind: "for", init: [exprStmt(lit(1))], cond: lit(2), update: [exprStmt(lit(3))], body: [exprStmt(c)], label: null }),
  "stmt.return.value": (c) => ret(c),
  "stmt.throw.value": (c) => ({ k: "throw", value: c }),
  "stmt.try.body": (c) => ({ k: "try", body: [exprStmt(c)], catchBinding: local("e"), handler: [exprStmt(lit(2))], finalizer: [exprStmt(lit(3))] }),
  "stmt.try.handler": (c) => ({ k: "try", body: [exprStmt(lit(1))], catchBinding: local("e"), handler: [exprStmt(c)], finalizer: [exprStmt(lit(3))] }),
  "stmt.try.finalizer": (c) => ({ k: "try", body: [exprStmt(lit(1))], catchBinding: local("e"), handler: [exprStmt(lit(2))], finalizer: [exprStmt(c)] }),
  "stmt.genBlock.body": (c) => ({ k: "genBlock", lib: "lib:es/Probe#gen" as never, body: [exprStmt(c)] }),

  "expr.field.obj": (c) => ({ k: "field", obj: c, name: "n", optionalChain: false, ...meta }),
  "expr.index.arr": (c) => ({ k: "index", arr: c, index: lit(2), ...meta }),
  "expr.index.index": (c) => ({ k: "index", arr: lit(1), index: c, ...meta }),
  "expr.call.args": (c) => ({ k: "call", callee: local("f"), args: [lit(1), c], ...meta }),
  "expr.libCall.receiver": (c) => ({ k: "libCall", model: MODEL, form: null, receiver: c, args: [lit(2)], ...meta }),
  "expr.libCall.args": (c) => ({ k: "libCall", model: MODEL, form: null, receiver: lit(1), args: [lit(2), c], ...meta }),
  "expr.extCall.receiver": (c) => ({ k: "extCall", ext: "x:e" as never, receiver: c, args: [lit(2)], ...meta }),
  "expr.extCall.args": (c) => ({ k: "extCall", ext: "x:e" as never, receiver: lit(1), args: [lit(2), c], ...meta }),
  "expr.num.args": (c) => ({ k: "num", op: "add", args: [lit(1), c], ...meta }),
  "expr.strConcat.parts": (c) => ({ k: "strConcat", parts: [lit(1), c], ...meta }),
  "expr.eq.l": (c) => ({ k: "eq", strict: true, negate: false, l: c, r: lit(2), ...meta }),
  "expr.eq.r": (c) => ({ k: "eq", strict: true, negate: false, l: lit(1), r: c, ...meta }),
  "expr.rel.l": (c) => ({ k: "rel", op: "lt", l: c, r: lit(2), ...meta }),
  "expr.rel.r": (c) => ({ k: "rel", op: "lt", l: lit(1), r: c, ...meta }),
  "expr.logic.l": (c) => ({ k: "logic", op: "or", l: c, r: lit(2), ...meta }),
  "expr.logic.r": (c) => ({ k: "logic", op: "and", l: lit(1), r: c, ...meta }),
  "expr.not.arg": (c) => ({ k: "not", arg: c, ...meta }),
  "expr.cond.test": (c) => ({ k: "cond", test: c, then: lit(2), else: lit(3), ...meta }),
  "expr.cond.then": (c) => ({ k: "cond", test: lit(1), then: c, else: lit(3), ...meta }),
  "expr.cond.else": (c) => ({ k: "cond", test: lit(1), then: lit(2), else: c, ...meta }),
  "expr.object.fields": (c) => inObject(c),
  "expr.spreadUpdate.base": (c) => ({ k: "spreadUpdate", base: c, fields: [{ name: "n", value: lit(2) }], ...meta }),
  "expr.spreadUpdate.fields": (c) => ({ k: "spreadUpdate", base: lit(1), fields: [{ name: "n", value: c }], ...meta }),
  "expr.spreadMerge.sources": (c) => ({ k: "spreadMerge", sources: [{ k: "spread", value: lit(1) }, { k: "spread", value: c }], ...meta }),
  "expr.array.items": (c) => ({ k: "array", items: [{ k: "item", value: lit(1) }, { k: "item", value: c }], ...meta }),
  "expr.lambda.body": (c) => ({ k: "lambda", params: [], body: c, captures: [], ...meta }),
  "expr.typeTest.arg": (c) => ({ k: "typeTest", op: "isUndef", arg: c, value: null, ...meta }),
  "expr.assumeCast.arg": (c) => ({ k: "assumeCast", arg: c, to: NUM, assumption: "a:1" as never, ...meta }),
  "expr.yieldStar.arg": (c) => ({ k: "yieldStar", arg: c, ...meta }),

  "place.field.base": (c) => assignTo({ k: "field", base: placeWith(c), name: "n" }),
  "place.index.base": (c) => assignTo({ k: "index", base: placeWith(c), index: lit(2) }),
  "place.index.index": (c) => assignTo({ k: "index", base: { k: "index", base: place0, index: lit(1) }, index: c }),

  "source.props.fields": (c) => ({ k: "spreadMerge", sources: [{ k: "props", fields: [{ name: "a", value: lit(1) }, { name: "n", value: c }] }], ...meta }),
  "source.spread.value": (c) => ({ k: "spreadMerge", sources: [{ k: "spread", value: c }], ...meta }),
  "source.when.test": (c) => ({ k: "spreadMerge", sources: [{ k: "when", test: c, then: [{ k: "spread", value: lit(2) }], else: [{ k: "spread", value: lit(3) }] }], ...meta }),
  "source.when.then": (c) => ({ k: "spreadMerge", sources: [{ k: "when", test: lit(1), then: [{ k: "spread", value: c }], else: [{ k: "spread", value: lit(3) }] }], ...meta }),
  "source.when.else": (c) => ({ k: "spreadMerge", sources: [{ k: "when", test: lit(1), then: [{ k: "spread", value: lit(2) }], else: [{ k: "spread", value: c }] }], ...meta }),

  "item.item.value": (c) => ({ k: "array", items: [{ k: "item", value: c }], ...meta }),
  "item.spread.value": (c) => ({ k: "array", items: [{ k: "spread", value: c }], ...meta }),
  "exprField.value": (c) => inObject(c),
  "switchCase.body": (c) => inCase(exprStmt(c)),
}

/** One probe placement per non-`data` field of every kind, derived from
 * `FIELD_ROLES`: `path` is "<table>.<kind>.<field>". A field without a builder
 * is absent here and fails `flows-roles.test.ts`. */
export interface FieldPosition {
  readonly path: string
  readonly build: FieldBuild
  readonly role: FieldRole
  /** "stmt" when the builder returns a statement (statement fields, places, switch cases), "expr" otherwise. */
  readonly result: "expr" | "stmt"
}
const STATEMENT_TABLES = new Set<string>(["stmt", "place", "switchCase"])
export const fieldPositions: readonly FieldPosition[] = (Object.keys(FIELD_ROLES) as RoleTable[]).flatMap((table) => {
  const kinds: ReadonlyArray<string | undefined> = table === "exprField" || table === "switchCase" ? [undefined] : Object.keys(FIELD_ROLES[table])
  return kinds.flatMap((kind) =>
    childFields(table, kind).flatMap(([field, role]) => {
      const path = kind === undefined ? `${table}.${field}` : `${table}.${kind}.${field}`
      const build = FIELD_BUILDERS[path]
      return build === undefined ? [] : [{ path, build, role, result: STATEMENT_TABLES.has(table) ? ("stmt" as const) : ("expr" as const) }]
    }),
  )
})

/** The non-`data` field paths of `FIELD_ROLES`, computed independently of `fieldPositions`. */
export const roleFieldPaths: readonly string[] = (Object.keys(FIELD_ROLES) as RoleTable[]).flatMap((table) => {
  const kinds: ReadonlyArray<string | undefined> = table === "exprField" || table === "switchCase" ? [undefined] : Object.keys(FIELD_ROLES[table])
  return kinds.flatMap((kind) => childFields(table, kind).map(([field]) => (kind === undefined ? `${table}.${field}` : `${table}.${kind}.${field}`)))
})

/** A second position of a field that holds two shapes: a lambda's statement body. */
const extraExprPositions: ReadonlyArray<readonly [string, (c: TsirExpr) => TsirExpr]> = [
  ["lambda.stmt-body", (c) => ({ k: "lambda", params: [], body: [ret(c)], captures: [], ...meta })],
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
  ["try.handler.binding", (s) => ({ k: "try", body: [], catchBinding: local("e"), handler: [s], finalizer: null })],
  ["try.finalizer", (s) => ({ k: "try", body: [], catchBinding: null, handler: null, finalizer: [s] })],
  ["genBlock.body", (s) => ({ k: "genBlock", lib: "lib:es/Probe#gen" as never, body: [s] })],
  ["lambda.stmt-body", (s) => exprStmt({ k: "lambda", params: [], body: [s], captures: [], type: { k: "fn", params: [], result: NUM, throws: null }, span })],
]

/** Statement positions, each holding the probe expression in ONE place. */
export const stmtPositions: ReadonlyArray<readonly [string, (c: TsirExpr) => TsirStmt]> = [
  ["let.init", (c) => ({ k: "let", id: local("v"), name: "v", type: NUM, mutable: false, init: c })],
  ["assign.value", (c) => ({ k: "assign", target: { k: "local", local: local("v") }, value: c })],
  ["assign.target.index", (c) => ({ k: "assign", target: { k: "index", base: { k: "local", local: local("v") }, index: c }, value: lit(1) })],
  ["assign.target.field.base", (c) => ({ k: "assign", target: { k: "field", base: { k: "index", base: { k: "local", local: local("v") }, index: c }, name: "n" }, value: lit(1) })],
  ["assign.target.index.base", (c) => ({ k: "assign", target: { k: "index", base: { k: "index", base: { k: "local", local: local("v") }, index: c }, index: lit(2) }, value: lit(1) })],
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

/** The names the expression positions had before they were derived from
 * `FIELD_ROLES` (first position of a kind: the bare kind name; the others:
 * "<kind>.<part>"). Consumers select positions by these names (for example
 * `flows.test.ts`), so they are kept; a field without an alias is
 * listed under its path. */
const LEGACY_NAMES: Readonly<Record<string, string>> = {
  "expr.field.obj": "field",
  "expr.index.arr": "index",
  "expr.index.index": "index.index",
  "expr.call.args": "call",
  "expr.libCall.receiver": "libCall",
  "expr.libCall.args": "libCall.args",
  "expr.extCall.receiver": "extCall",
  "expr.extCall.args": "extCall.args",
  "expr.num.args": "num",
  "expr.strConcat.parts": "strConcat",
  "expr.eq.r": "eq",
  "expr.eq.l": "eq.l",
  "expr.rel.r": "rel",
  "expr.rel.l": "rel.l",
  "expr.logic.r": "logic",
  "expr.logic.l": "logic.l",
  "expr.not.arg": "not",
  "expr.cond.else": "cond",
  "expr.cond.test": "cond.test",
  "expr.cond.then": "cond.then",
  "expr.object.fields": "object",
  "expr.spreadUpdate.fields": "spreadUpdate",
  "expr.spreadUpdate.base": "spreadUpdate.base",
  "expr.spreadMerge.sources": "spreadMerge",
  "source.spread.value": "spreadMerge.spread",
  "source.when.test": "spreadMerge.when.test",
  "source.when.then": "spreadMerge.when.then",
  "source.props.fields": "spreadMerge.props",
  "item.spread.value": "array",
  "item.item.value": "array.item",
  "expr.lambda.body": "lambda",
  "expr.typeTest.arg": "typeTest",
  "expr.assumeCast.arg": "assumeCast",
  "expr.yieldStar.arg": "yieldStar",
}

/** Every expression position: the probe placed in every non-`data` field of
 * every kind that holds it inside an expression (derived from `FIELD_ROLES`
 * through `fieldPositions`), plus the lambda statement body. A superset of the
 * positions of the hand lists this replaced (`exprCases`, `moreExprPositions`). */
export const exprPositions: ReadonlyArray<readonly [string, (c: TsirExpr) => TsirExpr]> = [
  ...fieldPositions.flatMap(({ path, build, result }) => (result === "stmt" ? [] : [[LEGACY_NAMES[path] ?? path, (c: TsirExpr) => build(c) as TsirExpr] as const])),
  ...extraExprPositions,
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
