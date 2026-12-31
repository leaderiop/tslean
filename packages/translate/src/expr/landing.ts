import { fieldValueType, recordOf, unaliased, UNKNOWN_TYPE } from "@ts-lean/tsir"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { applyConversion, conversion, libraryTexts, maybeText, siteOf } from "../convert.ts"
import type { ConversionSite } from "../convert.ts"
import { bindMonadic, declsOf, indentBlock, render } from "../emission.ts"
import type { ConversionOverride } from "../emission.ts"
import { ident } from "../leandoc.ts"
import { valueBranches } from "../held-types.ts"
import { TranslatorRefusal } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { checkHeldRecord, claimedContainer } from "./claims.ts"
import { ofPresent, presentType, recordMember } from "./declared-types.ts"
import { elementNarrowing } from "./element-narrowing.ts"
import type { NarrowingStep } from "./element-narrowing.ts"
import { assignedType, heldRecord } from "./held.ts"
import { claimsTag, sameLeanType, sameTypeText } from "./type-relations.ts"

/* How a value lands at its flow site: the one answer the emission and the reference run share. */

/** How the value `expr` lands at its flow site `site`, and what it is claimed to be there that its Lean value does not say: the one
 * place that is decided. {@link emitExpr} emits the checks, and the reference run of a constant judges the value by the same answer
 * ({@link checkedClaims}). */
interface LandingClaims {
  /** The container a type predicate narrowed inside (T-P6-197). */
  readonly claim: ReturnType<typeof claimedContainer>
  /** The container is passed as it is: it lands at the type its place holds. */
  readonly asStored: boolean
  readonly landing: TsirType | undefined
  readonly own: ReturnType<typeof checkHeldRecord>
  /** The conversion of a value of a type to {@link landing}, at a site. */
  readonly converts: ((type: TsirType) => ReturnType<typeof conversion>) | undefined
  /** The type the value is taken to where only the place says a tag of it. */
  readonly asserted: TsirType | undefined
  /** The step of a value of `type` that a cast claims to be a part of its type (`s as Circle | Square`, T-P6-576), or that the library
   * does of a match array ({@link textsNarrowing}): asked where {@link converts} is refused. */
  readonly taken: (type: TsirType) => NarrowingStep | undefined
}

export function landingClaims(expr: TsirExpr, site: ReturnType<typeof siteOf>, override: ConversionOverride, ctx: DeclarationScope): LandingClaims {
  const claim = override.held === true ? undefined : claimedContainer(expr, ctx)
  // At no flow site (an argument of a row of the Effect adapter, or of a call the catalogue does not type): its own type.
  const landing = override.to ?? (override.local === undefined ? undefined : assignedType(override.local, site?.to, ctx)) ?? site?.to ?? (override.lands === false ? undefined : expr.type)
  const own = checkHeldRecord(expr, landing, override.named === true || override.held === true ? "named" : site?.rule === "self" ? "operand" : undefined, ctx)
  // A value that is only tested or compared is still one Lean value: its branches are one record.
  if (override.held === true && valueBranches(expr) !== undefined) heldRecord(expr, ctx)
  const asStored = claim !== undefined && landing !== undefined && override.listed !== true && sameTypeText(claim.held, landing, ctx)
  const converts = site === undefined ? undefined : (type: TsirType): ReturnType<typeof conversion> => {
    // `calling`: the target is the Lean type of the place the value lands in, so a function value is adapted to its arity.
    // A library callee's argument is the exception ({@link emitArgs}).
    const at: ConversionSite = { rule: site.rule, path: site.path, calling: override.calling ?? true, ...(override.assumed === undefined ? {} : { assumed: override.assumed }) }
    return conversion(type, landing ?? site.to, at, ctx)
  }
  // A tag that only the place says: a cast asserts it, or the parameter of a function a type predicate or a cast claims takes less.
  // It is checked as one a type predicate claims, where the value has a conversion, which drops the tag.
  const drops = converts !== undefined && landing !== undefined && claimsTag(own.type, landing, ctx) && !(converts(own.type) instanceof TranslatorRefusal)
  const taken = (type: TsirType): NarrowingStep | undefined => (landing === undefined || converts === undefined ? undefined : ((override.assumed === undefined ? undefined : castNarrowing(type, landing, ctx)) ?? textsNarrowing(type, landing, converts, ctx)))
  return { claim, asStored, landing, own, converts, asserted: drops ? assertedType(own.type, landing, ctx) : undefined, taken }
}

/** A cast claims what a type predicate claims, and its value is checked by the same step. `undefined` where there is none: the cast is refused
 * as one that has no conversion. */
function castNarrowing(own: TsirType, landing: TsirType, ctx: DeclarationScope): NarrowingStep | undefined {
  try {
    return elementNarrowing(own, landing, ctx)
  } catch (error) {
    if (error instanceof TranslatorRefusal) return undefined
    throw error
  }
}

/** The step of a match array where a list of strings is asked for (T-P6-356): each capture is there, as the library's type says, or it is a
 * model failure; the list of texts then lands as any other. */
