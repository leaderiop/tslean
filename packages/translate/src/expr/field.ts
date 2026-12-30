import { isUnknownType } from "@ts-lean/tsir"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { declResolver } from "@ts-lean/tsir/builtins"
import { NARROW_FAIL } from "../convert.ts"
import { arg, bindMonadic, declsOf, numLit, render } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { ident, proj, raw } from "../leandoc.ts"
import { projName } from "../names.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { typeofNarrowing } from "../typeof-unions.ts"
import { isOptionType, isUnitType } from "../types.ts"
import { constantsOf, tagTerm, unionOf } from "../unions.ts"
import { unknownExtractor } from "../unknown-match.ts"
import { carrierAt } from "./absentable.ts"
import { bothOption, fieldTypeOf, isOptionFieldOf, lengthRowOf, localType, mapReceiver, plainObjectOf, presentType, tupleOf } from "./declared-types.ts"
import { presentStored, requireProperty, storedReceiver } from "./held.ts"
import { emitIndex } from "./index-read.ts"
import { memberNarrowed, memberNarrowing, narrowedVariant, refuseMemberWhole, someVariants, variantNarrowing } from "./narrowing.ts"
import { emitOperand } from "./operand.ts"
import { chainOption } from "./optional-chain.ts"
import { emitPlainObjectRead } from "./plain-object.ts"
import { emitOptionTag, libraryTag, optionTagOf, storedUnionTag, unionConstantFn } from "./tag-reads.ts"
import { sameTypeText } from "./type-relations.ts"

