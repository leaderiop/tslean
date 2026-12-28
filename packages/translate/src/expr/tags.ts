import { fieldValueType, recordOf, writtenValues } from "@ts-lean/tsir"
import type { Place, TsirExpr, TsirField, TsirTag, TsirType } from "@ts-lean/tsir"
import { NARROW_FAIL } from "../convert.ts"
import { arg, declsOf } from "../emission.ts"
import type { Emission } from "../emission.ts"
import type { LeanDoc } from "../leandoc.ts"
import { projName } from "../names.ts"
import type { DeclarationScope } from "../scope.ts"
import { constantsOf, tagTerm } from "../unions.ts"
import { fieldNames, fieldTypeOf, initialiserOf, localType, presentType, recordDecl } from "./declared-types.ts"
import type { RecordDecl } from "./declared-types.ts"
import { elementNarrowing, kindOfTag, tagCheck, valueCheck } from "./element-narrowing.ts"
import { refuseField, requireField, storedRecord, storedValue } from "./held.ts"
import { claimedTags, recordTags, sameHeldType } from "./type-relations.ts"

/* The tag of a record that its Lean value does not hold: which values give it, and the check that they give the one its type says. */

/** A field a literal gives, with the term of its value. */
export interface GivenField {
  readonly name: string
  readonly value: TsirExpr
  readonly doc: LeanDoc
}

/** `value`, a record stored as `held`, after a check of each tag among `names` that `claimed`, the type of the record it is copied into,
 * says and `held` does not. The field is there ({@link requireField}). */
export function checkedTags(value: Emission, held: TsirType, claimed: TsirType, names: readonly string[], ctx: DeclarationScope): Emission {
  const tags = [...claimedTags(held, claimed, ctx)].filter(([name]) => names.includes(name))
  return { bindings: [...value.bindings, ...tags.flatMap(([name, tag]) => tagCheck(arg(value.doc), held, name, tag, ctx))], doc: value.doc }
}

/** The lines that check each tag of the record type `made` ({@link recordTags}) that `fields`, written in the literal that makes it, give
 * (T-P6-243). A reader of the record answers with the tag, so the value is compared with it where the record is made, and a record of
 * a type has the tags of the type: what {@link claimsTag} goes by. The type of the value is no answer: a cast, or a type predicate,
 * may have claimed it of the value here or where the value comes from. A tag that is written ({@link writesTag}) is not compared. */
export function givenTags(fields: readonly GivenField[], made: TsirType, ctx: DeclarationScope): readonly string[] {
  const tags = recordTags(made, ctx)
  return fields.flatMap(({ name, value, doc }) => {
    const tag = tags.get(name)
    return tag === undefined || writesTag(value, tag, ctx) ? [] : valueCheck(arg(doc), undefined, tag, ctx)
  })
}

/** The lines that check the tag `tag` an assignment of `value`, the term `doc`, gives the record that `place` is a field of
 * ({@link givenTags}). */
export function assignedTag(place: Place, value: TsirExpr, doc: LeanDoc, ctx: DeclarationScope): readonly string[] {
  const tag = tagOfPlace(place, ctx)
  return tag === undefined || writesTag(value, tag, ctx) ? [] : valueCheck(arg(doc), undefined, tag, ctx)
}

/** The tag an assignment to `place` gives the record it is a field of; `undefined` for any other place. The reference run of a constant
 * (`model-run.ts`) judges the value assigned by it. */
export function tagOfPlace(place: Place, ctx: DeclarationScope): TsirTag | undefined {
  if (place.k !== "field") return undefined
  const made = placeType(place.base, ctx)
  return made === undefined ? undefined : recordTags(made, ctx).get(place.name)
}

/** Is `place` a constant of its record, which the Lean record leaves out? */
export function isVariantTag(place: Place, ctx: DeclarationScope): boolean {
  if (place.k !== "field") return false
  const made = placeType(place.base, ctx)
  return made !== undefined && constantsOf(made, declsOf(ctx)).has(place.name)
}

/** The type the present value of `place` is held at; `undefined` below an array element, which no assignment is made through. */
function placeType(place: Place, ctx: DeclarationScope): TsirType | undefined {
  if (place.k === "index") return undefined
  const held = place.k === "local" ? localType(String(place.local), ctx) : fieldTypeOf(placeType(place.base, ctx) ?? { k: "void" }, place.name, ctx)
  return held === undefined ? undefined : presentType(held, ctx)
}

/** Is the value of `expr` the literal `tag`, by what is written and not by its type ({@link writtenValues})? */
function writesTag(expr: TsirExpr, tag: TsirTag, ctx: DeclarationScope): boolean {
  return writtenValues(expr, (use) => initialiserOf(String(use.ref), ctx))?.every((value) => value === tag) === true
}

/** The source `value` of a spread, as the record that is stored where all that a type predicate claims of it is of fields that are
 * `settled` (T-P6-438): one that a later source always replaces, which nobody reads, or a tag that the stored record has (`held`), which
 * is checked when every source has given its own. Any other claim is checked where the value is read (`claims.ts#claimedContainer`): a
 * false one is a model failure. */
export function spreadSource(value: TsirExpr, settled: (name: string, held: boolean) => boolean, ctx: DeclarationScope): TsirExpr {
  const type = storedValue(value, ctx)
  const [stored, claimed] = [type === undefined ? undefined : recordDecl(type, ctx), recordDecl(value.type, ctx)]
  if (type === undefined || stored === undefined || claimed === undefined) return value
  const fields = new Map(stored.fields.map((f) => [f.name, fieldValueType(f)]))
  const kept = claimed.fields.every(({ name, ...f }) => {
    const own = fields.get(name)
    return (own !== undefined && sameHeldType(own, fieldValueType(f), ctx)) || settled(name, own !== undefined)
  })
  // The tag a variant is claimed to have is no field of its Lean record.
  const tags = recordTags(type, ctx)
  const tagged = [...recordTags(value.type, ctx)].every(([name, tag]) => tags.get(name) === tag || settled(name, fields.has(name)))
  return kept && tagged ? { ...value, type } : value
}

