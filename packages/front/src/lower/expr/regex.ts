import type { TsirExpr } from "@ts-lean/tsir"
import { REGEXP_LITERAL_MODEL, REGEXP_VALUE_TYPE, compileRegex, isRegexRefusal } from "@ts-lean/tsir/builtins"
import { SyntaxKind, bindingKind, certain } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { lowerOpaqueCall } from "../call-flows.ts"
import { refuseExpr } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { ctxSpan } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
import { stripParens } from "./syntax.ts"

/* Regular expression literals. */

/** A literal's token text split into its pattern and flags (`/p/f`: the flags follow the last `/`). */
function regexLiteralParts(node: Node): { readonly pattern: string; readonly flags: string } {
  const text = (node as unknown as { text: string }).text
  const close = text.lastIndexOf("/")
  return { pattern: text.slice(1, close), flags: text.slice(close + 1) }
}

/** A regular-expression literal `/p/f` (T-P6-07, EL-COMP-012 §6.1): the `RegExp.literal` form of the constructor row,
 * `new RegExp("p", "f")` (a fresh object at each evaluation, ECMA-262 §13.2.7.3), its two arguments the pattern and the
 * flags as written. The pattern is compiled here by the translator's own compiler (`compileRegex`), so a literal the
 * front admits is one the translator can emit; what the model does not carry is TSL-E247, naming the construct and its
 * offset in the literal. */
export function lowerRegexLiteral(ctx: LowerContext, node: Node): Lowered {
  const { pattern, flags } = regexLiteralParts(node)
  const compiled = compileRegex(pattern, flags)
  if (isRegexRefusal(compiled)) return refuseExpr(ctx, "TSL-E247", node, `${compiled.refused}, at offset ${compiled.offset + 1} of \`/${pattern}/${flags}\``)
  const span = ctxSpan(ctx, node)
  const text = (value: string): TsirExpr => ({ k: "lit", value, type: { k: "lit", value }, span })
  const libCall = { model: REGEXP_LITERAL_MODEL, form: "RegExp.literal" as const, receiver: null, args: [text(pattern), text(flags)], type: REGEXP_VALUE_TYPE }
  return lowerOpaqueCall(ctx, { synthesized: "a regular-expression literal (its two arguments are its own pattern and flags texts: nothing lands at a record)" }, { libCall }, node, "a regular-expression literal")
}

/** Where a regular expression at a call comes from (`CallShapeFacts.regexReceiver`/`regexArgument`, T-P6-07), read from
 * the syntax: a literal at the call is `fresh`; a `const` binding (resolved through imports) whose initializer is a
 * literal is `stateless` without `g` and `global` with it (a `const` is never rebound and a literal's flags never change:
 * `compile` is refused as a receiver mutation). Anything else is unknown (`undefined`): a parameter, a field, a call
 * result or a `let` may hold a value the model does not represent. */
export function regexSourceOf(ctx: LowerContext, expression: Node): "fresh" | "stateless" | "global" | undefined {
  return regexSourceAt(ctx.adapter, expression)
}

/** {@link regexSourceOf} over the checker adapter alone: the one reading of a regular expression's source, shared by the
 * lowering and the module-state scan (`module-init.ts`, T-P6-44), so a `RegExp#test`/`exec` call the lowering selects as
 * writing nothing is the call the scan counts as writing nothing. */
export function regexSourceAt(adapter: LowerContext["adapter"], expression: Node): "fresh" | "stateless" | "global" | undefined {
  const unwrapped = stripParens(expression)
  if (unwrapped.kind === SyntaxKind.RegularExpressionLiteral) return "fresh"
  if (unwrapped.kind !== SyntaxKind.Identifier) return undefined
  const symbol = certain(() => adapter.symbolAt(unwrapped))
  const declaration = symbol === undefined ? undefined : certain(() => adapter.primaryDeclaration(adapter.canonicalSymbol(symbol)))
  if (declaration === undefined || declaration.kind !== SyntaxKind.VariableDeclaration) return undefined
  const list = declaration.parent
  if (list === undefined || list.kind !== SyntaxKind.VariableDeclarationList || bindingKind(list) !== "const") return undefined
  const initializer = (declaration as unknown as { initializer?: Node }).initializer
  if (initializer === undefined) return undefined
  const literal = stripParens(initializer)
  if (literal.kind !== SyntaxKind.RegularExpressionLiteral) return undefined
  return regexLiteralParts(literal).flags.includes("g") ? "global" : "stateless"
}
