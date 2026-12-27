import { stmtParts, unaliased, metAgain } from "@ts-lean/tsir"
import type { TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import type { DeclarationScope } from "./scope.ts"
import { isNilType } from "./types.ts"
import type { TypeDecls } from "./types.ts"

/** The function values whose emitted text leaves their error type open (T-P6-169, T-P6-177, T-P6-190). A lambda and a
 * module function that never throws take the error type of the place they land in; where no place gives one, Lean cannot
 * elaborate the text. `stmt.ts` asks at a `let`, whose later uses may fix the type; `expr.ts` asks where a value is read in
 * place, with no local to hold it. */

const typesOf = (ctx: DeclarationScope): TypeDecls => ctx.program.facts.types

/** The `return` statements of a body, those of the lambdas it holds left out. */
export function returnsOf(body: readonly TsirStmt[]): readonly Extract<TsirStmt, { readonly k: "return" }>[] {
  return body.flatMap((s) => (s.k === "return" ? [s] : stmtParts(s).flatMap((part) => (Array.isArray(part) ? returnsOf(part as readonly TsirStmt[]) : []))))
}

/** The values `expr` may be: itself, or those of the branches of a conditional. */
export function branchesOf(expr: TsirExpr): readonly TsirExpr[] {
  return expr.k === "cond" ? [...branchesOf(expr.then), ...branchesOf(expr.else)] : [expr]
}

/** The same through type assertions, each of which emits its operand unchanged. */
export function assertedBranchesOf(expr: TsirExpr): readonly TsirExpr[] {
  return branchesOf(expr).flatMap((e) => (e.k === "assumeCast" ? assertedBranchesOf(e.arg) : [e]))
}

/** Whether every end of a body is a `throw`, so that no element of its `do` block names the block's type. A body whose
 * result is a value has no other end when it has no `return` ({@link unreachableEnd} names no type either). */
function endsInThrow(stmts: readonly TsirStmt[]): boolean {
  const last = stmts.at(-1)
  switch (last?.k) {
    case "throw":
      return true
    case "if":
      return endsInThrow(last.then) && endsInThrow(last.else)
    case "switch":
      return last.default !== null && endsInThrow(last.default) && last.cases.every((c) => endsInThrow(c.body))
    case "try":
      return last.handler === null ? endsInThrow(last.body) : endsInThrow(last.body) && endsInThrow(last.handler)
    default:
      return false
  }
}

/** Whether `expr` is a function that only throws: its text names no result type (T-P6-169). */
export function onlyThrows(expr: TsirExpr, ctx: DeclarationScope): boolean {
  if (expr.k !== "lambda" || !Array.isArray(expr.body)) return false
  const type = unaliased(expr.type, typesOf(ctx))
  const body = expr.body as readonly TsirStmt[]
  return type.k === "fn" && returnsOf(body).length === 0 && (!isNilType(type.result) || endsInThrow(body))
}

/** Whether a value of the type holds a function in Lean's own types, so that an ascription would name the function's type. A
 * record or a union names the types of its fields. */
export function holdsFunction(type: TsirType, ctx: DeclarationScope, met: Set<object> = new Set()): boolean {
  const t = unaliased(type, typesOf(ctx))
  if (metAgain(t, met)) return false
  switch (t.k) {
    case "fn":
      return true
    case "option":
      return holdsFunction(t.some, ctx, met)
    case "array":
    case "set":
      return holdsFunction(t.elem, ctx, met)
    case "tuple":
      return t.elems.some((elem) => holdsFunction(elem, ctx, met))
    case "map":
      return holdsFunction(t.key, ctx, met) || holdsFunction(t.value, ctx, met)
    default:
      return false
  }
}

/** The values `expr` may be, through type assertions; a nil names no function type and is left out. */
export const presentBranchesOf = (expr: TsirExpr, ctx: DeclarationScope): readonly TsirExpr[] =>
  assertedBranchesOf(expr).filter((e) => !isNilType(unaliased(e.type, typesOf(ctx))))

/** The values a lambda returns. */
export function returnedBy(lambda: Extract<TsirExpr, { readonly k: "lambda" }>): readonly TsirExpr[] {
  if (!Array.isArray(lambda.body)) return [lambda.body as TsirExpr]
  return returnsOf(lambda.body as readonly TsirStmt[]).flatMap((s) => (s.value === null ? [] : [s.value]))
}

/** The values whose functions the result of a library call holds: its receiver and arguments, and for a callback what it
 * returns. */
export function libCallSources(call: Extract<TsirExpr, { readonly k: "libCall" }>, ctx: DeclarationScope): readonly TsirExpr[] {
  const operands = call.receiver === null ? call.args : [call.receiver, ...call.args]
  return operands.flatMap((e) => (e.k === "lambda" ? returnedBy(e) : [e])).filter((e) => holdsFunction(e.type, ctx))
}

/** Whether the text of `expr` leaves the error type of a function it holds open, for a use to fix: a lambda, a module
 * function or constant generic in its error type, or what a local function returns, also in an array, a tuple, the result
 * of a library call, an element read in place, or both operands of a `??` or `||`. Any other value has a type of its own (a
 * parameter, a field, a module function whose error type is fixed), which need not be the one an ascription would name;
 * another local is judged at its own `let`. */
export function opensErrorType(expr: TsirExpr, ctx: DeclarationScope): boolean {
  const all = (values: readonly TsirExpr[]): boolean => values.length > 0 && values.every((v) => opensErrorType(v, ctx))
  const values = presentBranchesOf(expr, ctx)
  if (values.length !== 1 || values[0] !== expr) return all(values)
  switch (expr.k) {
    case "lambda":
      return true
    case "var":
      return ctx.program.declaration(String(expr.ref)) !== undefined && !ctx.program.fixedError(String(expr.ref))
    case "call":
      return String(expr.callee).startsWith("l:")
    case "array": {
      const holders = expr.items.map((item) => item.value).filter((value) => holdsFunction(value.type, ctx))
      // The items of an array share one type, the members of a tuple do not.
      return unaliased(expr.type, typesOf(ctx)).k === "tuple" ? holders.some((value) => opensErrorType(value, ctx)) : all(holders)
    }
    case "libCall":
      return all(libCallSources(expr, ctx))
    case "index":
      // A tuple read in place carries its type: a member the read leaves out has no other use.
      return unaliased(expr.arr.type, typesOf(ctx)).k !== "tuple" && opensErrorType(expr.arr, ctx)
    case "logic":
      return all([expr.l, expr.r].filter((value) => holdsFunction(value.type, ctx)))
    default:
      return false
  }
}

/** Whether the call `expr` takes a function or gives one back, so that its text and the block it runs in must agree on the
 * functions' error type: the declaration's own, which every parameter, field and local of a function type names. */
export function handsFunctionOn(expr: Extract<TsirExpr, { readonly k: "call" | "libCall" }>, ctx: DeclarationScope): boolean {
  return [expr, ...expr.args].some((e) => holdsFunction(e.type, ctx))
}
