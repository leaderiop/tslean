import { canonicalJson } from "./shared-types.ts"
import type { TsirField, TsirModule, TsirTag, TsirType, TsirTypeDecl, TypeId } from "./schema.ts"

export type RecordDecl = Extract<TsirTypeDecl, { readonly k: "record" }>
export type UnionDecl = Extract<TsirTypeDecl, { readonly k: "union" }>
export type EnumDecl = Extract<TsirTypeDecl, { readonly k: "enum" }>
export type TypeofUnionDecl = Extract<TsirTypeDecl, { readonly k: "typeofUnion" }>

/** A declaration source: a map by id, or anything with `resolve(id)`. */
export type DeclTable = ReadonlyMap<string, TsirTypeDecl> | { readonly resolve: (id: string) => TsirTypeDecl | undefined }

export type Resolved =
  | { readonly k: "type"; readonly ty: Exclude<TsirType, { readonly k: "ref" }> }
  | { readonly k: "decl"; readonly ty: Extract<TsirType, { readonly k: "ref" }>; readonly decl: RecordDecl | UnionDecl | EnumDecl | TypeofUnionDecl }
  | { readonly k: "unresolved"; readonly reason: "unknown-id" | "alias-cycle"; readonly detail: string }

/** A key every value of a record has and its declaration leaves out, with its value: a constant of the record, or the `tagField` of a union
 * and the tag that the record is the variant of. */
export interface VariantTag {
  readonly field: string
  readonly tag: TsirTag
}

export interface TypeTable {
  /** Follows alias chains of any length; never returns an alias. An alias whose target is structural
   *  resolves to `{ k: "type" }`; one ending at a record/union/enum/typeofUnion resolves to `{ k: "decl" }` whose
   *  `ty` is the ref naming THAT declaration (not the first alias). */
  resolve(ty: TsirType): Resolved
  /** The raw declaration of an id (aliases included), or undefined. */
  decl(id: TypeId | string): TsirTypeDecl | undefined
  /** What a value of the record `id` has beside its fields, once each: its constants, and its tag in each union that has it as a variant.
   *  `undefined` when the table is only a resolver by id: it cannot say whether a union has the record. */
  variantTags(id: TypeId | string): readonly VariantTag[] | undefined
}

/** A table is a resolver only when its `resolve` is a function: a map that carries another `resolve` value is a map. */
const lookup = (decls: DeclTable, id: string): TsirTypeDecl | undefined =>
  "resolve" in decls && typeof decls.resolve === "function" ? decls.resolve(id) : (decls as ReadonlyMap<string, TsirTypeDecl>).get(id)

/** Normalise a `Map`, a `{ resolve }` object or a plain iterable of declarations
 * (indexed by `id`) to one lookup function. */
const toDeclTable = (decls: DeclTable | Iterable<TsirTypeDecl>): DeclTable => {
  if (decls instanceof Map) return decls
  if (typeof (decls as { readonly resolve?: unknown }).resolve === "function") return decls as DeclTable
  const byId = new Map<string, TsirTypeDecl>()
  for (const decl of decls as Iterable<TsirTypeDecl>) byId.set(decl.id, decl)
  return byId
}

const followAliases = (decls: DeclTable, ty: TsirType): Resolved => {
  if (ty.k !== "ref") return { k: "type", ty: ty as Exclude<TsirType, { readonly k: "ref" }> }
  const seen = new Set<string>()
  let current = ty
  let chain = ty.decl as string
  for (;;) {
    if (seen.has(current.decl)) return { k: "unresolved", reason: "alias-cycle", detail: chain }
    seen.add(current.decl)
    const decl = lookup(decls, current.decl)
    if (decl === undefined) return { k: "unresolved", reason: "unknown-id", detail: current.decl }
    if (decl.k !== "alias") return { k: "decl", ty: current, decl }
    if (decl.target.k !== "ref") return { k: "type", ty: decl.target as Exclude<TsirType, { readonly k: "ref" }> }
    chain += ` -> ${decl.target.decl}`
    current = decl.target
  }
}

export function typeTable(decls: DeclTable | Iterable<TsirTypeDecl>): TypeTable {
  const table = toDeclTable(decls)
  // Read when first asked for: most tables never are.
  let tags: ReadonlyMap<string, readonly VariantTag[]> | undefined
  return {
    resolve: (ty) => followAliases(table, ty),
    decl: (id) => lookup(table, id),
    variantTags: (id) => (table instanceof Map ? ((tags ??= variantTagsOf(table)).get(id) ?? []) : undefined),
  }
}

function variantTagsOf(decls: ReadonlyMap<string, TsirTypeDecl>): ReadonlyMap<string, readonly VariantTag[]> {
  const out = new Map<string, VariantTag[]>()
  for (const decl of decls.values()) if (decl.k === "record" && decl.constants !== undefined) out.set(decl.id, decl.constants.map(({ name, value }) => ({ field: name, tag: value })))
  for (const decl of decls.values()) {
    if (decl.k !== "union") continue
    for (const { record, tag } of decl.variants) {
      const known = out.get(record)
      if (known === undefined) out.set(record, [{ field: decl.tagField, tag }])
      else if (!known.some((own) => own.field === decl.tagField && own.tag === tag)) known.push({ field: decl.tagField, tag })
    }
  }
  return out
}

