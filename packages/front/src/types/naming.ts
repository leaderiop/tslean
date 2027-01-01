import type { Diagnostic } from "@ts-lean/tsir"
import { holdsUnknown } from "../unknown-holders.ts"
import { UNKNOWN_TYPE, canonicalJson, declEdges, declarationGroups, structuralName as namedByContent, someType } from "@ts-lean/tsir"
import type { TsirConstantField, TsirTag, TsirType, TsirTypeDecl, TsirField, TsirVariant, TypeId } from "@ts-lean/tsir"
import type { CheckerAdapter, Node, SourceFile, SymbolRef } from "../tsapi.ts"
import { certain, SyntaxKind } from "../tsapi.ts"
import { isEsDeclaration, isEsLibraryPath } from "../origin.ts"
import { isPrimitiveIdentityType } from "../ownership/identity.ts"
import { accessorRefusal } from "../ownership/realm.ts"
import { refuse } from "../diagnostics.ts"
import { noteRecord } from "./declared-values.ts"
import { caches, declarations, mapType, noteDeclSite } from "./context.ts"
import type { CheckerType, TypeMapContext } from "./context.ts"
import { isDiagnostic, typeDiagnostic } from "./codes.ts"
import { exactPropertyName, exactStringLiteralOf } from "./exact-text.ts"
import { declaredTypeNames, memberText, privateNameOf, symbolKeyOf } from "./names.ts"
import { unionMembers } from "./substitution.ts"

/** The absent values (`undefined`, `null`) a mapped type can hold as a VALUE
 * (`void` is `undefined`). */
export function absentKinds(type: TsirType): ReadonlySet<"undef" | "null"> {
  switch (type.k) {
    case "undef":
    case "void":
      return new Set<"undef" | "null">(["undef"])
    case "null":
      return new Set<"undef" | "null">(["null"])
    case "option": {
      const kinds = new Set(absentKinds(type.some))
      if (type.none === "both") {
        kinds.add("undef")
        kinds.add("null")
      } else kinds.add(type.none)
      return kinds
    }
    default:
      return new Set()
  }
}

/** What the type parameter `type` is bound to in the instance being lowered; `undefined` of any other type. */
export function boundType(ctx: TypeMapContext, type: CheckerType): TsirType | undefined {
  if (ctx.typeBindings === undefined || !ctx.adapter.typeFacts(type).has("typeParameter")) return undefined
  const symbol = certain(() => ctx.adapter.typeSymbol(type))
  return symbol === undefined ? undefined : ctx.typeBindings.get(ctx.adapter.symbolId(symbol))
}

/** The nils that the members of `type` have and its union does not list (T-P6-265): those of the argument of a type parameter, and the
 * `undefined` within a `NoInfer` (its `null` is found with its other members, {@link unionMembers}). The checker's type of `f?: T` is
 * `T | undefined`, which says nothing of them. An indexed access and a conditional type hide theirs too, and are refused (TSL-E116, TSL-E105): a
 * rule that admits one has to look into it here, or its `null` becomes a missing key. */
export function hiddenNils(ctx: TypeMapContext, type: CheckerType): ReadonlySet<"undef" | "null"> {
  return new Set(certain(() => ctx.adapter.unionParts(type)).flatMap((part) => {
    const within = ctx.adapter.typeFacts(part).has("substitution")
    return unionMembers(ctx.adapter, part).flatMap((member): readonly ("undef" | "null")[] => {
      if (within && ctx.adapter.typeFacts(member).has("undefined")) return ["undef"]
      const bound = boundType(ctx, member)
      return bound === undefined ? [] : [...absentKinds(bound)]
    })
  }))
}

export const capitalize = (s: string): string => (s === "" ? s : s.charAt(0).toUpperCase() + s.slice(1))

/** How many characters of its parts a synthesized name spells at most. */
const READABLE = 64

/** The readable part of a synthesized name, and whether it spells all of the parts. */
export interface ReadableName {
  readonly spelled: string
  readonly whole: boolean
}

