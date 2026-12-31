import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { declResolver } from "@ts-lean/tsir/builtins"
import { arg, declsOf } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { raw } from "../leandoc.ts"
import { projName } from "../names.ts"
import type { DeclarationScope } from "../scope.ts"
import { taggedConstructors } from "../types.ts"
import { constantsOf, ctorName, tagFnName, tagTerm, unionOf } from "../unions.ts"
import { fieldTypeOf } from "./declared-types.ts"
import { claimedPlace, heldRecord, presentStored } from "./held.ts"
import { chainOption } from "./optional-chain.ts"
import { heldTag } from "./type-relations.ts"

/* Reads and tests of the tag of a union, or of an option of one. */

/** The read `obj.<name>` of the tag, or of another property that every variant has a constant for ({@link unionConstantFn}) (`s._tag`, or the one a test `s._tag === "A"` compares) of a value the checker narrowed from a place stored at a tagged union (a local, a
 * field, a tuple member, an array element; {@link presentStored}): the tag of the stored value itself (`Union_X.tsTag`),
 * an absent value a model failure. A user type predicate may narrow it to a variant it is not (T-P6-145), and nothing
 * in the narrowed type tells that from a checked narrowing: the claimed variant's literal would be a wrong value where
 * Node reads the real tag. `undefined` for any other read. */
export function storedUnionTag(obj: TsirExpr, name: string, ctx: DeclarationScope): Emission | undefined {
  const stored = presentStored(obj, ctx)
  const union = stored === undefined ? undefined : unionOf(stored, declsOf(ctx))
  const read = stored === undefined || union === undefined ? undefined : unionConstantFn(union, name, ctx)
  if (stored === undefined || read === undefined) return undefined
  const value = ctx.emit.expr({ ...obj, type: stored }, ctx)
  return { bindings: value.bindings, doc: raw(`(${read} ${arg(value.doc)})`) }
}

/** The Lean function from a value of `union` to its property `name`, where every variant has a constant for it (EL-COMP-018): its tag, or
 * the constant of the variant it is, all of one kind. `undefined` for any other property. */
export function unionConstantFn(union: NonNullable<ReturnType<typeof unionOf>>, name: string, ctx: DeclarationScope): string | undefined {
  if (name === union.tagField) return tagFnName(ctx.lean, union)
  const said = union.variants.flatMap((v) => constantsOf({ k: "ref", decl: v.record }, declsOf(ctx)).get(name) ?? [])
  if (said.length < union.variants.length || said.some((tag) => typeof tag !== typeof said[0])) return undefined
  return `(fun v => match v with ${union.variants.map((v, i) => `| ${ctorName(ctx.lean, union, v.tag)} _ => ${tagTerm(said[i]!)}`).join(" ")})`
}

/** The Lean function from a value of the library type `type` to its property `name`, where that is its tag ({@link taggedConstructors}, T-P6-267). */
export function libraryTagFn(type: TsirType, name: string, ctx: DeclarationScope): string | undefined {
  const present = declResolver(declsOf(ctx)).resolve(type)
  const tagged = name === "_tag" ? taggedConstructors(present) : undefined
  return tagged === undefined ? undefined : `(fun v => match v with ${tagged.map(([made, tag]) => `| ${made} => ${tagTerm(tag)}`).join(" ")})`
}

/** The read of the tag of `value`, a present value of a library type ({@link libraryTagFn}). */
export function libraryTag(value: TsirExpr, name: string, ctx: DeclarationScope): Emission | undefined {
  const read = libraryTagFn(value.type, name, ctx)
  if (read === undefined) return undefined
  const subject = ctx.emit.expr(value, ctx)
  return { bindings: subject.bindings, doc: raw(`(${read} ${arg(subject.doc)})`) }
}

/** The test `x._tag === "<wanted>"` of a value of a union, or of a variant of one, that a field other than `_tag`
 * discriminates (or of an option of either), as the comparison of the field read `x._tag` it is in the source (T-P6-158):
 * the variant record holds `_tag`, and the read of a value that may be any variant is refused. The union's `tsTag`, or
 * the variant's tag, is the discriminant and not `_tag`. `undefined` for any other value. */
export function tagFieldComparison(expr: Extract<TsirExpr, { readonly k: "typeTest" }>, wanted: string, ctx: DeclarationScope): TsirExpr | undefined {
  const decls = declsOf(ctx)
  const option = expr.arg.type.k === "option" ? expr.arg.type : undefined
  const present = option?.some ?? expr.arg.type
  const [union, constants] = [unionOf(present, decls), constantsOf(present, decls)]
  const other = union === undefined ? constants.size > 0 && !constants.has("_tag") : union.tagField !== "_tag"
  const stored = heldRecord(expr.arg, ctx) ?? claimedPlace(expr.arg, ctx)
  if (stored === undefined && !other) return undefined
  const str: TsirType = { k: "str" }
  const held = fieldTypeOf(stored ?? present, "_tag", ctx) ?? str
  // A `?.` read is absent as `undefined`; the field's own type already says so when it is optional.
  const type: TsirType = option === undefined || held.k === "option" ? held : { k: "option", some: held, none: "undef" }
  const read: TsirExpr = { k: "field", obj: expr.arg, name: "_tag", optionalChain: option !== undefined, type, span: expr.span }
  return { k: "eq", strict: true, negate: false, l: read, r: { k: "lit", value: wanted, type: str, span: expr.span }, type: expr.type, span: expr.span }
}

/** How the tag `name` of the present value of `type`, an option of a tagged union (`u?._tag`, `s?.success` on
 * `U | undefined`, T-P2-81), of an `Option` or a `Result` of `effect` (T-P6-267), or of one variant of it (T-P6-140: the constructor carries the tag, the variant's record does
 * not), is read: the Lean function from the payload. `undefined` for any other type or name. */
export function optionTagFn(type: TsirType, name: string, ctx: DeclarationScope): string | undefined {
  if (type.k !== "option") return undefined
  const union = unionOf(type.some, declsOf(ctx))
  if (union !== undefined) return unionConstantFn(union, name, ctx)
  const library = libraryTagFn(type.some, name, ctx)
  if (library !== undefined) return library
  const constant = constantsOf(type.some, declsOf(ctx)).get(name)
  return constant === undefined ? undefined : `(fun _ => ${tagTerm(constant)})`
}

/** {@link optionTagFn} of the field read `expr`; `undefined` when it reads no tag of an option. */
export function optionTagOf(expr: TsirExpr, ctx: DeclarationScope): string | undefined {
  return expr.k === "field" ? optionTagFn(expr.obj.type, expr.name, ctx) : undefined
}

/** The tag of `value`, an option read by `tagFn` ({@link optionTagFn}), as an `Option`: absent for either nil of a
 * `U | null | undefined`, whose carrier is read through {@link chainOption} (T-P6-128). */
export function emitOptionTag(tagFn: string, value: TsirExpr, ctx: DeclarationScope): Emission {
  const option = chainOption(ctx.emit.expr(value, ctx), value.type, declResolver(declsOf(ctx)))
  return { bindings: option.bindings, doc: raw(`(_root_.Option.map ${tagFn} ${arg(option.doc)})`) }
}

/** The tag of an option of a record that holds it as a field (a class of a union of Effect data classes the checker
 * narrowed to it, `respelledNarrowing`, T-P6-140): the field's projection. `undefined` for any other type. */
export function optionRecordTag(type: TsirType, ctx: DeclarationScope): string | undefined {
  return type.k === "option" && heldTag(type.some, "_tag", declsOf(ctx)) !== undefined ? `(fun o => o.${projName("_tag")})` : undefined
}
