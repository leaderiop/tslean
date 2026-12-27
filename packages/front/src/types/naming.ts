import { createHash } from "node:crypto"
import type { Diagnostic } from "@ts-lean/tsir"
import { holdsUnknown } from "../unknown-holders.ts"
import { UNKNOWN_TYPE, declEdges, declarationGroups, variantName } from "@ts-lean/tsir"
import type { TsirConstantField, TsirTag, TsirType, TsirTypeDecl, TsirField, TsirVariant, TypeId } from "@ts-lean/tsir"
import type { CheckerAdapter, IntersectionTypeNode, Node, PropertySignatureDeclaration, SourceFile, SymbolRef, TupleTypeNode, TypeAliasDeclaration, TypeLiteralNode, UnionTypeNode } from "../tsapi.ts"
import type { TypeNode } from "../tsapi.ts"
import { SyntaxKind, certain } from "../tsapi.ts"
import { exactLiteralText } from "../lower/literal-text.ts"
import { isEsDeclaration, isEsLibraryPath } from "../origin.ts"
import { isPrimitiveIdentityType } from "../ownership/identity.ts"
import { caches, declarations, noteDeclSite } from "./context.ts"
import type { CheckerType, TypeMapContext } from "./context.ts"
import { isDiagnostic, typeDiagnostic } from "./codes.ts"
import { declaredUnionOf, mapIntersection, mapNamedUnion, mapType, mapUnion } from "./map-type.ts"
import { isOwnTopLevel } from "./classes.ts"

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

/** The name of a default export's symbol, whatever its declaration is called (ECMA-262 §16.2.3). A reserved word, so no
 * declaration has it as its identifier. */
export const DEFAULT_EXPORT = "default"

const identifierOf = (declaration: Node | undefined): string | undefined => {
  const text = (declaration as unknown as { readonly name?: { readonly text?: unknown } } | undefined)?.name?.text
  return typeof text === "string" ? text : undefined
}

/** The names a top-level declaration goes by in its module (T-P6-148): its identifier, which its id, its outcome row and a
 * source reference spell, and for `export default class C` (or `interface I`) also `default`, the name of its symbol. Two
 * declarations of one file merge when they share one: two default exports are one symbol, whatever each is called, and a class without a name
 * (`export default class { … }`) too. */
export function declarationNames(statement: Node): readonly string[] {
  const name = identifierOf(statement)
  const modifiers = (statement as unknown as { readonly modifiers?: readonly Node[] }).modifiers ?? []
  const isDefault = modifiers.some((modifier) => modifier.kind === SyntaxKind.DefaultKeyword)
  return [...(name === undefined ? [] : [name]), ...(isDefault ? [DEFAULT_EXPORT] : [])]
}

/** The name the program and a refusal give `declaration` (T-P6-148): its identifier, never the `default` a default export's
 * symbol is named; `symbolName`, the name of its symbol, when it has no identifier (`export default 1`). */
