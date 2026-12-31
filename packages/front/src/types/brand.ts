// A nominal brand on a string (T-P6-71): `string & Brand.Brand<"Tag">`, the type `Schema.brand` gives, and the plain
// TypeScript idiom `string & { readonly [brand]: "Tag" }` keyed by a `unique symbol`. A brand is TypeScript-only nominal
// typing: Effect's `Brand.nominal` does no runtime check, and no object member of such an intersection exists at run time
// (a string primitive carries no own property), so every value the program can hold is the string itself. The
// intersection maps to its base `str`: equality and every string operation stay those of `JsString`, and no distinct Lean
// type is made. A refinement's runtime check (`Schema.isPattern`) is a decode-boundary constraint, never a fact about the
// value (T-P5-07 owns schema domains). `string & {}` (T-P6-109), the idiom that keeps the literals of `"a" | (string & {})`
// apart from `string`, constrains nothing: it is `str` too. Any other intersection with a non-object member keeps TSL-E108.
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

/** The properties of a plain object type, one with no call, construct or index signature; `undefined` of any other type. */
function plainProperties(ctx: TypeMapContext, member: CheckerType): readonly SymbolRef[] | undefined {
  if (!ctx.adapter.typeFacts(member).has("object")) return undefined
  if (certain(() => ctx.adapter.callSignatures(member)).length > 0) return undefined
  if (certain(() => ctx.adapter.constructSignatures(member)).length > 0) return undefined
  if (certain(() => ctx.adapter.indexInfos(member)).length > 0) return undefined
  return certain(() => ctx.adapter.properties(member))
}

/** `{}`: every value but `null` and `undefined` is one. A mapped type over a type parameter (`Partial<V>`) lists no properties either, and has those
 * of its argument. */
export const isEmptyObject = (ctx: TypeMapContext, type: CheckerType): boolean => !ctx.adapter.typeFacts(type).has("mapped") && plainProperties(ctx, type)?.length === 0

/** An object member that says nothing of a string's value: Effect's `Brand`, or a plain object type whose every property is
 * keyed by a unique symbol (a brand), or that has none (`{}`). */
function isBrandMember(ctx: TypeMapContext, member: CheckerType): boolean {
  if (isEffectBrand(ctx, member)) return true
  return plainProperties(ctx, member)?.every((prop) => isUniqueSymbolKeyed(ctx, prop)) ?? false
}

/** `string & {}`: any string, spelled so that the checker keeps the literals beside it in a union (T-P6-109). */
export function isOpenString(ctx: TypeMapContext, type: CheckerType): boolean {
  if (!ctx.adapter.typeFacts(type).has("intersection")) return false
  const members = certain(() => ctx.adapter.intersectionParts(type))
  return brandedStringBase(ctx, members) !== undefined && members.every((m) => ctx.adapter.typeFacts(m).has("string") || isEmptyObject(ctx, m))
}

/** `{k:"str"}` when the intersection is exactly one primitive `string` member and one or more brand (or `{}`) members; `undefined`
 * otherwise (the caller keeps its own refusal). A string literal, a template literal or a number member is no base here. */
export function brandedStringBase(ctx: TypeMapContext, members: readonly CheckerType[]): TsirType | undefined {
  const strings = members.filter((m) => ctx.adapter.typeFacts(m).has("string"))
  if (strings.length !== 1 || members.length < 2) return undefined
  const brands = members.filter((m) => m !== strings[0])
  return brands.every((m) => isBrandMember(ctx, m)) ? { k: "str" } : undefined
}