/** The one spelling of what the program writes (names of fields, constants, members of an enum) in the name of a synthesized declaration
 * (SUB-R-154 discipline: the same shape always yields the same name; never a checker type id): `kind`, then the identifier-like words of
 * the parts, as many as {@link READABLE} characters hold. Any other character is left out: a name is part of an id, whose separator is `#`,
 * and of a Lean identifier, and it is written wherever the declaration is named. So the text tells declarations apart only where it is
 * `whole`, and only as far as a concatenation does: the digest of the structure ({@link structuralName}) does in every case. */
export function synthesizedName(kind: string, parts: readonly string[]): ReadableName {
  let [spelled, room, whole] = [kind, READABLE, true]
  for (const part of parts) {
    const words = part.match(/[\p{ID_Continue}$]+/gu) ?? []
    whole &&= words[0] === part
    for (const word of words) {
      if (word.length > room) return { spelled, whole: false }
      spelled += capitalize(word)
      room -= word.length
    }
  }
  return { spelled, whole }
}

/** The repository-relative file of a declaration, or `undefined` when the file
 * is not under the repository root: a type id names its module by a relative
 * path (`RelPath` forbids an absolute one), so such a file has no id (C09.18). */
export function relativeDeclFile(ctx: TypeMapContext, sourceFile: SourceFile): string | undefined {
  const root = ctx.repoRoot.endsWith("/") ? ctx.repoRoot : `${ctx.repoRoot}/`
  return sourceFile.fileName.startsWith(root) ? sourceFile.fileName.slice(root.length) : undefined
}

/** The id of the declaration `name` of `sourceFile`: a file outside the repository
 * root is refused with a located TSL-E116 at `at`, never given an absolute-path id
 * (the one id constructor: there is no throwing variant). */
export function declIdOrRefusal(ctx: TypeMapContext, sourceFile: SourceFile, name: string, at: Node): TypeId | Diagnostic {
  const file = relativeDeclFile(ctx, sourceFile)
  if (file === undefined) {
    return typeDiagnostic(ctx, "TSL-E116", at, `${name} is declared in a file outside the repository root, so it has no declaration id`)
  }
  return `t:${file}#${name}`
}

/** The property names preferred as a discriminant. */
export const CONVENTIONAL_TAGS: readonly string[] = ["_tag", "kind", "type"]

/** THE identity of an anonymous record (T-CHK-11, C09.9): its fields ordered by
 * name, each `(name, mapped type, optional, admitsUndefined)` with the mapped type compared
 * structurally (a `ref` by declaration id, so a nested anonymous record by its
 * own identity; `readonly` is part of an array's or tuple's type), plus the
 * exactness flag, and the constants it leaves out, where its name does not say them ({@link unsaid}). Two
 * anonymous types share a declaration iff their names and their keys are equal. */
function recordKey(fields: readonly TsirField[], exact: boolean, constants: readonly TsirConstantField[]): string {
  const sorted = [...fields].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  return canonicalJson({ exact, fields: sorted.map((f) => (f.admitsUndefined === true ? [f.name, f.type, f.optional, true] : [f.name, f.type, f.optional])), constants: constants.length === 0 ? undefined : constants })
}

/** The constants of a record ({@link constantFields}), for its key, unless the name says them: `RecordFailed` is `_tag: "Failed"` alone.
 * `{ k: "a"; n: number }`, `{ kind: "a"; n: number }` (T-P6-305) and `{ k: "A"; n: number }` have one name and hold one field, and the
 * record must say which constant a value has; so has `{ _tag: "N"; n: number }` the name of `{ n: number }`. */
function unsaid(kind: string, fields: readonly TsirField[], constants: readonly TsirConstantField[]): readonly TsirConstantField[] {
  const [only, ...others] = constants
  if (only === undefined || others.length > 0) return constants
  if (only.name !== CONVENTIONAL_TAGS[0] || typeof only.value !== "string" || only.value !== capitalize(only.value)) return constants
  const name = synthesizedName(kind, [only.value])
  return !name.whole || name.spelled === synthesizedName(kind, fields.map((f) => f.name).sort()).spelled ? constants : []
}

