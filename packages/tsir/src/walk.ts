import type { ArrayItem, ExprField, ObjectSource, Place, SwitchCase, TsirExpr, TsirStmt } from "./schema.ts"

/** Total traversal of a TSIR body (T-P0-33, T-P0-38).
 *
 * Every analysis over a lowered body walks through here (or through the
 * one-level `stmtParts` / `exprParts` it is built on) instead of hand-listing
 * the positions it happens to know: the thrown-type analysis and its catch
 * policy, the module effect summary, the exactness / parameter-ownership /
 * local-mutation passes. The hand-rolled idiom (`Object.values(node)` filtered
 * by an in-operator test on a `k` key) silently skips every untagged `ExprField` record
 * `{ name, value }` (object literal fields, spreadUpdate fields, spreadMerge
 * props) and, when combined with a statement-kind list, every `if`/loop
 * condition, `for...of` iterable and `switch` discriminant. The repo-level
 * guard `packages/tsir/test/walk-guard.test.ts` refuses that idiom.
 *
 * Two compile-time guarantees live in this file:
 *  - every `switch` ends in `assertNever`: a new node KIND is a compile error
 *    until it is visited;
 *  - `STMT_FIELDS` / `EXPR_FIELDS` / `PLACE_FIELDS` / `SOURCE_FIELDS` /
 *    `ITEM_FIELDS` classify EVERY field of every node kind as `child` (holds
 *    expressions or statements the walk must reach) or `data`. They are
 *    mapped types over `keyof` the node type (optional fields included, all
 *    keys required), so a new field on an existing kind, optional or not, is a
 *    compile error here until it is classified. Classifying a field `child`
 *    without visiting it in `stmtParts` / `exprParts` is NOT caught by the
 *    compiler: `packages/tsir/test/walk.test.ts` (every child position of every kind) fails
 *    at runtime instead.
 *
 * Order is JS evaluation order where it matters to nothing but readability:
 * the visitors are order-insensitive except that a statement is announced
 * before its children, and a block's statements in source order (the
 * exactness pass classifies a `let` before it sees later uses). A node
 * reachable twice (shared subtrees) is visited once by `walkStmts` /
 * `walkExpr`. */
export interface TsirVisitor {
  readonly stmt?: (statement: TsirStmt) => void
  readonly expr?: (expr: TsirExpr) => void
}

/** A direct child of a node: an expression, or a statement block. */
export type TsirPart = TsirExpr | readonly TsirStmt[]

type FieldRole = "child" | "data"
type FieldTable<N> = { readonly [F in Exclude<keyof N, "k">]-?: FieldRole }
type KindTable<Union extends { readonly k: string }> = {
  readonly [K in Union["k"]]: FieldTable<Extract<Union, { readonly k: K }>>
}

const META = { type: "data", span: "data" } as const

// Kept as documentation the compiler checks: see the header comment.
export const STMT_FIELDS: KindTable<TsirStmt> = {
  let: { id: "data", name: "data", type: "data", mutable: "data", init: "child" },
  assign: { target: "child", value: "child" },
  expr: { expr: "child" },
  if: { cond: "child", then: "child", else: "child" },
  switch: { scrutinee: "child", cases: "child", default: "child" },
  forOf: { binding: "data", iterable: "child", body: "child", label: "data" },
  loop: { kind: "data", init: "child", cond: "child", update: "child", body: "child", label: "data" },
  break: { label: "data" },
  continue: { label: "data" },
  return: { value: "child" },
  throw: { value: "child" },
  try: { body: "child", catchBinding: "data", handler: "child", finalizer: "child" },
  genBlock: { lib: "data", body: "child" },
}

export const EXPR_FIELDS: KindTable<TsirExpr> = {
  lit: { value: "data", ...META },
  libConst: { model: "data", ...META },
  var: { ref: "data", ...META },
  field: { obj: "child", name: "data", optionalChain: "data", ...META },
  index: { arr: "child", index: "child", ...META },
  call: { callee: "data", args: "child", ...META },
  libCall: { model: "data", receiver: "child", args: "child", ...META },
  extCall: { ext: "data", receiver: "child", args: "child", ...META },
  num: { op: "data", args: "child", ...META },
  strConcat: { parts: "child", ...META },
  eq: { strict: "data", negate: "data", l: "child", r: "child", ...META },
  logic: { op: "data", l: "child", r: "child", ...META },
  not: { arg: "child", ...META },
  cond: { test: "child", then: "child", else: "child", ...META },
  object: { decl: "data", fields: "child", ...META },
  spreadUpdate: { base: "child", fields: "child", ...META },
  spreadMerge: { sources: "child", ...META },
  array: { items: "child", ...META },
  lambda: { params: "data", body: "child", captures: "data", ...META },
  typeTest: { op: "data", arg: "child", value: "data", ...META },
  assumeCast: { arg: "child", to: "data", assumption: "data", ...META },
  yieldStar: { arg: "child", ...META },
}

export const PLACE_FIELDS: KindTable<Place> = {
  local: { local: "data" },
  field: { base: "child", name: "data" },
  index: { base: "child", index: "child" },
}

export const SOURCE_FIELDS: KindTable<ObjectSource> = {
  props: { fields: "child" },
  spread: { value: "child" },
  when: { test: "child", then: "child", else: "child" },
}