export function declaredName(symbolName: string, declaration: Node | undefined): string {
  return identifierOf(declaration) ?? symbolName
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

/** Canonical rendering: object keys sorted, so the text never depends on the
 * insertion order of a property (never a plain `JSON.stringify`). */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`
  }
  return JSON.stringify(value)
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

/** A synthesized declaration's name: the readable part, then `-` and a
 * digest of the structural key. `-` is no character of a TypeScript identifier,
 * so no user declaration can spell the name (the Lean name goes through the
 * injective `declName`). The digest is a function of the key alone: never a
 * counter, never the order of traversal. */
export const structuralName = (base: ReadableName, key: string): string =>
  `${base.spelled}-${createHash("sha256").update(key).digest("hex").slice(0, 12)}`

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
  noteDeclSite(ctx, identity.id, at)
  return { id: identity.id }
}

/** The type names the module's own source declares (interfaces, enums, classes, aliases), read from the syntax alone: a
 * pure function of the source, known before any type maps, so a synthesized name that spells one of them is never used,
 * whatever order the two are met in (T-P2-51). */
const declaredTypeNamesOf = new WeakMap<SourceFile, ReadonlySet<string>>()

export function declaredTypeNames(sourceFile: SourceFile): ReadonlySet<string> {
  let names = declaredTypeNamesOf.get(sourceFile)
  if (names === undefined) {
    const found = new Set<string>()
    for (const statement of sourceFile.statements ?? []) {
      const kind = statement.kind
      if (kind !== SyntaxKind.InterfaceDeclaration && kind !== SyntaxKind.EnumDeclaration && kind !== SyntaxKind.ClassDeclaration && kind !== SyntaxKind.TypeAliasDeclaration) continue
      const text = (statement as unknown as { readonly name?: { readonly text?: unknown } }).name?.text
      if (typeof text === "string") found.add(text)
    }
    declaredTypeNamesOf.set(sourceFile, (names = found))
  }
  return names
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
  const admits = optional && certain(() => ctx.adapter.admitsUndefined(propType))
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
    return typeDiagnostic(ctx, "TSL-E101", at, `\`unknown\` in field \`${prop.name}\` of a generic instance, a class, a built-in or a mapped type: a stored \`unknown\` value is passed through only in a field a plain record of the program declares (an interface, an alias or an object type, T-P0-46)`)
  }
  // `x?: T | null` is absent-or-null-or-T: a `null` value and a missing key are
  // different (`o.x === undefined` is false for `null`), but the field flag
  // plus the option's single `none` cannot tell them apart (TSL-E123).
  if (optional && certain(() => ctx.adapter.unionParts(propType)).some((part) => ctx.adapter.typeFacts(part).has("null"))) {
    return typeDiagnostic(ctx, "TSL-E123", at, `optional field \`${prop.name}\` also admits null`)
  }
  // An optional field is mapped without its `undefined`. The one exception is an alias that spells its members beside it (`x?: M`
  // with `type M = A | B | undefined`, T-P6-139): stripped, it is bare members with no name, which find no declaration while the
  // union of `M` is in flight (TSL-E118), so `M` is mapped as it stands. When the stripped type has a name of its own (the alias
  // `U` in `Maybe<U>`, or an enum, whose union carries the enum's symbol as its alias), that name is the declaration, and `M`
  // would be a second one. A required field is not stripped, so it never keeps the alias here.
  const stripped = optional ? (certain(() => ctx.adapter.nonNullable(propType)) ?? propType) : propType
  const keepsAlias = certain(() => ctx.adapter.aliasSymbol(propType)) !== undefined && certain(() => ctx.adapter.aliasSymbol(stripped)) === undefined
  const declared = keepsAlias ? propType : stripped
  const mapped = mapType(ctx, declared, at, depth)
  if (isDiagnostic(mapped)) return mapped
  // A field that holds an `unknown` value further down (a list of it, a record holding it) is a passthrough too (T-P0-46);
  // the uses pass judges the shapes a binding may hold. Not in a generic instance or a class (`unknownField` false).
  if (!unknownField && holdsUnknown(mapped, declarations(ctx))) return typeDiagnostic(ctx, "TSL-E101", at, `\`unknown\` in field \`${prop.name}\` of a generic instance, a class, a built-in or a mapped type: a stored \`unknown\` value is passed through only in a field a plain record of the program declares (an interface, an alias or an object type, T-P0-46)`)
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

/** A string the checker API hands back (a literal type's value, a property
 * name) is UTF-8 on the wire: a lone surrogate of the source arrives as
 * U+FFFD (measured: `"\uD801"` arrives as three U+FFFD), so a string holding
 * U+FFFD does not determine the source's code units (T-P2-47). Such a
 * string is never used as it stands: it is recovered from the node that
 * determines it (`exactStringLiteralOf`, `exactPropertyName`, T-P2-48) or
 * refused — a literal tag or member compared against the exact units of an
 * expression literal would otherwise silently disagree. */
export function checkerTextIsExact(s: string): boolean {
  return !s.includes("\uFFFD")
}

/** The checker API's image of an exact string: every lone surrogate becomes
 * three U+FFFD (its three WTF-8 bytes, each an invalid UTF-8 sequence to the
 * API's decoder), everything else is unchanged — a leading U+FEFF included
 * (measured on typescript@7.0.2: `"\uD800"`, `"\uDC00"` and `"\uFFFD\uFFFD\uFFFD"`
 * are three literal types, each reported as three U+FFFD; `"\uFEFFa"` keeps
 * its BOM). A recovered string must have this image of the checker's own. */