/** A synthesized declaration's name: the readable part, and what tells its content apart. */
export const structuralName = (base: ReadableName, key: string): string => namedByContent(base.spelled, key)

/** The id and name of the anonymous record with these fields, or a refusal when
 * the id would be an existing, different declaration (a digest collision: never merged). */
export function anonymousRecordIdentity(
  ctx: TypeMapContext,
  kind: "Record" | "Merged" | "Services",
  parts: readonly string[],
  fields: readonly TsirField[],
  at: Node,
  constants: readonly TsirConstantField[] = [],
): { readonly id: TypeId; readonly name: string } | Diagnostic {
  const name = structuralName(synthesizedName(kind, parts), recordKey(fields, true, unsaid(kind, fields, constants)))
  const id = declIdOrRefusal(ctx, ctx.sourceFile, name, at)
  if (isDiagnostic(id)) return id
  const existing = caches(ctx).decls.get(id)
  if (existing !== undefined && !(existing.k === "record" && recordKey(existing.fields, existing.exact, existing.constants ?? []) === recordKey(fields, true, constants))) {
    return typeDiagnostic(ctx, "TSL-E108", at, `${name}: two different structural types have the same identity digest`)
  }
  return { id, name }
}

/** The one way an anonymous record is registered: by {@link recordKey}. The first
 * registration of a key wins and every later one with an equal key is that
 * declaration. Also the services record of an Effect requirement set (T-CHK-11):
 * its fields are the port keys, each typed by the port's operations record. */
export function registerAnonymousRecord(
  ctx: TypeMapContext,
  kind: "Record" | "Merged" | "Services",
  parts: readonly string[],
  fields: readonly TsirField[],
  at: Node,
  constants: readonly TsirConstantField[] = [],
): { readonly id: TypeId } | Diagnostic {
  const identity = anonymousRecordIdentity(ctx, kind, parts, fields, at, constants)
  if (isDiagnostic(identity)) return identity
  if (!caches(ctx).decls.has(identity.id)) {
    caches(ctx).decls.set(identity.id, { k: "record", id: identity.id, name: identity.name, fields, exact: true, ...(constants.length === 0 ? {} : { constants }) })
  }
  noteRecord(ctx.adapter, identity.id, fields)
  noteDeclSite(ctx, identity.id, at)
  return { id: identity.id }
}

/** THE identity of a synthesized declaration whose readable name is a concatenation (`Enum` + members, `<alias>` + tag),
 * which is not injective (`"a" | "bC"` and `"aB" | "c"` both spell `EnumABC`; tags `a` and `A` both spell `ShA`; T-P2-51).
 * The readable `base` is kept when it is whole, no user declaration of the module spells it, no name in `pending` (chosen but not yet
 * registered) is it, and its id is free or holds the declaration `owns` accepts (the same shape, registered before). Any
 * other case takes the structural name `base-<digest of key>`, which no TypeScript identifier spells and which is a
 * function of the shape alone; a different declaration already at THAT id is a digest collision, refused TSL-E108. */
export function synthesizedIdentity(
  ctx: TypeMapContext,
  base: ReadableName,
  key: string,
  owns: (existing: TsirTypeDecl) => boolean,
  pending: ReadonlySet<string>,
  at: Node,
): { readonly id: TypeId; readonly name: string } | Diagnostic {
  if (base.whole && !declaredTypeNames(ctx.sourceFile).has(base.spelled) && !pending.has(base.spelled)) {
    const id = declIdOrRefusal(ctx, ctx.sourceFile, base.spelled, at)
    if (isDiagnostic(id)) return id
    const existing = caches(ctx).decls.get(id)
    if (existing === undefined || owns(existing)) return { id, name: base.spelled }
  }
  const name = structuralName(base, key)
  const id = declIdOrRefusal(ctx, ctx.sourceFile, name, at)
  if (isDiagnostic(id)) return id
  const existing = caches(ctx).decls.get(id)
  if (existing !== undefined && !owns(existing)) {
    return typeDiagnostic(ctx, "TSL-E108", at, `${name}: two different structural types have the same identity digest`)
  }
  return { id, name }
}

