import { fieldValueType, isUnknownType, recordOf } from "@ts-lean/tsir"
import type { TsirTag, TsirType } from "@ts-lean/tsir"
import { declResolver } from "@ts-lean/tsir/builtins"
import type { FormId } from "@ts-lean/tsir/builtins"
import { NARROW_FAIL } from "../convert.ts"
import { arg, bindMonadic, declsOf, indentBlock, recordTerm, tyOf } from "../emission.ts"
import { FACADE } from "../facade.ts"
import { projName } from "../names.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { memberOfTag, memberTags, typeofCtorName, typeofNarrowing, typeofUnionOf } from "../typeof-unions.ts"
import { isNilType } from "../types.ts"
import { tagTerm, unionOf } from "../unions.ts"
import { unknownExtractor } from "../unknown-match.ts"
import { fieldTypeOf, recordMember } from "./declared-types.ts"
import { refuseField } from "./held.ts"
import { memberNarrowing, narrowedVariant, refuseMemberWhole, variantNarrowing, variantsNarrowing } from "./narrowing.ts"
import { claimedTags, sameHeldType, sameLeanType } from "./type-relations.ts"

/* A narrowing inside a container or a record, one step per element, and the check of a tag a type claims. */

/** A step that takes a value (its Lean term, an argument) to a narrower type: a monadic term, a model failure on a value
 * the narrowing does not hold. Its later lines are indented relative to its first. */
export type NarrowingStep = (value: string) => string

/** A `filter` or a `find` whose callback is a type predicate, inferred (so proved by the checker) or written (the author's
 * claim): the row keeps the receiver's elements and the call is typed at the narrowed ones. The step from the row's value
 * to the call's: every element of the kept list, in order, or the element found when there is one, after the callback ran.
 * `undefined` when the call keeps the receiver's element type (T-BLT-34, T-P6-134). `found` is the option `find` returns
 * over elements that are options themselves ({@link elementOptionOf}). */
export function predicateNarrowing(form: FormId, receiverType: TsirType | null, resultType: TsirType, found: TsirType | undefined, ctx: DeclarationScope): NarrowingStep | undefined {
  if (FACADE[form].predicateNarrows !== true || receiverType?.k !== "array") return undefined
  if (FACADE[form].elementResult === true) {
    // An element `undefined` found and none found are one value (T-P6-155): there is nothing to read out of the row's option.
    const element = declResolver(declsOf(ctx)).resolve(receiverType.elem)
    if (element.k === "undef" || element.k === "void") return () => "pure ()"
    return elementNarrowing(found ?? { k: "option", some: receiverType.elem, none: "undef" }, resultType, ctx)
  }
  // A discarded value (`o?.xs.filter(p)` as a statement) is no list.
  if (resultType.k !== "array") return undefined
  const element = elementNarrowing(receiverType.elem, resultType.elem, ctx)
  if (element === undefined) return undefined
  return (list) => {
    const kept = ctx.names.fresh("kept")
    return `TsLean.Array.mapM (fun ${kept} => ${element(kept)}) ${list}`
  }
}

/** The step from an element of type `from` to `to`, the type a predicate narrows it to, taken as a read of a narrowed
 * local is (`narrow`): a nil removed, a kind of a union of primitive members, a variant of a tagged union; the tagged union of
 * some of its variants; a kind of an `unknown` value; and a container whose contents are narrowed, each in turn
 * ({@link contentsNarrowing}). `undefined` when the two are one Lean type; any other narrowing is refused.
 * `open` holds the pairs of records being narrowed: one met again is recursive, and has no step of finite text. */
