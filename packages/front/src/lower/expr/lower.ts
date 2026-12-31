import { expressionForm } from "../../form-names.ts"
import { isUnknownType } from "@ts-lean/tsir"
import { asyncLambdaRefusal } from "../../adapters/async.ts"
import { lowerAwait } from "../../adapters/await.ts"
import { SyntaxKind } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { lowerExpr, refuseExpr } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { exactLiteralText } from "../../literal-text.ts"
import { absentElementType } from "./absentable.ts"
import { lowerArrayLiteral } from "./array.ts"
import { lowerAsCast, lowerNonNull } from "./assume-cast.ts"
import { lowerBinary } from "./binary.ts"
import { lowerCall } from "./call.ts"
import { lowerConditional } from "./cond.ts"
import { lowerPropertyAccess } from "./field.ts"
import { lowerElementAccess } from "./index-read.ts"
import { lowerLambda } from "./lambda.ts"
import { landsAtUnknown, landsIf } from "./landing.ts"
import { bigintLit, lit } from "./lit.ts"
import { isDiagnostic, typeAtHandle } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
import { lowerObjectLiteral } from "./object.ts"
import { lowerRegexLiteral } from "./regex.ts"
import { lowerTemplate } from "./str-concat.ts"
import { OBJECT_LITERAL_EXPRESSION, VALUE_POSITION, childOf } from "./syntax.ts"
import { lowerThis } from "./this.ts"
import { lowerTypeOf } from "./type-test.ts"
import { lowerPrefixUnary } from "./unary.ts"
import { lowerIdentifier } from "./var.ts"
import { WIDER_VALUE_KINDS, widerRecordClassValue } from "./wider-record.ts"
import { lowerYield } from "./yield-star.ts"

/* The lowering of one expression: `lowerExprKind` names the module of every kind of expression. */

/** Lower one expression node to a typed TSIR expression, or record and
 * return a refusal diagnostic. Compound assignments and `++`/`--` are
 * refused here; the statement lowering desugars them through
 * `desugarCompoundAssignment`. */