/** Records `union` as a union every member type literal of `members` is a variant of (`memberUnions`, T-P2-82). */
export function registerMemberUnion(ctx: TypeMapContext, members: readonly CheckerType[], union: TypeId): void {
  for (const member of members) {
    const key = memberKey(ctx, member)
    if (key === undefined) continue
    const known = caches(ctx).memberUnions.get(key) ?? []
    if (!known.includes(union)) caches(ctx).memberUnions.set(key, [...known, union])
  }
}

/** The key of a type in `memberUnions`: the id of its own checker symbol (a type literal's), when it has one. */
export function memberKey(ctx: TypeMapContext, type: CheckerType): number | undefined {
  // A panic refuses (`certain`), never a fall back to the shape rule. The name keeps the line's text unique (the panic sweep
  // keys a wrap by its text, lower-panic.test.ts).
  const literalSymbol = certain(() => ctx.adapter.typeSymbol(type))
  return literalSymbol === undefined ? undefined : ctx.adapter.symbolId(literalSymbol)
}

/** True when the union `unionId` is registered with the record `record` as its variant `tag`: the record a re-mapping of
 * that named union may keep (T-P2-51). */
export function isVariantOf(ctx: TypeMapContext, unionId: TypeId, tag: TsirTag, record: TypeId): boolean {
  const union = caches(ctx).decls.get(unionId)
  return union?.k === "union" && union.variants.some((v) => v.tag === tag && v.record === record)
}

/** Registers the variant records of a mapped union. A named union's record overwrites only its own earlier one (a
 * re-mapping); a record id that a different declaration took while the union's members mapped (a nested mapping of another
 * named union, or a synthesized enum) is refused TSL-E108, never overwritten (T-P2-51). An unnamed union's records are
 * structural: the first registration of a key wins. Nothing is written when the result is a refusal. */
export function registerVariantRecords(
  ctx: TypeMapContext,
  namedId: TypeId | undefined,
  variants: readonly TsirVariant[],
  memberDecls: readonly TsirTypeDecl[],
  at: Node,
  memberSites: readonly Node[],
): Diagnostic | undefined {
  if (namedId !== undefined) {
    for (const [index, decl] of memberDecls.entries()) {
      const existing = caches(ctx).decls.get(decl.id)
      if (existing !== undefined && !isVariantOf(ctx, namedId, variants[index]!.tag, decl.id)) {
        return typeDiagnostic(ctx, "TSL-E108", at, `${decl.name}: the variant record's name was taken by another declaration while the union mapped`)
      }
    }
  }
  for (const [index, decl] of memberDecls.entries()) {
    if (decl.k === "record") noteRecord(ctx.adapter, decl.id, decl.fields)
    if (namedId !== undefined || !caches(ctx).decls.has(decl.id)) caches(ctx).decls.set(decl.id, decl)
    // The member node of the union's own statement is the record's site for good, as the statement is the union's: a use before
    // it that mapped the union on demand is no earlier site (T-P6-154).
    const site = memberSites[index] ?? at
    noteDeclSite(ctx, decl.id, site, namedId !== undefined && site !== at)
    caches(ctx).reservedNames.delete(decl.name)
  }
  return undefined
}

/** A checker property as the mapper reads it: its name and its optionality. */
export const propertyShape = (adapter: CheckerAdapter, prop: SymbolRef): { readonly name: string; readonly optional: boolean } => ({
  name: adapter.symbolName(prop),
  optional: adapter.symbolFacts(prop).has("optional"),
})

/** The record field of the property `prop` of type `propType`, which `mapPropertyField` mapped to `type`. The field's type has lost
 * the `undefined` of an optional property, so the marker keeps what the checker says of it: whether the key may be there and
 * hold `undefined` (T-P6-277). A field typed `unknown` says so by its type and carries none. */