export function elementNarrowing(from: TsirType, to: TsirType, ctx: DeclarationScope, open: readonly string[] = []): NarrowingStep | undefined {
  if (sameHeldType(from, to, ctx)) return undefined
  const types = declResolver(declsOf(ctx))
  const held = types.resolve(from)
  const kept = types.resolve(to)
  const steps = narrowingSteps
  const taken = (read: string): string => `${read}.getDM (${NARROW_FAIL})`
  if (isUnknownType(held)) {
    const list: TsirType = { k: "array", elem: held, readonly: true }
    const extractor = unknownExtractor(kept) ?? (kept.k === "array" ? unknownExtractor(list) : undefined)
    if (extractor === undefined) return refuseNarrowing()
    const rest = kept.k === "array" ? elementNarrowing(list, kept, ctx, open) : undefined
    if (rest === undefined) return (value) => taken(`(${extractor} ${value})`)
    return (value) => {
      const bound = bindMonadic("kind", taken(`(${extractor} ${value})`), ctx)
      return steps([bound.binding, rest(bound.name)])
    }
  }
  if (held.k === "option") {
    const both = held.none === "both"
    if (isNilType(kept)) return (value) => [`match ${value} with`, `  | ${both ? `TsLean.Nilable.${kept.k}` : "none"} => pure ()`, `  | _ => ${NARROW_FAIL}`].join("\n")
    if (kept.k === "option" && kept.none === held.none) {
      const payload = elementNarrowing(held.some, kept.some, ctx, open)
      if (payload === undefined) return undefined
      const [some, nils] = both ? ["TsLean.Nilable.val", ["TsLean.Nilable.undef", "TsLean.Nilable.null"]] : ["some", ["none"]]
      return (value) => {
        const present = ctx.names.fresh("present")
        const bound = bindMonadic("kind", payload(present), ctx)
        return [`match ${value} with`, `  | ${some} ${present} => do`, ...indentBlock([bound.binding, `pure (${some} ${bound.name})`], 4), ...nils.map((nil) => `  | ${nil} => pure ${nil}`)].join("\n")
      }
    }
    // Every nil removed, or one of `T | null | undefined` (an option of the other).
    const present = kept.k !== "option" ? "val?" : kept.none === "null" ? "notUndef?" : "notNull?"
    const unwrap: NarrowingStep = (value) => taken(both ? `(TsLean.Nilable.${present} ${value})` : value)
    const rest = elementNarrowing(kept.k === "option" ? { ...held, none: kept.none } : held.some, kept, ctx, open)
    if (rest === undefined) return unwrap
    return (value) => {
      const bound = bindMonadic("some", unwrap(value), ctx)
      return steps([bound.binding, rest(bound.name)])
    }
  }
  const member = typeofNarrowing(held, kept, declsOf(ctx), ctx.lean)
  if (member !== undefined) return (value) => taken(`(${member} ${value})`)
  // The record member of a union of kinds, claimed to be another record (T-P6-223): taken out, and then to that record.
  const record = recordMember(held, kept, ctx)
  if (record !== undefined) {
    const out = typeofNarrowing(held, record, declsOf(ctx), ctx.lean)!
    const rest = elementNarrowing(record, kept, ctx, open)
    return (value) => {
      if (rest === undefined) return taken(`(${out} ${value})`)
      const bound = bindMonadic("kind", taken(`(${out} ${value})`), ctx)
      return steps([bound.binding, rest(bound.name)])
    }
  }
  const kinds = kindsNarrowing(held, kept, ctx, open)
  if (kinds !== undefined) return kinds
  const union = unionOf(held, declsOf(ctx))
  if (union !== undefined) {
    const variant = variantNarrowing(union, kept, ctx)
    if (variant !== undefined) {
      if (variant.asRecord === undefined) return (value) => taken(`(${variant.asFn} ${value})`)
      return (value) => {
        const read = narrowedVariant("elem", value, variant, [], ctx)
        return steps([...read.bindings, `pure ${arg(read.doc)}`])
      }
    }
    const intersection = memberNarrowing(union, kept, ctx)
    if (intersection !== undefined) refuseMemberWhole(intersection)
    const variants = variantsNarrowing(union, kept, ctx)
    if (variants !== undefined) return (value) => taken(`(${variants} ${value})`)
  }
  if (held.k === "fn" && kept.k === "fn") return refuse("TSL-E500", "a function that a type predicate or a cast takes to a type the model has no narrowing to has no emission: it reads its parameters, and gives its result, at the types it declares")
  return contentsNarrowing(held, kept, ctx, open) ?? refuseNarrowing()
}