/** What the spread of `value` gives the field `name` of the record it is copied into: the field that is read, and its read out of the term
 * of `value`. A constant of the record is no field of the Lean value: it is the literal the type says (T-P6-341), unless only a type
 * predicate says it of the record that is stored, whose own field is read then. `undefined` where the type has no such field. */
export function spreadField(value: TsirExpr, name: string, ctx: DeclarationScope): { readonly field: TsirField; readonly read: (term: string) => string } | undefined {
  const project = (term: string): string => `${term}.${projName(name)}`
  const own = recordDecl(value.type, ctx)?.fields.find((f) => f.name === name)
  if (own !== undefined) return { field: own, read: (term) => { requireField(value, name, ctx); return project(term) } }
  const constant = constantsOf(presentType(value.type, ctx), declsOf(ctx)).get(name)
  if (constant === undefined) return undefined
  const held = storedRecord(value, ctx)
  const field: TsirField = { name, type: { k: "lit", value: constant }, optional: false }
  if (recordTags(held, ctx).get(name) === constant) return { field, read: () => tagTerm(constant) }
  const stored = recordOf(held, declsOf(ctx))?.fields.find((f) => f.name === name)
  return { field: stored ?? field, read: (term) => (stored === undefined || stored.optional ? refuseField(name, held, ctx) : project(term)) }
}

/** One source already emitted: the values of an explicit-property group (pure
 * terms, their bindings hoisted), or a spread value `term`, bound to `name` by a term-level `let`. */
export type MergeItem =
  | { readonly k: "props"; readonly fields: ReadonlyMap<string, GivenField> }
  | { readonly k: "spread"; readonly name: string; readonly decl: RecordDecl; readonly value: TsirExpr; readonly term: string }

/** A tag as a merge gives it to its record: the tag itself, or a term, `monadic` where it takes the value out of a union of kinds or of an
 * option. */
type MergedTag = "tag" | { readonly text: string; readonly monadic: boolean }

/** A source of a merge that has the field of a tag: the value given for it, or the record the spread value is stored as, with its own
 * field, `undefined` where only a type predicate or a cast says that the record has one. */
type TagGiver =
  | { readonly k: "props"; readonly given: GivenField }
  | { readonly k: "spread"; readonly term: string; readonly held: TsirType; readonly own: RecordDecl["fields"][number] | undefined }

/** The lines that check the tag `tag` a merge of `items` gives its record in the field `name`: the last source that has the field gives
 * it, an optional field only where it is present (T-P6-243). A source before one that always gives it is not looked at: its tag is
 * replaced. */
export function mergedTag(items: readonly MergeItem[], name: string, tag: TsirTag, ctx: DeclarationScope): readonly string[] {
  const givers = items.flatMap((item): readonly TagGiver[] => {
    if (item.k === "props") {
      const given = item.fields.get(name)
      return given === undefined ? [] : [{ k: "props", given }]
    }
    if (!fieldNames(item.value.type, ctx).has(name)) return []
    const held = storedRecord(item.value, ctx)
    const own = recordOf(held, declsOf(ctx))?.fields.find((f) => f.name === name)
    return [{ k: "spread", term: item.term, held, own }]
  })
  let merged: MergedTag | undefined
  for (const giver of givers.slice(Math.max(0, givers.findLastIndex((g) => g.k === "props" || g.own?.optional !== true)))) {
    if (giver.k === "props") {
      merged = writesTag(giver.given.value, tag, ctx) ? "tag" : { text: arg(giver.given.doc), monadic: false }
      continue
    }
    const { held, own } = giver
    const constant = recordTags(held, ctx).get(name)
    if (constant !== undefined) {
      // A record with another constant has never the tag: that is right only where a later source gives the tag.
      merged = constant === tag ? "tag" : { text: NARROW_FAIL, monadic: true }
      continue
    }
    if (own === undefined) return refuseField(name, held, ctx)
    const read = `${giver.term}.${projName(name)}`
    const step = elementNarrowing(own.optional ? presentType(fieldValueType(own), ctx) : fieldValueType(own), kindOfTag(tag), ctx)
    if (!own.optional) {
      merged = step === undefined ? { text: read, monadic: false } : { text: step(read), monadic: true }
      continue
    }
    const payload = ctx.names.fresh("present")
    const before = merged === undefined ? { text: NARROW_FAIL, monadic: true } : merged === "tag" ? { text: tagTerm(tag), monadic: false } : merged
    const monadic = step !== undefined || before.monadic
    const lifted = (part: { readonly text: string; readonly monadic: boolean }): string => (monadic && !part.monadic ? `pure ${part.text}` : part.text)
    const present = lifted({ text: step === undefined ? payload : step(payload), monadic: step !== undefined })
    merged = { text: `(match ${read} with | some ${payload} => ${present} | none => ${lifted(before)})`, monadic }
  }
  if (merged === undefined) throw new Error(`ts-lean internal error: no source of the merge gives its tag ${name} (the checker rejects an object literal that misses a required property)`)
  if (merged === "tag") return []
  const { text, monadic } = merged
  return valueCheck(text, monadic ? (value) => value : undefined, tag, ctx)
}
