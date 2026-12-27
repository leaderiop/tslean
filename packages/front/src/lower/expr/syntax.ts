import { SyntaxKind, certain } from "../../tsapi.ts"
import type { Node, SourceFile } from "../../tsapi.ts"
import type { LowerContext } from "../context.ts"

/* Questions a node answers by its shape and its parents alone, without the checker. */

export function stripParens(node: Node): Node {
  return node.kind === SyntaxKind.ParenthesizedExpression ? stripParens(childOf(node, 0)) : node
}

/** Children in source order; the RPC AST exposes them through forEachChild. */
export function childOf(node: Node, index: number): Node {
  const kids: Node[] = []
  node.forEachChild(function visit(child) {
    kids.push(child)
  })
  const kid = kids[index]
  if (kid === undefined) throw new Error(`lower: expected child ${index} of SyntaxKind ${node.kind}`)
  return kid
}

export function qualifiedText(node: Node): string | undefined {
  const view = node as unknown as {
    text?: string
    expression?: Node
    name?: Node
  }
  if (view.text !== undefined) return view.text
  if (view.expression !== undefined && view.name !== undefined) {
    const base = qualifiedText(view.expression)
    const prop = qualifiedText(view.name)
    if (base !== undefined && prop !== undefined) return `${base}.${prop}`
  }
  return undefined
}

/** The shorthand property `{ x }` the name `node` is, if it is one. */
export function shorthandOf(node: Node): Node | undefined {
  return node.parent?.kind === SHORTHAND_PROPERTY_ASSIGNMENT ? node.parent : undefined
}

/** The use of the value of `node`: the outermost parentheses around it (the node itself when there are none), and their
 * parent. */
export function useOf(ctx: LowerContext, node: Node): { readonly site: Node; readonly parent: Node | undefined } {
  let site = node
  let parent = certain(() => ctx.adapter.parentOf(site))
  while (parent !== undefined && parent.kind === SyntaxKind.ParenthesizedExpression) {
    site = parent
    parent = certain(() => ctx.adapter.parentOf(site))
  }
  return { site, parent }
}

/** The parent takes the read's value at its contextual type without typing an enclosing expression from it (T-P6-27,
 * review F5): a `return`, an argument of a call or `new` (not its callee), the expression body of an arrow function. */
export function contextualTypeIsTheRead(parent: Node | undefined, site: Node): boolean {
  if (parent === undefined) return false
  if (parent.kind === SyntaxKind.ReturnStatement) return true
  if (isArgument(parent, site)) return true
  if (parent.kind === SyntaxKind.ArrowFunction) return sameNode((parent as unknown as { body: Node }).body, site)
  return false
}

/** `x as T`, `<T>x`. An `as const` is written on a literal, never on a read. */
export function isAssertion(node: Node | undefined): boolean {
  return node?.kind === SyntaxKind.AsExpression || node?.kind === SyntaxKind.TypeAssertionExpression
}

/** `site` is an argument of the call or `new` that is its parent, not the callee. */
export function isArgument(parent: Node | undefined, site: Node): boolean {
  if (parent?.kind !== SyntaxKind.CallExpression && parent?.kind !== SyntaxKind.NewExpression) return false
  return !sameNode((parent as unknown as { expression: Node }).expression, site)
}

/** The same syntax node: identity, or the same kind over the same source range (a view may wrap a node twice). */
export function sameNode(a: Node, b: Node): boolean {
  return a === b || (a.kind === b.kind && a.pos === b.pos && a.end === b.end)
}

/** Lower a call or `new`. The callee's origin decides (ADR-EL-005): a collected user function →
 * `call`; an ES built-in → the catalogue row picks the form once (`selectForm`), and the call is a
 * `libCall` (accepted form), the opaque external (an unmodelled method), `typeTest`
 * (`Array.isArray`) or TSL-E205 (an unmodelled constructor); an external package/library symbol →
 * `extCall`. */
/** Whether a call is part of an optional chain (what the parser's optional-chain node flag says, decoded from the
 * syntax): a `?.` on the left spine of its callee, through member accesses, element accesses, calls and `!`, never
 * through parentheses (`(o?.a).f()` ends the chain). `o?.a.f(x)`, `o.a?.f(x)` and `xs?.f(x)` are; `o.a.f(x)` is not. */
export function isOptionalChainCall(node: Node): boolean {
  let link = (node as unknown as { expression: Node }).expression
  for (;;) {
    if (link.kind !== SyntaxKind.PropertyAccessExpression && link.kind !== SyntaxKind.ElementAccessExpression && link.kind !== SyntaxKind.CallExpression && link.kind !== SyntaxKind.NonNullExpression) return false
    if ((link as unknown as { questionDotToken?: unknown }).questionDotToken !== undefined) return true
    link = (link as unknown as { expression: Node }).expression
  }
}

