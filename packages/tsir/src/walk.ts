import { childFields, FIELD_ROLES } from "./flows.ts"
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
 * Compile-time guarantees live in `flows.ts`, not here: `FIELD_ROLES`
 * classifies EVERY field of every node kind as `data`, `operand` or a
 * `{ flow }`, as mapped types over `keyof` the node type (optional fields
 * included, all keys required), so a new kind or a new field is a compile error
 * until it is classified. The walker DERIVES its children from that table
 * (every non-`data` field, in the table's literal key order), so the walk and
 * the flow typing cannot disagree about which fields hold expressions. What
 * stays here is the runtime guard: `assertNever` refuses a kind the table does
 * not know (a foreign TSIR). `packages/tsir/test/walk.test.ts` pins the
 * traversal order and `flows-roles.test.ts` the totality of the table.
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

function assertNever(value: never): never {
  throw new Error(`ts-lean internal error: TSIR walk reached an unhandled node ${JSON.stringify(value)}`)
}

type Fields = Readonly<Record<string, unknown>>

/** Which record a container field holds. Everything else a child field holds is
 * a single expression, an array of expressions, or (stmt table, lambda body) a
 * statement block. */
type Shape = "block" | "exprs" | "place" | "exprField" | "source" | "item" | "switchCase"

type RoleTables = "stmt" | "expr" | "place" | "source" | "item" | "exprField" | "switchCase"

function containerOf(table: RoleTables, field: string, value: unknown): Shape {
  switch (table) {
    case "stmt":
      return field === "target" ? "place" : field === "cases" ? "switchCase" : Array.isArray(value) ? "block" : "exprs"
    case "place":
      return field === "base" ? "place" : "exprs"
    case "source":
      return field === "fields" ? "exprField" : field === "then" || field === "else" ? "source" : "exprs"
    case "switchCase":
      return "block"
    case "item":
    case "exprField":
      return "exprs"
    case "expr":
      switch (field) {
        case "fields":
          return "exprField"
        case "sources":
          return "source"
        case "items":
          return "item"
        case "body":
          return Array.isArray(value) ? "block" : "exprs"
        default:
          return "exprs"
      }
    default:
      return assertNever(table)
  }
}

function pushField(table: RoleTables, field: string, value: unknown, out: TsirPart[]): void {
  if (value === null || value === undefined) return
  switch (containerOf(table, field, value)) {
    case "block":
      out.push(value as readonly TsirStmt[])
      return
    case "exprs":
      if (Array.isArray(value)) out.push(...(value as readonly TsirExpr[]))
      else out.push(value as TsirExpr)
      return
    case "place":
      collect("place", value as Place, out, (value as Place).k)
      return
    case "exprField":
      for (const f of value as readonly ExprField[]) collect("exprField", f, out)
      return
    case "source":
      for (const src of value as readonly ObjectSource[]) collect("source", src, out, src.k)
      return
    case "item":
      for (const item of value as readonly ArrayItem[]) collect("item", item, out, item.k)
      return
    case "switchCase":
      for (const c of value as readonly SwitchCase[]) collect("switchCase", c, out)
      return
    default:
      assertNever(table as never)
  }
}

/** Push the children of one node (or untagged record) of `table`: every
 * non-`data` field of its role entry, in the entry's literal key order. */
function collect(table: RoleTables, entry: object, out: TsirPart[], kind?: string): void {
  if (kind !== undefined && !Object.hasOwn(FIELD_ROLES[table], kind)) return assertNever(entry as never)
  for (const [field] of childFields(table, kind)) pushField(table, field, (entry as Fields)[field], out)
}

/** Expressions inside a place (`a[i].f = v`: `i`), base first. */
export function placeExprs(target: Place): readonly TsirExpr[] {
  const out: TsirPart[] = []
  collect("place", target, out, target.k)
  return out as TsirExpr[]
}

/** The direct children of a statement, in evaluation order: its expressions
 * (initialisers, conditions, iterables, discriminants, values, place indices)
 * and its nested blocks. Derived from `FIELD_ROLES.stmt`. */
export function stmtParts(s: TsirStmt): readonly TsirPart[] {
  const out: TsirPart[] = []
  collect("stmt", s, out, s.k)
  return out
}

/** The direct children of an expression: sub-expressions, and the statement
 * body of a block-bodied lambda (a lambda body runs when the function calls
 * the lambda: its throws, calls and tries belong to the function, an
 * over-approximation when never called). Derived from `FIELD_ROLES.expr`. */
export function exprParts(e: TsirExpr): readonly TsirPart[] {
  const out: TsirPart[] = []
  collect("expr", e, out, e.k)
  return out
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
