import { SyntaxKind } from "../tsapi.ts"
import type { Node } from "../tsapi.ts"

/** What the shape of the source says, without a checker (T-P6-489). */

export function same(a: Node | undefined, b: Node | undefined): boolean {
  return a !== undefined && b !== undefined && a.kind === b.kind && a.pos === b.pos && a.end === b.end
}

export function isWrapper(node: Node): boolean {
  switch (node.kind) {
    case SyntaxKind.ParenthesizedExpression:
    case SyntaxKind.AsExpression:
    case SyntaxKind.SatisfiesExpression:
    case SyntaxKind.TypeAssertionExpression:
    case SyntaxKind.NonNullExpression:
      return true
    default:
      return false
  }
}

/** The operators that make a number, a text or a truth value of what stands beside them. `instanceof` is none: a class can say what it does
 * with the value (`Symbol.hasInstance`). */
const KEEPS_ITS_OPERANDS: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.PlusToken, SyntaxKind.MinusToken, SyntaxKind.AsteriskToken, SyntaxKind.AsteriskAsteriskToken, SyntaxKind.SlashToken, SyntaxKind.PercentToken,
  SyntaxKind.LessThanLessThanToken, SyntaxKind.GreaterThanGreaterThanToken, SyntaxKind.GreaterThanGreaterThanGreaterThanToken, SyntaxKind.AmpersandToken, SyntaxKind.BarToken, SyntaxKind.CaretToken,
  SyntaxKind.PlusEqualsToken, SyntaxKind.MinusEqualsToken, SyntaxKind.AsteriskEqualsToken, SyntaxKind.AsteriskAsteriskEqualsToken, SyntaxKind.SlashEqualsToken, SyntaxKind.PercentEqualsToken,
  SyntaxKind.LessThanLessThanEqualsToken, SyntaxKind.GreaterThanGreaterThanEqualsToken, SyntaxKind.GreaterThanGreaterThanGreaterThanEqualsToken, SyntaxKind.AmpersandEqualsToken, SyntaxKind.BarEqualsToken, SyntaxKind.CaretEqualsToken,
  SyntaxKind.EqualsEqualsToken, SyntaxKind.ExclamationEqualsToken, SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsEqualsToken,
  SyntaxKind.LessThanToken, SyntaxKind.LessThanEqualsToken, SyntaxKind.GreaterThanToken, SyntaxKind.GreaterThanEqualsToken, SyntaxKind.InKeyword,
])

const GIVES_ITS_OPERAND: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.BarBarToken, SyntaxKind.AmpersandAmpersandToken, SyntaxKind.QuestionQuestionToken, SyntaxKind.CommaToken])
const STORES_IT_TOO: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.BarBarEqualsToken, SyntaxKind.AmpersandAmpersandEqualsToken, SyntaxKind.QuestionQuestionEqualsToken])

/** The value of `expression` can be a function that is called on another object. Every place hands it on but those listed here, which are
 * known to keep it: it goes into an operator or a test, or only a member of it is read (`call`, `apply` and `bind` are judged by name). */
export function handedOn(expression: Node): boolean {
  let at = expression
  while (at.parent !== undefined && isWrapper(at.parent)) at = at.parent
  const parent = at.parent
  const view = parent as unknown as { readonly operatorToken?: Node; readonly condition?: Node }
  switch (parent?.kind) {
    // As the key of another access it is a string or a number.
    case SyntaxKind.PropertyAccessExpression:
    case SyntaxKind.ElementAccessExpression:
    case SyntaxKind.PrefixUnaryExpression:
    case SyntaxKind.PostfixUnaryExpression:
    case SyntaxKind.TypeOfExpression:
    case SyntaxKind.VoidExpression:
    case SyntaxKind.DeleteExpression:
    case SyntaxKind.ExpressionStatement:
    case SyntaxKind.IfStatement:
    case SyntaxKind.WhileStatement:
    case SyntaxKind.DoStatement:
    case SyntaxKind.SwitchStatement:
      return false
    case SyntaxKind.TemplateSpan:
      // The function before the text gets the values.
      return parent!.parent?.parent?.kind === SyntaxKind.TaggedTemplateExpression
    case SyntaxKind.ConditionalExpression:
      return !same(view.condition!, at) && handedOn(parent!)
    case SyntaxKind.BinaryExpression: {
      const op = view.operatorToken!.kind
      const left = same((parent as unknown as { readonly left: Node }).left, at)
      if (KEEPS_ITS_OPERANDS.has(op) || (left && (op === SyntaxKind.EqualsToken || op === SyntaxKind.CommaToken))) return false
      // `v ?? w` is `v` itself, and goes where the whole goes; `x ??= v` stores it.
      return GIVES_ITS_OPERAND.has(op) || (left && STORES_IT_TOO.has(op)) ? handedOn(parent!) : true
    }
    default:
      return parent !== undefined
  }
}
