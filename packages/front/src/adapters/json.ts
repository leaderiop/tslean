import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import type { Diagnostic, TsirType } from "@ts-lean/tsir"
import type { BuiltinRef } from "@ts-lean/tsir/builtins"
import { SyntaxKind, certain } from "../tsapi.ts"
import type { Node } from "../tsapi.ts"
import { mapType } from "../types.ts"
import type { LowerContext } from "../lower/context.ts"
import { findEmbeddedDiagnostic } from "../lower/context.ts"

/** The JSON adapter's front-end half for `JSON.parse` (T-P5-09, ADR-EL-016, EL-COMP-011 §12).
 *
 * `JSON.parse(s)` is the trust boundary of a JSON text. Its library result is `any` (refused, TSL-E100, ADR-EL-006), so
 * the call is modelled only where the program says what the value is taken as, and the call's result type is chosen at
 * the call site:
 *
 * - **a guarded result**: the call is taken where the context is `unknown` (the initialiser of a local declared
 *   `unknown`, a `return` from a function whose result is `unknown`, an argument of a parameter typed `unknown`, an arrow
 *   body returning `unknown`). The result is the carrier `unknown` (T-P0-45, H-14), and every use of it must be a
 *   verified inspection (`typeof`, `Array.isArray`, `=== null`, the own-key reads, …: `lower/unknown-uses.ts`);
 * - **the ASSUMED cast** `JSON.parse(s) as T`: the result is `T`, and the cast is the `assumeCast` the lowering records
 *   with its located `cast` assumption (`a:cast.N`). The model decodes the parsed value at `T` and fails where it is no
 *   `T` (`TsLean.Json.parseAs`), so the cast is never trusted silently; the catalogue's `jsonParseShape` decides which `T`
 *   have a decoder.
 *
 * Anywhere else (`const v = JSON.parse(s)`, `const p: Point = JSON.parse(s)`, an argument of an `any` parameter) this
 * returns `undefined` and the call keeps its `any` result, refused as before. A reviver (a second argument) is no form.
 * Which positions are admitted is decided on the syntax and the checker's contextual type, never on the callee's text:
 * the caller has already resolved the callee to the ES `JSON.parse` by its origin (ADR-EL-005). */

/** The typing of a `JSON.parse` call: the result type chosen at the call site, or the type mapper's refusal of a cast
 * target (its own code and reason). */
export type JsonParseTyping = { readonly type: TsirType } | { readonly refusal: Diagnostic }

/** Is `ref` the ES `JSON.parse`? */
export function isJsonParse(ref: BuiltinRef): boolean {
  return ref.owner === "JSON" && ref.member === "parse" && ref.placement === "static"
}

/** The result type of the call `node` of the ES `JSON.parse` with `argCount` arguments, chosen at the call site (see the
 * module header), or `undefined` when the call is not one the adapter types (the library's `any` stays). */
export function jsonParseCallType(ctx: LowerContext, node: Node, ref: BuiltinRef, argCount: number): JsonParseTyping | undefined {
  if (!isJsonParse(ref) || argCount !== 1) return undefined
  let site = node
  let parent = certain(() => ctx.adapter.parentOf(site))
  while (parent !== undefined && parent.kind === SyntaxKind.ParenthesizedExpression) {
    site = parent
    parent = certain(() => ctx.adapter.parentOf(site))
  }
  if (parent === undefined) return undefined
  if (parent.kind === SyntaxKind.AsExpression || parent.kind === SyntaxKind.TypeAssertionExpression) {
    const cast = parent as unknown as { readonly expression: Node; readonly type: Node }
    if (!sameNode(cast.expression, site)) return undefined
    const checker = certain(() => ctx.adapter.typeAt(cast.type))
    if (checker === undefined) return undefined
    const mapped = mapType(ctx.types, checker, cast.type, 0)
    if ("code" in mapped) return { refusal: mapped }
    const embedded = findEmbeddedDiagnostic(mapped)
    return embedded === undefined ? { type: mapped } : { refusal: embedded }
  }
  if (!takesTheValue(parent, site)) return undefined
  const contextual = certain(() => ctx.adapter.contextualType(site))
  if (contextual === undefined) return undefined
  return ctx.adapter.typeFacts(contextual).has("unknown") ? { type: UNKNOWN_TYPE } : undefined
}

/** The parent takes the value at its contextual type as it is, with no enclosing expression typed from it: the
 * initialiser of a variable declaration, a `return`, an argument of a call or `new` (not its callee), the expression body
 * of an arrow function. */
function takesTheValue(parent: Node, site: Node): boolean {
  switch (parent.kind) {
    case SyntaxKind.VariableDeclaration: {
      const initializer = (parent as unknown as { readonly initializer?: Node }).initializer
      return initializer !== undefined && sameNode(initializer, site)
    }
    case SyntaxKind.ReturnStatement:
      return true
    case SyntaxKind.CallExpression:
    case SyntaxKind.NewExpression:
      return !sameNode((parent as unknown as { readonly expression: Node }).expression, site)
    case SyntaxKind.ArrowFunction:
      return sameNode((parent as unknown as { readonly body: Node }).body, site)
    default:
      return false
  }
}

/** The same syntax node: identity, or the same kind over the same source range. */
function sameNode(a: Node, b: Node): boolean {
  return a === b || (a.kind === b.kind && a.pos === b.pos && a.end === b.end)
}
