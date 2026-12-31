import { isUnknownType, variantName } from "@ts-lean/tsir"
import type { TsirExpr, TsirTag, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { declResolver } from "@ts-lean/tsir/builtins"
import { NARROW_FAIL } from "../convert.ts"
import { arg, bindMonadic, declsOf, indentBlock, pure, recordTerm, render, tyOf } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { ident, raw } from "../leandoc.ts"
import { projName } from "../names.ts"
import { holdsFunction } from "../open-functions.ts"
import { TranslatorRefusal, refuse } from "../refusal.ts"
import { errorTypeOfDeclaration, errorTypeText } from "../scope.ts"
import type { DeclarationScope } from "../scope.ts"
import { typeofNarrowing } from "../typeof-unions.ts"
import { isNilType, isOptionType } from "../types.ts"
import { asFnName, ctorName, constantsOf, tagOfRecord, tagTerm, unionOf } from "../unions.ts"
import { matchedRead, unknownExtractor } from "../unknown-match.ts"
import { localType } from "./declared-types.ts"
import type { NilKind } from "./declared-types.ts"
import { presentStored, storedType } from "./held.ts"
import { heldTag, sameShape, sameTypeText, tagsApart } from "./type-relations.ts"

/* A read the checker narrowed: Lean's types do not follow it, so the value is taken out of the option, the union or the carrier its place holds, and a wrong narrowing is a model failure. */

/** The Lean reference to `id` where its `Option` is tested or unwrapped. A module constant whose type holds a function
 * type is emitted `def C : … JsResult ε … := …` with `ε` an auto-bound implicit, which `Option.isNone C` and
 * `C.getDM …` cannot infer on their own (`don't know how to synthesize implicit argument`): the reference carries its
 * declared type under the enclosing function's error type (T-FLOW-17), or under its own where that is fixed: a function that
 * writes its parameter back, and an Effect computation, run at another (T-P6-259). Anything else is the plain reference. */
export function optionRef(id: string, ctx: DeclarationScope, err: string = ctx.errName): string {
  const declared = id.startsWith("v:") ? ctx.program.facts.constants.get(id) : undefined
  if (declared === undefined || !holdsFunction(declared, ctx)) return ctx.lean.ref(id)
  const own = errorTypeText(errorTypeOfDeclaration(id, ctx.program), ctx.program, ctx.lean)
  return `(${ctx.lean.ref(id)} : ${tyOf(declared, { ...ctx, errName: own ?? err })})`
}

/** The constant `id` holds a function and is there by its definition: `const d: F | undefined = f` is `some f`, because the initialiser
 * has a type without `undefined` and `null`, and Lean sees that by `rfl`. (`translation.ts` refuses a definition that is recursive with a constant, so Lean can
 * unfold it.) The initialiser of another constant that reads it, `const e: F = d`, has no place for a step that can fail: `emitConstant`
 * could not compare a function with the one of the reference run. A constant of plain values keeps the step, which that run judges. */
export function presentFunction(id: string, ctx: DeclarationScope): Emission | undefined {
  const read = ctx.program.declaration(id)
  if (read?.kind !== "constant" || !holdsFunction(read.node.type, ctx)) return undefined
  const given = declResolver(declsOf(ctx)).resolve(read.node.value.type)
  const declared = declResolver(declsOf(ctx)).resolve(read.node.type)
  if (declared.k !== "option" || isOptionType(given) || isNilType(given)) return undefined
  // The place that reads it says the error type: a field of a record has another one than the constant around it.
  const option = optionRef(id, ctx, "_")
  return pure(raw(`(_root_.Option.get ${declared.none === "both" ? `(TsLean.Nilable.val? ${option})` : option} _root_.rfl)`))
}

/** Local variables narrowed from an option: `x : Option T` used at `T`. */
export function narrow(id: string, useType: TsirType, ctx: DeclarationScope): Emission | null {
  const declared = localType(id, ctx)
  const name = ctx.lean.local(id)
  // A union local read at one of its variants (`p` inside `if (p._tag ===
  // "Rules")`): the checker proved the narrowing, Lean's inductive does not
  // know it, so the variant record is extracted like a narrowed option — a
  // wrong narrowing is a model failure, never a wrong value.
  // The variant may be one of ANOTHER union's records (a member shared by declaration, T-P6-41): the value is still the
  // declared union's, narrowed through its own variant of that tag (`variantNarrowing`).
  // An `unknown` local read where the checker narrowed it (`x` inside `if (typeof x === "string")`, T-P0-45): the
  // carrier's constructor of that kind is extracted (`TsLean.Unknown.asStr` & co.), a wrong narrowing a model failure;
  // inside the arm of a match the guard was emitted as (T-P0-76), it is the arm's payload. A read at the carrier itself
  // (an object narrowing) is the carrier.
  if (declared !== undefined && isUnknownType(declared) && !isUnknownType(useType)) {
    const extractor = unknownExtractor(useType)
    if (extractor === undefined) throw new TranslatorRefusal("TSL-E500", `an \`unknown\` value read at \`${useType.k}\` has no narrowing of the carrier`)
    // Inside the arm of a match on the carrier's constructor (T-P0-76, `unknown-match.ts`): the arm's payload.
    const matched = matchedRead(id, extractor, ctx)
    if (matched !== undefined) return pure(raw(matched))
    const bound = bindMonadic(`${name}_kind`, `(${extractor} ${ctx.lean.ref(id)}).getDM (${NARROW_FAIL})`, ctx)
    return { bindings: [bound.binding], doc: ident(bound.name) }
  }
  const declaredUnion = declared === undefined ? undefined : unionOf(declared, declsOf(ctx))
  const variant = declaredUnion === undefined ? undefined : variantNarrowing(declaredUnion, useType, ctx)
  if (variant !== undefined) return narrowedVariant(name, ctx.lean.ref(id), variant, [], ctx)
  // Narrowed by a type predicate to an intersection with a record the union does not hold, read whole (T-P6-42; a field
  // read of it is `memberFieldReceiver`'s).
  const intersection = declaredUnion === undefined ? undefined : memberNarrowing(declaredUnion, useType, ctx)
  if (intersection !== undefined) refuseMemberWhole(intersection)
  // Read at the union of some of its variants (`u` after `u.k !== "b"`, T-P6-164).
  const some = declared === undefined ? undefined : someVariants(declared, useType, `${name}_some`, ctx)
  if (some !== undefined) return some(ctx.lean.ref(id))
  // A union of primitive members read at one of its kinds (`x` inside `if (typeof x === "string")`, T-P6-08): the member
  // is extracted like a variant, a wrong narrowing a model failure.
  const member = declared === undefined ? undefined : typeofNarrowing(declared, useType, declsOf(ctx), ctx.lean)
  if (member !== undefined) {
    const bound = bindMonadic(`${name}_kind`, `(${member} ${ctx.lean.ref(id)}).getDM (${NARROW_FAIL})`, ctx)
    return { bindings: [bound.binding], doc: ident(bound.name) }
  }
  if (declared === undefined || !isOptionType(declared)) return null
  // A `T | null | undefined` local (the carrier `TsLean.Nilable`, T-P6-56) read where the checker narrowed away one nil
  // (`x !== undefined`: `T | null`; `x !== null`: `T | undefined`): the option of the other nil, a narrowing failure (a
  // model failure, never a value) if the checker were wrong. Narrowed away both, the payload (`val?`) below.
  const both = declared.k === "option" && declared.none === "both"
  if (both && useType.k === "option" && useType.none !== "both") {
    const narrowing = useType.none === "null" ? "notUndef?" : "notNull?"
    const bound = bindMonadic(`${name}_some`, `(TsLean.Nilable.${narrowing} ${optionRef(id, ctx)}).getDM (${NARROW_FAIL})`, ctx)
    return { bindings: [bound.binding], doc: ident(bound.name) }
  }
  if (isOptionType(useType) || isNilType(useType)) return null
  // The payload of the local's option: `Option U` itself, a `TsLean.Nilable U` through `val?` (either nil is none).
  const someOf = both ? `(TsLean.Nilable.val? ${optionRef(id, ctx)})` : optionRef(id, ctx)
  // `Option U` read at a kind of the union of primitive members `U`: unwrapped, then narrowed to the member.
  const optionMember = declared.k === "option" ? typeofNarrowing(declared.some, useType, declsOf(ctx), ctx.lean) : undefined
  if (optionMember !== undefined) {
    const unwrapped = bindMonadic(`${name}_some`, `${someOf}.getDM (${NARROW_FAIL})`, ctx)
    const bound = bindMonadic(`${name}_kind`, `(${optionMember} ${unwrapped.name}).getDM (${NARROW_FAIL})`, ctx)
    return { bindings: [unwrapped.binding, bound.binding], doc: ident(bound.name) }
  }
  // `Option U` read at a variant of `U` (`const s: Shape | undefined = c; … s.kind === "c" ? s.r`): the option is
  // unwrapped, then the union narrowed to the variant, both failing as model failures if the checker's narrowing
  // were wrong. The local holds the union (its `let` was converted to the declared type, T-FLOW-05).
  const optionUnion = declared.k === "option" ? unionOf(declared.some, declsOf(ctx)) : undefined
  const optionVariant = optionUnion === undefined ? undefined : variantNarrowing(optionUnion, useType, ctx)
  if (optionVariant !== undefined) {
    const unwrapped = bindMonadic(`${name}_some`, `${someOf}.getDM (${NARROW_FAIL})`, ctx)
    return narrowedVariant(name, unwrapped.name, optionVariant, [unwrapped.binding], ctx)
  }
  // `Option U` narrowed by a type predicate to an intersection with a record `U` does not hold (T-P6-42): refused.
  const optionIntersection = optionUnion === undefined ? undefined : memberNarrowing(optionUnion, useType, ctx)
  if (optionIntersection !== undefined) refuseMemberWhole(optionIntersection)
  const present = presentFunction(id, ctx)
  if (present !== undefined) return present
  const bound = bindMonadic(`${name}_some`, `${someOf}.getDM (${NARROW_FAIL})`, ctx)
  // `Option U` read at the union of some variants of `U` (T-P6-164): unwrapped, then narrowed to them.
  const optionSome = declared.k === "option" ? someVariants(declared.some, useType, `${name}_some`, ctx)?.(bound.name) : undefined
  return { bindings: [bound.binding, ...(optionSome?.bindings ?? [])], doc: optionSome?.doc ?? ident(bound.name) }
}

type UnionDecl = Extract<TsirTypeDecl, { readonly k: "union" }>

/** The variant of the union `declared` that a value of it narrowed to `useType` (the variant record the checker narrowed
 * it to) is, with the union's `tsAs_<tag>`; `undefined` when `useType` is no variant record of a tag `declared` has.
 *
 * `useType` may be another record than the variant's (T-P6-41): a member type literal shared by two unions of the module is mapped to
 * the variant record of the first, so a value declared at `N` and narrowed to the shared `M` arrives typed at the record of `S`. The
 * value is still an `N`, and is narrowed through `N`'s own variant of the tag that `useType` says. Where that variant's record is no
 * same Lean type, it is rebuilt as `useType` ({@link respelledNarrowing}). */
export function variantNarrowing(declared: UnionDecl, useType: TsirType, ctx: DeclarationScope): VariantNarrowing | undefined {
  const decls = declsOf(ctx)
  const tag = constantsOf(useType, decls).get(declared.tagField) ?? heldTag(useType, declared.tagField, decls)
  const variant = declared.variants.find((v) => v.tag === tag)
  if (variant === undefined || useType.k !== "ref") return undefined
  if (variant.record !== useType.decl && !sameShape(variant.record, useType.decl, ctx)) return respelledNarrowing(declared, variant, useType, ctx)
  return { tag: variant.tag, asFn: asFnName(ctx.lean, declared, variant.tag) }
}

/** How a union value narrowed to one variant is read: through the union's `tsAs_<tag>`, then, when the checker typed the
 * narrowed value at a record that is not the variant record (`asRecord`, `respelledNarrowing`), rebuilt as that record. */
interface VariantNarrowing {
  readonly tag: TsirTag
  readonly asFn: string
  readonly asRecord?: { readonly decl: Extract<TsirTypeDecl, { readonly k: "record" }>; readonly constants: ReadonlyMap<string, TsirTag> }
}

/** T-P2-54: a union of Effect data classes (`type Booms = Plain | Other`, `Plain extends Data.TaggedError("Boom")<{ n }>`)
 * narrowed by its tag (`switch (e._tag) { case "Boom": … }`, `e._tag === "Boom" ? … : …`) is typed by the checker at the
 * CLASS record (`Plain`: the tag field `_tag: "Boom"` and the data fields), not at the union's variant record
 * (`BoomsBoom`: the data fields; the constructor carries the tag). The value is still the union's: it is narrowed through
 * the variant of the tag the record holds, and rebuilt as the record the checker typed it at, so a field read, the tag
 * read, a call that takes the class and a conversion back to the union all see the record they expect (a projection on
 * the union, `e.n` on `Union_Booms`, did not elaborate). So is the member of another union that has no canonical shape (it holds
 * its union), where two records of the same fields are two Lean types (T-P6-398).
 *
 * Only a record that says no more than the variant is rebuilt: no other constant, and otherwise exactly the variant's fields (names,
 * optionality and Lean types); a field it has for a constant of the variant is given it. It is the same value; anything else is no
 * narrowing of `declared` (`undefined`). */
function respelledNarrowing(declared: UnionDecl, variant: UnionDecl["variants"][number], useType: TsirType, ctx: DeclarationScope): VariantNarrowing | undefined {
  const decls = declsOf(ctx)
  const record = useType.k === "ref" ? decls.get(useType.decl) : undefined
  const variantRecord = decls.get(variant.record)
  if (record?.k !== "record" || variantRecord?.k !== "record") return undefined
  const constants = constantsOf({ k: "ref", decl: variant.record }, decls)
  if (![...constantsOf(useType, decls)].every(([name, tag]) => constants.get(name) === tag)) return undefined
  const data = record.fields.filter((f) => !constants.has(f.name))
  const same = (a: (typeof data)[number], b: (typeof data)[number]): boolean => a.optional === b.optional && sameTypeText(a.type, b.type, ctx)
  if (data.length !== variantRecord.fields.length) return undefined
  if (!data.every((f) => variantRecord.fields.some((g) => g.name === f.name && same(f, g)))) return undefined
  return { tag: variant.tag, asFn: asFnName(ctx.lean, declared, variant.tag), asRecord: { decl: record, constants } }
}

/** T-P6-42: a value of the union `declared` narrowed by a user type predicate to an intersection of one of its members
 * with a record the union does not hold (`u is Extract<U, { _tag: "Ok" }> & Extra`). The checker types it at a merged
 * record (front `Merged_*`: the member's fields and the extra ones) that holds one of `declared`'s tags in its tag field
 * and is no variant record and no class narrowing (`variantNarrowing` is `undefined`). The Lean value is still the
 * union's, which holds only that member's fields: the predicate is a claim the checker trusts, so at run time the value
 * may lack every extra field, and the Lean union value has none of them. A read of a field of the member itself is the
 * read on the union's own variant (`tsAs_<tag>`, a wrong predicate a model failure, as for every narrowing; a narrowing
 * converts nothing, D-02); a read of any other field, or of the value whole (the merged record has no Lean value to
 * build), is refused. `undefined` when `useType` is no such record. */
interface MemberNarrowing {
  readonly union: UnionDecl
  readonly narrowing: VariantNarrowing
  readonly record: Extract<TsirTypeDecl, { readonly k: "record" }>
  readonly variantRecord: Extract<TsirTypeDecl, { readonly k: "record" }>
}

export function memberNarrowing(declared: UnionDecl, useType: TsirType, ctx: DeclarationScope): MemberNarrowing | undefined {
  const decls = declsOf(ctx)
  // A variant record (of `declared` or of another union) is `variantNarrowing`'s: defined, refused, or no tag of `declared`.
  if (variantNarrowing(declared, useType, ctx) !== undefined) return undefined
  const record = useType.k === "ref" ? decls.get(useType.decl) : undefined
  const tag = record?.k === "record" ? tagOfRecord(record, declared.tagField, decls) : undefined
  const variant = declared.variants.find((v) => v.tag === tag)
  if (variant === undefined) return undefined
  const variantRecord = decls.get(variant.record)
  if (record?.k !== "record" || variantRecord?.k !== "record") return undefined
  return { union: declared, narrowing: { tag: variant.tag, asFn: asFnName(ctx.lean, declared, variant.tag) }, record, variantRecord }
}

/** What the refusals of a {@link MemberNarrowing} say the narrowed value is (after "a value of" / "of a value of"). */
export function memberNarrowed(m: MemberNarrowing): string {
  const tag = String(m.narrowing.tag)
  return `the union \`${m.union.name}\` narrowed to \`${m.record.name}\` (an intersection of its \`${tag}\` member with a record the union does not hold, as a type predicate narrows it)`
}

/** The read of the narrowed value whole: refused (the merged record has no Lean value to build from the union's). */
export function refuseMemberWhole(m: MemberNarrowing): never {
  return refuse("TSL-E500", `a value of ${memberNarrowed(m)} has no emission as a value: only the \`${String(m.narrowing.tag)}\` member's own fields are read from it`)
}

/** `read` (a value of a union) narrowed to the variant `narrowing` names, after `before`: bound through the union's
 * `tsAs_<tag>`, a wrong narrowing a model failure, never a wrong value. */
export function narrowedVariant(name: string, read: string, narrowing: VariantNarrowing, before: readonly string[], ctx: DeclarationScope): Emission {
  const bound = bindMonadic(`${name}_${variantName(narrowing.tag)}`, `(${narrowing.asFn} ${read}).getDM (${NARROW_FAIL})`, ctx)
  return { bindings: [...before, bound.binding], doc: narrowing.asRecord === undefined ? ident(bound.name) : raw(narrowedRecord(narrowing, bound.name, ctx)) }
}

/** The record the checker typed the narrowed value at ({@link respelledNarrowing}), of the variant's record `value`: its fields, and the
 * constants it holds. */
function narrowedRecord({ asRecord: as }: VariantNarrowing, value: string, ctx: DeclarationScope): string {
  if (as === undefined) return value
  const fields = as.decl.fields.map((f) => ({ name: projName(f.name), value: as.constants.has(f.name) ? tagTerm(as.constants.get(f.name)!) : `${value}.${projName(f.name)}` }))
  return recordTerm(fields, tyOf({ k: "ref", decl: as.decl.id }, ctx))
}

/** The function from a value of the tagged union `declared` to the option of the union `to` of some of its variants
 * (`u.k !== "b"`): each kept variant rebuilt with `to`'s constructor, `none` for the others. `undefined` when `to` is no
 * tagged union whose variants are all `declared`'s, each saying the same in both ({@link variantNarrowing}). */
export function variantsNarrowing(declared: UnionDecl, to: TsirType, ctx: DeclarationScope): string | undefined {
  const target = unionOf(to, declsOf(ctx))
  if (target === undefined) return undefined
  const arms: string[] = []
  for (const { tag, record } of target.variants) {
    // No value of `declared` is one that every variant of it contradicts.
    if (declared.variants.every((v) => tagsApart({ k: "ref", decl: v.record }, { k: "ref", decl: record }, ctx))) continue
    const own = variantNarrowing(declared, { k: "ref", decl: record }, ctx)
    if (own === undefined) return undefined
    arms.push(`| ${ctorName(ctx.lean, declared, own.tag)} v => some (${ctorName(ctx.lean, target, tag)} ${narrowedRecord(own, "v", ctx)})`)
  }
  // A wildcard arm only for the variants the target lacks: Lean rejects a redundant alternative.
  const rest = arms.length < declared.variants.length ? " | _ => none" : ""
  return `(fun (o : ${tyOf({ k: "ref", decl: declared.id }, ctx)}) => match o with ${arms.join(" ")}${rest})`
}

/** How a value stored at `stored`, a tagged union, is taken to the union `to` of some of its variants the checker narrowed
 * the read to (`u` after `u.k !== "b"`, T-P6-164): through {@link variantsNarrowing}, a wrong narrowing a model failure.
 * `undefined` when the read is not narrowed to another tagged union; a narrowing the model does not have is refused, since
 * the value is a Lean value of `stored` and of no other type. `base` names the binding. */
export function someVariants(stored: TsirType, to: TsirType, base: string, ctx: DeclarationScope): ((present: string) => Emission) | undefined {
  const declared = unionOf(stored, declsOf(ctx))
  const target = unionOf(to, declsOf(ctx))
  if (declared === undefined || target === undefined || target.id === declared.id) return undefined
  const variants = variantsNarrowing(declared, to, ctx)
  if (variants === undefined) {
    return refuse("TSL-E500", `a value of the union \`${declared.name}\` narrowed to the union \`${target.name}\` has no emission: a variant of \`${target.name}\` is not one of \`${declared.name}\`'s with the same Lean record`)
  }
  return (present) => narrowedKind(variants, present, base, ctx)
}

/** `read` (a value of a union of primitive members) taken through `member`, its function to the kinds the checker narrowed
 * it to (`typeofNarrowing`): a wrong narrowing is a model failure. */
function narrowedKind(member: string, read: string, base: string, ctx: DeclarationScope): Emission {
  const bound = bindMonadic(base, `(${member} ${read}).getDM (${NARROW_FAIL})`, ctx)
  return { bindings: [bound.binding], doc: ident(bound.name) }
}

/** An option of a union (a `TsLean.Nilable` of one when `both`) with its payload taken through `narrow`: an absent value
 * stays absent, each nil its own, and a present one the narrowing does not hold is a model failure. */
export function optionOfNarrowed(read: Emission, narrow: (present: string) => Emission, both: boolean, base: string, ctx: DeclarationScope): Emission {
  const bound = bindMonadic(`${base}_kind`, "", ctx)
  const present = ctx.names.fresh("present")
  const narrowed = narrow(present)
  const [some, nils] = both ? ["TsLean.Nilable.val", ["TsLean.Nilable.undef", "TsLean.Nilable.null"]] : ["some", ["none"]]
  return {
    bindings: [
      ...read.bindings,
      `${bound.binding}match ${render(read.doc)} with`,
      `  | ${some} ${present} => do`,
      ...indentBlock([...narrowed.bindings, `pure (${some} ${arg(narrowed.doc)})`], 4),
      ...nils.map((nil) => `  | ${nil} => pure ${nil}`),
    ],
    doc: ident(bound.name),
  }
}

/** How the present value of the read `expr` (an index, or any place that may still be absent, {@link narrowedPayload}) is
 * taken from the union its place is declared at to what the checker narrowed the read to: the kinds of a union of
 * primitive members (`typeofNarrowing`, T-P6-104), or the variant of a tagged union (`variantNarrowing`, T-P6-113), or
 * some of its variants ({@link someVariants}, T-P6-164).
 * As for a local (`narrow`) or a field, a wrong narrowing is a
 * model failure, never a wrong value, and a value narrowed by a type predicate to an intersection is refused whole
 * (T-P6-42; a field read of it is {@link memberFieldReceiver}'s). `undefined` when the read is not narrowed.
 * `base` names the binding of a kind. */
export function presentNarrowing(expr: TsirExpr, base: string, ctx: DeclarationScope): ((present: string) => Emission) | undefined {
  const stored = presentStored(expr, ctx)
  if (stored === undefined) return undefined
  const member = typeofNarrowing(stored, expr.type, declsOf(ctx), ctx.lean)
  if (member !== undefined) return (present) => narrowedKind(member, present, base, ctx)
  const union = unionOf(stored, declsOf(ctx))
  if (union === undefined) return undefined
  const variant = variantNarrowing(union, expr.type, ctx)
  if (variant !== undefined) return (present) => narrowedVariant("elem", present, variant, [], ctx)
  const intersection = memberNarrowing(union, expr.type, ctx)
  if (intersection !== undefined) refuseMemberWhole(intersection)
  return someVariants(stored, expr.type, base, ctx)
}

/** The present value `read` of the index read `expr`, as the checker narrowed it ({@link presentNarrowing}). */
export function presentNarrowed(expr: TsirExpr, read: Emission, ctx: DeclarationScope): Emission {
  const narrowed = presentNarrowing(expr, "elem_kind", ctx)?.(arg(read.doc))
  return narrowed === undefined ? read : { bindings: [...read.bindings, ...narrowed.bindings], doc: narrowed.doc }
}

/** The VALUE of a read at a nil type (`if (y !== null) …; return y`, T-P6-133), `stored` the declared type of its place: the
 * nil's own `()`. The place still holds the option it is declared at, or the read makes one (an array element, a field
 * behind `?.`: absent is `undefined`), so a present value, or the other nil of a `T | null | undefined`, is a model
 * failure, never a wrong value. A local or a constant is matched at its declared type: one only ever given a nil
 * (`let y: number | null = null`) has no other text that names its payload. */
function narrowedNil(expr: TsirExpr, stored: TsirType, read: Emission, nil: NilKind, base: string, ctx: DeclarationScope): Emission {
  const at = declResolver(declsOf(ctx)).resolve(stored)
  // The carrier's own nil is already extracted (`narrow`, `carrierAt`).
  if (isUnknownType(at)) return read
  // A place declared at the nil: also an element of an `undefined[]`, there or not.
  if (isNilType(at)) return { bindings: read.bindings, doc: raw("()") }
  const bound = bindMonadic(`${base}_nil`, "", ctx)
  const subject = expr.k === "var" ? `(${render(read.doc)} : ${tyOf(at, ctx)})` : render(read.doc)
  const pattern = at.k === "option" && at.none === "both" ? `TsLean.Nilable.${nil}` : "none"
  return {
    bindings: [...read.bindings, `${bound.binding}match ${subject} with`, `  | ${pattern} => pure ()`, `  | _ => ${NARROW_FAIL}`],
    doc: ident(bound.name),
  }
}

/** The VALUE of a read held at a wider option than its type (T-P6-97, T-P6-140): `return x` of an
 * `x: string | Date | null` after `if (x instanceof Date) return`, or of a `u: U | undefined` of a tagged union after
 * `if (u?._tag === "B") return`. An absent value stays absent, each nil its own, and a present one is narrowed as a present
 * read is ({@link presentNarrowing}: the kinds, or the variant through the declared union's `tsAs_<tag>`), a wrong
 * narrowing a model failure, never a wrong value. Any other read is as emitted.
 *
 * `held`: the consumer tests the option where it is ({@link ConversionOverride.held}), so its payload is not narrowed. A read
 * narrowed to a nil is checked whatever reads it (T-P6-191): a test of it (`x ? …`, `x === null`, `typeof x`) is decided by
 * the nil's type, and a present value that a written type predicate claims is the nil would get the nil's answer. */
export function narrowedPayload(expr: TsirExpr, read: Emission, held: boolean, ctx: DeclarationScope): Emission {
  // No place is read: a node the translator synthesises, which carries no recorded type, included.
  const stored = storedType(expr, ctx)
  if (stored === undefined) return read
  const to = declResolver(declsOf(ctx)).resolve(expr.type)
  const base = expr.k === "var" ? ctx.lean.local(String(expr.ref)) : expr.k === "field" ? expr.name : "elem"
  // A `void`, there or not, says nothing of the value (`void-values.ts`).
  if (to.k === "void") return { bindings: read.bindings, doc: raw(`(TsLean.JsVoid.of ${arg(read.doc)})`) }
  if (to.k === "null" || to.k === "undef") return narrowedNil(expr, stored, read, to.k, base, ctx)
  if (held || to.k !== "option") return read
  const narrow = presentNarrowing({ ...expr, type: to.some }, "kind", ctx)
  return narrow === undefined ? read : optionOfNarrowed(read, narrow, to.none === "both", base, ctx)
}

/** The read `expr` in code that never runs (`claims.ts#standing`, T-P6-767): it fails the model, so it gives no value there. */
export function neverRead(expr: TsirExpr, value: Emission, ctx: DeclarationScope): Emission {
  const name = ctx.names.fresh(`${expr.k === "var" ? ctx.lean.local(String(expr.ref)) : expr.k === "field" ? expr.name : "elem"}_never`)
  return { bindings: [...value.bindings, `let ${name} : ${tyOf(expr.type, ctx)} ← ${NARROW_FAIL}`], doc: ident(name) }
}