export function recordField(ctx: TypeMapContext, name: string, type: TsirType, prop: SymbolRef, propType: CheckerType): TsirField {
  const { optional } = propertyShape(ctx.adapter, prop)
  const admits = optional && (certain(() => ctx.adapter.admitsUndefined(propType)) || hiddenNils(ctx, propType).has("undef"))
  return admits ? { name, type, optional, admitsUndefined: true } : { name, type, optional }
}

/** Maps one property as a record field. Optional properties carry
 * `| undefined` in their declared type even under exactOptionalPropertyTypes
 * (the checker adds it); v0 keeps optional-ness on the field flag alone, so
 * the nullable arm is stripped — and an optional field whose remaining type
 * is a record ref stays wrapped in an option so absence stays observable. */
export function mapPropertyField(
  ctx: TypeMapContext,
  prop: { readonly name: string; readonly optional: boolean },
  propType: CheckerType,
  at: Node,
  depth: number,
  unknownField = true,
): TsirType | Diagnostic {
  const optional = prop.optional
  // A field typed `unknown`, required or optional (`x?: unknown` is `unknown`, whose non-nullable part is `{}`), is the
  // carrier `TsLean.Unknown` in that field: the record stores the value and passes it through (T-P0-46, the passthrough
  // slice of H-14's one construct; T-P0-79 admitted the required field of an anonymous record first). An optional one is
  // the carrier under the field's own flag (`Option TsLean.Unknown`, `none` = the key is absent): a key present with
  // `undefined` is `some` of the carrier's `undefined`, so the record keeps the difference that
  // `exactOptionalPropertyTypes` cannot remove from `unknown` (its value type already admits `undefined`). What the program does with such a record (built, passed,
  // returned, read field by field) is the uses pass's judgement (`lower/unknown-uses.ts`): a read of an optional
  // `unknown` field, and every use of the value that does not inspect it, stay TSL-E101 there. `unknownField` is false
  // where the record is no plain record (a generic instance, a data class, a record class) or the ES library declares
  // the field or none spells it (`Error`'s `cause`, a mapped type's property, `passthroughField`): TSL-E101 at the type.
  if (ctx.adapter.typeFacts(propType).has("unknown")) {
    if (unknownField) return UNKNOWN_TYPE
    return typeDiagnostic(ctx, "TSL-E101", at, `\`unknown\` in field \`${prop.name}\` of a generic instance, a class, a built-in or a mapped type: a stored \`unknown\` value is passed through only in a field a plain record of the program declares (an interface, an alias or an object type)`)
  }
  // An optional field is mapped without its `undefined`. The one exception is an alias that spells its members beside it (`x?: M`
  // with `type M = A | B | undefined`, T-P6-139): stripped, it is bare members with no name, which find no declaration while the
  // union of `M` is in flight (TSL-E118), so `M` is mapped as it stands. When the stripped type has a name of its own (the alias
  // `U` in `Maybe<U>`, or an enum, whose union carries the enum's symbol as its alias), that name is the declaration, and `M`
  // would be a second one. A required field is not stripped, so it never keeps the alias here.
  // `x?: T | null` (T-P6-766) keeps its `null`, which is no missing key (`o.x === undefined` is false for it): it is not stripped, and its option has
  // both nils, as a required field of `T | null | undefined` (T-P6-56).
  // So does `x?: T` with `T` bound to a type with `null` (T-P6-265).
  const parts = optional ? unionMembers(ctx.adapter, propType) : []
  const nullable = parts.some((part) => ctx.adapter.typeFacts(part).has("null")) || (optional && hiddenNils(ctx, propType).has("null"))
  const stripped = optional && !nullable ? (certain(() => ctx.adapter.nonNullable(propType)) ?? propType) : propType
  const keepsAlias = certain(() => ctx.adapter.aliasSymbol(propType)) !== undefined && certain(() => ctx.adapter.aliasSymbol(stripped)) === undefined
  const declared = keepsAlias ? propType : stripped
  // `T | undefined` would be an option of the option `T` is bound to: the field has the option of `T`, with both nils below.
  const present = parts.filter((part) => !ctx.adapter.typeFacts(part).has("undefined"))
  const bound = nullable && present.length === 1 ? boundType(ctx, present[0]!) : undefined
  const mapped = bound?.k === "option" ? bound : mapType(ctx, declared, at, depth)
  if (isDiagnostic(mapped)) return mapped
  // A field that holds an `unknown` value further down (a list of it, a record holding it) is a passthrough too (T-P0-46);
  // the uses pass judges the shapes a binding may hold. Not in a generic instance or a class (`unknownField` false).
  if (!unknownField && holdsUnknown(mapped, declarations(ctx))) return typeDiagnostic(ctx, "TSL-E101", at, `\`unknown\` in field \`${prop.name}\` of a generic instance, a class, a built-in or a mapped type: a stored \`unknown\` value is passed through only in a field a plain record of the program declares (an interface, an alias or an object type)`)
  // The checker's type of the field mostly has the `undefined` of the missing key. In `const { v = 5 } = c ? { v: x } : { v: 4 }` it has not: the
  // checker makes `v` optional for the pattern alone. With `null` as its one nil, the field could not say that the key is missing.
  if (nullable && mapped.k === "option") return { ...mapped, none: "both" }
  // Only a reference keeps the option: any other type has its absence on the field flag, as when it is stripped.
  if (keepsAlias && mapped.k === "option" && mapped.some.k !== "ref") return mapped.some
  return optional && mapped.k === "ref" ? { k: "option", some: mapped, none: "undef" } : mapped
}