export function checkerImage(s: string): string {
  let out = ""
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length && s.charCodeAt(i + 1) >= 0xdc00 && s.charCodeAt(i + 1) <= 0xdfff) {
      out += s.slice(i, i + 2)
      i++
    } else if (c >= 0xd800 && c <= 0xdfff) out += "\uFFFD\uFFFD\uFFFD"
    else out += s[i]
  }
  return out
}

/** Per adapter (one per checker): string literal type id → the exact value of
 * the source literals of that type, `null` when two literals of one type
 * disagree. A literal EXPRESSION has the fresh type, a declared member or tag
 * the regular one; both denote the same value (`literalTypeIds`). */
const exactLiteralIndexes = new WeakMap<CheckerAdapter, Map<number, string | null>>()

/** Whether a string-literal node is an expression (its checker type is its
 * own literal type), not a name, a module specifier or a literal type's
 * inner node — there the checker answers the type of what the node names. */
function isLiteralExpression(adapter: CheckerAdapter, node: Node): boolean {
  const parent = certain(() => adapter.parentOf(node))
  if (parent === undefined) return false
  if (parent.kind === SyntaxKind.LiteralType || parent.kind === SyntaxKind.ExternalModuleReference) return false
  const view = parent as unknown as { readonly name?: Node; readonly propertyName?: Node; readonly moduleSpecifier?: Node }
  return view.name !== node && view.propertyName !== node && view.moduleSpecifier !== node
}

/** The index of every string literal the project's source spells whose
 * checker image is inexact (`checkerTextIsExact`): a literal type node
 * (`kind: "\uD801"`, a union member) and a literal expression (`"\uD801" as
 * const`, an inferred tag argument) are typed by the checker as exactly
 * their own literal, so the checker's type id names their cooked source
 * value. The checker keeps the exact units (distinct lone surrogates are
 * distinct types); only the API's report of the value is lossy. Built once
 * per checker, on the first inexact literal met. */
function exactLiteralIndex(ctx: TypeMapContext): Map<number, string | null> {
  const adapter = ctx.adapter
  const cached = exactLiteralIndexes.get(adapter)
  if (cached !== undefined) return cached
  const index = new Map<number, string | null>()
  const record = (id: number | undefined, exact: string): void => {
    if (id === undefined) return
    const seen = index.get(id)
    index.set(id, seen === undefined || seen === exact ? exact : null)
  }
  for (const sf of ctx.sourceFiles) {
    const nodes: Node[] = []
    const values: string[] = []
    const visit = (node: Node): void => {
      if (node.kind === SyntaxKind.LiteralType) {
        const literal = (node as unknown as { readonly literal: Node }).literal
        if (literal.kind === SyntaxKind.StringLiteral || literal.kind === SyntaxKind.NoSubstitutionTemplateLiteral) {
          const exact = exactLiteralText(sf, literal)
          if (!checkerTextIsExact(checkerImage(exact))) {
            nodes.push(node)
            values.push(exact)
          }
        }
        return
      }
      if ((node.kind === SyntaxKind.StringLiteral || node.kind === SyntaxKind.NoSubstitutionTemplateLiteral) && isLiteralExpression(adapter, node)) {
        const exact = exactLiteralText(sf, node)
        if (!checkerTextIsExact(checkerImage(exact))) {
          nodes.push(node)
          values.push(exact)
        }
      }
      node.forEachChild(visit)
    }
    sf.forEachChild(visit)
    if (nodes.length === 0) continue
    const types = certain(() => adapter.typesAt(nodes))
    for (const [i, type] of types.entries()) {
      const exact = values[i]!
      // Only a string literal type whose reported value IS the image of the
      // node's cooked text is that node's literal.
      if (type === undefined || certain(() => adapter.stringLiteralText(type)) !== checkerImage(exact)) continue
      for (const id of certain(() => adapter.literalTypeIds(type))) record(id, exact)
    }
  }
  exactLiteralIndexes.set(adapter, index)
  return index
}