/** Union of every module's `types`. The same id declared twice with different content is a front-end
 *  bug: throws `Error("tsir decls: type id <id> is declared twice with different content")`. */
export function programTypeTable(modules: ReadonlyArray<TsirModule>): TypeTable {
  const byId = new Map<string, TsirTypeDecl>()
  for (const module of modules) {
    for (const decl of module.types) {
      const existing = byId.get(decl.id)
      if (existing !== undefined && canonicalJson(existing) !== canonicalJson(decl)) {
        throw new Error(`tsir decls: type id ${decl.id} is declared twice with different content`)
      }
      byId.set(decl.id, decl)
    }
  }
  return typeTable(byId)
}

export const PRIMITIVE_KINDS: ReadonlySet<TsirType["k"]> = new Set(["num", "bigint", "str", "bool", "undef", "null", "void", "lit"])

/** `throughOption` (default false): an option of a primitive is primitive too (exact.ts's reading). */
export function isPrimitiveType(type: TsirType | undefined, options?: { readonly throughOption?: boolean }): boolean {
  if (type === undefined) return false
  if (PRIMITIVE_KINDS.has(type.k)) return true
  return (options?.throughOption ?? false) && type.k === "option" && isPrimitiveType(type.some, options)
}

/** The non-alias declaration a type names through any alias chain; undefined for a structural type,
 *  an unknown id or an alias-only cycle. (= typeTable(decls).resolve, projected.) */
export function resolveDecl(type: TsirType, decls: DeclTable): TsirTypeDecl | undefined {
  const resolved = followAliases(decls, type)
  return resolved.k === "decl" ? resolved.decl : undefined
}

/** A type with alias refs resolved: the structural target, or the ref of the final declaration.
 *  An unresolved ref is returned unchanged. */
export function unaliased(type: TsirType, decls: DeclTable): TsirType {
  const resolved = followAliases(decls, type)
  return resolved.k === "unresolved" ? type : resolved.ty
}

/** The type whose operations a value of `type` has: the primitive type of a literal (`"xyz"` is a `string`, `1` a `number`) and
 *  of a union of string literals (an enum declaration), any other type itself, aliases followed. The checker gives a value its
 *  narrowest type and Lean holds it at the primitive's carrier, so an operation that depends on what its operand is asks this,
 *  never the kind of the operand's own type (T-P6-228). */
export function baseTypeOf(type: TsirType, decls: DeclTable): TsirType {
  const resolved = followAliases(decls, type)
  if (resolved.k === "decl") return resolved.decl.k === "enum" ? { k: "str" } : resolved.ty
  const own = resolved.k === "unresolved" ? type : resolved.ty
  if (own.k !== "lit") return own
  return typeof own.value === "string" ? { k: "str" } : typeof own.value === "number" ? { k: "num" } : { k: "bool" }
}

/** The type of what an iteration of a value of `type` gives (`for…of`, a spread): the element of an array or a set, the pair
 *  `[key, value]` of a map, a string of a string's code points. `undefined` for any other value. */
export function iteratedElementOf(type: TsirType, decls: DeclTable): TsirType | undefined {
  const base = baseTypeOf(type, decls)
  if (base.k === "array" || base.k === "set") return base.elem
  if (base.k === "map") return { k: "tuple", elems: [base.key, base.value], readonly: false }
  return base.k === "str" ? base : undefined
}

/** The type of an element of `receiver` read by its index, an option of a receiver looked through (`xs?.[i]`): an array's
 *  element, a string's one-unit string (a `string`, whatever literal the receiver is); undefined for any other receiver. */
export function indexedElementOf(receiver: TsirType, decls: DeclTable): TsirType | undefined {
  const resolved = unaliased(receiver, decls)
  const base = baseTypeOf(resolved.k === "option" ? resolved.some : resolved, decls)
  return base.k === "array" ? base.elem : base.k === "str" ? base : undefined
}

export function recordOf(type: TsirType | undefined, decls: DeclTable): RecordDecl | undefined {
  if (type === undefined) return undefined
  const decl = resolveDecl(type, decls)
  return decl?.k === "record" ? decl : undefined
}

/** A record, or a union's variant records (in variant order); [] otherwise. */
export function recordsOf(type: TsirType, decls: DeclTable): readonly RecordDecl[] {
  const decl = resolveDecl(type, decls)
  if (decl?.k === "record") return [decl]
  if (decl?.k === "union") return decl.variants.flatMap((v) => recordsOf({ k: "ref", decl: v.record }, decls))
  return []
}

/** What every value of the record has: the fields the record holds, and its constants (EL-COMP-018). */
export const allFields = (record: RecordDecl): readonly TsirField[] =>
  record.constants === undefined ? record.fields : [...record.fields, ...record.constants.map(({ name, value }): TsirField => ({ name, type: { k: "lit", value }, optional: false }))]

/** A record field as the value it holds: an optional field that is not already an option is `option(type, undef)`. */
export function fieldValueType(field: { readonly type: TsirType; readonly optional: boolean }): TsirType {
  return field.optional && field.type.k !== "option" ? { k: "option", some: field.type, none: "undef" } : field.type
}