/** May the property `prop` hold the `unknown` carrier (T-P0-46)? Only when a declaration spells it and the ES library
 * declares none of it. A built-in's `unknown` member (`Error`'s `cause?: unknown`) belongs to a value the model builds
 * natively or not at all (an error value, T-P6-06), never to a plain record the program passes through; a property no
 * declaration spells is synthesized by a mapped type (`Pick<I, K>` of a key `I` lacks, whose type the checker reports
 * as `unknown`; `Record<"a", unknown>`), the conservative side (ADR-EL-012): refused. */
export function passthroughField(ctx: TypeMapContext, prop: SymbolRef): boolean {
  return ctx.adapter.declarationPaths(prop).length > 0 && !isEsDeclaration(ctx.adapter, prop)
}

/** A `get`, a `set`, or an `accessor` field. */
const isAccessor = (declaration: Node): boolean =>
  declaration.kind === SyntaxKind.GetAccessor || declaration.kind === SyntaxKind.SetAccessor || ((declaration as unknown as { readonly modifiers?: readonly Node[] }).modifiers?.some(({ kind }) => kind === SyntaxKind.AccessorKeyword) ?? false)

/** The refusal of a member that runs code when it is read ({@link isRealmMember}), of the type that `owner` names. */
export function realmRefusal(ctx: TypeMapContext, prop: SymbolRef, at: Node, owner: CheckerType | string): Diagnostic | undefined {
  if (!isRealmMember(ctx.adapter, prop)) return undefined
  const name = typeof owner === "string" ? owner : ctx.adapter.typeText(owner)
  return refuse("TSL-E310", at, ctx.sourceFile, accessorRefusal(name, memberText(ctx.adapter, prop)), ctx.repoRoot)
}

/** Is `prop` a realm member (spec 007 §10, T-BUG-05/T-P3-12): a `get`/`set`
 * accessor, or named `valueOf`, `toString` or the well-known
 * `[Symbol.toPrimitive]` (late-bound as `__@toPrimitive@<n>` by the
 * checker)? Read from the symbol's own flags/name and the kinds of its
 * declarations, never from source text: a mapped type (`Pick`, `Readonly`) makes
 * a plain property of an accessor and keeps its declarations (T-P6-811).
 * A member declared only in the ES lib (`Map.prototype.size`; the realm.ts
 * header) is excluded — modelled built-ins are not user data types; a member
 * with no declaration (synthetic) is treated as user code, the conservative
 * (over-refusing, never under-refusing) side of ADR-EL-012. */