export function lowerExprKind(ctx: LowerContext, node: Node): Lowered {
  // T-P6-67: a value of a wider record type at a record class type is refused before it is lowered.
  const wider = WIDER_VALUE_KINDS.has(node.kind) ? widerRecordClassValue(ctx, node) : undefined
  if (wider !== undefined) return wider
  switch (node.kind) {
    case SyntaxKind.StringLiteral:
      return lit(ctx, node, exactLiteralText(ctx.sf, node))
    case SyntaxKind.NumericLiteral:
      return lit(ctx, node, Number((node as unknown as { text: string }).text))
    case SyntaxKind.BigIntLiteral:
      return bigintLit(ctx, node)
    case SyntaxKind.TrueKeyword:
      return lit(ctx, node, true)
    case SyntaxKind.FalseKeyword:
      return lit(ctx, node, false)
    case SyntaxKind.NullKeyword:
      return lit(ctx, node, null)
    case SyntaxKind.NoSubstitutionTemplateLiteral:
      return lit(ctx, node, exactLiteralText(ctx.sf, node))
    case SyntaxKind.TemplateExpression:
      return lowerTemplate(ctx, node)
    case SyntaxKind.Identifier:
      return atUnknownPlace(ctx, node, lowerIdentifier(ctx, node))
    case SyntaxKind.PropertyAccessExpression:
      return atUnknownPlace(ctx, node, lowerPropertyAccess(ctx, node))
    case SyntaxKind.ElementAccessExpression:
      return atUnknownPlace(ctx, node, lowerElementAccess(ctx, node))
    case SyntaxKind.CallExpression:
    case SyntaxKind.NewExpression:
      return lowerCall(ctx, node)
    case SyntaxKind.BinaryExpression:
      return lowerBinary(ctx, node)
    case SyntaxKind.PrefixUnaryExpression:
      return lowerPrefixUnary(ctx, node)
    case SyntaxKind.PostfixUnaryExpression:
      return refuseExpr(ctx, "TSL-E215", node, "`++`/`--` whose value is used here: " + VALUE_POSITION)
    case SyntaxKind.ConditionalExpression:
      return lowerConditional(ctx, node)
    case OBJECT_LITERAL_EXPRESSION: // runtime value of SyntaxKind.ObjectLiteralExpression (the unstable declaration disagrees)
      return lowerObjectLiteral(ctx, node)
    case SyntaxKind.ArrayLiteralExpression:
      return lowerArrayLiteral(ctx, node)
    case SyntaxKind.ArrowFunction:
    case SyntaxKind.FunctionExpression:
      // An async lambda's promise is a value (the async adapter, T-P5-05: TSL-E406).
      return asyncLambdaRefusal(ctx, node) ?? lowerLambda(ctx, node)
    case SyntaxKind.AwaitExpression:
      // `await` is bind (the async adapter, T-P5-05, EL-COMP-011 §11): the awaited call, typed by the awaited type.
      return lowerAwait(ctx, node)
    case SyntaxKind.AsExpression:
    case SyntaxKind.TypeAssertionExpression:
      // `<T>x` is the angle spelling of `x as T` (T-FLOW-23, D-02): the same `expression` and `type` children, the same
      // cast (and `<const>x` is `x as const`).
      return lowerAsCast(ctx, node)
    case SyntaxKind.NonNullExpression:
      return lowerNonNull(ctx, node)
    case SyntaxKind.SatisfiesExpression:
      // `satisfies` is erased: it only checks, never converts.
      return lowerExpr(ctx, childOf(node, 0))
    case SyntaxKind.ParenthesizedExpression:
      return lowerExpr(ctx, childOf(node, 0))
    case SyntaxKind.TypeOfExpression:
      return lowerTypeOf(ctx, node)
    case 216: // SyntaxKind.TaggedTemplate — present at runtime, not in the static declarations
    case SyntaxKind.YieldExpression:
    case SyntaxKind.TaggedTemplateExpression:
      return lowerYield(ctx, node)
    case SyntaxKind.TaggedTemplateExpression:
      return refuseExpr(ctx, "TSL-E206", node, "tagged template literal")
    case SyntaxKind.VoidExpression:
    case 115: // SyntaxKind.VoidKeyword — the keyword token kind, not the expression
      return refuseExpr(ctx, "TSL-E203", node, "void operator")
    case SyntaxKind.ThisKeyword:
      return lowerThis(ctx, node)
    case SyntaxKind.SuperKeyword:
      return refuseExpr(ctx, "TSL-E211", node, "`super` outside a method")
    case SyntaxKind.RegularExpressionLiteral:
      return lowerRegexLiteral(ctx, node)
    default:
      return refuseExpr(ctx, "TSL-E214", node, expressionForm(ctx.sf, node))
  }
}

/** The read `read` of `node` at the type of the place it lands at, when it reads an `unknown` value and that place takes one
 * (T-P6-204): `{ v: xs[0] }` at `{ readonly v: unknown }` after `xs[0] !== null`. The checker types the read by the test
 * (`{}`, `{} | null`, a union of kinds), and each literal, conditional or function around it by the read; the value is the
 * carrier still, which the test does not convert. So the read is the carrier, noted as landed ({@link LANDED}): what holds
 * it has the type its position demands. A read at one kind of the carrier is extracted
 * at it, which checks the claim, and lands as that kind. */
function atUnknownPlace(ctx: LowerContext, node: Node, read: Lowered): Lowered {
  if (isDiagnostic(read)) return read
  // An element that may be absent, which the checker types as if it were not (T-P6-217): what holds it is typed by the place.
  if (absentElementType(ctx, node, read) !== undefined) return landsIf(true, read)
  if (!isUnknownType(read.type) || !landsAtUnknown(ctx, node)) return read
  // Where the checker narrowed nothing, it types what holds the read by `unknown` too.
  return landsIf(!ctx.adapter.typeFacts(typeAtHandle(ctx, node)).has("unknown"), read)
}