/** The exact value of a string literal type: the checker's value when it is
 * exact, else the cooked text of the source literals of that type
 * (`exactLiteralIndex`); `undefined` when no source literal determines it
 * (T-P2-48). Not a string literal type → `undefined`. */
export function exactStringLiteralOf(ctx: TypeMapContext, type: CheckerType): string | undefined {
  const value = certain(() => ctx.adapter.stringLiteralText(type))
  if (value === undefined) return undefined
  if (checkerTextIsExact(value)) return value
  const exact = exactLiteralIndex(ctx).get(ctx.adapter.typeId(type))
  return exact === null || exact === undefined || checkerImage(exact) !== value ? undefined : exact
}

/** The exact name of a property symbol: the checker's name when it is exact,
 * else the cooked text of the name node of EVERY declaration of the symbol
 * (a quoted name, or a computed name whose expression is a string literal
 * type — only with a mapping context), which must agree and have the
 * checker's name as image; `undefined` otherwise — a mapped type's property
 * has no declaration (T-P2-48). */
export function exactPropertyName(adapter: CheckerAdapter, ctx: TypeMapContext | undefined, prop: SymbolRef): string | undefined {
  const propName = adapter.symbolName(prop)
  if (checkerTextIsExact(propName)) return propName
  const declarations = certain(() => adapter.declarationsOf(prop))
  // A declaration handle that does not resolve leaves the name undetermined.
  if (declarations.length !== adapter.declarationPaths(prop).length) return undefined
  let found: string | undefined
  for (const declaration of declarations) {
    const name = (declaration as unknown as { readonly name?: Node }).name
    if (name === undefined) return undefined
    const sf = certain(() => adapter.sourceFileOf(declaration))
    let exact: string | undefined
    if (name.kind === SyntaxKind.StringLiteral || name.kind === SyntaxKind.NoSubstitutionTemplateLiteral) {
      exact = sf === undefined ? undefined : exactLiteralText(sf, name)
    } else if (name.kind === SyntaxKind.ComputedPropertyName && ctx !== undefined) {
      const expression = (name as unknown as { readonly expression: Node }).expression
      const type = certain(() => adapter.typeAt(expression))
      exact = type === undefined ? undefined : exactStringLiteralOf(ctx, type)
    }
    if (exact === undefined || (found !== undefined && found !== exact)) return undefined
    found = exact
  }
  return found !== undefined && checkerImage(found) === propName ? found : undefined
}

/** Is `prop` a realm member (spec 007 §10, T-BUG-05/T-P3-12): a `get`/`set`
 * accessor, or named `valueOf`, `toString` or the well-known
 * `[Symbol.toPrimitive]` (late-bound as `__@toPrimitive@<n>` by the
 * checker)? Read from the symbol's own flags/name, never from source text.
 * A member declared only in the ES lib (`Map.prototype.size`; the realm.ts
 * header) is excluded — modelled built-ins are not user data types; a member
 * with no declaration (synthetic) is treated as user code, the conservative
 * (over-refusing, never under-refusing) side of ADR-EL-012. */
export function isRealmMember(adapter: CheckerAdapter, prop: SymbolRef): boolean {
  const facts = adapter.symbolFacts(prop)
  const name = adapter.symbolName(prop)
  const isAccessorOrNamed =
    facts.has("getAccessor") ||
    facts.has("setAccessor") ||
    name === "valueOf" ||
    name === "toString" ||
    name.startsWith("__@toPrimitive@")
  if (!isAccessorOrNamed) return false
  const paths = adapter.declarationPaths(prop)
  return paths.length === 0 || paths.some((path) => !isEsLibraryPath(path))
}

/** The description of a symbol-keyed member (`[Symbol.match]`, `[k]` with `const k: unique symbol`), else undefined.
 * The checker names such a member `__@<description>@<symbol id>`, and the symbol id is the checker's internal
 * allocation order, which differs from one run to the next (T-P6-44 review F1: the census read
 * `Record__@match@10` and `Record__@match@314` on one tree). A record models string-keyed data fields only, so a
 * symbol-keyed member is never a field, and its checker name never reaches a declaration name or a message. A
 * string-keyed property spelled the same way is declared by a string literal (an identifier cannot hold `@`), and
 * keeps its name. */