/** The read `o.f` or `o?.f`. */
export function emitField(expr: Extract<TsirExpr, { readonly k: "field" }>, ctx: DeclarationScope): Emission {
  const receiver = storedReceiver(expr, ctx)
  if (receiver !== expr) return emitField(receiver, ctx)
  // The tag of a union-typed value is its constructor (`Union_X.tsTag`), and so is another constant that each variant has (EL-COMP-018);
  // on a value of a record that leaves the field out it is the constant the type says. A `?.` on
  // either changes nothing: the receiver is present.
  // Narrowed from a place stored at the union, to one variant or to some (T-P6-164): the tag of the value stored
  // there (T-P6-145), through a `?.` too when the checker narrowed the nils away.
  const storedTag = expr.obj.type.k === "option" ? undefined : storedUnionTag(expr.obj, expr.name, ctx)
  if (storedTag !== undefined) return storedTag
  const tagged = unionOf(expr.obj.type, declsOf(ctx))
  const read = tagged === undefined ? undefined : unionConstantFn(tagged, expr.name, ctx)
  if (read !== undefined) {
    const objTag = ctx.emit.expr(expr.obj, ctx)
    return { bindings: objTag.bindings, doc: raw(`(${read} ${arg(objTag.doc)})`) }
  }
  // A union value narrowed by a type predicate to an intersection with a record the union does not hold (T-P6-42):
  // a field of the member is read on the union's own variant, any other is refused (its tag is `storedUnionTag`'s).
  const member = memberFieldReceiver(expr, ctx)
  const constant = constantsOf(expr.obj.type, declsOf(ctx)).get(expr.name)
  if (constant !== undefined) {
    // The receiver is still evaluated: a call may throw, and a cast to the variant may fail.
    return { bindings: (member ?? ctx.emit.expr(expr.obj, ctx)).bindings, doc: raw(tagTerm(constant)) }
  }
  const library = libraryTag(expr.obj, expr.name, ctx)
  if (library !== undefined) return library
  // The tag of an option of a union read through `?.` (`u?._tag`, `s?.success` on `U | undefined`) is the option of
  // the union's tag: absent when `u` is (T-P2-81). A projection on the `Option` itself does not elaborate.
  const optionTagged = optionTagOf(expr, ctx)
  if (optionTagged !== undefined) return emitOptionTag(optionTagged, expr.obj, ctx)
  // Any other property of a union value (or of an option of one) is a variant's, read only once the value is narrowed
  // to that variant.
  const receiverUnion = unionOf(expr.obj.type.k === "option" ? expr.obj.type.some : expr.obj.type, declsOf(ctx))
  if (receiverUnion !== undefined) {
    return refuse("TSL-E500", `\`.${expr.name}\` of a value of the union \`${receiverUnion.name}\` has no emission: the union is discriminated by \`${receiverUnion.tagField}\`, and \`${expr.name}\` is read only on a value narrowed to one variant (test \`${receiverUnion.tagField}\` first)`)
  }
  // A property of a string-keyed plain object (`Record<string, V>`, the `map` marked `plain`) is its own-property read
  // (T-P2-158). An ES `Map` (`TsLean.JsMap`, no marker) has one property read, `size` (T-P2-143); any other is refused.
  const plainObject = plainObjectOf(expr.obj.type, ctx)
  if (plainObject !== undefined) return emitPlainObjectRead(expr.obj, plainObject, { name: expr.name }, expr.type, ctx, true)
  if (mapReceiver(expr.obj.type, ctx) && expr.name !== "size") {
    return refuse("TSL-E500", `\`.${expr.name}\` of an ES \`Map\` value has no emission: a \`Map\` holds its entries apart from its properties, and its only property read is \`size\``)
  }
  const obj = member ?? emitOperand(expr.obj, ctx, { lands: false })
  // A receiver that may be absent. The receiver's type decides, not the spelling: a `?.` on a receiver the checker
  // narrowed to present reads a Lean value that is no `Option`, so it is the plain read (T-P6-145).
  const receiverType = declResolver(declsOf(ctx)).resolve(expr.obj.type)
  const chained = receiverType.k === "option" ? receiverType : undefined
  // A tuple is a Lean product, not a list or a record: its `length` is the constant arity (a built-in member row,
  // D-03), and it has no other member the model reads (T-CHK-06 audit rows 3, 7).
  const tupleReceiver = tupleOf(chained?.some ?? expr.obj.type, ctx)
  if (tupleReceiver !== undefined) {
    if (expr.name !== "length") return refuse("TSL-E500", `the member \`.${expr.name}\` of a tuple has no emission (a tuple is a product; only \`length\` and literal-index reads are modelled)`)
    const arity = numLit(tupleReceiver.elems.length)
    if (chained === undefined) return { bindings: obj.bindings, doc: arity }
    // `t?.length`: the arity of a tuple that is there, `undefined` at either nil (T-P6-216).
    const present = chainOption(obj, expr.obj.type, declResolver(declsOf(ctx)))
    return { bindings: present.bindings, doc: raw(`(_root_.Option.map (fun _ => ${render(arity)}) ${arg(present.doc)})`) }
  }
  const held = presentType(expr.obj.type, ctx)
  requireProperty(held, expr.name, ctx)
  // `o?.f` maps the projection over the option. A link after the `?.` one
  // (`o?.a.f`) is the same walk: the checker accepts a plain `.f` on the
  // chain's `T | undefined` only because the chain short-circuits, and the
  // value it reads from is still the Lean `Option` (T-BLT-10).
  if (chained !== undefined) return emitChainedField(expr, obj, chained, held, ctx)
  return emitPresentField(expr, obj, held, ctx)
}

