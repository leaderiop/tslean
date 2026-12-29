import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import type { LowerContext } from "../lower/context.ts"
import { bug, localOf, refuseExpr } from "../lower/context.ts"
import { lowerExpr } from "../lower/expr/lower.ts"
import type { Lowered } from "../lower/expr/lowered.ts"
import { isEsDeclaration } from "../origin.ts"
import { spanOf } from "../span.ts"
import type { Node } from "../tsapi.ts"
import { certain, SyntaxKind } from "../tsapi.ts"
import { mapType } from "../types/map-type.ts"
import { awaitedOperands, containsAwait, currentFrame, isAsyncFunction, nameOf, skipParentheses, stackOf } from "./async.ts"
import type { AwaitedOperand } from "./async.ts"

/* The lowering of `await` (ADR-EL-022): a call bound at its yield point, and the calls of `Promise.all`. What an async function is, and what
 * the adapter says of a type, a name or a call, is `async.ts`. */

/** The function-like declaration a callee identifier names (a `function` declaration, or the arrow or function
 * expression a `const` binds), through imports and aliases. Of an overload set it is the implementation (T-P6-85): a
 * signature may say `async` and has no body, so judged by it a set whose body awaits would pass for one that does not. */
function calleeFunction(ctx: LowerContext, callee: Node): Node | undefined {
  if (callee.kind !== SyntaxKind.Identifier) return undefined
  const symbol = certain(() => ctx.adapter.symbolAt(callee))
  if (symbol === undefined) return undefined
  const declaration = certain(() => ctx.adapter.primaryDeclaration(certain(() => ctx.adapter.canonicalSymbol(symbol))))
  if (declaration === undefined) return undefined
  if (declaration.kind === SyntaxKind.FunctionDeclaration) {
    return certain(() => ctx.adapter.declarationsOf(certain(() => ctx.adapter.canonicalSymbol(symbol)))).find((d) => d.kind === SyntaxKind.FunctionDeclaration && (d as unknown as { body?: Node }).body !== undefined)
  }
  if (declaration.kind === SyntaxKind.VariableDeclaration) {
    const initializer = (declaration as unknown as { initializer?: Node }).initializer
    const value = initializer === undefined ? undefined : skipParentheses(initializer)
    if (value !== undefined && (value.kind === SyntaxKind.ArrowFunction || value.kind === SyntaxKind.FunctionExpression)) return value
  }
  return undefined
}

/** `await <operand>`. */
export function lowerAwait(ctx: LowerContext, node: Node): Lowered {
  const frame = currentFrame(ctx)
  if (frame === undefined || !frame.async) return refuseExpr(ctx, "TSL-E406", node, "a top-level await suspends the module's evaluation, which the model does not run")
  const operand = skipParentheses((node as unknown as { expression: Node }).expression)
  // A `new` operand is lowered too, so `await new Promise(…)` is refused as the scheduling it is (TSL-E407).
  if (operand.kind !== SyntaxKind.CallExpression && operand.kind !== SyntaxKind.NewExpression) {
    return refuseExpr(ctx, "TSL-E406", node, "only a call of an async function of the program is awaited (the operand is not a call)")
  }
  const checker = certain(() => ctx.adapter.typeAt(node))
  if (checker === undefined) return refuseExpr(ctx, "TSL-E406", node, "the awaited value has no checker type")
  const type = mapType(ctx.types, checker, node, 0)
  if ("code" in type) {
    ctx.diagnostics.push(type)
    return type
  }
  const all = promiseAllCall(ctx, operand)
  if (all !== undefined) return lowerPromiseAll(ctx, node, operand, type)
  return lowerAwaitedCall(ctx, operand, type)
}

/** Lower `call` as an awaited operand typed `type`: the call must be one of the program's async functions. */
function lowerAwaitedCall(ctx: LowerContext, call: Node, type: TsirType): Lowered {
  const stack = stackOf(awaitedOperands, ctx)
  const operand: AwaitedOperand = { node: call, type, consumed: false }
  stack.push(operand)
  let lowered: Lowered
  try {
    lowered = lowerExpr(ctx, call)
  } finally {
    stack.pop()
  }
  if ("code" in lowered) return lowered
  if (!operand.consumed || lowered.k !== "call") {
    return refuseExpr(ctx, "TSL-E406", call, "only a call of an async function of the program is awaited (this call does not return the promise of one)")
  }
  return lowered
}