function textsNarrowing(own: TsirType, landing: TsirType, converts: NonNullable<LandingClaims["converts"]>, ctx: DeclarationScope): NarrowingStep | undefined {
  if (lacksOnlyTexts(own, landing, ctx) === true) return castNarrowing(own, landing, ctx)
  const texts = libraryTexts(own, ctx)
  const then = texts === undefined ? undefined : converts(texts)
  if (texts === undefined || then === undefined || then instanceof TranslatorRefusal) return undefined
  const step = elementNarrowing(own, texts, ctx)
  if (step === undefined || then.k === "identity") return step
  return (value) => {
    const bound = bindMonadic("texts", step(value), ctx)
    const landed = applyConversion({ bindings: [bound.binding], doc: ident(bound.name) }, then, ctx)
    return ["do", ...indentBlock([...landed.bindings, `pure (${render(landed.doc)})`], 4)].join("\n")
  }
}

/** Is each part of `own` one Lean value with that part of `landing`, but for the match arrays in it, which `landing` types as strings
 * (`{ words: m }` at `{ words: readonly string[] }`)? `undefined` where it has none, `false` where another part differs. */
function lacksOnlyTexts(own: TsirType, landing: TsirType, ctx: DeclarationScope, met: ReadonlySet<string> = new Set()): boolean | undefined {
  const decls = declsOf(ctx)
  const [from, to] = [unaliased(own, decls), unaliased(landing, decls)]
  if (from.k === "array" && to.k === "array" && maybeText(from.elem, ctx) && unaliased(to.elem, decls).k === "str") return true
  if (sameLeanType(from, to, ctx)) return claimsTag(from, to, ctx) ? false : undefined
  const all = (pairs: readonly (readonly [TsirType, TsirType])[], inside = met): boolean | undefined => {
    const found = pairs.map(([a, b]) => lacksOnlyTexts(a, b, ctx, inside))
    return found.includes(false) ? false : found.includes(true) ? true : undefined
  }
  if (from.k === "array" && to.k === "array") return all([[from.elem, to.elem]])
  if (from.k === "option" && to.k === "option" && from.none === to.none) return all([[from.some, to.some]])
  if (from.k === "map" && to.k === "map" && from.plain === to.plain && sameLeanType(from.key, to.key, ctx)) return all([[from.value, to.value]])
  if (from.k === "tuple" && to.k === "tuple" && from.elems.length === to.elems.length) return all(from.elems.map((elem, i) => [elem, to.elems[i]!]))
  const [record, target] = [recordOf(from, decls), recordOf(to, decls)]
  const pair = `${record?.id} ${target?.id}`
  if (record === undefined || target === undefined || record.fields.length !== target.fields.length || met.has(pair)) return false
  const fields = target.fields.map((f) => [record.fields.find((g) => g.name === f.name), f] as const)
  return all(fields.map(([a, b]) => (a === undefined ? [UNKNOWN_TYPE, fieldValueType(b)] : [fieldValueType(a), fieldValueType(b)])), new Set([...met, pair]))
}

/** The type a value of `own` is taken to, its tags checked ({@link claimedRead}) before it lands at `landing`, a place that says a tag
 * `own` does not: what `landing` is, or its record for a value that is one (`s as boolean | A`). */
function assertedType(own: TsirType, landing: TsirType, ctx: DeclarationScope): TsirType {
  const [present, at] = [presentType(own, ctx), presentType(landing, ctx)]
  return ofPresent(own, recordMember(at, present, ctx) ?? at, ctx)
}

export type Conditional = Extract<TsirExpr, { readonly k: "cond" }>

/** Does the conditional `expr` land at its flow site as it is, neither checked nor converted? It reads no place, so nothing is claimed
 * of one ({@link LandingClaims.claim}). */
export function landsUnchanged(expr: Conditional, ctx: DeclarationScope): boolean {
  const { own, converts, asserted } = landingClaims(expr, siteOf(ctx.flows, expr), {}, ctx)
  const converted = converts?.(own.type)
  return own.rebuild === undefined && asserted === undefined && (converted === undefined || (!(converted instanceof TranslatorRefusal) && converted.k === "identity"))
}

/** The types the emission checks the value of `expr` to be where it lands ({@link landingClaims}): what a type predicate claims of the
 * place it reads, and what the place it lands at says, a cast's type included. A value that is not of each of them is a model failure.
 * The reference run of a constant (`model-run.ts`) judges the value by this answer (T-P6-232). */
export function checkedClaims(expr: TsirExpr, override: ConversionOverride, ctx: DeclarationScope): readonly TsirType[] {
  const { claim, asStored, landing, own, converts, asserted, taken } = landingClaims(expr, siteOf(ctx.flows, expr), override, ctx)
  if (asStored) return []
  const converted = converts?.(own.type)
  const cast = converted instanceof TranslatorRefusal && taken(own.type) !== undefined
  // A record whose tag is typed as several texts goes by its value, which may be none of them (`convert.ts#chosenVariant`, T-P6-338).
  const chosen = converted !== undefined && !(converted instanceof TranslatorRefusal) && converted.k === "project"
  return [...(claim === undefined && own.rebuild === undefined ? [] : [expr.type]), ...(asserted === undefined ? [] : [asserted]), ...(cast || chosen ? [landing!] : [])]
}