/** {@link elementNarrowing} of a union of kinds into another one, whose record is not the one `held` holds (T-P6-223): each kind `kept`
 * has takes its constructor there, the record after its own step, and any other is a model failure. `undefined` for any other pair. */
function kindsNarrowing(held: TsirType, kept: TsirType, ctx: DeclarationScope, open: readonly string[]): NarrowingStep | undefined {
  const decls = declsOf(ctx)
  const [from, into] = [typeofUnionOf(held, decls), typeofUnionOf(kept, decls)]
  if (from === undefined || into === undefined) return undefined
  const [own, claimed] = [memberTags(from, decls), memberTags(into, decls)]
  const both = own.filter((tag) => claimed.includes(tag))
  const [record, target] = [memberOfTag(from, "record", decls), memberOfTag(into, "record", decls)]
  const step = record === undefined || target === undefined ? undefined : elementNarrowing(record, target, ctx, open)
  return (value) => {
    const kind = ctx.names.fresh("kind")
    const arms = both.flatMap((tag) => {
      const [test, taken] = [`  | ${typeofCtorName(ctx.lean, from, tag)} ${kind} =>`, typeofCtorName(ctx.lean, into, tag)]
      if (tag !== "record" || step === undefined) return [`${test} pure (${taken} ${kind})`]
      const bound = bindMonadic("record", step(kind), ctx)
      return [`${test} do`, ...indentBlock([bound.binding, `pure (${taken} ${bound.name})`], 4)]
    })
    // A wildcard arm only for the kinds `kept` lacks: Lean rejects a redundant alternative.
    return [`match ${value} with`, ...arms, ...(both.length < own.length ? [`  | _ => ${NARROW_FAIL}`] : [])].join("\n")
  }
}

const narrowingSteps = (lines: readonly string[]): string => ["do", ...indentBlock(lines, 4)].join("\n")

function refuseNarrowing(): never {
  return refuse("TSL-E500", "a type predicate that narrows the elements to a type the model has no narrowing to has no emission: a nil, a kind of a union of primitive members, a variant of a tagged union, and an array, a tuple, a map or a record of those are narrowed")
}

/** {@link elementNarrowing} of a container into one of the same shape (T-P6-197): every element of an array, every member of a
 * tuple, every value of a map, every field of a record, each taken to the type the predicate claims of it. `undefined` for any
 * other pair of types: a function, a set, a map of other keys, a tuple of another length, a record with a field the value lacks, a
 * recursive record. A tag claimed of a record is checked where the value holds it, and refused where it does not: the Lean record of a
 * variant leaves its tag out, and its reader answers with the literal claimed (T-P6-223). */