/** The read of a field through a receiver that may be absent: an `Option`, whose payload is of type `held`. */
function emitChainedField(expr: Extract<TsirExpr, { readonly k: "field" }>, obj: Emission, chained: Extract<TsirType, { readonly k: "option" }>, held: TsirType, ctx: DeclarationScope): Emission {
  const inner = chained.some
  // `o?.f` over a `T | null | undefined` (`TsLean.Nilable`, T-P6-56): either nil short-circuits to `undefined`, so
  // the walk is over its payload as an `Option` (`val?`). A read whose own value would keep the two nils apart
  // (a field of `T | null` read through the chain: `T | null | undefined`) has no such walk: refused.
  if (expr.type.k === "option" && expr.type.none === "both") {
    return refuse("TSL-E500", `\`?.${expr.name}\` whose value is \`T | null | undefined\` (a \`null\` field read through an optional chain) has no emission`)
  }
  // `xs.length` of an `xs` that may be absent, without `?.`: a comment silences the error of TypeScript, and JavaScript throws there.
  const value = declResolver(declsOf(ctx)).resolve(expr.type)
  if (value.k !== "option" && !isUnknownType(value)) return refuse("TSL-E500", `\`.${expr.name}\` of a value that may be \`null\` or \`undefined\` has no emission (JavaScript throws there)`)
  const objDoc = chainOption(obj, expr.obj.type, declResolver(declsOf(ctx))).doc
  // `length` is a built-in member row (D-03), not a record projection:
  // `List.length` is a `Nat`, the row is the `JsNum` (`Array.length`).
  const lengthRow = expr.name === "length" ? lengthRowOf(held, ctx) : undefined
  if (lengthRow !== undefined) {
    return { bindings: obj.bindings, doc: raw(`(_root_.Option.map ${lengthRow} ${arg(objDoc)})`) }
  }
  const projection = `(fun o => o.${projName(expr.name)})`
  // A field that is the `unknown` carrier: `undefined` is one of its values, so an absent receiver reads as that value,
  // never as an option, as an absent element does (`emitIndex`, T-P6-210).
  const field = fieldTypeOf(inner, expr.name, ctx)
  if (field !== undefined && isUnknownType(field)) {
    return carrierAt({ bindings: obj.bindings, doc: raw(`((_root_.Option.map ${projection} ${arg(objDoc)}).getD TsLean.Unknown.undef)`) }, expr.type, ctx)
  }
  // bind when `f` is itself optional.
  const combinator = isOptionFieldOf(inner, expr.name, ctx) ? "bind" : "map"
  // Lean core: `Option.map f o` but `Option.bind o f` (option first).
  // Every Lean core name written with its namespace (`Option.map`,
  // `List.map`, `List.filterMap`, `Int.repr`) is `_root_`-qualified:
  // Lean resolves `Option.map` inside the enclosing namespaces first,
  // so a module `option.ts` (`<Parent>.Option`) declaring `map` would
  // capture it in every sibling module that imports it (T-P2-55 review).
  const call = combinator === "bind" ? `${arg(objDoc)} ${projection}` : `${projection} ${arg(objDoc)}`
  return { bindings: obj.bindings, doc: raw(`(_root_.Option.${combinator} ${call})`) }
}