export function symbolKeyOf(adapter: CheckerAdapter, prop: SymbolRef): string | undefined {
  const late = /^__@(.*)@\d+$/.exec(adapter.symbolName(prop))
  if (late === null) return undefined
  for (const declaration of certain(() => adapter.declarationsOf(prop))) {
    const name = (declaration as unknown as { readonly name?: Node }).name
    if (name !== undefined && (name.kind === SyntaxKind.StringLiteral || name.kind === SyntaxKind.NoSubstitutionTemplateLiteral)) return undefined
  }
  return late[1]!
}

/** The refusal of a symbol-keyed member of a record (`symbolKeyOf`): TSL-E102, a symbol is outside the verified subset. */
export function symbolKeyRefusal(ctx: TypeMapContext, at: Node, where: string, description: string): Diagnostic {
  return typeDiagnostic(ctx, "TSL-E102", at, `${where}the member keyed by the symbol \`${description}\` is no string-keyed data field, and a record models only those`)
}

/** The refusal of a property whose exact name is unknown (`exactPropertyName`). */
export function inexactNameRefusal(ctx: TypeMapContext, at: Node, where: string): Diagnostic {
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

/** The type arguments of a reference type: the adapter's panic-contained query. */
export function typeArgumentsOf(ctx: TypeMapContext, type: CheckerType): readonly CheckerType[] | undefined {
  return certain(() => ctx.adapter.typeArguments(type))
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
function refsDecl(type: TsirType, id: string): boolean {
  switch (type.k) {
    case "ref": return type.decl === id
    case "array": return refsDecl(type.elem, id)
    case "tuple": return type.elems.some((e) => refsDecl(e, id))
    case "option": return refsDecl(type.some, id)
    case "map": return refsDecl(type.key, id) || refsDecl(type.value, id)
    case "set": return refsDecl(type.elem, id)
    case "fn": return type.params.some((p) => refsDecl(p, id)) || refsDecl(type.result, id)
    case "lib": return type.args.some((a) => refsDecl(a, id))
    default: return false
  }
}

/** Every decl id a mapped type mentions. */
export function typeRefs(type: TsirType): TypeId[] {
  switch (type.k) {
    case "ref": return [type.decl]
    case "array": return typeRefs(type.elem)
    case "tuple": return type.elems.flatMap(typeRefs)
    case "option": return typeRefs(type.some)
    case "map": return [...typeRefs(type.key), ...typeRefs(type.value)]
    case "set": return typeRefs(type.elem)
    case "fn": return [...type.params.flatMap(typeRefs), ...typeRefs(type.result)]
    case "lib": return type.args.flatMap(typeRefs)
    default: return []
  }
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

export function propertyNameOf(adapter: CheckerAdapter, name: Node): string {
  // Remote handles serve data fields through a proxy get-trap: direct
  // access works while `in` checks report the property absent. Some
  // acquisition paths hand back handles whose `text` is not served at all
  // (schema-wrapped types) — the source text via getText is the stable
  // fallback (T-P1-17). A quoted name is cooked from its source: the API's
  // `text` drops a leading U+FEFF (T-P2-47, T-P2-48).
  // A computed name is its expression's value, never its text (T-P2-50):
  // where one reaches here (an enum member `["X"]`, the only computed name an
  // enum admits) the expression is a string literal.
  const computed = name.kind === SyntaxKind.ComputedPropertyName ? (name as unknown as { readonly expression: Node }).expression : undefined
  const quoted = computed ?? name
  if (quoted.kind === SyntaxKind.StringLiteral || quoted.kind === SyntaxKind.NoSubstitutionTemplateLiteral) {
    const sf = certain(() => adapter.sourceFileOf(quoted))
    if (sf !== undefined) return exactLiteralText(sf, quoted)
  }
  const text = (name as { text?: unknown }).text
  if (typeof text === "string") return text
  return certain(() => adapter.nodeText(name)).trim()
}

/** The declarations whose name is a type-naming site of `mapType`'s alias
 * lookup: an alias or an interface names itself. A variable's name names a
 * value, which is mapped by its checker type: a Schema constant `X` beside
 * `type X = typeof X.Type` (T-P1-17) as much as a `const T = 3` beside
 * `type T`. */
const ALIAS_NAMING_DECLARATIONS: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.TypeAliasDeclaration,
  SyntaxKind.InterfaceDeclaration,
])

/** Whether `at` names a type, so its text may key the alias lookup (T-P2-78):
 * a type reference, or the name of one of the declarations above (the only
 * identifier child either has: type parameters, heritage clauses and members
 * are nodes of their own). A literal's text is its value and an expression's
 * text its own spelling: neither names a type, whatever alias the module
 * declares under that text. */
export function namesAType(adapter: CheckerAdapter, at: Node): boolean {
  if (at.kind === SyntaxKind.TypeReference) return true
  if (at.kind !== SyntaxKind.Identifier) return false
  const parent = certain(() => adapter.parentOf(at))
  return parent !== undefined && ALIAS_NAMING_DECLARATIONS.has(parent.kind)
}

/** Maps a branded (or, at collect time, any) alias reference by decomposing
 * the alias declaration's type node syntactically: union and intersection
 * nodes yield member types, tuple nodes refuse rest/optional members
 * (TSL-E115), type-literal nodes map as anonymous records, type queries
 * resolve through their property symbol, and type references dispatch on the
 * referenced name with syntactic type arguments — the branded handle itself
 * hides predicates, properties and relations. Returns
 * undefined when the target cannot be decomposed, letting the caller fall
 * through. */

/** Collects the checker types of a syntactic type-argument list. */
function typeArgumentsOfNodes(
  ctx: TypeMapContext,
  nodes: readonly Node[],
): readonly CheckerType[] | undefined {
  const members: CheckerType[] = []
  for (const memberNode of nodes) {
    const memberType = certain(() => ctx.adapter.typeAt(memberNode))
    if (memberType === undefined) return undefined
    members.push(memberType)
  }
  return members
}

export function mapAliasTargetNode(
  ctx: TypeMapContext,
  targetNode: TypeNode,
  at: Node,
  depth: number,
  alias: string,
): TsirType | Diagnostic | undefined {
  // A union of object types is at the declaration of its members, whatever node names it (T-P6-154): `U | undefined`, `Maybe<U>`,
  // `M & {}` and the type of an Effect `Schema.Union` constant. The alias that declares the union maps it: from the member nodes
  // below when it is a union type node, else (`Exclude<U, A>`) from the members.
  const whole = certain(() => ctx.adapter.typeAt(targetNode))
  const parts = whole === undefined ? [] : certain(() => ctx.adapter.unionParts(whole))
  const union = declaredUnionOf(ctx, parts)
  if (union !== undefined && union !== alias) return mapNamedUnion(ctx, parts, at, depth, union)
  if (union !== undefined && targetNode.kind !== SyntaxKind.UnionType) return mapUnion(ctx, parts, at, depth, union)
  if (targetNode.kind === SyntaxKind.UnionType || targetNode.kind === SyntaxKind.IntersectionType) {
    const unionNode = targetNode as UnionTypeNode
    const members = typeArgumentsOfNodes(ctx, (targetNode as UnionTypeNode | IntersectionTypeNode).types)
    if (members === undefined) return union === undefined ? undefined : mapUnion(ctx, parts, at, depth, union)
    if (targetNode.kind === SyntaxKind.UnionType && members.some((member) => ctx.adapter.typeFacts(member).has("union"))) {
      // A member naming another union alias (`QadiError = EvaluationError |
      // InvalidBoundedPermits`): `A | (B | C)` is `A | B | C`. The member
      // nodes no longer align with the parts, so they are not the variants' sites (T-P5-02).
      const flat = members.flatMap((member) => certain(() => ctx.adapter.unionParts(member)))
      return mapUnion(ctx, flat, at, depth, union)
    }
    return targetNode.kind === SyntaxKind.UnionType
      ? mapUnion(ctx, members, at, depth, union, unionNode.types)
      : mapIntersection(ctx, members, at, depth)
  }
  if (targetNode.kind === SyntaxKind.TupleType) {
    const elements = (targetNode as TupleTypeNode).elements
    for (const element of elements) {
      if (element.kind === SyntaxKind.RestType || element.kind === SyntaxKind.OptionalType) {
        return typeDiagnostic(ctx, "TSL-E115", at, "tuple with rest or optional member")
      }
    }
    const members = typeArgumentsOfNodes(ctx, elements)
    if (members === undefined) return undefined
    const elems: TsirType[] = []
    for (const member of members) {
      const mapped = mapType(ctx, member, at, depth + 1)
      if (isDiagnostic(mapped)) return mapped
      elems.push(mapped)
    }
    return { k: "tuple", elems, readonly: false }
  }
  // A type literal is read as its values are (the last step below), so the alias and they are at one record (T-P6-208). One with a
  // member that is no property, or with a computed name, has no reading of its own: each use maps it, and is refused if it is.
  if (targetNode.kind === SyntaxKind.TypeLiteral) {
    const named = (member: Node): boolean => member.kind === SyntaxKind.PropertySignature && (member as PropertySignatureDeclaration).name.kind !== SyntaxKind.ComputedPropertyName
    if (!(targetNode as TypeLiteralNode).members.every(named)) return undefined
  }
  if (targetNode.kind === SyntaxKind.TypeReference) {
    const reference = targetNode as unknown as {
      typeName?: Node
      typeArguments?: readonly Node[]
    }
    const typeName = reference.typeName
    const refSymbol = typeName === undefined ? undefined : certain(() => ctx.adapter.symbolAt(typeName))
    const refName = refSymbol === undefined ? undefined : ctx.adapter.symbolName(refSymbol)
    // Only a top-level declaration of the module is keyed by its name (T-P6-66): `NS.Point` is not the module's `Point`.
    if (refName !== undefined && caches(ctx).ids.has(refName) && isOwnTopLevel(ctx, refSymbol!)) {
      return { k: "ref", decl: caches(ctx).ids.get(refName)! }
    }
    // The library's containers, never a declaration of the program that shares a name with one: a member of an enum
    // (`Kind.Record`), an alias of a namespace (T-P6-205).
    if (
      (refName === "Map" || refName === "ReadonlyMap" || refName === "Set" ||
      refName === "ReadonlySet" || refName === "Record" || refName === "Array" ||
      refName === "ReadonlyArray") && ctx.adapter.isLibraryType(refSymbol!)
    ) {
      const members = reference.typeArguments === undefined
        ? undefined
        : typeArgumentsOfNodes(ctx, reference.typeArguments)
      if (members === undefined) {
        return typeDiagnostic(ctx, "TSL-E112", at, `${refName} without resolvable type arguments`)
      }
      if (refName === "Array" || refName === "ReadonlyArray") {
        if (members.length !== 1) {
          return typeDiagnostic(ctx, "TSL-E112", at, `${refName} without exactly one element type`)
        }
        const elem = mapType(ctx, members[0]!, at, depth + 1)
        if (isDiagnostic(elem)) return elem
        return { k: "array", elem, readonly: refName === "ReadonlyArray" }
      }
      if (refName === "Set" || refName === "ReadonlySet") {
        if (members.length !== 1) {
          return typeDiagnostic(ctx, "TSL-E112", at, `${refName} without exactly one element type`)
        }
        return mapSetOf(ctx, members[0]!, at, depth)
      }
      if (members.length !== 2) {
        return typeDiagnostic(ctx, "TSL-E112", at, `${refName} without exactly two type arguments`)
      }
      const key = mapType(ctx, members[0]!, at, depth + 1)
      if (isDiagnostic(key)) return key
      if (!(refName === "Record" ? isMapKey(key) : isEsMapKey(ctx, key))) {
        return typeDiagnostic(ctx, "TSL-E113", at, `${refName} key type ${ctx.adapter.typeText(members[0]!)}`)
      }
      const value = mapType(ctx, members[1]!, at, depth + 1)
      if (isDiagnostic(value)) return value
      // `Record<K, V>` spelled in a type alias is a plain object, `Map<K, V>` an ES `Map` (T-P2-158).
      return refName === "Record" ? { k: "map", key, value, plain: true } : { k: "map", key, value }
    }
  }
  const resolved = certain(() => ctx.adapter.typeAt(targetNode))
  return resolved === undefined ? undefined : mapType(ctx, resolved, at, depth)
}