export const ITEM_FIELDS: KindTable<ArrayItem> = {
  item: { value: "child" },
  spread: { value: "child" },
}

/** Fields of `SwitchCase` and `ExprField`, the two untagged records. */
export const SWITCH_CASE_FIELDS: { readonly [F in keyof SwitchCase]-?: FieldRole } = { match: "data", body: "child", fallsThrough: "data" }
export const EXPR_FIELD_FIELDS: { readonly [F in keyof ExprField]-?: FieldRole } = { name: "data", value: "child" }

function assertNever(value: never): never {
  throw new Error(`ts-lean internal error: TSIR walk reached an unhandled node ${JSON.stringify(value)}`)
}

/** Expressions inside a place (`a[i].f = v`: `i`), base first. */
export function placeExprs(target: Place): readonly TsirExpr[] {
  switch (target.k) {
    case "local":
      return []
    case "field":
      return placeExprs(target.base)
    case "index":
      return [...placeExprs(target.base), target.index]
    default:
      return assertNever(target)
  }
}

function sourceParts(list: readonly ObjectSource[]): TsirExpr[] {
  const out: TsirExpr[] = []
  for (const source of list) {
    switch (source.k) {
      case "props":
        out.push(...source.fields.map((f) => f.value))
        break
      case "spread":
        out.push(source.value)
        break
      case "when":
        out.push(source.test, ...sourceParts(source.then), ...sourceParts(source.else))
        break
      default:
        assertNever(source)
    }
  }
  return out
}

/** The direct children of a statement, in evaluation order: its expressions
 * (initialisers, conditions, iterables, discriminants, values, place indices)
 * and its nested blocks. */
export function stmtParts(s: TsirStmt): readonly TsirPart[] {
  switch (s.k) {
    case "let":
      return s.init === null ? [] : [s.init]
    case "assign":
      return [...placeExprs(s.target), s.value]
    case "expr":
      return [s.expr]
    case "if":
      return [s.cond, s.then, s.else]
    case "switch":
      return [s.scrutinee, ...s.cases.map((c) => c.body), ...(s.default === null ? [] : [s.default])]
    case "forOf":
      return [s.iterable, s.body]
    case "loop":
      return [s.init, ...(s.cond === null ? [] : [s.cond]), s.update, s.body]
    case "break":
    case "continue":
      return []
    case "return":
      return s.value === null ? [] : [s.value]
    case "throw":
      return [s.value]
    case "try":
      return [s.body, ...(s.handler === null ? [] : [s.handler]), ...(s.finalizer === null ? [] : [s.finalizer])]
    case "genBlock":
      return [s.body]
    default:
      return assertNever(s)
  }
}

/** The direct children of an expression: sub-expressions, and the statement
 * body of a block-bodied lambda (a lambda body runs when the function calls
 * the lambda: its throws, calls and tries belong to the function, an
 * over-approximation when never called). */
export function exprParts(e: TsirExpr): readonly TsirPart[] {
  switch (e.k) {
    case "lit":
    case "libConst":
    case "var":
      return []
    case "field":
      return [e.obj]
    case "index":
      return [e.arr, e.index]
    case "call":
      return e.args
    case "libCall":
      return e.receiver === null ? e.args : [e.receiver, ...e.args]
    case "extCall":
      return e.receiver === undefined ? e.args : [e.receiver, ...e.args]
    case "num":
      return e.args
    case "strConcat":
      return e.parts
    case "eq":
    case "logic":
      return [e.l, e.r]
    case "not":
      return [e.arg]
    case "cond":
      return [e.test, e.then, e.else]
    case "object":
      return e.fields.map((f) => f.value)
    case "spreadUpdate":
      return [e.base, ...e.fields.map((f) => f.value)]
    case "spreadMerge":
      return sourceParts(e.sources)
    case "array":
      return e.items.map((item) => item.value)
    case "lambda":
      return [e.body as TsirPart]
    case "typeTest":
    case "assumeCast":
    case "yieldStar":
      return [e.arg]
    default:
      return assertNever(e)
  }
}

export function walkStmts(statements: readonly TsirStmt[], visitor: TsirVisitor): void {
  const seen = new Set<object>()
  for (const statement of statements) stmt(statement, visitor, seen)
}

export function walkExpr(root: TsirExpr, visitor: TsirVisitor): void {
  expr(root, visitor, new Set<object>())
}

function parts(list: readonly TsirPart[], v: TsirVisitor, seen: Set<object>): void {
  for (const part of list) {
    if (Array.isArray(part)) {
      for (const statement of part as readonly TsirStmt[]) stmt(statement, v, seen)
    } else {
      expr(part as TsirExpr, v, seen)
    }
  }
}

function stmt(s: TsirStmt, v: TsirVisitor, seen: Set<object>): void {
  if (seen.has(s)) return
  seen.add(s)
  v.stmt?.(s)
  parts(stmtParts(s), v, seen)
}

function expr(e: TsirExpr, v: TsirVisitor, seen: Set<object>): void {
  if (seen.has(e)) return
  seen.add(e)
  v.expr?.(e)
  parts(exprParts(e), v, seen)
}
