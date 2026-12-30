import type { LocalId } from "@ts-lean/tsir"
import { constantBySpelling } from "@ts-lean/tsir/builtins"
import { SyntaxKind } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { localOf } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { libConstOf } from "./lib-const.ts"
import { childOf, stripParens } from "./syntax.ts"
import { same } from "../syntax-shape.ts"

/* Tests of the program that prove a name bound to an index read present (T-P6-90). */

/** Does a test of the program prove, at `node`, a read of the name, that the local `name` is not `undefined` (T-P6-90)? The checker's own
 * narrowing does not say: it types the name as the element everywhere. The name is never assigned again
 * (`patterns.ts` `bindName`), so a test that ran before `node` still holds at it, in a closure too: the condition of an
 * enclosing `if`, `?:`, `while` or `for`, the left operand of an enclosing `&&` or `||`, or an earlier `if` of the same
 * statement list whose other branch leaves it. Any other way to know it (a test held in a variable, a type predicate) is
 * not followed. A read proved present that is absent all the same fails the model, as every narrowed read does. */
export function provenPresent(ctx: LowerContext, node: Node, name: LocalId): boolean {
  const proves = (condition: Node, truth: boolean): boolean => provesPresent(ctx, condition, truth, name)
  for (let child = node, parent = node.parent; parent !== undefined; child = parent, parent = parent.parent) {
    const at = parent as unknown as {
      readonly expression: Node
      readonly thenStatement: Node
      readonly condition?: Node
      readonly whenTrue: Node
      readonly statement: Node
      readonly operatorToken: { readonly kind: SyntaxKind }
      readonly left: Node
      readonly right: Node
      readonly statements: readonly Node[]
    }
    switch (parent.kind) {
      case SyntaxKind.IfStatement:
        if (!same(child, at.expression) && proves(at.expression, same(child, at.thenStatement))) return true
        break
      case SyntaxKind.ConditionalExpression:
        if (!same(child, at.condition!) && proves(at.condition!, same(child, at.whenTrue))) return true
        break
      case SyntaxKind.WhileStatement:
        if (same(child, at.statement) && proves(at.expression, true)) return true
        break
      case SyntaxKind.ForStatement:
        // The body and the update run after the test; the initializer and the test itself do not.
        if (at.condition !== undefined && child.pos > at.condition.pos && proves(at.condition, true)) return true
        break
      case SyntaxKind.BinaryExpression: {
        const operator = at.operatorToken.kind
        if (operator !== SyntaxKind.AmpersandAmpersandToken && operator !== SyntaxKind.BarBarToken) break
        if (same(child, at.right) && proves(at.left, operator === SyntaxKind.AmpersandAmpersandToken)) return true
        break
      }
      case SyntaxKind.Block:
      case SyntaxKind.CaseClause:
      case SyntaxKind.DefaultClause:
        for (const earlier of leavingTests(parent, at.statements).get(textOf(node)) ?? []) {
          if (earlier.pos >= child.pos) break
          if (proves(earlier.test, earlier.truth)) return true
        }
        break
      default:
        break
    }
  }
  return false
}

interface LeavingTest {
  readonly pos: number
  readonly test: Node
  /** What `test` was where the statements after the `if` run. */
  readonly truth: boolean
}
const leavingMemo = new WeakMap<Node, ReadonlyMap<string, readonly LeavingTest[]>>()
/** The tests of the `if`s of a statement list one branch of which leaves the list, by each name they have, in the order of the source: each read of a name
 * after them asks for those with that name, and a test without it proves nothing of it. */
function leavingTests(list: Node, statements: readonly Node[]): ReadonlyMap<string, readonly LeavingTest[]> {
  const known = leavingMemo.get(list)
  if (known !== undefined) return known
  const tests = new Map<string, LeavingTest[]>()
  for (const statement of statements) {
    if (statement.kind !== SyntaxKind.IfStatement) continue
    const { pos } = statement
    const { expression: test, thenStatement, elseStatement } = statement as unknown as { readonly expression: Node; readonly thenStatement: Node; readonly elseStatement?: Node }
    const found: LeavingTest[] = []
    if (leaves(thenStatement)) found.push({ pos, test, truth: false })
    if (elseStatement !== undefined && leaves(elseStatement)) found.push({ pos, test, truth: true })
    if (found.length === 0) continue
    for (const name of namesOf(test)) {
      const named = tests.get(name)
      if (named === undefined) tests.set(name, [...found])
      else named.push(...found)
    }
  }
  leavingMemo.set(list, tests)
  return tests
}