/** The read of a field of a receiver that is there, of type `held`: at the type the field is stored at, or narrowed to the type the checker gives the read. */
function emitPresentField(expr: Extract<TsirExpr, { readonly k: "field" }>, obj: Emission, held: TsirType, ctx: DeclarationScope): Emission {
  const plainLength = expr.name === "length" ? lengthRowOf(held, ctx) : undefined
  if (plainLength !== undefined) return { bindings: obj.bindings, doc: raw(`(${plainLength} ${arg(obj.doc)})`) }
  const stored = fieldTypeOf(expr.obj.type, expr.name, ctx)
  // A field declared `T | null | undefined` (the carrier `TsLean.Nilable`, T-P6-56, review F1) read where the checker
  // narrowed it, as a local declared both (`narrow`): narrowed away one nil (`T | null`, `T | undefined`), the option
  // of the other; narrowed away both, its payload is read through `val?` below. A wrong narrowing is a model failure.
  const storedBoth = stored !== undefined && bothOption(stored, ctx) !== undefined
  const narrowedTo = declResolver(declsOf(ctx)).resolve(expr.type)
  if (storedBoth && narrowedTo.k === "option" && narrowedTo.none !== "both") {
    const narrowing = narrowedTo.none === "null" ? "notUndef?" : "notNull?"
    const bound = bindMonadic(`${expr.name}_some`, `(TsLean.Nilable.${narrowing} ${arg(proj(obj.doc, expr.name))}).getDM (${NARROW_FAIL})`, ctx)
    return { bindings: [...obj.bindings, bound.binding], doc: ident(bound.name) }
  }
  // The field's option payload, unwrapped below where the checker narrowed the read to it.
  const fieldSome = storedBoth ? `(TsLean.Nilable.val? ${arg(proj(obj.doc, expr.name))})` : arg(proj(obj.doc, expr.name))
  // A union field read at one of its variants (`o.inner._tag === "Ok" ? o.inner.data : …`, T-P2-80): the checker
  // narrowed the path, as it narrows a union local (`narrow`), and Lean's inductive does not follow it: the variant
  // record is extracted through the union's `tsAs_<tag>` (through the field's option first when it is optional),
  // a wrong narrowing a model failure, never a wrong value.
  // The variant may be one of another union's records (a member shared by declaration, T-P6-41), as for a local.
  if (stored !== undefined) {
    const optional = stored.k === "option"
    const storedUnion = unionOf(optional ? stored.some : stored, declsOf(ctx))
    const pathVariant = storedUnion === undefined ? undefined : variantNarrowing(storedUnion, expr.type, ctx)
    if (pathVariant !== undefined) {
      const some = optional ? bindMonadic(`${expr.name}_some`, `${fieldSome}.getDM (${NARROW_FAIL})`, ctx) : undefined
      const read = some === undefined ? arg(proj(obj.doc, expr.name)) : some.name
      return narrowedVariant(expr.name, read, pathVariant, [...obj.bindings, ...(some === undefined ? [] : [some.binding])], ctx)
    }
    // A path narrowed by a type predicate to an intersection, read whole (T-P6-42), as for a local (`narrow`).
    const pathMember = storedUnion === undefined ? undefined : memberNarrowing(storedUnion, expr.type, ctx)
    if (pathMember !== undefined) refuseMemberWhole(pathMember)
    // A path narrowed to the union of some variants (T-P6-164), as for a local.
    const pathSome = someVariants(optional ? stored.some : stored, expr.type, `${expr.name}_some`, ctx)
    if (pathSome !== undefined) {
      const some = optional ? bindMonadic(`${expr.name}_some`, `${fieldSome}.getDM (${NARROW_FAIL})`, ctx) : undefined
      const read = pathSome(some === undefined ? arg(proj(obj.doc, expr.name)) : some.name)
      return { bindings: [...obj.bindings, ...(some === undefined ? [] : [some.binding]), ...read.bindings], doc: read.doc }
    }
  }
  // The carrier field of a holder record read where the checker narrowed it (`frame.value` inside
  // `if (Array.isArray(frame.value))`, T-P0-79): the carrier's constructor of that kind is extracted, as for a local
  // declared `unknown` (`narrow`), a wrong narrowing a model failure. A read at the carrier itself is the field.
  if (stored !== undefined && isUnknownType(stored) && !isUnknownType(expr.type)) {
    const extractor = unknownExtractor(expr.type)
    if (extractor === undefined) return refuse("TSL-E500", `the \`unknown\` field \`.${expr.name}\` read at \`${expr.type.k}\` has no narrowing of the carrier`)
    const bound = bindMonadic(`${expr.name}_kind`, `(${extractor} ${arg(proj(obj.doc, expr.name))}).getDM (${NARROW_FAIL})`, ctx)
    return { bindings: [...obj.bindings, bound.binding], doc: ident(bound.name) }
  }
  // A field of a union of primitive members read at one of its kinds (`typeof o.f === "string" ? o.f.length : 0`,
  // T-P6-08): narrowed like a local, through the field's option first when it is optional.
  if (stored !== undefined && !isOptionType(expr.type) && !isUnitType(expr.type)) {
    const optional = stored.k === "option"
    const member = typeofNarrowing(optional ? stored.some : stored, expr.type, declsOf(ctx), ctx.lean)
    if (member !== undefined) {
      const some = optional ? bindMonadic(`${expr.name}_some`, `${fieldSome}.getDM (${NARROW_FAIL})`, ctx) : undefined
      const read = some === undefined ? arg(proj(obj.doc, expr.name)) : some.name
      const bound = bindMonadic(`${expr.name}_kind`, `(${member} ${read}).getDM (${NARROW_FAIL})`, ctx)
      return { bindings: [...obj.bindings, ...(some === undefined ? [] : [some.binding]), bound.binding], doc: ident(bound.name) }
    }
  }
  if (isOptionFieldOf(expr.obj.type, expr.name, ctx) && !isOptionType(expr.type) && !isUnitType(expr.type)) {
    // An optional field read at its value type: the checker narrowed it
    // (`o.k === undefined ? … : o.k`), and Lean's `Option` does not follow
    // narrowing. Unwrap it like a narrowed local: a wrong narrowing is a
    // model failure, never a wrong value.
    const bound = bindMonadic(`${expr.name}_some`, `${fieldSome}.getDM (${NARROW_FAIL})`, ctx)
    return { bindings: [...obj.bindings, bound.binding], doc: ident(bound.name) }
  }
  return { bindings: obj.bindings, doc: proj(obj.doc, expr.name) }
}

