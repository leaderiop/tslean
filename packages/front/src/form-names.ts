import type { Node, SourceFile } from "./tsapi.ts"
import { SyntaxKind } from "./tsapi.ts"

/* What a refusal calls a form that has no lowering (T-P6-330): words of the language and, where one exists, the form to write
 * instead. The compiler's number of a node says nothing to a user, and it changes between versions. */

/** The longest piece of source text that a message quotes. */
const QUOTED = 40

/** The source text of `node` in backticks, its first line only. */
export function quoted(sf: SourceFile, node: Node): string {
  const text = sf.text.slice(node.getStart(sf), node.end)
  const line = text.split(/\r?\n/, 1)[0]!.trimEnd()
  const short = line.length > QUOTED ? line.slice(0, QUOTED).trimEnd() : line
  return `\`${short}${short === text ? "" : "…"}\``
}

/** An expression that no case of the lowering takes. */
export function expressionForm(sf: SourceFile, node: Node): string {
  switch (node.kind) {
    case SyntaxKind.SpreadElement:
      return `the spread ${quoted(sf, node)}: this call takes a fixed number of arguments, so write each one, or go through the list with a loop or \`reduce\``
    case SyntaxKind.ClassExpression:
      return "a class expression: declare the class at the top of the module"
    case SyntaxKind.OmittedExpression:
      return "a hole in an array literal: write the element"
    case SyntaxKind.MetaProperty:
      return `${quoted(sf, node)}: its value comes from the run, not from the program`
    default:
      return `the expression ${quoted(sf, node)}`
  }
}

/** The operators on the bits of a number or a bigint, and their assignments. */
const BITWISE: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.AmpersandToken, SyntaxKind.BarToken, SyntaxKind.CaretToken, SyntaxKind.TildeToken,
  SyntaxKind.LessThanLessThanToken, SyntaxKind.GreaterThanGreaterThanToken, SyntaxKind.GreaterThanGreaterThanGreaterThanToken,
  SyntaxKind.AmpersandEqualsToken, SyntaxKind.BarEqualsToken, SyntaxKind.CaretEqualsToken,
  SyntaxKind.LessThanLessThanEqualsToken, SyntaxKind.GreaterThanGreaterThanEqualsToken, SyntaxKind.GreaterThanGreaterThanGreaterThanEqualsToken,
])

/** An operator that no case of the lowering takes; `text` is how the program writes it. */
export function operatorForm(operator: SyntaxKind, text: string): string {
  if (BITWISE.has(operator)) return `\`${text}\` works on the bits of a number, and the model has no bits: where arithmetic does the same, write that (\`*\`, \`%\`, \`Math.trunc\`)`
  return `the operator \`${text}\``
}

/** A member of an object literal that is no field. */
export function objectMemberForm(sf: SourceFile, member: Node): string {
  switch (member.kind) {
    case SyntaxKind.GetAccessor:
    case SyntaxKind.SetAccessor:
      return `${member.kind === SyntaxKind.GetAccessor ? "a `get`" : "a `set`"} accessor in an object literal: write a field that holds the value, or a function`
    case SyntaxKind.MethodDeclaration:
      return "a method in an object literal: write a field that holds an arrow function (`f: (x) => …`)"
    default:
      return `the member ${quoted(sf, member)} of an object literal`
  }
}

/** What the declaration file says `any` for, where the program can write what it means; `at` is the value that has the type. */
export function anyFrom(sf: SourceFile, at: Node): string {
  const { expression, typeArguments } = at as { readonly expression?: Node; readonly typeArguments?: readonly Node[] }
  const named = expression === undefined ? "" : sf.text.slice(expression.getStart(sf), expression.end)
  if (at.kind === SyntaxKind.NewExpression && typeArguments === undefined && (named === "Map" || named === "WeakMap")) {
    return `: nothing here says what the \`${named}\` holds, so write its type arguments (\`new ${named}<K, V>()\`)`
  }
  if (at.kind === SyntaxKind.CallExpression && (named === "Object.values" || named === "Object.entries")) {
    return `: \`${named}\` has no type for the values of an object with named fields, so read each field by its name`
  }
  return ""
}

/** A callee that is a method, or the value of an expression; `method` is the declaration of the member that a property access names,
 * where it is a method. `undefined`: any other callee. */
export function calleeForm(sf: SourceFile, callee: Node, method: Node | undefined): string | undefined {
  const text = quoted(sf, callee)
  const { expression } = callee as { readonly expression?: Node }
  if (method !== undefined) {
    if (expression?.kind === SyntaxKind.SuperKeyword) return `a call of a method of the base class: ${text}: write a function that both classes call`
    if (method.kind === SyntaxKind.MethodSignature) return `a call of a method: ${text} is chosen by the value when the program runs: declare a field that holds a function (\`f: (x: number) => number\`), read it into a local and call that`
    return `a call of a method: ${text} is chosen by the value when the program runs: write a function that takes the instance`
  }
  switch (callee.kind) {
    case SyntaxKind.PropertyAccessExpression:
    case SyntaxKind.SuperKeyword:
    case SyntaxKind.ImportKeyword:
      return undefined
    default:
      return `a call of the value of an expression: ${text}: keep the function in a local first and call that (\`const f = …; f(…)\`)`
  }
}