function namesOf(test: Node): ReadonlySet<string> {
  const names = new Set<string>()
  const visit = (node: Node): void => {
    if (node.kind === SyntaxKind.Identifier) names.add(textOf(node))
    node.forEachChild(visit)
  }
  visit(test)
  return names
}

const textOf = (name: Node): string => (name as unknown as { readonly text: string }).text

/** Does `condition` evaluating to a value of truthiness `truth` prove that the local `name` is not `undefined`? A read of
 * the name is truthy; it is compared (`===`, `!==`) with `undefined` or a literal; its `typeof` is compared with a
 * string; through `!`, `&&`, `||` and parentheses. */
function provesPresent(ctx: LowerContext, condition: Node, truth: boolean, name: LocalId): boolean {
  const test = stripParens(condition)
  if (isNameRead(ctx, test, name)) return truth
  if (test.kind === SyntaxKind.PrefixUnaryExpression) {
    const { operator, operand } = test as unknown as { readonly operator: SyntaxKind; readonly operand: Node }
    return operator === SyntaxKind.ExclamationToken && provesPresent(ctx, operand, !truth, name)
  }
  if (test.kind !== SyntaxKind.BinaryExpression) return false
  const { operatorToken, left, right } = test as unknown as { readonly operatorToken: { readonly kind: SyntaxKind }; readonly left: Node; readonly right: Node }
  const operator = operatorToken.kind
  if (operator === SyntaxKind.AmpersandAmpersandToken || operator === SyntaxKind.BarBarToken) {
    // `a && b` is truthy when both are, and `a || b` falsy when both are: one of them is enough. The other way round
    // either operand may have decided, so both must prove it.
    const both = (operator === SyntaxKind.AmpersandAmpersandToken) === truth
    const first = provesPresent(ctx, left, truth, name)
    return both ? first || provesPresent(ctx, right, truth, name) : first && provesPresent(ctx, right, truth, name)
  }
  if (operator !== SyntaxKind.EqualsEqualsEqualsToken && operator !== SyntaxKind.ExclamationEqualsEqualsToken) return false
  const equal = (operator === SyntaxKind.EqualsEqualsEqualsToken) === truth
  return [[left, right], [right, left]].some(([subject, other]) => {
    const constant = constantOperand(ctx, other!)
    if (constant === undefined) return false
    const read = stripParens(subject!)
    if (isNameRead(ctx, read, name)) return equal === (constant !== ABSENT)
    if (read.kind !== SyntaxKind.TypeOfExpression || !isNameRead(ctx, stripParens(childOf(read, 0)), name)) return false
    return equal === (constant !== "undefined")
  })
}

function isNameRead(ctx: LowerContext, node: Node, name: LocalId): boolean {
  return node.kind === SyntaxKind.Identifier && localOf(ctx, node) === name
}

/** The global `undefined` as an operand ({@link constantOperand}). */
const ABSENT = Symbol("undefined")

/** The constant an operand of a comparison is, by syntax: a string, number or boolean literal, or the global
 * `undefined` ({@link ABSENT}). `undefined` for any other operand. */
export function constantOperand(ctx: LowerContext, operand: Node): string | number | boolean | typeof ABSENT | undefined {
  const node = stripParens(operand)
  switch (node.kind) {
    case SyntaxKind.StringLiteral:
    case SyntaxKind.NoSubstitutionTemplateLiteral:
      return (node as unknown as { readonly text: string }).text
    case SyntaxKind.NumericLiteral:
      return Number((node as unknown as { readonly text: string }).text)
    case SyntaxKind.TrueKeyword:
      return true
    case SyntaxKind.FalseKeyword:
      return false
    case SyntaxKind.Identifier:
      return libConstOf(ctx, (node as unknown as { readonly text: string }).text, node) === constantBySpelling("undefined")!.id ? ABSENT : undefined
    default:
      return undefined
  }
}

/** Does `statement`, a branch of an `if`, always leave the statement list the `if` is in: it ends in `return`, `throw`,
 * `break` or `continue` on every path? `false` when that is not plain from its form. */
function leaves(statement: Node): boolean {
  switch (statement.kind) {
    case SyntaxKind.ReturnStatement:
    case SyntaxKind.ThrowStatement:
    case SyntaxKind.BreakStatement:
    case SyntaxKind.ContinueStatement:
      return true
    case SyntaxKind.Block:
      return (statement as unknown as { readonly statements: readonly Node[] }).statements.some(leaves)
    case SyntaxKind.IfStatement: {
      const { thenStatement, elseStatement } = statement as unknown as { readonly thenStatement: Node; readonly elseStatement?: Node }
      return elseStatement !== undefined && leaves(thenStatement) && leaves(elseStatement)
    }
    default:
      return false
  }
}