/** The callee of `Promise.all(…)` by resolved origin, else `undefined`. */
function promiseAllCall(ctx: LowerContext, call: Node): Node | undefined {
  const callee = (call as unknown as { expression: Node }).expression
  if (callee.kind !== SyntaxKind.PropertyAccessExpression) return undefined
  const access = callee as unknown as { expression: Node; name: Node }
  if (nameOf(access.name) !== "all" || access.expression.kind !== SyntaxKind.Identifier) return undefined
  // The global's own symbol (not canonicalized): a `Promise` reached through an alias is not recognized here, and its
  // `Promise.all` is refused by the call lowering as one that is not awaited (TSL-E406).
  const symbol = certain(() => ctx.adapter.symbolAt(access.expression))
  if (symbol === undefined) return undefined
  return ctx.adapter.symbolName(symbol) === "Promise" && isEsDeclaration(ctx.adapter, symbol) ? callee : undefined
}

/** An argument whose evaluation can neither throw nor await: a local or parameter of the function being lowered, or a
 * literal (a numeric literal may be negated). */
function isInertArgument(ctx: LowerContext, argument: Node): boolean {
  const node = skipParentheses(argument)
  switch (node.kind) {
    case SyntaxKind.NumericLiteral:
    case SyntaxKind.BigIntLiteral:
    case SyntaxKind.StringLiteral:
    case SyntaxKind.NoSubstitutionTemplateLiteral:
    case SyntaxKind.TrueKeyword:
    case SyntaxKind.FalseKeyword:
    case SyntaxKind.NullKeyword:
      return true
    case SyntaxKind.PrefixUnaryExpression: {
      const unary = node as unknown as { operator: SyntaxKind; operand: Node }
      const operand = skipParentheses(unary.operand)
      return unary.operator === SyntaxKind.MinusToken && (operand.kind === SyntaxKind.NumericLiteral || operand.kind === SyntaxKind.BigIntLiteral)
    }
    case SyntaxKind.Identifier:
      return localOf(ctx, node) !== undefined
    default:
      return false
  }
}

function lowerPromiseAll(ctx: LowerContext, awaitNode: Node, call: Node, type: TsirType): Lowered {
  const args = (call as unknown as { arguments: readonly Node[] }).arguments
  const list = args.length === 1 ? skipParentheses(args[0]!) : undefined
  if (list === undefined || list.kind !== SyntaxKind.ArrayLiteralExpression) {
    return refuseExpr(ctx, "TSL-E406", call, "Promise.all takes one array literal of calls of async functions")
  }
  if (type.k !== "tuple") return refuseExpr(ctx, "TSL-E406", call, "the awaited Promise.all is not a tuple of its elements' results")
  const elements = (list as unknown as { elements: readonly Node[] }).elements
  if (elements.length !== type.elems.length) bug(`async adapter: Promise.all: ${elements.length} elements, a tuple of ${type.elems.length}`)
  const items: { k: "item"; value: TsirExpr }[] = []
  for (const [index, raw] of elements.entries()) {
    const element = skipParentheses(raw)
    if (element.kind !== SyntaxKind.CallExpression) {
      return refuseExpr(ctx, "TSL-E406", raw, "an element of Promise.all is not a call of an async function of the program")
    }
    const callee = (element as unknown as { expression: Node }).expression
    // The callee must be declared as an async function (a `function`, or the arrow or function expression a `const`
    // binds) whose body has no `await`: an alias of one is not followed, so it is refused rather than trusted.
    const target = calleeFunction(ctx, callee)
    if (target === undefined || !isAsyncFunction(target)) {
      return refuseExpr(ctx, "TSL-E406", raw, `an element of Promise.all is not a call of a declared async function of the program (${nameOf(callee)})`)
    }
    if (containsAwait(target)) {
      return refuseExpr(ctx, "TSL-E406", raw, `an element of Promise.all must not await: ${nameOf(callee)} awaits, so the elements interleave and the first rejection in time need not be the first in order`)
    }
    // Every element is called before Promise.all runs, so an earlier element's rejection is deferred while a throw or a
    // rejected `await` in a LATER element's arguments escapes first. The sequential model binds the elements in order,
    // so the arguments of every element after the first must neither throw nor await: locals, parameters, literals.
    if (index > 0) {
      const argument = (element as unknown as { arguments: readonly Node[] }).arguments.find((a) => !isInertArgument(ctx, a))
      if (argument !== undefined) {
        return refuseExpr(ctx, "TSL-E406", argument, `an argument of a later element of Promise.all must be a local, a parameter or a literal: every element is called before Promise.all runs, so a throw or an await in ${nameOf(callee)}'s arguments would escape before the earlier elements' rejections`)
      }
    }
    const lowered = lowerAwaitedCall(ctx, element, type.elems[index]!)
    if ("code" in lowered) return lowered
    items.push({ k: "item", value: lowered })
  }
  return { k: "array", items, type, span: spanOf(awaitNode, ctx.sf, ctx.repoRoot) }
}
