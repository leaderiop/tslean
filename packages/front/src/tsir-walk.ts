import type { ObjectSource, Place, TsirExpr, TsirStmt } from "@ts-lean/tsir"

/** Total traversal of a TSIR body (T-P0-33).
 *
 * Every analysis that must see "every call / throw / try in a function" (the
 * thrown-type analysis and its catch policy) walks through here instead of
 * hand-listing the statement positions it happens to know. Each `switch` below
 * ends in `assertNever`, so adding a node kind to `TsirStmt` / `TsirExpr`
 * is a COMPILE error here until the new kind is
 * visited (a new OPTIONAL child field on an existing kind is not caught by the
 * compiler: a `schema.ts` change that adds a child field must update this file). A kind cannot be forgotten silently, which is
 * how `if` conditions, assignment values, loop conditions, iterables and
 * switch discriminants were once invisible to the thrown-type analysis.
 *
 * Order is JS evaluation order where it matters to nothing but readability:
 * the visitors are order-insensitive (they collect sets). A node reachable
 * twice (shared subtrees) is visited once. */
export interface TsirVisitor {
  readonly stmt?: (statement: TsirStmt) => void
  readonly expr?: (expr: TsirExpr) => void
}

function assertNever(value: never): never {
  throw new Error(`ts-lean internal error: TSIR walk reached an unhandled node ${JSON.stringify(value)}`)
}

export function walkStmts(statements: readonly TsirStmt[], visitor: TsirVisitor): void {
  const seen = new Set<object>()
  for (const statement of statements) stmt(statement, visitor, seen)
}

export function walkExpr(root: TsirExpr, visitor: TsirVisitor): void {
  expr(root, visitor, new Set<object>())
}

function stmts(statements: readonly TsirStmt[], v: TsirVisitor, seen: Set<object>): void {
  for (const statement of statements) stmt(statement, v, seen)
}

function exprs(list: readonly TsirExpr[], v: TsirVisitor, seen: Set<object>): void {
  for (const item of list) expr(item, v, seen)
}

function place(target: Place, v: TsirVisitor, seen: Set<object>): void {
  switch (target.k) {
    case "local":
      return
    case "field":
      return place(target.base, v, seen)
    case "index":
      place(target.base, v, seen)
      return expr(target.index, v, seen)
    default:
      return assertNever(target)
  }
}

function sources(list: readonly ObjectSource[], v: TsirVisitor, seen: Set<object>): void {
  for (const source of list) {
    switch (source.k) {
      case "props":
        exprs(source.fields.map((f) => f.value), v, seen)
        break
      case "spread":
        expr(source.value, v, seen)
        break
      case "when":
        expr(source.test, v, seen)
        sources(source.then, v, seen)
        sources(source.else, v, seen)
        break
      default:
        assertNever(source)
    }
  }
}

function stmt(s: TsirStmt, v: TsirVisitor, seen: Set<object>): void {
  if (seen.has(s)) return
  seen.add(s)
  v.stmt?.(s)
  switch (s.k) {
    case "let":
      if (s.init !== null) expr(s.init, v, seen)
      return
    case "assign":
      place(s.target, v, seen)
      return expr(s.value, v, seen)
    case "expr":
      return expr(s.expr, v, seen)
    case "if":
      expr(s.cond, v, seen)
      stmts(s.then, v, seen)
      return stmts(s.else, v, seen)
    case "switch":
      expr(s.scrutinee, v, seen)
      for (const c of s.cases) stmts(c.body, v, seen)
      if (s.default !== null) stmts(s.default, v, seen)
      return
    case "forOf":
      expr(s.iterable, v, seen)
      return stmts(s.body, v, seen)
    case "loop":
      stmts(s.init, v, seen)
      if (s.cond !== null) expr(s.cond, v, seen)
      stmts(s.update, v, seen)
      return stmts(s.body, v, seen)
    case "break":
    case "continue":
      return
    case "return":
      if (s.value !== null) expr(s.value, v, seen)
      return
    case "throw":
      return expr(s.value, v, seen)
    case "try":
      stmts(s.body, v, seen)
      if (s.handler !== null) stmts(s.handler, v, seen)
      if (s.finalizer !== null) stmts(s.finalizer, v, seen)
      return
    case "genBlock":
      return stmts(s.body, v, seen)
    default:
      return assertNever(s)
  }
}

function expr(e: TsirExpr, v: TsirVisitor, seen: Set<object>): void {
  if (seen.has(e)) return
  seen.add(e)
  v.expr?.(e)
  switch (e.k) {
    case "lit":
    case "libConst":
    case "var":
      return
    case "field":
      return expr(e.obj, v, seen)
    case "index":
      expr(e.arr, v, seen)
      return expr(e.index, v, seen)
    case "call":
      return exprs(e.args, v, seen)
    case "libCall":
      if (e.receiver !== null) expr(e.receiver, v, seen)
      return exprs(e.args, v, seen)
    case "extCall":
      if (e.receiver !== undefined) expr(e.receiver, v, seen)
      return exprs(e.args, v, seen)
    case "num":
      return exprs(e.args, v, seen)
    case "strConcat":
      return exprs(e.parts, v, seen)
    case "eq":
    case "logic":
      expr(e.l, v, seen)
      return expr(e.r, v, seen)
    case "not":
      return expr(e.arg, v, seen)
    case "cond":
      expr(e.test, v, seen)
      expr(e.then, v, seen)
      return expr(e.else, v, seen)
    case "object":
      return exprs(e.fields.map((f) => f.value), v, seen)
    case "spreadUpdate":
      expr(e.base, v, seen)
      return exprs(e.fields.map((f) => f.value), v, seen)
    case "spreadMerge":
      return sources(e.sources, v, seen)
    case "array":
      return exprs(e.items.map((item) => item.value), v, seen)
    case "lambda":
      // A lambda body runs when the function calls the lambda: its throws,
      // calls and tries belong to the function (over-approximation when never
      // called).
      return Array.isArray(e.body) ? stmts(e.body, v, seen) : expr(e.body as TsirExpr, v, seen)
    case "typeTest":
    case "assumeCast":
    case "yieldStar":
      return expr(e.arg, v, seen)
    default:
      return assertNever(e)
  }
}
