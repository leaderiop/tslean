import { fieldValueType, isUnknownType, recordOf, typeKey } from "@ts-lean/tsir"
import type { TsirTag, TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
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
import { ctorName, tagTerm, unionOf } from "../unions.ts"
import { unknownExtractor } from "../unknown-match.ts"
import { fieldTypeOf, recordMember } from "./declared-types.ts"
import { refuseField } from "./held.ts"
import { memberNarrowing, narrowedVariant, refuseMemberWhole, variantNarrowing, variantsNarrowing } from "./narrowing.ts"
import { claimedTags, sameHeldType, sameLeanType, tagsApart } from "./type-relations.ts"

type UnionDecl = Extract<TsirTypeDecl, { readonly k: "union" }>

/* A narrowing inside a container or a record, one step per element, and the check of a tag a type claims. */

/** A step that takes a value (its Lean term, an argument) to a narrower type: a monadic term, a model failure on a value
 * the narrowing does not hold. Its later lines are indented relative to its first. */
export type NarrowingStep = (value: string) => string

/** From how many record and tuple steps written out a narrowing says each pair of records, or of tuples, it meets again once, as a function
 * named by a `let` ({@link sharedParts}). A `let` is the shorter text from the second mention on, and 127 steps written out are past Lean's recursion depth;
 * a narrowing with up to eight keeps the text it had only so that no program of the repository changed with the rule, and no proof about
 * one. */
const SHARED_PARTS_MIN = 9

/** The step of a pair of records or of tuples, made once for every path to it. */
interface PartStep {
  /** The steps of the records and the tuples inside, one for each mention. */
  readonly inside: readonly PartStep[]
  /** How many such steps its text has, those inside written out. */
  readonly written: number
  /** The Lean type of its function. It runs under any error type, as the narrowing runs in a loop or an effect too. */
  readonly type: string
  /** The lines that narrow the value of this name, the last one its result. */
  readonly lines: (value: string) => readonly string[]
  /** What its function calls the value. A record written out has this name too, since each field reads it; a tuple is read once. */
  readonly value: "record" | "tuple"
}

/** The pairs of records and of tuples of one narrowing. */
interface Narrowing {
  readonly steps: Map<string, PartStep>
  /** The pairs around the type being narrowed: one met again inside itself is recursive, and has no step of finite text. */
  readonly open: Set<string>
  /** The records and the tuples met in the pair being narrowed. */
  inside: PartStep[]
  /** For the text being made, where it says a pair once: the names of the functions, and their definitions, each after those it applies. */
  shared: { readonly names: ReadonlyMap<PartStep, string>; readonly defined: Set<PartStep>; readonly lines: string[] } | undefined
}

/** A `filter` or a `find` whose callback is a type predicate, inferred (so proved by the checker) or written (the author's
 * claim): the row keeps the receiver's elements and the call is typed at the narrowed ones. The step from the row's value
 * to the call's: every element of the kept list, in order, or the element found when there is one, after the callback ran.
 * `undefined` when the call keeps the receiver's element type (T-BLT-34, T-P6-134). `found` is the option `find` returns
 * over elements that are options themselves ({@link elementOptionOf}). */
export function predicateNarrowing(form: FormId, receiverType: TsirType | null, resultType: TsirType, found: TsirType | undefined, ctx: DeclarationScope): NarrowingStep | undefined {
  if (FACADE[form].predicateNarrows !== true || receiverType?.k !== "array") return undefined
  if (FACADE[form].elementResult === true) {
    // An element `undefined` found and none found are one value (T-P6-155), and so are a `void` and none: there is nothing to read out of the row's option.
    const element = declResolver(declsOf(ctx)).resolve(receiverType.elem)
    if (element.k === "undef") return () => "pure ()"
    if (element.k === "void") return (value) => `pure (TsLean.JsVoid.of ${value})`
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
 * A pair of records or of tuples met again in a large step is written once ({@link sharedParts}). */
export function elementNarrowing(from: TsirType, to: TsirType, ctx: DeclarationScope): NarrowingStep | undefined {
  const all: Narrowing = { steps: new Map(), open: new Set(), inside: [], shared: undefined }
  const step = narrowingOf(from, to, ctx, all)
  return step === undefined || writtenIn(all.inside) < SHARED_PARTS_MIN ? step : sharedParts(step, all, ctx)
}

const writtenIn = (steps: readonly PartStep[]): number => steps.reduce((sum, step) => sum + step.written, 0)

/** `step` with the step of each pair of records or of tuples that `all` meets more than once written as a function before it. */
function sharedParts(step: NarrowingStep, all: Narrowing, ctx: DeclarationScope): NarrowingStep {
  const met = new Map<PartStep, number>()
  for (const inside of [all.inside, ...[...all.steps.values()].map((of) => of.inside)]) for (const one of inside) met.set(one, (met.get(one) ?? 0) + 1)
  const again = new Set([...met].filter(([, times]) => times > 1).map(([one]) => one))
  if (again.size === 0) return step
  return (value) => {
    const names = new Map([...again].map((one) => [one, ctx.names.fresh("narrowed")]))
    const lines: string[] = []
    all.shared = { names, defined: new Set(), lines }
    const text = step(value)
    return narrowingSteps([...lines, text])
  }
}

function narrowingOf(from: TsirType, to: TsirType, ctx: DeclarationScope, all: Narrowing): NarrowingStep | undefined {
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
    const rest = kept.k === "array" ? narrowingOf(list, kept, ctx, all) : undefined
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
      const payload = narrowingOf(held.some, kept.some, ctx, all)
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
    const rest = narrowingOf(kept.k === "option" ? { ...held, none: kept.none } : held.some, kept, ctx, all)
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
    const rest = narrowingOf(record, kept, ctx, all)
    return (value) => {
      if (rest === undefined) return taken(`(${out} ${value})`)
      const bound = bindMonadic("kind", taken(`(${out} ${value})`), ctx)
      return steps([bound.binding, rest(bound.name)])
    }
  }
  const kinds = kindsNarrowing(held, kept, ctx, all)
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
    const each = variantsNarrowing(union, kept, ctx) === undefined ? eachVariantNarrowing(union, kept, ctx, all) : undefined
    if (each !== undefined) return each
    const intersection = memberNarrowing(union, kept, ctx)
    if (intersection !== undefined) refuseMemberWhole(intersection)
    const variants = variantsNarrowing(union, kept, ctx)
    if (variants !== undefined) return (value) => taken(`(${variants} ${value})`)
  }
  const variant = asVariantNarrowing(held, kept, ctx, all)
  if (variant !== undefined) return variant
  if (held.k === "fn" && kept.k === "fn") return refuse("TSL-E500", "a function that a type predicate or a cast takes to a type the model has no narrowing to, or the type of the constant it initialises, has no emission: it reads its parameters, and gives its result, at the types it declares")
  return contentsNarrowing(held, kept, ctx, all) ?? refuseNarrowing()
}

/** {@link elementNarrowing} of a union of kinds into another one, whose record is not the one `held` holds (T-P6-223): each kind `kept`
 * has takes its constructor there, the record after its own step, and any other is a model failure. `undefined` for any other pair. */
function kindsNarrowing(held: TsirType, kept: TsirType, ctx: DeclarationScope, all: Narrowing): NarrowingStep | undefined {
  const decls = declsOf(ctx)
  const [from, into] = [typeofUnionOf(held, decls), typeofUnionOf(kept, decls)]
  if (from === undefined || into === undefined) return undefined
  const [own, claimed] = [memberTags(from, decls), memberTags(into, decls)]
  const both = own.filter((tag) => claimed.includes(tag))
  const [record, target] = [memberOfTag(from, "record", decls), memberOfTag(into, "record", decls)]
  const step = record === undefined || target === undefined ? undefined : narrowingOf(record, target, ctx, all)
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

/** {@link elementNarrowing} of a tagged union into one, or into the record of one variant, that claims more of a field than `held` does (`level: "info"` of a
 * `level: "info" | "warn"`, T-P6-576): the record of each variant after its own step, and a variant that `kept` lacks is a model failure.
 * `undefined` where a variant of the one is not of exactly one variant of the other, or has a field that the other lacks. */
function eachVariantNarrowing(held: UnionDecl, kept: TsirType, ctx: DeclarationScope, all: Narrowing): NarrowingStep | undefined {
  const target = unionOf(kept, declsOf(ctx))
  const claimed = target?.variants ?? (kept.k === "ref" && recordOf(kept, declsOf(ctx)) !== undefined ? [{ tag: undefined, record: kept.decl }] : [])
  const ref = (decl: TypeId): TsirType => ({ k: "ref", decl })
  const fields = (decl: TypeId): readonly string[] => recordOf(ref(decl), declsOf(ctx))!.fields.map((f) => f.name)
  const pairs = claimed.flatMap((into) => held.variants.filter((from) => !tagsApart(ref(from.record), ref(into.record), ctx)).map((from) => ({ from, into })))
  if (pairs.length === 0 || pairs.length !== claimed.length || new Set(pairs.map((p) => p.from)).size !== pairs.length || new Set(pairs.map((p) => p.into)).size !== pairs.length) return undefined
  if (pairs.some(({ from, into }) => fields(into.record).some((name) => !fields(from.record).includes(name)))) return undefined
  const arms = pairs.map(({ from, into }) => ({ from, into, step: narrowingOf(ref(from.record), ref(into.record), ctx, all) }))
  return (value) => {
    const variant = ctx.names.fresh("variant")
    const lines = arms.flatMap(({ from, into, step }) => {
      const test = `  | ${ctorName(ctx.lean, held, from.tag)} ${variant} =>`
      const landed = (record: string): string => (target === undefined || into.tag === undefined ? record : `(${ctorName(ctx.lean, target, into.tag)} ${record})`)
      if (step === undefined) return [`${test} pure ${landed(variant)}`]
      const bound = bindMonadic("record", step(variant), ctx)
      return [`${test} do`, ...indentBlock([bound.binding, `pure ${landed(bound.name)}`], 4)]
    })
    return [`match ${value} with`, ...lines, ...(pairs.length < held.variants.length ? [`  | _ => ${NARROW_FAIL}`] : [])].join("\n")
  }
}

/** {@link elementNarrowing} of a record into a tagged union of which it can be one variant only ({@link eachVariantNarrowing}): the record of
 * that variant after its own step, under its constructor. `undefined` for any other pair. */
function asVariantNarrowing(held: TsirType, kept: TsirType, ctx: DeclarationScope, all: Narrowing): NarrowingStep | undefined {
  const target = unionOf(kept, declsOf(ctx))
  const own = recordOf(held, declsOf(ctx))
  if (target === undefined || own === undefined) return undefined
  const [into, ...others] = target.variants.filter((v) => !tagsApart(held, { k: "ref", decl: v.record }, ctx))
  if (into === undefined || others.length > 0) return undefined
  const record: TsirType = { k: "ref", decl: into.record }
  if (recordOf(record, declsOf(ctx))!.fields.some((f) => !own.fields.some((g) => g.name === f.name))) return undefined
  const step = narrowingOf(held, record, ctx, all)
  const ctor = ctorName(ctx.lean, target, into.tag)
  if (step === undefined) return (value) => `pure (${ctor} ${value})`
  return (value) => {
    const bound = bindMonadic("record", step(value), ctx)
    return narrowingSteps([bound.binding, `pure (${ctor} ${bound.name})`])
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
function contentsNarrowing(held: TsirType, kept: TsirType, ctx: DeclarationScope, all: Narrowing): NarrowingStep | undefined {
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
    const element = narrowingOf(held.elem, kept.elem, ctx, all)
    if (element === undefined) return undefined
    return (list) => {
      const x = ctx.names.fresh("elem")
      return `TsLean.Array.mapM (fun ${x} => ${element(x)}) ${list}`
    }
  }
  if (held.k === "map" && kept.k === "map" && held.plain === kept.plain && sameLeanType(held.key, kept.key, ctx)) {
    const value = narrowingOf(held.value, kept.value, ctx, all)
    if (value === undefined) return undefined
    return (map) => {
      const entry = ctx.names.fresh("entry")
      const { bindings, values } = parts([[`${entry}.2`, value]])
      const entries = bindMonadic("entries", `TsLean.Array.mapM (fun ${entry} => ${narrowingSteps([...bindings, `pure (${entry}.1, ${values[0]})`])}) (TsLean.JsMap.entriesOf ${map})`, ctx)
      return narrowingSteps([entries.binding, `pure (TsLean.JsMap.mk ${entries.name})`])
    }
  }
  /** The step of `pair`, made by `steps` where it is first met. */
  const met = (pair: string, value: PartStep["value"], steps: () => PartStep["lines"] | undefined): NarrowingStep | undefined => {
    let step = all.steps.get(pair)
    if (step === undefined) {
      const around = all.inside
      all.inside = []
      const lines = steps()
      if (lines === undefined) return undefined
      step = { inside: all.inside, written: 1 + writtenIn(all.inside), type: `{ε : Type} → ${tyOf(held, ctx)} → TsLean.JsResult ε ${tyOf(kept, ctx)}`, value, lines }
      all.steps.set(pair, step)
      all.inside = around
    }
    all.inside.push(step)
    return partStepAt(step, all, ctx)
  }
  if (held.k === "tuple" && kept.k === "tuple" && held.elems.length === kept.elems.length) {
    return met(`${typeKey(held)} ${typeKey(kept)}`, "tuple", () => {
      const members = held.elems.map((elem, i) => narrowingOf(elem, kept.elems[i]!, ctx, all))
      return (tuple) => {
        const names = members.map(() => ctx.names.fresh("member"))
        const { bindings, values } = parts(names.map((name, i) => [name, members[i]]))
        return [`let (${names.join(", ")}) := ${tuple}`, ...bindings, `pure (${values.join(", ")})`]
      }
    })
  }
  const from = recordOf(held, declsOf(ctx))
  const into = recordOf(kept, declsOf(ctx))
  if (from === undefined || into === undefined) return undefined
  const pair = `${from.id} ${into.id}`
  if (all.open.has(pair)) return undefined
  return met(pair, "record", () => {
    all.open.add(pair)
    const fields = into.fields.map((f) => {
      const own = from.fields.find((g) => g.name === f.name)
      return own === undefined ? undefined : { name: projName(f.name), step: narrowingOf(fieldValueType(own), fieldValueType(f), ctx, all) }
    })
    if (!fields.every((f) => f !== undefined)) return undefined
    const tags = [...claimedTags(held, kept, ctx)]
    all.open.delete(pair)
    return (record) => {
      const checks = tags.flatMap(([name, tag]) => tagCheck(record, held, name, tag, ctx))
      const { bindings, values } = parts(fields.map((f) => [`${record}.${f.name}`, f.step]))
      return [...checks, ...bindings, `pure ${recordTerm(fields.map((f, i) => ({ name: f.name, value: values[i]! })), tyOf(kept, ctx))}`]
    }
  })
}

/** The step of a pair at one of its places: its lines, or, where the narrowing writes it once, the function it is. */
function partStepAt(step: PartStep, all: Narrowing, ctx: DeclarationScope): NarrowingStep {
  return (value) => {
    const name = all.shared?.names.get(step)
    if (all.shared === undefined || name === undefined) {
      if (step.value === "tuple") return narrowingSteps(step.lines(value))
      const record = ctx.names.fresh("record")
      return narrowingSteps([`let ${record} := ${value}`, ...step.lines(record)])
    }
    const { defined, lines } = all.shared
    if (!defined.has(step)) {
      defined.add(step)
      const taken = ctx.names.fresh(step.value)
      // The functions it applies come before it: they are written while its lines are.
      const own = step.lines(taken)
      lines.push([`let ${name} : ${step.type} := fun ${taken} => do`, ...indentBlock(own, 4)].join("\n"))
    }
    return `${name} ${value}`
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