function contentsNarrowing(held: TsirType, kept: TsirType, ctx: DeclarationScope, open: readonly string[]): NarrowingStep | undefined {
  /** The value of each part after its step, the steps' bindings first. */
  const parts = (reads: readonly (readonly [read: string, step: NarrowingStep | undefined])[]): { readonly bindings: readonly string[]; readonly values: readonly string[] } => {
    const bindings: string[] = []
    const values = reads.map(([read, step]) => {
      if (step === undefined) return read
      const bound = bindMonadic("part", step(read), ctx)
      bindings.push(bound.binding)
      return bound.name
    })
    return { bindings, values }
  }
  if (held.k === "array" && kept.k === "array") {
    const element = elementNarrowing(held.elem, kept.elem, ctx, open)
    if (element === undefined) return undefined
    return (list) => {
      const x = ctx.names.fresh("elem")
      return `TsLean.Array.mapM (fun ${x} => ${element(x)}) ${list}`
    }
  }
  if (held.k === "map" && kept.k === "map" && held.plain === kept.plain && sameLeanType(held.key, kept.key, ctx)) {
    const value = elementNarrowing(held.value, kept.value, ctx, open)
    if (value === undefined) return undefined
    return (map) => {
      const entry = ctx.names.fresh("entry")
      const { bindings, values } = parts([[`${entry}.2`, value]])
      const entries = bindMonadic("entries", `TsLean.Array.mapM (fun ${entry} => ${narrowingSteps([...bindings, `pure (${entry}.1, ${values[0]})`])}) (TsLean.JsMap.entriesOf ${map})`, ctx)
      return narrowingSteps([entries.binding, `pure (TsLean.JsMap.mk ${entries.name})`])
    }
  }
  if (held.k === "tuple" && kept.k === "tuple" && held.elems.length === kept.elems.length) {
    const members = held.elems.map((elem, i) => elementNarrowing(elem, kept.elems[i]!, ctx, open))
    return (tuple) => {
      const names = members.map(() => ctx.names.fresh("member"))
      const { bindings, values } = parts(names.map((name, i) => [name, members[i]]))
      return narrowingSteps([`let (${names.join(", ")}) := ${tuple}`, ...bindings, `pure (${values.join(", ")})`])
    }
  }
  const from = recordOf(held, declsOf(ctx))
  const into = recordOf(kept, declsOf(ctx))
  if (from === undefined || into === undefined) return undefined
  const pair = `${from.id} ${into.id}`
  if (open.includes(pair)) return undefined
  const fields = into.fields.map((f) => {
    const own = from.fields.find((g) => g.name === f.name)
    return own === undefined ? undefined : { name: projName(f.name), step: elementNarrowing(fieldValueType(own), fieldValueType(f), ctx, [...open, pair]) }
  })
  if (!fields.every((f) => f !== undefined)) return undefined
  const tags = [...claimedTags(held, kept, ctx)]
  return (value) => {
    const record = ctx.names.fresh("record")
    const checks = tags.flatMap(([name, tag]) => tagCheck(record, held, name, tag, ctx))
    const { bindings, values } = parts(fields.map((f) => [`${record}.${f.name}`, f.step]))
    return narrowingSteps([`let ${record} := ${value}`, ...checks, ...bindings, `pure ${recordTerm(fields.map((f, i) => ({ name: f.name, value: values[i]! })), tyOf(kept, ctx))}`])
  }
}

/** The lines that check the tag `tag` a type predicate claims the record `record`, stored as `held`, has in its field `name`: any other
 * value there is a model failure. A tag `held` itself says is another one, or has no field: refused. */
export function tagCheck(record: string, held: TsirType, name: string, tag: TsirTag, ctx: DeclarationScope): readonly string[] {
  const own = fieldTypeOf(held, name, ctx)
  if (own === undefined) return refuseField(name, held, ctx)
  return valueCheck(`${record}.${projName(name)}`, elementNarrowing(own, kindOfTag(tag), ctx), tag, ctx)
}

/** The lines that check that the value `value`, a text or a boolean, or what `step` takes from it, is the tag `tag`: any other value is a
 * model failure. */
export function valueCheck(value: string, step: NarrowingStep | undefined, tag: TsirTag, ctx: DeclarationScope): readonly string[] {
  if (step === undefined) return [`if ${value} != ${tagTerm(tag)} then ${NARROW_FAIL}`]
  const bound = bindMonadic("tag", step(value), ctx)
  return [bound.binding, `if ${bound.name} != ${tagTerm(tag)} then ${NARROW_FAIL}`]
}

/** The type of the kind of value the tag `tag` is. */
export const kindOfTag = (tag: TsirTag): TsirType => (typeof tag === "string" ? { k: "str" } : { k: "bool" })