function isRealmMember(adapter: CheckerAdapter, prop: SymbolRef): boolean {
  const facts = adapter.symbolFacts(prop)
  const name = adapter.symbolName(prop)
  const isAccessorOrNamed =
    facts.has("getAccessor") ||
    facts.has("setAccessor") ||
    name === "valueOf" ||
    name === "toString" ||
    name.startsWith("__@toPrimitive@") ||
    certain(() => adapter.declarationsOf(prop)).some(isAccessor)
  if (!isAccessorOrNamed) return false
  const paths = adapter.declarationPaths(prop)
  return paths.length === 0 || paths.some((path) => !isEsLibraryPath(path))
}

/** The name of the field that `prop` is in a record, or why it is none. Every field of a record has its name from here: the checker's own name of a member
 * that is keyed by a symbol, or private, holds a number that the other files of the program change, and the names and digests of types are made of those
 * of their fields. A member that runs code when it is read is none either (T-P6-811). `owner` is the type that has the member, or its name, and `where` opens the message. */
export function fieldNameOf(ctx: TypeMapContext, prop: SymbolRef, at: Node, owner: CheckerType | string, where = ""): string | Diagnostic {
  const realm = realmRefusal(ctx, prop, at, owner)
  if (realm !== undefined) return realm
  const symbolKey = symbolKeyOf(ctx.adapter, prop)
  if (symbolKey !== undefined) return symbolKeyRefusal(ctx, at, where, symbolKey)
  const privateName = privateNameOf(ctx.adapter, prop)
  if (privateName !== undefined) return typeDiagnostic(ctx, "TSL-E107", at, `${where}the member ${privateName} is private to a class, and a record value has no private slot`)
  return exactPropertyName(ctx.adapter, ctx, prop) ?? inexactNameRefusal(ctx, at, where)
}

/** The refusal of a symbol-keyed member of a record (`symbolKeyOf`): TSL-E102, a symbol is outside the verified subset. */
function symbolKeyRefusal(ctx: TypeMapContext, at: Node, where: string, description: string): Diagnostic {
  return typeDiagnostic(ctx, "TSL-E102", at, `${where}the member keyed by the symbol \`${description}\` is no string-keyed data field, and a record models only those`)
}

/** The refusal of a property whose exact name is unknown (`exactPropertyName`). */
function inexactNameRefusal(ctx: TypeMapContext, at: Node, where: string): Diagnostic {
  return typeDiagnostic(ctx, "TSL-E100", at, `${where}a property name holds U+FFFD, which the checker also reports for a lone surrogate, and no declaration of the property spells it (a mapped or synthesized property), so its exact code units are unknown`)
}

/** A string literal type whose exact value is unknown: its checker value is
 * inexact and no source literal of the type determines it. */
export function inexactStringLiteral(ctx: TypeMapContext, type: CheckerType): boolean {
  return certain(() => ctx.adapter.stringLiteralText(type)) !== undefined && exactStringLiteralOf(ctx, type) === undefined
}

export function literalValue(ctx: TypeMapContext, type: CheckerType): string | number | boolean | undefined {
  if (certain(() => ctx.adapter.stringLiteralText(type)) !== undefined) return exactStringLiteralOf(ctx, type)
  const value = certain(() => ctx.adapter.literalValue(type))
  return typeof value === "number" || typeof value === "boolean" ? value : undefined
}

/** A number literal type that is not a member of a TypeScript `enum` (T-P6-21). */
export function numberLiteralMember(ctx: TypeMapContext, type: CheckerType): boolean {
  return !ctx.adapter.typeFacts(type).has("enum") && typeof literalValue(ctx, type) === "number"
}

export function literalParts(ctx: TypeMapContext, parts: readonly CheckerType[]): readonly (string | number | boolean)[] | undefined {
  const values: (string | number | boolean)[] = []
  for (const part of parts) {
    const value = literalValue(ctx, part)
    if (value === undefined) return undefined
    values.push(value)
  }
  return values
}