/** The receiver of the field read `expr` when it is a {@link MemberNarrowing}: a local declared at the union, a field
 * stored at the union (`h.inner`), or an array element or tuple member of it (`t[1]`, T-P6-113), typed at the merged record (a field receiver is no flow site: it is read where it
 * is, so emitting it here skips no conversion of `emitExpr`'s). A read of a field the
 * member holds (same optionality, same Lean type) is emitted on the union's own variant (its bindings first); any other
 * field is refused, and the tag is read by {@link storedUnionTag}. `undefined` when the receiver is no such value. */
function memberFieldReceiver(expr: Extract<TsirExpr, { readonly k: "field" }>, ctx: DeclarationScope): Emission | undefined {
  const obj = expr.obj
  if (expr.optionalChain) return undefined
  const declared = obj.k === "var" ? localType(String(obj.ref), ctx) : obj.k === "field" ? fieldTypeOf(storedReceiver(obj, ctx).obj.type, obj.name, ctx) : obj.k === "index" ? presentStored(obj, ctx) : undefined
  const union = declared === undefined ? undefined : unionOf(declared, declsOf(ctx))
  const m = union === undefined ? undefined : memberNarrowing(union, obj.type, ctx)
  if (m === undefined) return undefined
  // A constant that the member says too is one of the value.
  const said = constantsOf(obj.type, declsOf(ctx)).get(expr.name)
  const constant = said !== undefined && constantsOf({ k: "ref", decl: m.variantRecord.id }, declsOf(ctx)).get(expr.name) === said
  const own = m.variantRecord.fields.find((f) => f.name === expr.name)
  const typed = m.record.fields.find((f) => f.name === expr.name)
  if (!constant && (own === undefined || typed === undefined || own.optional !== typed.optional || !sameTypeText(own.type, typed.type, ctx))) {
    return refuse("TSL-E500", `\`.${expr.name}\` of a value of ${memberNarrowed(m)} has no emission: the Lean value is the union's, which holds only the \`${String(m.narrowing.tag)}\` member's fields, and the member holds no field \`${expr.name}\` of the narrowed record's optionality and type`)
  }
  if (obj.k === "var") return narrowedVariant(ctx.lean.local(String(obj.ref)), ctx.lean.ref(String(obj.ref)), m.narrowing, [], ctx)
  // The element, or the member, read at the union's own variant.
  if (obj.k === "index") return emitIndex({ ...obj, type: { k: "ref", decl: m.variantRecord.id } }, ctx, true)
  // A field path (`declared` is defined only for a local, an index or a field receiver).
  if (obj.k !== "field") return undefined
  const holder = ctx.emit.expr(storedReceiver(obj, ctx).obj, ctx)
  return narrowedVariant(obj.name, arg(proj(holder.doc, obj.name)), m.narrowing, holder.bindings, ctx)
}
