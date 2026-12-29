import { SyntaxKind } from "../tsapi.ts"
import type { Node } from "../tsapi.ts"
import { children, same, strip, textOf } from "./syntax-shape.ts"

/** The kind of primitive that a name holds at `use`, where a `typeof v === "string"` was true on the way there. That is a fact of the run and no type
 * that is believed. The name is never written again after it got its value: who asks has to know that. `scope`: what the name is declared
 * in; further out the name is that of another variable. */
export function testedKind(use: Node, scope: Node): string | undefined {
  const name = textOf(use)
  for (let at = use; at.parent !== undefined; at = at.parent) {
    const parent = at.parent
    let kind: string | undefined
    const view = parent as unknown as { readonly condition: Node; readonly whenTrue?: Node; readonly thenStatement?: Node; readonly expression: Node; readonly left: Node; readonly right: Node; readonly operatorToken: Node; readonly name?: Node }
    // A function declaration can be called before the line that tests.
    if (parent.kind === SyntaxKind.FunctionDeclaration && !same(parent, scope)) return undefined
    if (parent.kind === SyntaxKind.ConditionalExpression && !same(view.condition, at)) {
      kind = kindBy(view.condition, name, same(view.whenTrue, at))
    } else if (parent.kind === SyntaxKind.IfStatement && !same(view.expression, at)) {
      kind = kindBy(view.expression, name, same(view.thenStatement, at))
    } else if (parent.kind === SyntaxKind.BinaryExpression && same(view.right, at)) {
      const op = view.operatorToken.kind
      if (op === SyntaxKind.AmpersandAmpersandToken || op === SyntaxKind.BarBarToken) kind = kindBy(view.left, name, op === SyntaxKind.AmpersandAmpersandToken)
    } else if (parent.kind === SyntaxKind.Block) {
      for (const before of children(parent)) {
        if (same(before, at)) break
        const test = before as unknown as { readonly expression: Node; readonly thenStatement: Node }
        if (before.kind === SyntaxKind.IfStatement && leaves(test.thenStatement)) kind ??= kindBy(test.expression, name, false)
      }
    }
    if (kind !== undefined || same(parent, scope)) return kind
  }
  return undefined
}

/** What `typeof name` is where `condition` comes out as `outcome`, if that is known and is no function and no object. */
function kindBy(condition: Node, name: string | undefined, outcome: boolean): string | undefined {
  const at = strip(condition)
  const view = at as unknown as { readonly operator: SyntaxKind; readonly operand: Node; readonly left: Node; readonly right: Node; readonly operatorToken: Node }
  if (at.kind === SyntaxKind.PrefixUnaryExpression && view.operator === SyntaxKind.ExclamationToken) return kindBy(view.operand, name, !outcome)
  if (at.kind !== SyntaxKind.BinaryExpression) return undefined
  const op = view.operatorToken.kind
  if (op === (outcome ? SyntaxKind.AmpersandAmpersandToken : SyntaxKind.BarBarToken)) return kindBy(view.left, name, outcome) ?? kindBy(view.right, name, outcome)
  if (op !== (outcome ? SyntaxKind.EqualsEqualsEqualsToken : SyntaxKind.ExclamationEqualsEqualsToken)) return undefined
  const [left, right] = [strip(view.left), strip(view.right)]
  const [asked, text] = left.kind === SyntaxKind.TypeOfExpression ? [left, right] : [right, left]
  const tested = asked.kind === SyntaxKind.TypeOfExpression ? strip((asked as unknown as { readonly expression: Node }).expression) : undefined
  const kind = textOf(text) ?? ""
  return tested?.kind === SyntaxKind.Identifier && textOf(tested) === name && text.kind === SyntaxKind.StringLiteral && PRIMITIVE_KINDS.has(kind) ? kind : undefined
}

/** The statement does not run into the next one. */
function leaves(statement: Node): boolean {
  if (statement.kind === SyntaxKind.Block) return children(statement).some(leaves)
  return statement.kind === SyntaxKind.ReturnStatement || statement.kind === SyntaxKind.ThrowStatement || statement.kind === SyntaxKind.ContinueStatement || statement.kind === SyntaxKind.BreakStatement
}

const PRIMITIVE_KINDS: ReadonlySet<string> = new Set(["string", "number", "boolean", "bigint", "symbol", "undefined"])