/** Where an update's value may be used (`stmt.ts` `lowerUpdateValue`). */
export const VALUE_POSITION = "only the whole initializer of a declaration, the whole returned value or the whole right-hand side of an assignment statement is hoisted before its statement (T-P0-61); write the update as its own statement"

// Runtime SyntaxKind values of the object-literal member forms (the unstable
// declarations do not export them).
export const PROPERTY_ASSIGNMENT = 303
export const SHORTHAND_PROPERTY_ASSIGNMENT = 304
const SPREAD_ASSIGNMENT = 305
export const OBJECT_LITERAL_EXPRESSION = 211

/** The literal that `parent` makes its child `site` a member of, or the conditional `site` is an arm of. An object literal spread into
 * another gives it its members. */
export function holderOf(parent: Node | undefined, site: Node): Node | undefined {
  switch (parent?.kind) {
    case SyntaxKind.ArrayLiteralExpression:
      return parent
    case PROPERTY_ASSIGNMENT:
    case SHORTHAND_PROPERTY_ASSIGNMENT:
      return parent.parent
    case SPREAD_ASSIGNMENT:
      return site.kind === OBJECT_LITERAL_EXPRESSION ? parent.parent : undefined
    case SyntaxKind.ConditionalExpression:
      return sameNode((parent as unknown as { readonly condition: Node }).condition, site) ? undefined : parent
    default:
      return undefined
  }
}

/** Does `parent` take the value of its child `site` as it is: a `return`, an argument, the body of an arrow function, a
 * declaration (whose contextual type is its annotation), or an expression that holds it, a property or an item of a literal, or a conditional (of whose children only the arms have a
 * contextual type)? An operand of an operator (`a ?? b`), of `!` or of a cast is read by it. */
export function takesTheValue(parent: Node | undefined, site: Node): boolean {
  switch (parent?.kind) {
    case PROPERTY_ASSIGNMENT:
    case SHORTHAND_PROPERTY_ASSIGNMENT:
    case SyntaxKind.ArrayLiteralExpression:
    case SyntaxKind.ConditionalExpression:
    case SyntaxKind.VariableDeclaration:
      return true
    default:
      return contextualTypeIsTheRead(parent, site)
  }
}

/** Is `node` an assignment `a = b`? A read is lowered of its right operand alone: the left one is written. */
export function isAssignment(node: Node | undefined): boolean {
  return node?.kind === SyntaxKind.BinaryExpression && (node as unknown as { readonly operatorToken: { readonly kind: SyntaxKind } }).operatorToken.kind === SyntaxKind.EqualsToken
}

/** The node takes the type of what it holds, so a contextual type passes through it: a member of a literal, a branch, an
 * operand, what a function without a result annotation returns. */
export function isPartOfValue(node: Node): boolean {
  switch (node.kind) {
    case SyntaxKind.ParenthesizedExpression:
    case SyntaxKind.SatisfiesExpression:
    case OBJECT_LITERAL_EXPRESSION:
    case PROPERTY_ASSIGNMENT:
    case SHORTHAND_PROPERTY_ASSIGNMENT:
    case SPREAD_ASSIGNMENT:
    case SyntaxKind.ArrayLiteralExpression:
    case SyntaxKind.SpreadElement:
    case SyntaxKind.ConditionalExpression:
    case SyntaxKind.BinaryExpression:
      return true
    case SyntaxKind.ArrowFunction:
    case SyntaxKind.FunctionExpression:
      return (node as unknown as { readonly type?: Node }).type === undefined
    default:
      return false
  }
}

/** A value expression without the wrappers that never change its run-time
 * value: parentheses, `satisfies`, `as`, `<T>` and `!` (the checker's claim
 * is compared separately). */
export function stripValueWrappers(node: Node): Node {
  for (;;) {
    switch (node.kind) {
      case SyntaxKind.ParenthesizedExpression:
      case SyntaxKind.SatisfiesExpression:
      case SyntaxKind.AsExpression:
      case SyntaxKind.TypeAssertionExpression:
      case SyntaxKind.NonNullExpression:
        node = (node as unknown as { readonly expression: Node }).expression
        continue
      default:
        return node
    }
  }
}

/** The source file a node is in (a key's constant may be in another module). */
export function sourceFileOf(ctx: LowerContext, node: Node): SourceFile | undefined {
  return certain(() => ctx.adapter.sourceFileOf(node))
}