export const isMapKey = (t: TsirType): boolean =>
  t.k === "num" || t.k === "str" || t.k === "bool" ||
  (t.k === "lit" && typeof t.value !== "object")

/** Whether `t` keys a `Map` or a `ReadonlyMap`: a map key of its own ({@link isMapKey}), or an enum declaration (a union of
 * string literals or a string enum, T-P6-186), whose values are strings (`JsKey.str`). A `Record` keeps {@link isMapKey}: over
 * a union of literals it is a record of those fields, not a map. */
export const isEsMapKey = (ctx: TypeMapContext, t: TsirType): boolean =>
  isMapKey(t) || (t.k === "ref" && declarations(ctx).get(t.decl)?.k === "enum")

/** Whether a type is of primitives of which no `TsLean.JsKey` constructor (`num`, `str`, `bool`) holds every one (T-P6-168).
 * An object type, and so an option of one, is not judged here: a set of objects is R-Identity's (`TSL-E304`), which also
 * drops the visited set of a walk. What an option holds is therefore judged by R-Identity's own predicate. */
const isKeylessPrimitive = (ctx: TypeMapContext, t: TsirType): boolean =>
  t.k === "undef" || t.k === "null" || t.k === "bigint" ||
  (t.k === "option" && isPrimitiveIdentityType(t.some, { isEnumDecl: (decl) => declarations(ctx).get(decl)?.k === "enum" }))

/** The type of a `Set` or `ReadonlySet` of `elem`, or its refusal: the model reads the elements of a set out of its
 * `JsKey`s, so one that no key holds would be missing from the set (`[...s]` over a `Set<undefined>` was empty). */
export function mapSetOf(ctx: TypeMapContext, elem: CheckerType, at: Node, depth: number): TsirType | Diagnostic {
  const mapped = mapType(ctx, elem, at, depth + 1)
  if (isDiagnostic(mapped)) return mapped
  if (isKeylessPrimitive(ctx, mapped)) return typeDiagnostic(ctx, "TSL-E113", at, `set element type ${ctx.adapter.typeText(elem)}`)
  return { k: "set", elem: mapped }
}

/** Whether a mapped TsirType tree contains a `ref` to `id`. */
const refsDecl = (type: TsirType, id: string): boolean => someType(type, (part) => part.k === "ref" && part.decl === id)

/** Every decl id a mapped type mentions. */
export function typeRefs(type: TsirType): TypeId[] {
  const refs = new Set<TypeId>()
  someType(type, (part) => {
    if (part.k === "ref") refs.add(part.decl)
    return false
  })
  return [...refs]
}

/** The decl ids a declaration mentions (field types, variant records,
 * alias target). */
export function declRefs(decl: TsirTypeDecl): TypeId[] {
  switch (decl.k) {
    case "record": return decl.fields.flatMap((f) => typeRefs(f.type))
    case "union": return decl.variants.map((v) => v.record)
    case "alias": return typeRefs(decl.target)
    case "typeofUnion": return decl.members.flatMap(typeRefs)
    default: return []
  }
}

export const isGenericDeclaration = (declaration: Node): boolean =>
  ((declaration as unknown as { typeParameters?: readonly Node[] }).typeParameters?.length ?? 0) > 0

/** Declarations whose recursion is not strictly positive in v0: a reference
 * that closes a cycle (it targets a member of its own component) through a
 * Map/Set value or a function type. The reason names the offending edge. */
export function nonPositiveDeclarations(decls: ReadonlyMap<string, TsirTypeDecl>): ReadonlyMap<string, string> {
  const groups = declarationGroups(decls)
  const found = new Map<string, string>()
  for (const id of [...decls.keys()].sort()) {
    const group = groups.get(id)!
    for (const edge of declEdges(decls.get(id)!)) {
      if (edge.blocked && group.includes(edge.id) && !found.has(id)) {
        found.set(id, edge.id === id ? "recurses through a Map/Set/function position" : `is mutually recursive with ${edge.id} through a Map/Set/function position`)
      }
    }
  }
  return found
}
