import type { TsirTag, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { variantName, unaliased } from "@ts-lean/tsir"
import type { LeanNames } from "./lean-names.ts"
import { isLeanDerivedName, mangleIdent } from "./names.ts"
import { TEXT_PIECE, TEXT_READ, TEXT_WHOLE, docCommentText, jsStringTerm, textElements, utf8Length } from "./print.ts"
import type { TypeDecls, UnionPlace } from "./types.ts"

/* Discriminated unions as Lean inductives (T-P0-29).
 *
 * A TSIR `union` declaration is a genuine sum: one constructor per variant,
 * carrying the variant's record (which does NOT contain the tag field; the
 * tag is the constructor). Before T-P0-29 a union was `abbrev … := TslValue`,
 * uninterpreted, and no function over a union was ever extracted. A union has
 * ONE inductive in a program, declared in `Shapes.lean` like the shape of a
 * record, and `Union_X` abbreviates it (`shapes.ts`, T-P6-295); only a
 * recursive one is an inductive of its module.
 *
 * Three helpers are emitted next to each inductive so that expression
 * emission never pattern-matches inline:
 *
 *   `Union_X.tsTag  : Union_X → JsString`            the tag (`x._tag`); `Bool` for a
 *                                                    boolean discriminant (`success`, T-P6-14)
 *   `Union_X.tsAs_V : Union_X → Option Record_V`     the narrowing to variant `V`
 *
 * and the constructor `Union_X.V (v : Record_V)` builds a value. A variant's
 * constructor is named by its tag (`variantName`: `true`/`false` for a boolean
 * tag). A tag that spells a name Lean declares with the inductive, and a helper
 * that a constructor spells, are spelled apart (`unionSpelling`, T-P2-93). */

type UnionDecl = Extract<TsirTypeDecl, { readonly k: "union" }>

export function unionOf(type: TsirType, decls: TypeDecls | undefined): UnionDecl | undefined {
  if (type.k !== "ref") return undefined
  const decl = decls?.get(type.decl)
  return decl?.k === "union" ? decl : undefined
}

/** The variant of `union` whose record the type is. */
export function variantIn(union: UnionDecl, type: TsirType): UnionDecl["variants"][number] | undefined {
  return type.k === "ref" ? union.variants.find((v) => v.record === type.decl) : undefined
}

const NO_CONSTANTS: ReadonlyMap<string, TsirTag> = new Map()
const constantsByRecord = new WeakMap<TypeDecls, { readonly size: number; readonly of: ReadonlyMap<string, ReadonlyMap<string, TsirTag>> }>()

/** The constants of a record type, by field name (EL-COMP-018): what every value of it has in a field its Lean record leaves out. Its
 * declaration says each, and a union with the record as a variant its tag (alone in a document older than `tsir/0.20`). Empty for any other
 * type. */
export function constantsOf(type: TsirType, decls: TypeDecls | undefined): ReadonlyMap<string, TsirTag> {
  if (type.k !== "ref" || decls === undefined) return NO_CONSTANTS
  let known = constantsByRecord.get(decls)
  // A table that gained a declaration is read again.
  if (known === undefined || known.size !== decls.size) {
    const of = new Map<string, Map<string, TsirTag>>()
    const says = (record: string, name: string, value: TsirTag): unknown => of.set(record, (of.get(record) ?? new Map<string, TsirTag>()).set(name, value))
    for (const decl of decls.values()) {
      if (decl.k === "record") for (const { name, value } of decl.constants ?? []) says(decl.id, name, value)
      else if (decl.k === "union") for (const { record, tag } of decl.variants) says(record, decl.tagField, tag)
    }
    constantsByRecord.set(decls, (known = { size: decls.size, of }))
  }
  return known.of.get(type.decl) ?? NO_CONSTANTS
}

/** The tag every value of a record has in the field `tagField` (T-P6-337): its own field when it is not optional and is a string or boolean
 * literal; or, when the record has no such field, its constant ({@link constantsOf}). The same rule as front `missingOnWidening`. */
export function tagOfRecord(record: Extract<TsirTypeDecl, { readonly k: "record" }>, tagField: string, decls: TypeDecls): TsirTag | undefined {
  const own = record.fields.find((f) => f.name === tagField)
  if (own !== undefined) return own.optional ? undefined : literalTag(own.type)
  return constantsOf({ k: "ref", decl: record.id }, decls).get(tagField)
}

/** The tags of `union` that a record can have whose tag is typed as several literals (T-P6-338), `{ _tag: k }` with `k: "A" | "B"` or
 * `{ ok: b }`: its value says which. `undefined` where a literal is the tag of no variant, and for any other record. */
export function tagsOfRecord(record: Extract<TsirTypeDecl, { readonly k: "record" }>, union: UnionDecl, decls: TypeDecls): readonly TsirTag[] | undefined {
  const own = record.fields.find((f) => f.name === union.tagField)
  if (own === undefined || own.optional) return undefined
  const type = unaliased(own.type, decls)
  const named = type.k === "ref" ? decls.get(type.decl) : undefined
  const tags: readonly TsirTag[] = type.k === "bool" ? [true, false] : named?.k === "enum" ? named.members : []
  return tags.length > 0 && tags.every((tag) => union.variants.some((v) => v.tag === tag)) ? tags : undefined
}

/** The tag a type says: a string or a boolean literal. */
export const literalTag = (type: TsirType): TsirTag | undefined => (type.k === "lit" && typeof type.value !== "number" ? type.value : undefined)

/** A REFERENCE to the union: qualified by its module (`LeanNames.ref`, T-P2-55). */
const unionRef = (names: LeanNames, union: UnionDecl): string => names.ref(union.id, "union")

const tsTagSuffix = "tsTag"

/** How one union spells the declarations under its name, unmangled: each variant's constructor, the tag function and
 * each variant's narrowing. */
interface UnionSpelling {
  readonly ctors: ReadonlyMap<TsirTag, string>
  readonly tagFn: string
  readonly asFns: ReadonlyMap<TsirTag, string>
}

const spellings = new WeakMap<UnionDecl, UnionSpelling>()

/** The declarations under a union's name, pairwise distinct (T-P2-93). A constructor is its tag, unless the tag spells
 * a name Lean declares with the inductive ({@link isLeanDerivedName}); the tag function is `tsTag` and the narrowing to
 * `V` is `tsAs_V`, unless a constructor spells it. A name spelled apart takes the first of `n'`, `n''`, … that no tag,
 * no constructor and no other helper spells. A union none of whose tags spells such a name keeps the text it had,
 * since its tags are distinct and `tsTag` is no `tsAs_V`. The names do not depend on the order of the variants: every
 * declaration of one union has them (T-P6-295). */
function unionSpelling(union: UnionDecl): UnionSpelling {
  const known = spellings.get(union)
  if (known !== undefined) return known
  const variants = sortedVariants(union)
  const tags = variants.map((v) => variantName(v.tag))
  const taken = new Set(tags)
  // No name Lean derives ends in `'`, so a primed name is never one of them.
  const fresh = (base: string): string => {
    let name = `${base}'`
    while (taken.has(name)) name += "'"
    taken.add(name)
    return name
  }
  const ctorList = tags.map((tag) => (isLeanDerivedName(tag) ? fresh(tag) : tag))
  const ctorSet = new Set(ctorList)
  const natural = [tsTagSuffix, ...tags.map((tag) => `tsAs_${tag}`)]
  for (const name of natural) taken.add(name)
  const helper = (name: string): string => (ctorSet.has(name) ? fresh(name) : name)
  const spelling: UnionSpelling = {
    ctors: new Map(variants.map((v, i) => [v.tag, ctorList[i]!])),
    tagFn: helper(tsTagSuffix),
    asFns: new Map(variants.map((v, i) => [v.tag, helper(natural[i + 1]!)])),
  }
  spellings.set(union, spelling)
  return spelling
}

/** The variants of a union in the order of their tags, which a TypeScript union does not fix. */
export const sortedVariants = (union: UnionDecl): UnionDecl["variants"] => [...union.variants].sort((a, b) => (variantName(a.tag) < variantName(b.tag) ? -1 : 1))

const tagFnIdent = (union: UnionDecl): string => mangleIdent(unionSpelling(union).tagFn)
const spelled = (names: ReadonlyMap<TsirTag, string>, union: UnionDecl, tag: TsirTag): string => {
  const name = names.get(tag)
  if (name === undefined) throw new Error(`ts-lean internal error: ${String(tag)} is not a tag of the union ${union.name}`)
  return mangleIdent(name)
}
const asSuffix = (union: UnionDecl, tag: TsirTag): string => spelled(unionSpelling(union).asFns, union, tag)
/** The constructor of variant `tag`, unqualified (the codec's matches and decoder name it too). */
export const ctorIdent = (union: UnionDecl, tag: TsirTag): string => spelled(unionSpelling(union).ctors, union, tag)

/** A tag as a Lean term of the union's tag type: a `JsString`, or a `Bool` (`_root_`-qualified: inside the union's own
 * namespace `true` would also name its constructor). A text that is written as a list is a function of its own: a codec, a tag function and an encoder
 * each have the tags of a whole type in one definition, and Lean ends at some 3700 elements in one (`literal-size.ts#BUILT_WHOLE`, T-P6-820). It is in
 * pieces of `longest` bytes: larger ones are faster to elaborate and slower to compute, so they are for a tag that no run of a constant reads. */
export function tagTerm(tag: TsirTag, longest = typeof tag === "string" && utf8Length(tag) > TEXT_READ ? TEXT_WHOLE : TEXT_PIECE): string {
  if (typeof tag !== "string") return `_root_.Bool.${tag}`
  const text = jsStringTerm(tag, longest)
  return textElements(tag, longest) > 1 ? `(TsLean.piece fun _ => ${text})` : text
}
/** The Lean type of a union's tags (the result of `tsTag`): its tags are all strings or all booleans (EL-COMP-005 §3). */
const tagType = (union: UnionDecl): string => (typeof union.variants[0]?.tag === "boolean" ? "Bool" : "TsLean.JsString")

/** The constructor of variant `tag`: `<Root>.<M>.Union_X.V` (a reference). */
export const ctorName = (names: LeanNames, union: UnionDecl, tag: TsirTag): string => `${unionRef(names, union)}.${ctorIdent(union, tag)}`
/** The tag function of the union (a reference). */
export const tagFnName = (names: LeanNames, union: UnionDecl): string => `${unionRef(names, union)}.${tagFnIdent(union)}`
/** The narrowing function to variant `tag` (a reference). */
export const asFnName = (names: LeanNames, union: UnionDecl, tag: TsirTag): string => `${unionRef(names, union)}.${asSuffix(union, tag)}`

/** Every name declared under the union's own that the emission writes: its constructors, `tsTag` and the narrowings. */
export const unionMemberIdents = (union: UnionDecl): readonly string[] => [
  ...union.variants.map((v) => ctorIdent(union, v.tag)),
  tagFnIdent(union),
  ...union.variants.map((v) => asSuffix(union, v.tag)),
]

/** The place of a union that is an inductive of its module. */
const modulePlace = (names: LeanNames, union: UnionDecl): UnionPlace => ({ name: names.site(union.id, "union"), ref: unionRef(names, union), typeOf: (type) => names.ref((type as { readonly decl: string }).decl, "record"), derive: false })
const recordAt = (place: UnionPlace, variant: UnionDecl["variants"][number]): string => place.typeOf({ k: "ref", decl: variant.record })

/** The line of {@link unionInductiveLines} that declares the union (after its doc comment). */
export const UNION_SITE_LINE = 1

/** The `inductive` declaration lines (no `mutual` wrapper). `indent` prefixes
 * every line, so the same text serves inside a `mutual` block. */
export function unionInductiveLines(names: LeanNames, union: UnionDecl, indent = "", place = modulePlace(names, union)): readonly string[] {
  return [
    `${indent}/-- \`${docCommentText(union.name)}\`: tagged union (tag \`${docCommentText(union.tagField)}\`), one constructor per variant (T-P0-29). -/`,
    `${indent}inductive ${place.name} where`,
    ...union.variants.map((v) => `${indent}  | ${ctorIdent(union, v.tag)} (v : ${recordAt(place, v)})`),
  ]
}

/** How the helpers spell the one-component names they mention inside the union's own namespace (T-P2-79). `def
 * Union_X.f` opens the namespace `Union_X`, where a bare identifier that is one of the union's constructors resolves to
 * that constructor: a variant tagged `v` turned the binder of `| .v v => some v` into the constructor (`Not enough
 * arguments to 'v'`), and tags `Option`, `some` and `none` captured the type and the arms. `binder` is the first of
 * `v`, `v'`, `v''`, … that no constructor spells; the others are `_root_`-qualified exactly when a constructor spells
 * them, so a union whose constructors shadow nothing keeps its text. A dotted name (`TsLean.JsString`, a reference
 * under the Lean root) still resolves to the global declaration when its head is a constructor: the test pins it. */
function helperScope(union: UnionDecl): { readonly binder: string; readonly option: string; readonly some: string; readonly none: string } {
  const ctors = new Set(unionSpelling(union).ctors.values())
  let binder = "v"
  while (ctors.has(binder)) binder += "'"
  const rooted = (name: string, root: string): string => (ctors.has(name) ? root : name)
  return { binder, option: rooted("Option", "_root_.Option"), some: rooted("some", "_root_.Option.some"), none: rooted("none", "_root_.Option.none") }
}

/** The helper definitions that follow the inductive (or its `mutual` block):
 * declared under the union's own name, every type they mention qualified. */
export function unionHelperLines(names: LeanNames, union: UnionDecl, place = modulePlace(names, union)): readonly string[] {
  const { binder, option, some, none } = helperScope(union)
  const lines: string[] = [
    `def ${place.name}.${tagFnIdent(union)} : ${place.ref} → ${tagType(union)}`,
    ...union.variants.map((v) => `  | .${ctorIdent(union, v.tag)} _ => ${tagTerm(v.tag)}`),
  ]
  for (const v of union.variants) {
    lines.push(
      `def ${place.name}.${asSuffix(union, v.tag)} : ${place.ref} → ${option} ${recordAt(place, v)}`,
      `  | .${ctorIdent(union, v.tag)} ${binder} => ${some} ${binder}`,
      ...(union.variants.length > 1 ? [`  | _ => ${none}`] : []),
    )
  }
  return lines
}
