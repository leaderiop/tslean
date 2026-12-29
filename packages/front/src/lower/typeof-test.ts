import { pushAll } from "@ts-lean/tsir"
import { SyntaxKind } from "../tsapi.ts"
import type { Node } from "../tsapi.ts"
import { children, same, strip, textOf } from "./syntax-shape.ts"

/** What `typeof v === "string"` shows of a name. That is a fact of the run and no type that is believed. */
export class TypeofTests {
  /** By block and name, the first `if` in it that leaves unless the name holds a value of that kind. */
  readonly #guards = new Map<Node, ReadonlyMap<string, { readonly pos: number; readonly kind: string }>>()

  /** The kind of primitive that a name holds at `use`, where such a test was true on the way there. The name is never written again after it got its
   * value: who asks has to know that. `scope`: what the name is declared in; further out the name is that of another variable. */
  kind(use: Node, scope: Node): string | undefined {
    const name = textOf(use)!
    for (let at = use; at.parent !== undefined; at = at.parent) {
      const parent = at.parent
      let kind: string | undefined
      const view = parent as unknown as { readonly condition: Node; readonly whenTrue?: Node; readonly thenStatement?: Node; readonly expression: Node; readonly left: Node; readonly right: Node; readonly operatorToken: Node }
      // A function declaration can be called before the line that tests.
      if (parent.kind === SyntaxKind.FunctionDeclaration) return undefined
      if (parent.kind === SyntaxKind.ConditionalExpression && !same(view.condition, at)) {
        kind = testedBy(view.condition, same(view.whenTrue, at)).get(name)
      } else if (parent.kind === SyntaxKind.IfStatement && !same(view.expression, at)) {
        kind = testedBy(view.expression, same(view.thenStatement, at)).get(name)
      } else if (parent.kind === SyntaxKind.BinaryExpression && same(view.right, at)) {
        const op = view.operatorToken.kind
        if (op === SyntaxKind.AmpersandAmpersandToken || op === SyntaxKind.BarBarToken) kind = testedBy(view.left, op === SyntaxKind.AmpersandAmpersandToken).get(name)
      } else if (parent.kind === SyntaxKind.Block) {
        const guard = this.#guardsOf(parent).get(name)
        if (guard !== undefined && guard.pos < at.pos) kind = guard.kind
      }
      if (kind !== undefined || same(parent, scope)) return kind
    }
    return undefined
  }

  #guardsOf(block: Node): ReadonlyMap<string, { readonly pos: number; readonly kind: string }> {
    const known = this.#guards.get(block)
    if (known !== undefined) return known
    const found = new Map<string, { readonly pos: number; readonly kind: string }>()
    for (const statement of children(block)) {
      const test = statement as unknown as { readonly expression: Node; readonly thenStatement: Node }
      if (statement.kind !== SyntaxKind.IfStatement || !leaves(test.thenStatement)) continue
      for (const [name, kind] of testedBy(test.expression, false)) if (!found.has(name)) found.set(name, { pos: statement.pos, kind })
    }
    this.#guards.set(block, found)
    return found
  }
}

/** By name what `typeof` gives of it where `condition` comes out as `outcome`, if that is known and is no function and no object. (Who asks may take
 * any answer as "no function": `function-through-a-key.ts`.) */
function testedBy(condition: Node, outcome: boolean): ReadonlyMap<string, string> {
  const found = new Map<string, string>()
  const queue = [{ condition, outcome }]
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    const at = strip(next.condition)
    const view = at as unknown as { readonly operator: SyntaxKind; readonly operand: Node; readonly left: Node; readonly right: Node; readonly operatorToken: Node }
    if (at.kind === SyntaxKind.PrefixUnaryExpression && view.operator === SyntaxKind.ExclamationToken) queue.push({ condition: view.operand, outcome: !next.outcome })
    if (at.kind !== SyntaxKind.BinaryExpression) continue
    const op = view.operatorToken.kind
    if (op === (next.outcome ? SyntaxKind.AmpersandAmpersandToken : SyntaxKind.BarBarToken)) pushAll(queue, [view.left, view.right].map((condition) => ({ condition, outcome: next!.outcome })))
    if (op !== (next.outcome ? SyntaxKind.EqualsEqualsEqualsToken : SyntaxKind.ExclamationEqualsEqualsToken)) continue
    const [left, right] = [strip(view.left), strip(view.right)]
    const [asked, text] = left.kind === SyntaxKind.TypeOfExpression ? [left, right] : [right, left]
    const tested = asked.kind === SyntaxKind.TypeOfExpression ? strip((asked as unknown as { readonly expression: Node }).expression) : undefined
    const kind = textOf(text) ?? ""
    if (tested?.kind === SyntaxKind.Identifier && text.kind === SyntaxKind.StringLiteral && PRIMITIVE_KINDS.has(kind)) found.set(textOf(tested)!, kind)
  }
  return found
}

/** The statement does not run into the next one. */
function leaves(statement: Node): boolean {
  if (statement.kind === SyntaxKind.Block) return children(statement).some(leaves)
  return statement.kind === SyntaxKind.ReturnStatement || statement.kind === SyntaxKind.ThrowStatement || statement.kind === SyntaxKind.ContinueStatement || statement.kind === SyntaxKind.BreakStatement
}

const PRIMITIVE_KINDS: ReadonlySet<string> = new Set(["string", "number", "boolean", "bigint", "symbol", "undefined"])
