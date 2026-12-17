// A nominal brand on a string (T-P6-71): `string & Brand.Brand<"Tag">`, the type `Schema.brand` gives, and the plain
// TypeScript idiom `string & { readonly [brand]: "Tag" }` keyed by a `unique symbol`. A brand is TypeScript-only nominal
// typing: Effect's `Brand.nominal` does no runtime check, and no object member of such an intersection exists at run time
// (a string primitive carries no own property), so every value the program can hold is the string itself. The
// intersection maps to its base `str`: equality and every string operation stay those of `JsString`, and no distinct Lean
// type is made. A refinement's runtime check (`Schema.isPattern`) is a decode-boundary constraint, never a fact about the
// value (T-P5-07 owns schema domains). Any other intersection with a non-object member keeps TSL-E108.
import type { TsirType } from "@ts-lean/tsir"
import type { Node, SymbolRef } from "../tsapi.ts"
import { SyntaxKind, certain } from "../tsapi.ts"
import type { CheckerType, TypeMapContext } from "./context.ts"

/** Effect's `Brand` interface, by declaration origin (its module file and its name), never by an alias's spelling. */
const EFFECT_BRAND_MODULE = /\/node_modules\/effect\/dist\/Brand\.d\.ts$/

function isEffectBrand(ctx: TypeMapContext, member: CheckerType): boolean {
  const symbol = certain(() => ctx.adapter.typeSymbol(member))
  if (symbol === undefined || ctx.adapter.symbolName(symbol) !== "Brand") return false
  const paths = ctx.adapter.declarationPaths(symbol)
  return paths.length > 0 && paths.every((path) => EFFECT_BRAND_MODULE.test(path.replaceAll("\\", "/")))
}

/** Is the property keyed by a `unique symbol` (`readonly [brand]: …` with `declare const brand: unique symbol`)? Read from
 * each declaration's computed name: the key expression's type is a unique symbol, not the wide `symbol` (which a type
 * literal cannot key by) and not a string or number literal (an ordinary, observable property). */
function isUniqueSymbolKeyed(ctx: TypeMapContext, prop: SymbolRef): boolean {
  const declarations = certain(() => ctx.adapter.declarationsOf(prop))
  // A declaration handle that does not resolve leaves the key undetermined.
  if (declarations.length === 0 || declarations.length !== ctx.adapter.declarationPaths(prop).length) return false
  return declarations.every((declaration) => {
    const name = (declaration as unknown as { readonly name?: Node }).name
    if (name === undefined || name.kind !== SyntaxKind.ComputedPropertyName) return false
    const expression = (name as unknown as { readonly expression?: Node }).expression
    if (expression === undefined) return false
    const keyType = certain(() => ctx.adapter.typeAt(expression))
    if (keyType === undefined) return false
    const facts = ctx.adapter.typeFacts(keyType)
    return facts.has("esSymbolLike") && !facts.has("esSymbol")
  })
}

/** An object member that only brands: Effect's `Brand`, or a plain object type with at least one property, every one keyed
 * by a unique symbol, and no call, construct or index signature. */
function isBrandMember(ctx: TypeMapContext, member: CheckerType): boolean {
  if (!ctx.adapter.typeFacts(member).has("object")) return false
  if (isEffectBrand(ctx, member)) return true
  if (certain(() => ctx.adapter.callSignatures(member)).length > 0) return false
  if (certain(() => ctx.adapter.constructSignatures(member)).length > 0) return false
  if (certain(() => ctx.adapter.indexInfos(member)).length > 0) return false
  const properties = certain(() => ctx.adapter.properties(member))
  return properties.length > 0 && properties.every((prop) => isUniqueSymbolKeyed(ctx, prop))
}

/** `{k:"str"}` when the intersection is exactly one primitive `string` member and one or more brand members; `undefined`
 * otherwise (the caller keeps its own refusal). A string literal, a template literal or a number member is no base here. */
export function brandedStringBase(ctx: TypeMapContext, members: readonly CheckerType[]): TsirType | undefined {
  const strings = members.filter((m) => ctx.adapter.typeFacts(m).has("string"))
  if (strings.length !== 1 || members.length < 2) return undefined
  const brands = members.filter((m) => m !== strings[0])
  return brands.every((m) => isBrandMember(ctx, m)) ? { k: "str" } : undefined
}
