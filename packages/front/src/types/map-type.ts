import type { Diagnostic, TsirConstantField } from "@ts-lean/tsir"
import { MEMBER_KINDS, UNKNOWN_TYPE, canonicalJson, idName, isArrayMember, isDateMember, isUnknownType, sharedTypeName, typeofTagOfMember, variantName, typeKey } from "@ts-lean/tsir"
import type { MemberKind, TypeofTag } from "@ts-lean/tsir"
import type { TsirTag, TsirType, TsirTypeDecl, TsirField, TsirVariant, TypeId } from "@ts-lean/tsir"
import type { CheckerAdapter, Node, SymbolRef, TypeAliasDeclaration, UnionTypeNode } from "../tsapi.ts"
import { SyntaxKind, certain } from "../tsapi.ts"
import { refuse } from "../diagnostics.ts"
import { spanOf } from "../span.ts"
import { accessorRefusal } from "../ownership/realm.ts"
import { dataClassOfType, effectUnionOf, mapEffectType, mapEffectUnion } from "../adapters/effect.ts"
import { caches, checkpointTypeMap, declaredSince, declareType, isOfAnotherModule, mappedOnce, noteClassMember, noteDeclSite, noteReusedSites, rollbackTypeMap } from "./context.ts"
import type { CheckerType, TypeMapContext } from "./context.ts"
import { refusedAtUse, typeOfAnotherModule } from "./other-modules.ts"
import { ANY_ORIGIN_TEXT, anyOrigin, isDiagnostic, typeDiagnostic } from "./codes.ts"
import { CONVENTIONAL_TAGS, absentKinds, capitalize, declIdOrRefusal, exactPropertyName, inexactNameRefusal, inexactStringLiteral, isRealmMember, isVariantOf, literalParts, literalValue, mapPropertyField, namesAType, numberLiteralMember, passthroughField, propertyNameOf, propertyShape, registerAnonymousRecord, registerMemberUnion, registerVariantRecords, structuralName, symbolKeyOf, symbolKeyRefusal, synthesizedIdentity, synthesizedName, typeArgumentsOf, recordField } from "./naming.ts"
import { orderedProperties } from "./member-order.ts"
import { callableObjectRefusal, callableShape, constantFields, fieldSignature, heldFields, inheritedFieldRefusal, hasOwnRecord, mapObject, mapTuple, namedUnionOf, objectRecordIdentity } from "./structural.ts"
import { importedClassType, isOwnTopLevel, ownNestedClassType, ownsNameKey, refusedEnumUse } from "./classes.ts"
import { brandedStringBase, isOpenString } from "./brand.ts"
import { noteMapped } from "./plain-types.ts"
import { noteRecord, noteTypes, wider, withMembers } from "./declared-values.ts"
import { flatMembers } from "./substitution.ts"

/** mapType: checker type → TsirType, or a registered E1xx refusal. Each refusal is counted, so that no mapping that drops one is kept
 * for another place ({@link mappedOnce}). */
export function mapType(
  ctx: TypeMapContext,
  type: CheckerType,
  at: Node,
  depth = 0,
): TsirType | Diagnostic {
  const mapped = withOwnName(ctx, (depth === 0 ? mapAtPlace(ctx, type, at) : undefined) ?? mapKind(ctx, type, at, depth), at)
  if (isDiagnostic(mapped)) caches(ctx).refused += 1
  else noteMapped(ctx.adapter, type, mapped)
  return mapped
}

/** A type that is written once (T-P6-382), unless another one of the module has its name: they would be one type in what is written, so it is
 * refused, as two records with one name are. */
function withOwnName(ctx: TypeMapContext, mapped: TsirType | Diagnostic, at: Node): TsirType | Diagnostic {
  const name = isDiagnostic(mapped) || (mapped.k !== "tuple" && mapped.k !== "fn") ? undefined : sharedTypeName(mapped)
  if (name === undefined) return mapped
  const { sharedNames } = caches(ctx)
  const key = typeKey(mapped as TsirType)
  if ((sharedNames.get(name) ?? key) !== key) return typeDiagnostic(ctx, "TSL-E108", at, `${name}: two different structural types have the same identity digest`)
  sharedNames.set(name, key)
  return mapped
}

/** The mapping of a type by its kind: a library's, a declaration's, a primitive's, or one that holds other types. */
function mapKind(ctx: TypeMapContext, type: CheckerType, at: Node, depth: number): TsirType | Diagnostic {
  const maxDepth = ctx.maxDepth ?? 32
  if (depth > maxDepth) {
    return typeDiagnostic(ctx, "TSL-E118", at, "type nesting exceeded the mapper depth bound")
  }

  // Library adapter types first (T-P5-02, EL-COMP-011 §2/§10): `Effect`,
  // `Result`, `Option`, `Layer`, service tags, keyed on declaration origin.
  const adapted = mappedOnce(ctx, "adapted", type, at, depth, maxDepth, () => mapEffectType(ctx, type, at, depth))
  if (adapted !== undefined) return adapted

  const adapter = ctx.adapter
  const facts = adapter.typeFacts(type)

  // Named declarations resolve to refs before anything else. The declaration
  // symbol name — not type-object identity — is the stable cache key: the
  // TS 7 checker hands out a distinct Type object per acquisition path, so
  // identity-keyed caches miss across call sites.
  const typeSymbol = certain(() => adapter.typeSymbol(type))
  const typeName = typeSymbol === undefined ? undefined : adapter.symbolName(typeSymbol)
  // A class of another module of the program is keyed by its declaration, never by its name (T-P6-47): this module's name
  // caches hold only its own declarations, and one of them may share the class's name.
  const imported = typeSymbol === undefined ? undefined : importedClassType(ctx, type, typeSymbol, at)
  if (imported !== undefined) return imported
  // A class declared in a namespace or a function of this module has no record: it is refused, never mapped to the record of
  // the module's top-level class that shares its name (T-P6-66).
  const nested = typeSymbol === undefined ? undefined : ownNestedClassType(ctx, type, typeSymbol, at)
  if (nested !== undefined) return nested
  // The name keys declared types (interfaces, enums, classes, aliases): an enum member's type (`Kind.Point`) is the member,
  // whatever declaration shares its name (T-P6-05: a record class `Point` beside `enum Kind { Point = "Point" }`). The name
  // caches hold the module's TOP-LEVEL declarations only, so a type whose symbol is declared elsewhere (an interface or an
  // enum of a namespace of the module) is not their entry, whatever name it shares with one (T-P6-66).
  if (typeName !== undefined && ownsNameKey(ctx, typeName, typeSymbol!)) {
    const declaredId = caches(ctx).ids.get(typeName)
    if (declaredId !== undefined) return { k: "ref", decl: declaredId }
    // A record refused at collection time (T-P0-28) re-refuses at every
    // reference site with its own code.
    const refusedRecord = caches(ctx).aliases.get(typeName)
    if (refusedRecord !== undefined && isDiagnostic(refusedRecord)) return refusedRecord
  }
  const refusedEnum = typeSymbol === undefined ? undefined : refusedEnumUse(ctx, typeSymbol, at)
  if (refusedEnum !== undefined) return refusedEnum

  // A type that names a declaration the collection set aside (a contained panic) is refused with it, whichever way the type is
  // reached: its alias symbol is asked only when a declaration was set aside.
  if (caches(ctx).unreadable.size > 0) {
    const setAsideAlias = certain(() => adapter.aliasSymbol(type))
    const aliasName = setAsideAlias === undefined ? undefined : adapter.symbolName(setAsideAlias)
    const refusal = aliasName === undefined || !caches(ctx).unreadable.has(aliasName) || !isOwnTopLevel(ctx, setAsideAlias!) ? undefined : caches(ctx).aliases.get(aliasName)
    if (refusal !== undefined && isDiagnostic(refusal)) return refusal
  }

  // Alias references resolve through the reference site: the name node of
  // the alias declaration carries the alias name as plain text, keying the
  // expansion map collectTypeDecls filled in (the branded type handle hides
  // every relation, and node-handle symbols go stale after collection).
  const referenceName = nameSpelledAt(adapter, at)
  // Only a site that names a type keys the lookup (T-P2-78): the text of a
  // literal is its value and that of an expression its own spelling, so `"x"`
  // or a parameter `T` read beside `type x`/`type T` took the alias.
  if (referenceName !== "" && namesAType(adapter, at)) {
    const aliased = caches(ctx).aliases.get(referenceName)
    if (aliased !== undefined && namesTypeAt(ctx, type, at)) {
      if (!isDiagnostic(aliased)) noteReusedSites(ctx, aliased, at)
      return aliased
    }
  }

  // The checker gives an error type the `any` bit too: both refuse as `any` (ADR-EL-006 clause (d)), naming the origin.
  if (facts.has("any") || facts.has("error")) return typeDiagnostic(ctx, "TSL-E100", at, ANY_ORIGIN_TEXT[anyOrigin(ctx, facts, at)])
  // `unknown` is the one carrier `TsLean.Unknown` (T-P0-45, H-14): admitted here, judged at its uses. A declaration whose
  // `unknown` value is used other than by inspection is refused TSL-E101 naming the use (`lower/unknown-uses.ts`), and a
  // type declaration that stores one is refused at collection (a passthrough, T-P0-46).
  if (facts.has("unknown")) return UNKNOWN_TYPE
  if (facts.has("string")) return { k: "str" }
  if (facts.has("number")) return { k: "num" }
  if (facts.has("bigint")) return { k: "bigint" }
  if (facts.has("void")) return { k: "void" }
  if (facts.has("undefined")) return { k: "undef" }
  if (facts.has("null")) return { k: "null" }
  if (facts.has("never")) {
    return typeDiagnostic(ctx, "TSL-E116", at, "`never` is unresolvable in v0")
  }
  if (facts.has("esSymbol")) return typeDiagnostic(ctx, "TSL-E102", at, "`symbol`")
  // A template literal type (`${string}:${string}`, `id-${number}`) maps to `str` (T-P0-74): every value of it is a
  // string primitive, whatever its holes, and the type is erased at runtime, so `str` holds every value the program can
  // hold and the model computes on it as JavaScript does. The pattern is a refinement the model drops, as T-P6-21 drops
  // a number literal union's: a claim proven over `str` holds on the pattern's strings, and a result loses only what a
  // proof re-derives from the body. A union of it with another string-kind member never reaches here: `mapUnion`
  // refuses it TSL-E103, so no string belongs to two members. A string-mapped type (`Uppercase<string>`) stays refused.
  if (facts.has("templateLiteral")) return wider({ k: "str" }, [type])
  if (facts.has("stringMapping")) {
    return typeDiagnostic(ctx, "TSL-E110", at, "string-mapped type")
  }
  if (facts.has("indexedAccess")) {
    return typeDiagnostic(ctx, "TSL-E116", at, "unresolved indexed-access type")
  }
  if (facts.has("conditional")) return mapConditional(ctx, type, at, depth)
  // A substitution type (`NoInfer<T>`; the checker's form of `T` in a conditional's true branch) is its base type (T-P6-65): a
  // bound base gives its binding, an unbound one refuses naming itself. Its constraint would widen it, so an unread base refuses.
  if (facts.has("substitution")) {
    const base = certain(() => adapter.substitutionBase(type))
    if (base !== undefined) return mapType(ctx, base, at, depth + 1)
    return typeDiagnostic(ctx, "TSL-E111", at, "the base type of a substitution type is unreadable")
  }
  if (facts.has("typeParameter")) {
    const symbolId = typeSymbol === undefined ? undefined : adapter.symbolId(typeSymbol)
    const bound = symbolId === undefined ? undefined : ctx.typeBindings?.get(symbolId)
    if (bound !== undefined) return bound
    return typeDiagnostic(ctx, "TSL-E111", at, unboundTypeParameterDetail(ctx, typeSymbol))
  }

  if (facts.has("literal")) {
    const value = literalValue(ctx, type)
    return value === undefined
      ? typeDiagnostic(ctx, "TSL-E100", at, adapter.stringLiteralText(type) !== undefined ? "unknown literal value: the checker reports U+FFFD, which it also reports for a lone surrogate, and no literal of the source spells this type, so its exact UTF-16 code units are unknown" : "unknown literal value")
      : { k: "lit", value }
  }

  // The `Enum` flag itself: an enum type that is not a union of its literal
  // members (literals are handled above, unions below).
  if (facts.has("enum") && !facts.has("union")) {
    // Collected string enums resolve through the symbol cache above; an
    // enum reaching this point was never collected (non-string or foreign).
    return typeDiagnostic(ctx, "TSL-E114", at, "enum is not a collectable string enum")
  }

  return mappedOnce(ctx, "structural", type, at, depth, maxDepth, () => mapStructure(ctx, type, at, depth))
}

/** The mapping of a type that holds other types: a union, an intersection, a list, a tuple or an object type. One that stays in another
 * module is a reference to its declaration there (T-P6-413). */
function mapStructure(ctx: TypeMapContext, type: CheckerType, at: Node, depth: number): TsirType | Diagnostic {
  const known = typeOfAnotherModule(ctx, type)
  if (known !== undefined) return known
  const mapped = mapParts(ctx, type, at, depth)
  if (isDiagnostic(mapped)) return refusedAtUse(ctx, type, at, mapped)
  if (mapped.k === "ref") caches(ctx).declared.set(ctx.adapter.typeId(type), mapped.decl)
  return mapped
}

function mapParts(ctx: TypeMapContext, type: CheckerType, at: Node, depth: number): TsirType | Diagnostic {
  const adapter = ctx.adapter
  const facts = adapter.typeFacts(type)
  if (facts.has("union")) {
    const parts = certain(() => adapter.unionParts(type))
    // A union of object types whose members are those of an alias of the module resolves to that alias's declaration, whichever
    // way it is written (T-P6-154): registered (finished, or in flight further up the stack: a recursive or mutually recursive
    // occurrence, T-P0-29) → `ref`; not yet met → mapped under the alias's name, which pre-registers it before its member fields
    // map.
    const union = declaredUnionOf(ctx, parts)
    if (union !== undefined) return mapNamedUnion(ctx, parts, at, depth, union)
    return mapUnion(ctx, parts, at, depth)
  }
  if (facts.has("intersection")) {
    return mapIntersection(ctx, certain(() => adapter.intersectionParts(type)), at, depth, type)
  }

  // Mapped instantiations are transparent wrappers around their first type
  // argument (schema-instance shapes travel this path); the unresolved
  // empty case refuses below in mapObject.
  if (facts.has("mapped")) {
    const args = typeArgumentsOf(ctx, type)
    if (args !== undefined && args.length > 0) {
      return mapType(ctx, args[0]!, at, depth)
    }
  }

  if (certain(() => facts.has("array"))) {
    const name = certain(() => adapter.libraryTypeName(type))
    // `ReadonlyArray` is the program's when a class of a script merges with it (T-P6-206): mapped by its members, as any other.
    if (name === undefined) return mapObject(ctx, type, at, depth)
    const args = typeArgumentsOf(ctx, type)
    if (args === undefined || args.length !== 1) {
      return typeDiagnostic(ctx, "TSL-E112", at, "array without exactly one element type")
    }
    const elem = mapType(ctx, args[0]!, at, depth + 1)
    if (isDiagnostic(elem)) return elem
    return { k: "array", elem, readonly: name === "ReadonlyArray" }
  }

  if (certain(() => facts.has("tuple"))) {
    return mapTuple(ctx, type, at, depth)
  }

  return mapObject(ctx, type, at, depth)
}

/** The text of `at` as the name of a declaration, or `""`. */
export function nameSpelledAt(adapter: CheckerAdapter, at: Node): string {
  let referenceName = propertyNameOf(adapter, at)
  if (referenceName === "") {
    // Some acquisition paths hand back handles whose `text` is not served
    // (schema-wrapped types): the source text is the stable fallback for
    // the alias-name lookup only (T-P1-17).
    referenceName = certain(() => adapter.nodeText(at)).trim()
  }
  return referenceName
}

/** Whether the alias the text of `at` keys is the type `type` is (T-P6-237): `at` refers to the module's own top-level
 * declaration, and `type` is the whole type `at` names. A part of a type is mapped at the node of the whole (a channel of an
 * `Effect`, the awaited type of a `Promise`), and the name there is the whole's; and a type parameter may share the name of an
 * alias. */
function namesTypeAt(ctx: TypeMapContext, type: CheckerType, at: Node): boolean {
  const { adapter } = ctx
  const name = at.kind === SyntaxKind.TypeReference ? (at as unknown as { readonly typeName: Node }).typeName : at
  const symbol = certain(() => adapter.symbolAt(name))
  if (symbol === undefined || !isOwnTopLevel(ctx, symbol)) return false
  const named = certain(() => adapter.typeAt(at))
  return named !== undefined && adapter.typeId(named) === adapter.typeId(type)
}

/** The declarations whose own type parameter can reach `mapType` unbound, as a TSL-E111 detail names them (T-P6-16). A generic
 * type alias, interface or class has its parameters bound at each instantiation (T-P6-13) and its body is never mapped alone; a
 * call or construct signature, a constructor type, a mapped type and an `infer` clause are refused or resolved before their
 * parameter is mapped. A parameter of any other owner is named without its generic. */
const TYPE_PARAMETER_OWNERS: ReadonlyMap<SyntaxKind, string> = new Map([
  [SyntaxKind.FunctionDeclaration, "function"],
  [SyntaxKind.FunctionExpression, "function"],
  [SyntaxKind.ArrowFunction, "function"],
  [SyntaxKind.MethodDeclaration, "method"],
  [SyntaxKind.MethodSignature, "method"],
  [SyntaxKind.FunctionType, "function type"],
])

/** The most source text a TSL-E111 detail quotes for an anonymous generic. */
const OWNER_TEXT_LIMIT = 80

/**
 * The detail of a TSL-E111 refusal (T-P6-16): the type parameter no binding in force answers, and the generic it belongs to
 * (`type parameter \`U\` of method \`map\``; an anonymous generic is quoted, `of function type \`<T>(a: T) => T\``), so a
 * user sees which binding is missing. `symbol` is the type parameter's own.
 */
function unboundTypeParameterDetail(ctx: TypeMapContext, symbol: SymbolRef | undefined): string {
  const adapter = ctx.adapter
  if (symbol === undefined) return "a type parameter without a symbol is not bound here"
  const name = adapter.symbolName(symbol)
  const declaration = certain(() => adapter.primaryDeclaration(symbol))
  const owner = declaration === undefined ? undefined : certain(() => adapter.parentOf(declaration))
  const kind = owner === undefined ? undefined : TYPE_PARAMETER_OWNERS.get(owner.kind)
  if (owner === undefined || kind === undefined) return `type parameter \`${name}\` is not bound here`
  const ownerName = (owner as { readonly name?: Node }).name
  if (ownerName !== undefined) return `type parameter \`${name}\` of ${kind} \`${propertyNameOf(adapter, ownerName)}\` is not bound here`
  const source = certain(() => adapter.nodeText(owner)).replace(/\s+/g, " ").trim()
  const quoted = source.length > OWNER_TEXT_LIMIT ? `${source.slice(0, OWNER_TEXT_LIMIT)}…` : source
  return `type parameter \`${name}\` of ${kind} \`${quoted}\` is not bound here`
}

/** A conditional type the checker left deferred (T-P6-15, ADR-EL-001). A conditional whose check type is concrete never
 * reaches here: the checker resolves it to its branch, distributing over a union member by member, and the mapper maps that
 * branch. A deferred one is resolved only by the checker's own instantiation at the monomorphized instance being lowered
 * (`instantiateConditional`); the front end never evaluates one. Otherwise it is refused TSL-E105, naming its check type. */
function mapConditional(ctx: TypeMapContext, type: CheckerType, at: Node, depth: number): TsirType | Diagnostic {
  const instantiated = ctx.instantiateConditional?.(type)
  if (instantiated?.k === "ambiguous") {
    return typeDiagnostic(ctx, "TSL-E105", at, `unresolved conditional type: the call sites of this instance resolve it to different types (check type ${checkTypeText(ctx, type, at)})`)
  }
  if (instantiated !== undefined && !ctx.adapter.typeFacts(instantiated.type).has("conditional")) {
    return mapType(ctx, instantiated.type, at, depth + 1)
  }
  const deferred = instantiated?.type ?? type
  const alias = certain(() => ctx.adapter.aliasSymbol(deferred))
  const within = alias === undefined ? "" : ` of type alias \`${ctx.adapter.symbolName(alias)}\``
  return typeDiagnostic(ctx, "TSL-E105", at, `unresolved conditional type${within}: deferred on its check type ${checkTypeText(ctx, deferred, at)}`)
}

/** The check type of a conditional, as the checker prints it (`T`), for a refusal's detail. */
function checkTypeText(ctx: TypeMapContext, type: CheckerType, at: Node): string {
  const check = certain(() => ctx.adapter.conditionalCheckType(type))
  return check === undefined ? "(unreadable)" : `\`${certain(() => ctx.adapter.typeText(check, at))}\``
}

/** The members of a union that are no nil, and which nils it has: `undefined`, `null` or both. */
function splitNils(ctx: TypeMapContext, given: readonly CheckerType[]): { readonly rest: readonly CheckerType[]; readonly none: "undef" | "null" | "both" | undefined } {
  const rest: CheckerType[] = []
  let none: "undef" | "null" | "both" | undefined
  for (const part of flatMembers(ctx.adapter, given)) {
    const facts = ctx.adapter.typeFacts(part)
    if (facts.has("undefined")) none = none === "null" || none === "both" ? "both" : "undef"
    else if (facts.has("null")) none = none === "undef" || none === "both" ? "both" : "null"
    else rest.push(part)
  }
  return { rest, none }
}

/** A type alias of the module whose type is a union of object types, beside nils or not (T-P6-154). */
interface UnionAlias {
  readonly name: string
  /** The members of its union that are no nil, in the checker's order. */
  readonly members: readonly CheckerType[]
  /** The type node the alias names. */
  readonly target: Node
  readonly nilable: boolean
}

/** The union aliases of a module by the key of their members ({@link membersKey}), in source order: a function of the source
 * alone, so no rollback concerns it. An alias set aside later stays, and a use of its union is refused with it
 * ({@link mapNamedUnion}). */
const unionAliasesOf = new WeakMap<TypeMapContext, ReadonlyMap<string, readonly UnionAlias[]>>()

/** The identity of a union's members without the nils: their checker type ids, in no order. `undefined` unless there are two or
 * more and each is an object type: no other union has a declaration that an alias names. */
export function membersKey(ctx: TypeMapContext, parts: readonly CheckerType[]): { readonly key: string; readonly nilable: boolean; readonly rest: readonly CheckerType[] } | undefined {
  const { rest, none } = splitNils(ctx, parts)
  if (rest.length < 2 || !rest.every((part) => ctx.adapter.typeFacts(part).has("object"))) return undefined
  return { key: rest.map((part) => ctx.adapter.typeId(part)).sort((a, b) => a - b).join(), nilable: none !== undefined, rest }
}

/** The union aliases of the module by their members, read once. A panic refuses the declaration being mapped (`certain`), as a
 * union taken for undeclared would be declared a second time. `undefined` before the collection, and after its rollback: no
 * alias declares anything there. */
function unionAliases(ctx: TypeMapContext): ReadonlyMap<string, readonly UnionAlias[]> | undefined {
  if (caches(ctx).namedAliases.size === 0) return undefined
  const known = unionAliasesOf.get(ctx)
  if (known !== undefined) return known
  const table = new Map<string, UnionAlias[]>()
  for (const statement of ctx.sourceFile.statements ?? []) {
    if (statement.kind !== SyntaxKind.TypeAliasDeclaration) continue
    const { name: nameNode, type: target } = statement as unknown as TypeAliasDeclaration
    const name = propertyNameOf(ctx.adapter, nameNode)
    // A generic alias has no one union (T-P6-13), and one a contained panic set aside is not collected.
    if (!caches(ctx).namedAliases.has(name)) continue
    const type = certain(() => ctx.adapter.typeAt(target))
    const members = type === undefined ? undefined : membersKey(ctx, certain(() => ctx.adapter.unionParts(type)))
    if (members !== undefined) table.set(members.key, [...(table.get(members.key) ?? []), { name, members: members.rest, target, nilable: members.nilable }])
  }
  unionAliasesOf.set(ctx, table)
  return table
}

/** The nodes a union alias spells, through unions and parentheses, in source order: each is a member, or a type with several. */
const memberNodesOf = (node: Node): readonly Node[] =>
  node.kind === SyntaxKind.UnionType ? (node as UnionTypeNode).types.flatMap(memberNodesOf)
  : node.kind === SyntaxKind.ParenthesizedType ? memberNodesOf((node as unknown as { readonly type: Node }).type)
  : [node]

/** Whether the target of a union alias spells the members: no one node of it, through unions and parentheses, already holds them
 * all, as `U` does in `U | undefined`, and as `Maybe<U>` and `NonNullable<M>` do. */
function spellsMembers(ctx: TypeMapContext, target: Node, key: string): boolean {
  return !memberNodesOf(target).some((node) => {
    const leaf = certain(() => ctx.adapter.typeAt(node))
    return leaf !== undefined && membersKey(ctx, certain(() => ctx.adapter.unionParts(leaf)))?.key === key
  })
}

/** The alias whose declaration holds the members of a union of object types, given by its parts (T-P6-154). The members decide
 * it, never the way the union is written: `U`, `U | undefined`, `Maybe<U>`, `NonNullable<Maybe<U>>`, `Exclude<…>`, an alias of any
 * of them and the union a test leaves have the members of `U`, so all are at the declaration `U`. Among the aliases with these
 * members it is the first in source order that spells them, before one that takes them from another type; and among those,
 * one that adds no nil. The answer is read from the declarations, so it is the same whichever alias is mapped first, and while
 * one of them is in flight. A union that stays in another module is its declaration there, given by its id (T-P6-413), whatever alias of
 * this module takes its members. `undefined` when no alias has these members. */
export function declaredUnionOf(ctx: TypeMapContext, parts: readonly CheckerType[]): string | undefined {
  const members = membersKey(ctx, parts)
  if (members === undefined) return undefined
  return caches(ctx).foreign.unions.get(members.key) ?? declaringAlias(ctx, members.key)?.name
}

/** The unions that the aliases of the module declare: their members ({@link membersKey}) and the alias that declares each. */
export const unionsByMembers = (ctx: TypeMapContext): readonly (readonly [members: string, alias: string])[] =>
  [...(unionAliases(ctx)?.keys() ?? [])].flatMap((key) => {
    const alias = declaringAlias(ctx, key)?.name
    return alias === undefined ? [] : [[key, alias] as const]
  })

/** The alias that declares the union with the members `key` ({@link declaredUnionOf}). */
function declaringAlias(ctx: TypeMapContext, key: string): UnionAlias | undefined {
  const aliases = unionAliases(ctx)?.get(key) ?? []
  if (aliases.length < 2) return aliases[0]
  const spelled = aliases.filter((alias) => spellsMembers(ctx, alias.target, key))
  const named = spelled.length > 0 ? spelled : aliases
  return named.find((alias) => !alias.nilable) ?? named[0]!
}

/** Chooses the declaration of the union that the alias `alias` of the module declares, and the record of each of its variants,
 * before any alias or interface of the module maps (T-P6-208), as the names of the interfaces are. They depend on the alias and
 * the tags alone, so a field that names the union or a member of it refers to the declaration it will be, wherever the union is
 * declared and whatever is in flight. Nothing is chosen for an alias that declares no union, or one that is no tagged union the
 * mapper declares: a union of the library, records without a tag, or members whose tag the checker does not show. */
export function chooseVariants(ctx: TypeMapContext, alias: string, id: TypeId, at: Node): void {
  const [key] = [...(unionAliases(ctx) ?? [])].find(([, aliases]) => aliases.some((one) => one.name === alias)) ?? []
  const declaring = key === undefined ? undefined : declaringAlias(ctx, key)
  if (declaring?.name !== alias) return
  const { members, target } = declaring
  if (effectUnionOf(ctx, members) !== undefined) return
  const { discriminant } = discriminantOf(ctx, members)
  if (discriminant === undefined) return
  caches(ctx).ids.set(alias, id)
  // An earlier pass refused it after a type was at one of its variants, or after it took the name of another's: it has none.
  if (caches(ctx).unclaimableUnions.has(id)) return
  const tagOf = new Map(members.map((member, index) => [ctx.adapter.typeId(member), discriminant.tags[index]!]))
  const records = new Map<TsirTag, { readonly id: TypeId; readonly name: string }>()
  for (const tag of spelledTags(ctx, target, tagOf)) {
    // The name may be free after all: the union that took it is one of these, and may be refused.
    if (caches(ctx).reservedNames.has(synthesizedName(alias, [variantName(tag)]).spelled)) {
      for (const earlier of caches(ctx).chosenVariants.keys()) caches(ctx).claimedUnions.add(caches(ctx).ids.get(earlier)!)
    }
    const identity = namedVariantIdentity(ctx, alias, id, tag, at)
    // The union is refused with it when it maps.
    if (isDiagnostic(identity)) return
    records.set(tag, identity)
  }
  caches(ctx).chosenVariants.set(alias, records)
  for (const [member, tag] of tagOf) {
    caches(ctx).variantRecords.set(member, [...(caches(ctx).variantRecords.get(member) ?? []), { union: id, record: records.get(tag)!.id }])
  }
}

/** The tags of a union in the order its alias spells the members, so that of two tags that spell one name (`b` and `B`) the first
 * in the source keeps it. A node with several members (`Exclude<U, A>`, another alias) gives theirs in the order of
 * {@link byVariantName}: the checker's order may depend on their names or places. */
function spelledTags(ctx: TypeMapContext, target: Node, tagOf: ReadonlyMap<number, TsirTag>): readonly TsirTag[] {
  return [...new Set(memberNodesOf(target).flatMap((node) => {
    const spelled = certain(() => ctx.adapter.typeAt(node))
    const tags = spelled === undefined ? [] : splitNils(ctx, certain(() => ctx.adapter.unionParts(spelled))).rest.flatMap((part) => tagOf.get(ctx.adapter.typeId(part)) ?? [])
    return tags.sort(byVariantName)
  }))]
}

/** The variant record of an object type that is a member of a union the module declares (T-P6-208): that of the first such
 * union, in source order, that the collection does not refuse. The declarations decide it, never their order, nor the way or
 * the moment the type is reached: every record was chosen before a field mapped ({@link chooseVariants}), and a union refused
 * after a member was read as its variant runs the collection again without it (`claimedUnions`). So an alias, a field and a
 * value of the type are at one record. `undefined` when no declared union has the member. */
export function declaredVariantOf(ctx: TypeMapContext, type: CheckerType): TypeId | undefined {
  const variants = caches(ctx).variantRecords.get(ctx.adapter.typeId(type)) ?? []
  const own = variants.find(({ union }) => caches(ctx).ids.get(idName(union)) === union || isOfAnotherModule(ctx, union))
  if (own !== undefined) caches(ctx).claimedUnions.add(own.union)
  return own?.record
}

/** A union, given by its members, whose members without the nils are those of the alias `union`: the declaration of that alias
 * (registered, or mapped here under its name), in an option of the nils when it has any (T-P6-139). */
export function mapNamedUnion(ctx: TypeMapContext, parts: readonly CheckerType[], at: Node, depth: number, union: string): TsirType | Diagnostic {
  const declared = isOfAnotherModule(ctx, union) ? (union as TypeId) : caches(ctx).ids.get(union)
  if (declared === undefined) {
    // A declaration the collection refused (a field, a cycle through a `Map`, `TSL-E109`) or set aside is not in `ids`: its union is
    // refused with it, never declared again, as its members are at records of their own.
    const unmapped = caches(ctx).refusedUnions.get(union)
    if (unmapped !== undefined) return { ...unmapped, span: spanOf(at, ctx.sourceFile, ctx.repoRoot) }
    const refused = caches(ctx).aliases.get(union)
    return refused !== undefined && isDiagnostic(refused) ? refused : mapUnion(ctx, parts, at, depth, union)
  }
  const { none } = splitNils(ctx, parts)
  const ref: TsirType = { k: "ref", decl: declared }
  return none === undefined ? ref : { k: "option", some: ref, none }
}

/** The type of an expression that is a union of some variants of the tagged union its value goes to (T-P6-349): that union, whose value
 * it still is. The expression is a literal written for the union (`f([p])`, `c ? a : b`), or a variable or a property that is declared at
 * it and that a test left some variants of, where the union is expected or where a property of the value is read. `undefined` for any
 * other: a type has the variants it has. */
function mapAtPlace(ctx: TypeMapContext, type: CheckerType, at: Node): TsirType | Diagnostic | undefined {
  const { adapter } = ctx
  if (at.kind === SyntaxKind.ObjectLiteralExpression) return mapAtDeclaration(ctx, type, at)
  const list = at.kind === SyntaxKind.ArrayLiteralExpression
  if (!PLACED_LITERALS.has(at.kind)) return mapAtRead(ctx, type, at)
  if (!adapter.typeFacts(type).has(list ? "object" : "union")) return undefined
  const place = certain(() => adapter.contextualType(at))
  if (place === undefined) return undefined
  if (!list) return mapSomeOf(ctx, type, place, at, true)
  const elementOf = (of: CheckerType): CheckerType | undefined => {
    const [one, ...others] = splitNils(ctx, [of]).rest.flatMap((part) => (adapter.typeFacts(part).has("union") ? splitNils(ctx, certain(() => adapter.unionParts(part))).rest : [part]))
    return one === undefined || others.length > 0 || !certain(() => adapter.typeFacts(one).has("array")) ? undefined : typeArgumentsOf(ctx, one)?.[0]
  }
  const [own, wanted] = [elementOf(type), elementOf(place)]
  const elem = own === undefined || wanted === undefined ? undefined : mapSomeOf(ctx, own, wanted, at, true)
  return elem === undefined || isDiagnostic(elem) ? elem : { k: "array", elem, readonly: false }
}
const PLACED_LITERALS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ArrayLiteralExpression, SyntaxKind.ConditionalExpression, SyntaxKind.BinaryExpression])

/** {@link mapAtPlace} of an object literal: the interface or class it is written for, when that has a constant (which its record holds, as the
 * record of the literal's own type does not) and otherwise the same properties. A literal with no constant has that record
 * by its fields (`namedRecordOf`). */
function mapAtDeclaration(ctx: TypeMapContext, type: CheckerType, at: Node): TsirType | undefined {
  const { adapter } = ctx
  const place = certain(() => adapter.contextualType(at))
  const [wanted, ...others] = place === undefined ? [] : splitNils(ctx, adapter.typeFacts(place).has("union") ? certain(() => adapter.unionParts(place)) : [place]).rest
  if (wanted === undefined || others.length > 0 || !hasOwnRecord(ctx, wanted)) return undefined
  const mapped = mapType(ctx, wanted, at, 1)
  const record = isDiagnostic(mapped) || mapped.k !== "ref" ? undefined : caches(ctx).decls.get(mapped.decl)
  if (isDiagnostic(mapped) || record?.k !== "record" || constantFields(record.fields).length === 0) return undefined
  return signatureOf(ctx, type, at) === fieldSignature(record.fields) ? mapped : undefined
}

/** The properties of an object type, as the fields they map to ({@link fieldSignature}); `undefined` where one has no type. No record is
 * declared for it. */
function signatureOf(ctx: TypeMapContext, type: CheckerType, at: Node): string | undefined {
  const { adapter } = ctx
  const fields: TsirField[] = []
  for (const property of orderedProperties(adapter, type)) {
    const of = certain(() => adapter.typeOfSymbol(property))
    const field = of === undefined ? undefined : mapType(ctx, of, at, 1)
    if (field === undefined || isDiagnostic(field)) return undefined
    fields.push(recordField(ctx, adapter.symbolName(property), field, property, of!))
  }
  return fieldSignature(fields)
}

/** {@link mapAtPlace} of a variable or a property. */
function mapAtRead(ctx: TypeMapContext, type: CheckerType, at: Node): TsirType | Diagnostic | undefined {
  const { adapter } = ctx
  const named = at.kind === SyntaxKind.Identifier ? at : at.kind === SyntaxKind.PropertyAccessExpression ? (at as unknown as { readonly name: Node }).name : undefined
  if (named === undefined || !adapter.typeFacts(type).has("union")) return undefined
  const symbol = certain(() => adapter.symbolAt(named))
  const declared = symbol === undefined ? undefined : certain(() => adapter.typeOfSymbol(symbol))
  if (declared === undefined) return undefined
  if ((at.parent as unknown as { readonly expression?: Node }).expression === at && RECEIVER_OF.has(at.parent.kind)) return mapSomeOf(ctx, type, declared, at)
  const place = certain(() => adapter.contextualType(at))
  if (place === undefined) return undefined
  const members = (of: CheckerType): readonly number[] => splitNils(ctx, adapter.typeFacts(of).has("union") ? certain(() => adapter.unionParts(of)) : [of]).rest.map((part) => adapter.typeId(part))
  const wanted = new Set(members(place))
  return members(declared).every((id) => wanted.has(id)) ? mapSomeOf(ctx, type, declared, at) : undefined
}
const RECEIVER_OF: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.PropertyAccessExpression, SyntaxKind.ElementAccessExpression])

/** `declared`, in an option of the nils that `type` has, where `type` is a union of some of its variants. The checker gives an object literal
 * a type of its own: in the type of a literal (`written`), a member is the variant that has its properties. */
function mapSomeOf(ctx: TypeMapContext, type: CheckerType, declared: CheckerType, at: Node, written = false): TsirType | Diagnostic | undefined {
  const { adapter } = ctx
  // The declared type itself, which most reads have, is no part of it: known without a look at its members (T-P6-484).
  if (adapter.typeId(type) === adapter.typeId(declared)) return undefined
  if (!adapter.typeFacts(type).has("union") || !adapter.typeFacts(declared).has("union")) return undefined
  const { rest, none } = splitNils(ctx, certain(() => adapter.unionParts(type)))
  const whole = splitNils(ctx, certain(() => adapter.unionParts(declared))).rest
  const ids = new Set(whole.map((part) => adapter.typeId(part)))
  if (rest.length < 2 || rest.length >= whole.length || ![...rest, ...whole].every((part) => adapter.typeFacts(part).has("object"))) return undefined
  const others = rest.filter((part) => !ids.has(adapter.typeId(part)))
  if (others.length > 0) {
    if (!written) return undefined
    const variants = new Set(whole.map((part) => signatureOf(ctx, part, at)))
    if (!others.every((part) => variants.has(signatureOf(ctx, part, at) ?? ""))) return undefined
  }
  const union = declaredUnionOf(ctx, whole)
  const mapped = union === undefined ? mapUnion(ctx, whole, at, 0) : mapNamedUnion(ctx, whole, at, 0, union)
  return isDiagnostic(mapped) || none === undefined ? mapped : { k: "option", some: mapped, none }
}

/** A union given by its members. `union` is the alias of the module that declares them ({@link declaredUnionOf}), and nothing
 * else is a name: not the field, the parameter or the constant the union is written at (T-P6-226). A union no alias declares is
 * the declared one with the same variants (`namedUnionOf`) or is named by its variants, so it takes no other declaration's place. */
export function mapUnion(
  ctx: TypeMapContext,
  given: readonly CheckerType[],
  at: Node,
  depth: number,
  union?: string,
  givenNodes?: readonly Node[],
): TsirType | Diagnostic {
  // The checker does not distribute `NoInfer` into a union: `NoInfer<A | undefined> | undefined` has the members `A` and
  // `undefined`, and mapped member by member it would be an option of an option, which no Lean type stands for (T-P6-65).
  const parts = flatMembers(ctx.adapter, given)
  const { rest: present, none } = splitNils(ctx, parts)
  const rest = withoutEmptyLists(ctx, present, at, depth)
  if (rest.length === 0) {
    return none === "undef"
      ? { k: "undef" }
      : none === "null"
        ? { k: "null" }
        : typeDiagnostic(ctx, "TSL-E103", at, "union of only null and undefined")
  }
  // The nodes are read by position: a union that lost a member or gained one has none.
  const memberNodes = parts.length === given.length && rest.length === present.length ? givenNodes : undefined
  if (none === undefined && rest.length === 1 && present.length > 1) return mapType(ctx, rest[0]!, at, depth + 1)
  // `T | null | undefined` (T-P6-56): an option whose `none` is `both`, one Lean carrier with two absent values
  // (`TsLean.Nullish`: `undef`, `null`, `val`), so `null === undefined` stays false (ECMA-262 §7.2.15) and `x === null`,
  // `x === undefined`, truthiness and `??` are exact. Before T-P6-56 it was refused (TSL-E123): the option had ONE absent
  // value, which would have identified the two nils.
  if (none !== undefined && rest.length === 1) {
    const some = mapType(ctx, rest[0]!, at, depth + 1)
    if (isDiagnostic(some)) return some
    // A `void` may be any value (T-P6-262), `undefined` among them, so beside it `undefined` adds none, and neither does it
    // beside a type parameter bound to `undefined`. An option of one would hold `undefined` as `none` and as `some`, and an
    // element read out of a `void[]` tested as present (T-P6-155).
    if (none === "undef" && (some.k === "void" || some.k === "undef")) return some
    // A type parameter bound to an absent-able type (`T | undefined` with
    // `T = number | null`, `T = null`, `T = void` under `| null`) reaches
    // here as a nested absent value the checker's own union never shows: the
    // Lean `Option` would then hold `null` and `undefined` as `none` and
    // `some none`, and an argument `null` is passed as the outer `none`
    // (`idU<number | null>(null) === undefined` answered true; TSL-E123).
    const inside = absentKinds(some)
    // Under `both` any nil beneath is refused too (no kind equals `both`): the carrier has no third absent value.
    if (inside.size > 0 && [...inside].some((kind) => kind !== none)) {
      return typeDiagnostic(
        ctx,
        "TSL-E123",
        at,
        `${parts.map((p) => ctx.adapter.typeText(p)).join(" | ")}: \`${ctx.adapter.typeText(rest[0]!)}\` itself admits ${[...inside].map((k) => (k === "undef" ? "undefined" : "null")).join(" and ")} beneath the \`${none === "undef" ? "undefined" : none === "null" ? "null" : "null | undefined"}\` absent value (an instantiated type parameter or \`void\`)`,
      )
    }
    return { k: "option", some, none }
  }
  if (none !== undefined) {
    const inner = mapUnion(ctx, rest, at, depth + 1, union)
    if (isDiagnostic(inner)) return inner
    return { k: "option", some: inner, none }
  }

  // `Option.Option<A> | undefined`: the nils of the program beside a union `effect` declares (T-P6-237).
  const library = mapEffectUnion(ctx, rest, at, depth)
  if (library !== undefined) return library

  // T-CHK-26: a union member that is a member literal of a refused enum (the checker flattens
  // `Many | undefined` into the enum's member literals) refuses by kind, like the enum itself.
  for (const part of rest) {
    if (literalValue(ctx, part) === undefined) continue
    const partSymbol = certain(() => ctx.adapter.typeSymbol(part))
    const refusedMember = partSymbol === undefined ? undefined : refusedEnumUse(ctx, partSymbol, at)
    if (refusedMember !== undefined) return refusedMember
  }

  // T-P6-08: members of two or more distinct `typeof` kinds, all primitive, are a sum discriminated by `typeof`.
  const typeofUnion = mapTypeofUnion(ctx, rest, at, depth)
  if (typeofUnion !== undefined) return typeofUnion

  // T-P6-109: string literals beside `string & {}` hold any string, so the union is the string model, as `string` is.
  if (rest.some((p) => isOpenString(ctx, p)) && rest.every((p) => isOpenString(ctx, p) || (primitiveKind(ctx, p) === "string" && literalValue(ctx, p) !== undefined))) return { k: "str" }

  // T-P6-21: a union of number literal types (`1 | -1 | 0`, the inferred result of a comparator; with `number` among
  // them the checker has already reduced it to `number`) is the number model: every member is a `JsNum` value
  // (ADR-EL-008), and the refinement dropped is what a proof re-derives from the body. Not an enum, so arithmetic on it
  // (`-cmp(a, b)`) keeps its number meaning. A member of a TypeScript `enum` keeps the enum's rules.
  if (rest.every((p) => numberLiteralMember(ctx, p))) return wider({ k: "num" }, rest)

  const literals = literalParts(ctx, rest)
  if (literals !== undefined) {
    // `boolean` surfaces as the literal union `true | false` on this
    // checker; exactly that pair is the one non-string literal union with
    // a v0 form.
    if (literals.length === 2 && literals.every((v) => typeof v === "boolean")) {
      return { k: "bool" }
    }
    if (literals.every((v) => typeof v === "string")) {
      // Enums keep the T-P0-05 synthesized name (member-derived): only a union
      // has the alias's, as recursion needs the stable self-ref name.
      // The name is a concatenation, so the identity is decided by the members (T-P2-51): an enum with the same name and
      // other members, or a user declaration of that name, sends this one to its structural name.
      const members = [...literals].sort()
      const membersKey = canonicalJson(members)
      const identity = synthesizedIdentity(
        ctx,
        synthesizedName("Enum", members),
        membersKey,
        (existing) => existing.k === "enum" && canonicalJson(existing.members) === membersKey,
        caches(ctx).reservedNames,
        at,
      )
      if (isDiagnostic(identity)) return identity
      if (!caches(ctx).decls.has(identity.id)) {
        caches(ctx).decls.set(identity.id, { k: "enum", id: identity.id, name: identity.name, members })
      }
      noteDeclSite(ctx, identity.id, at)
      return { k: "ref", decl: identity.id }
    }
    return typeDiagnostic(ctx, "TSL-E103", at, "non-string literal union has no enum form in v0")
  }

  if (rest.every((p) => ctx.adapter.typeFacts(p).has("object"))) {
    return mapDiscriminatedUnion(ctx, rest, at, depth, union, memberNodes)
  }
  const hasObject = rest.some((p) => ctx.adapter.typeFacts(p).has("object"))
  if (rest.some((p) => inexactStringLiteral(ctx, p))) return typeDiagnostic(ctx, "TSL-E103", at, "a member's string literal holds U+FFFD, which the checker also reports for a lone surrogate, and no literal of the source spells it, so its exact UTF-16 code units are unknown")
  const hasLiteral = rest.some((p) => literalValue(ctx, p) !== undefined)
  if (hasObject && hasLiteral) {
    return typeDiagnostic(ctx, "TSL-E117", at, "union mixes literal and object members")
  }
  return typeDiagnostic(
    ctx,
    "TSL-E103",
    at,
    rest.map((p) => ctx.adapter.typeText(p)).join(" | "),
  )
}

/** The `typeof` kind of a union member when it is a primitive or a literal of one (`stringLike` holds template literal
 * and string-mapped types too: they map, or refuse, with their group). A member of a TypeScript `enum` has none: an
 * enum's members map by the enum's own rules (a string enum is one `enum` declaration, a mixed or numeric one is refused
 * `TSL-E114`), which this union must not bypass, even when the refused-enum check above could not read the member's
 * owner (a contained checker panic, T-CHK-04). */
function primitiveKind(ctx: TypeMapContext, part: CheckerType): TypeofTag | undefined {
  const facts = ctx.adapter.typeFacts(part)
  if (facts.has("enum")) return undefined
  if (facts.has("stringLike")) return "string"
  if (facts.has("numberLike")) return "number"
  if (facts.has("bigintLike")) return "bigint"
  if (facts.has("booleanLike")) return "boolean"
  return isOpenString(ctx, part) ? "string" : undefined
}

/** A union (no `null`/`undefined` left in it) whose members are all primitives or literals of them, of at least two
 * distinct `typeof` kinds (`string | number`, `string | boolean`, `"a" | "b" | number`), mapped to a `typeofUnion`
 * declaration (`tsir/0.7`, T-P6-08): one member per kind, each the mapping of that kind's parts alone (the existing
 * rules: `true | false` is `bool`, string literals are an `enum`, a union of number literals is `number`
 * beside a record and refuses without one).
 * `undefined` when the union is not of that shape (one kind, or a non-primitive member): the caller's rules apply.
 * One member may be an object: an array of strings (T-P6-22) or the ES-lib `Date` (T-P6-57), and one a record, alone or
 * beside the `Date` (T-P6-108, {@link mapRecordMember}); `Date | Options` holds no primitive member at all.
 * Like an enum, it is a synthesized structural declaration of the module, named by its kinds and its record
 * (`StringOrNumber`, `StringOrDateOrOptions`); the same members are the same declaration. */
function mapTypeofUnion(ctx: TypeMapContext, parts: readonly CheckerType[], at: Node, depth: number): TsirType | Diagnostic | undefined {
  const groups = new Map<MemberKind, CheckerType[]>()
  for (const part of parts) {
    const kind = primitiveKind(ctx, part) ?? (stringArrayCandidate(ctx, part) || dateCandidate(ctx, part) ? "object" : ctx.adapter.typeFacts(part).has("object") ? "record" : undefined)
    if (kind === undefined) return undefined
    const group = groups.get(kind)
    if (group === undefined) groups.set(kind, [part])
    else group.push(part)
  }
  if (groups.size < 2) return undefined
  if (groups.has("record") && !recordBeside(ctx, groups)) return undefined
  const members: TsirType[] = []
  for (const tag of MEMBER_KINDS) {
    const group = groups.get(tag)
    if (group === undefined) continue
    if (tag === "record") {
      const member = mapRecordMember(ctx, group, parts, at, depth)
      if (member === undefined || isDiagnostic(member)) return member
      members.push(member)
      continue
    }
    if (tag === "object") {
      const member = mapDateMember(ctx, group, at, depth) ?? mapArrayMember(ctx, group, at, depth)
      if (member === undefined) return undefined
      if (isDiagnostic(member)) return member
      members.push(member)
      continue
    }
    // T-P6-21 maps a union of number literals alone to `number`; as the number member of a union of primitive kinds
    // (`"a" | 1 | 2`, `true | 1 | 2`) it keeps its refusal: that union's number member is `number` or one literal. Beside a
    // record (`1 | 2 | Options`, T-P6-109) they are the number model, as alone.
    if (tag === "number" && group.length > 1 && !groups.has("record")) return typeDiagnostic(ctx, "TSL-E103", at, "non-string literal union has no enum form in v0")
    const member = group.length === 1 ? mapType(ctx, group[0]!, at, depth + 1) : mapUnion(ctx, group, at, depth + 1)
    if (isDiagnostic(member)) return member
    const isEnum = (id: TypeId): boolean => caches(ctx).decls.get(id)?.k === "enum"
    if (typeofTagOfMember(member, isEnum) !== tag) {
      // Defensive (each kind's parts map to that kind by the rules above); no checker read, so no panic site.
      return typeDiagnostic(ctx, "TSL-E103", at, `the ${tag} members of a union of primitive members map to no ${tag} type`)
    }
    members.push(member)
  }
  const key = canonicalJson(members)
  const identity = synthesizedIdentity(
    ctx,
    // A concatenation of names, no text of the program.
    { spelled: MEMBER_KINDS.filter((tag) => groups.has(tag)).map((tag, i) => (tag === "object" ? (members.some(isDateMember) ? "Date" : "Array") : tag === "record" ? recordName(ctx, members[i]!) : capitalize(tag))).join("Or"), whole: true },
    key,
    (existing) => existing.k === "typeofUnion" && canonicalJson(existing.members) === key,
    caches(ctx).reservedNames,
    at,
  )
  if (isDiagnostic(identity)) return identity
  if (!caches(ctx).decls.has(identity.id)) {
    caches(ctx).decls.set(identity.id, { k: "typeofUnion", id: identity.id, name: identity.name, members })
  }
  noteTypes(ctx.adapter, identity.id, members.entries())
  noteDeclSite(ctx, identity.id, at)
  return { k: "ref", decl: identity.id }
}

/** Whether the parts beside the record candidates leave the union to {@link mapTypeofUnion} (T-P6-108): one object part that is
 * neither an array nor a `Date`, or several, which {@link mapRecordMember} merges (T-P6-160); no array beside them (its `typeof` is the record's, and a record typed with an
 * array's own members holds one); a `Date` alone in its group; and no bigint literal, which has no form alone either. String
 * and number literals map as a union of them alone does (T-P6-109), so what a `typeof` test leaves has the member's type. */
function recordBeside(ctx: TypeMapContext, groups: ReadonlyMap<MemberKind, readonly CheckerType[]>): boolean {
  const objects = groups.get("object") ?? []
  if (!objects.every((part) => dateCandidate(ctx, part))) return false
  return !groups.get("bigint")?.some((part) => ctx.adapter.typeFacts(part).has("literal"))
}

/** The record member of a union of primitive members (`string | Options`, `string | Date | Options`, `Date | Options`;
 * T-P6-108, `tsir/0.18`): the one other object part, when it maps to a record, or the record of several with no tag
 * ({@link mapUntaggedRecords}, T-P6-160), which is what the union of them alone maps to. `undefined`, with the mapping rolled back,
 * when it maps to anything else (a `Map`, a function type, a plain-object dictionary); the record's own refusal when it has
 * one, so the declaration is refused for what is wrong with the record.
 *
 * The run-time test must decide the member the static type names. A value of another member that is ASSIGNABLE to the record
 * may be typed as the record (`string` is assignable to `{ readonly length: number }`), and `typeof` then answers for the
 * value, not for the type: such a record is refused `TSL-E103`, as is one the checker cannot answer about. What no member
 * type says (a `Date` or a function that holds the record's fields) is refused in verified code (`TSL-E305`) and assumed
 * away at the boundary by a reliance located at each test (spec 007 §6, *The record member of a union*). */
function mapRecordMember(ctx: TypeMapContext, records: readonly CheckerType[], parts: readonly CheckerType[], at: Node, depth: number): TsirType | Diagnostic | undefined {
  const checkpoint = checkpointTypeMap(ctx)
  const mapped = records.length === 1 ? mapType(ctx, records[0]!, at, depth + 1) : mapUntaggedRecords(ctx, records, at, depth + 1)
  // A record whose fields are being mapped (`interface Tree { of: string | Tree }`) or of another module is not declared
  // here yet; the program's decoder checks every record member against its declaration.
  if (typeof mapped === "string" || isDiagnostic(mapped) || mapped.k !== "ref" || (caches(ctx).decls.get(mapped.decl)?.k ?? "record") !== "record") {
    rollbackTypeMap(ctx, checkpoint)
    return typeof mapped !== "string" && isDiagnostic(mapped) ? mapped : undefined
  }
  for (const part of records) {
    const flowing = parts.find((other) => !records.includes(other) && certain(() => ctx.adapter.isAssignable(other, part)) !== false)
    if (flowing === undefined) continue
    const [value, record] = [flowing, part].map((type) => certain(() => ctx.adapter.typeText(type)))
    return typeDiagnostic(ctx, "TSL-E103", at, `${parts.map((p) => certain(() => ctx.adapter.typeText(p))).join(" | ")}: a value of type \`${value}\` is assignable to \`${record}\`, so a value typed \`${record}\` may be one and no run-time test decides the member`)
  }
  return mapped
}

/** Records with no tag (`{ date: S; time: S } | { date: S } | { time: S }`, T-P6-160): one record of every member's fields, each
 * optional unless every member requires it, or the reason (a string) the union has none, or the refusal of a member or a field.
 *
 * The record is OPEN (`exact: false`): a value typed `{ date: S }` may hold a `time` of any type, which the type of no member
 * excludes and the record's own field does not say. So an optional field of it is never handed to a type that declares the
 * field: `nonRecordFlow` (`ownership/exact.ts`) refuses that flow whatever the value's origin. TypeScript itself reads only
 * the fields every member declares, until a test narrows the value.
 *
 * The rules, each a condition for the record to hold what the union says:
 * - any two members are told apart by the presence of a field: one requires a field the other does not declare;
 * - a field several members declare has one type and one optionality in them, so no read of a field narrows the union, and the
 *   one field of the record has the type of the member's;
 * - a field some member leaves out admits no nil, or absent and present-with-a-nil would be one value of the record;
 * - a member is a plain record: no class, whose prototype supplies fields, and nothing {@link mapType} maps to another form. */
function mapUntaggedRecords(ctx: TypeMapContext, members: readonly CheckerType[], at: Node, depth: number): TsirType | Diagnostic | string {
  const textOf = (type: CheckerType): string => `\`${certain(() => ctx.adapter.typeText(type))}\``
  const tables: ReadonlyMap<string, SymbolRef>[] = []
  for (const member of members) {
    const symbol = certain(() => ctx.adapter.typeSymbol(member))
    if (symbol !== undefined && ctx.adapter.symbolFacts(symbol).has("class")) return `${textOf(member)} is a class`
    tables.push(new Map(orderedProperties(ctx.adapter, member).map((prop) => [ctx.adapter.symbolName(prop), prop] as const)))
  }
  const optional = (prop: SymbolRef): boolean => ctx.adapter.symbolFacts(prop).has("optional")
  const requiresOther = (own: ReadonlyMap<string, SymbolRef>, other: ReadonlyMap<string, SymbolRef>): boolean => [...own].some(([name, prop]) => !optional(prop) && !other.has(name))
  for (const [i, own] of tables.entries()) {
    const j = tables.findIndex((other, k) => k > i && !requiresOther(own, other) && !requiresOther(other, own))
    if (j !== -1) return `no field tells ${textOf(members[i]!)} and ${textOf(members[j]!)} apart: neither requires one the other does not declare`
  }
  const merged = new Map<string, { readonly field: TsirField; readonly count: number }>()
  for (const [i, member] of members.entries()) {
    // The member's own mapping decides whether it is a record at all, and refuses it for what is wrong with it.
    const mapped = mapType(ctx, member, at, depth + 1)
    if (isDiagnostic(mapped)) return mapped
    if (mapped.k !== "ref" || (caches(ctx).decls.get(mapped.decl)?.k ?? "record") !== "record") return `${textOf(member)} is no record`
    for (const prop of tables[i]!.values()) {
      // The members of an interface of this module are asked only when it is collected, after the aliases.
      if (isRealmMember(ctx.adapter, prop)) return refuse("TSL-E310", at, ctx.sourceFile, accessorRefusal(idName(mapped.decl), ctx.adapter.symbolName(prop)), ctx.repoRoot)
      const symbolKey = symbolKeyOf(ctx.adapter, prop)
      if (symbolKey !== undefined) return symbolKeyRefusal(ctx, at, "", symbolKey)
      const name = exactPropertyName(ctx.adapter, ctx, prop)
      if (name === undefined) return inexactNameRefusal(ctx, at, "")
      const propType = certain(() => ctx.adapter.typeOfSymbol(prop))
      if (propType === undefined) return typeDiagnostic(ctx, "TSL-E116", at, `no type found for property ${name}`)
      const type = mapPropertyField(ctx, propertyShape(ctx.adapter, prop), propType, at, depth + 1, passthroughField(ctx, prop))
      if (isDiagnostic(type)) return type
      const field = recordField(ctx, name, type, prop, propType)
      const known = merged.get(name)
      // The marker is no part of the comparison: the record's key may hold `undefined` where a member lets it.
      const shape = ({ admitsUndefined: _marker, ...rest }: TsirField): string => canonicalJson(rest)
      if (known !== undefined && shape(known.field) !== shape(field)) return `the members declare the field \`${name}\` with two types, or as optional in one of them only`
      merged.set(name, { field: known?.field.admitsUndefined === true ? known.field : field, count: (known?.count ?? 0) + 1 })
    }
  }
  const fields: TsirField[] = []
  for (const { field, count } of merged.values()) {
    if (count === members.length || field.optional) {
      fields.push(field)
      continue
    }
    if (absentKinds(field.type).size > 0 || isUnknownType(field.type)) return `the field \`${field.name}\`, which a member leaves out, admits \`undefined\` or \`null\` in another`
    // As `mapPropertyField` maps an optional field: a reference is an option, any other type has its absence on the flag.
    fields.push({ name: field.name, type: field.type.k === "ref" ? { k: "option", some: field.type, none: "undef" } : field.type, optional: true })
  }
  fields.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  // Asked of the merged field: one a member requires is optional here, and its absence reads `Object.prototype` (T-P6-147).
  const inherited = fields.map((field) => inheritedFieldRefusal(ctx, field, at, "")).find((refusal) => refusal !== undefined)
  if (inherited !== undefined) return inherited
  // Named by its digest, as an anonymous record is: the name depends on no other union of the module.
  const key = canonicalJson(fields)
  const name = structuralName(synthesizedName("Untagged", fields.map((field) => field.name)), key)
  const id = declIdOrRefusal(ctx, ctx.sourceFile, name, at)
  if (isDiagnostic(id)) return id
  const existing = caches(ctx).decls.get(id)
  if (existing !== undefined && !(existing.k === "record" && !existing.exact && canonicalJson(existing.fields) === key)) {
    return typeDiagnostic(ctx, "TSL-E108", at, `${name}: two different structural types have the same identity digest`)
  }
  if (existing === undefined) caches(ctx).decls.set(id, { k: "record", id, name, fields, exact: false })
  noteTypes(ctx.adapter, id, fields.map((field) => [field.name, field.type]))
  noteDeclSite(ctx, id, at)
  return { k: "ref", decl: id }
}

/** The name of a record member, as its union's name spells it. */
function recordName(ctx: TypeMapContext, member: TsirType): string {
  const id = (member as Extract<TsirType, { readonly k: "ref" }>).decl
  return capitalize(caches(ctx).decls.get(id)?.name ?? idName(id))
}

/** Whether a union member is a list that holds nothing: the empty tuple `[]`, or an array of `never`, which are the two types the
 * checker gives the literal `[]`. */
function isEmptyList(ctx: TypeMapContext, part: CheckerType): boolean {
  const facts = ctx.adapter.typeFacts(part)
  // Both are references, which the handle says without a query.
  if (!facts.has("reference")) return false
  const shape = certain(() => (facts.has("tuple") ? "tuple" : facts.has("array") ? "array" : undefined))
  if (shape === "tuple") return certain(() => ctx.adapter.tupleElements(part))?.length === 0
  if (shape === undefined) return false
  const element = certain(() => ctx.adapter.typeArguments(part))?.[0]
  return element !== undefined && ctx.adapter.typeFacts(element).has("never")
}

/** The members of a union without its empty lists, when another member maps to an array (T-P6-326): the one value of `[]` is a value
 * of `T[]` for every `T`, so the union adds nothing to the array. The checker keeps it apart where the array is no plain one
 * (`RegExpMatchArray | []` for `s.match(r) ?? []`). Beside no array (`[string] | []`, a record) the member stays, and is refused.
 * What the array declares stays declared: the union maps to it next, and a mapping undone and made again at each level of nesting
 * is made once per path (T-P6-380). */
function withoutEmptyLists(ctx: TypeMapContext, members: readonly CheckerType[], at: Node, depth: number): readonly CheckerType[] {
  if (members.length < 2) return members
  const others = members.filter((part) => !isEmptyList(ctx, part))
  if (others.length === members.length) return members
  const beside = others.some((part) => {
    if (!stringArrayCandidate(ctx, part)) return false
    const checkpoint = checkpointTypeMap(ctx)
    const mapped = mapType(ctx, part, at, depth + 1)
    if (!isDiagnostic(mapped) && mapped.k === "array") return true
    rollbackTypeMap(ctx, checkpoint)
    return false
  })
  return beside ? others : members
}

/** The ES match arrays, which the mapper maps to the array they are (`REGEXP_MATCH_ARRAY_TYPE`, T-P6-44). */
const MATCH_ARRAY_NAMES: ReadonlySet<string> = new Set(["RegExpMatchArray", "RegExpExecArray"])

/** Whether a union member that is no primitive may be the array member of a union of primitive members (T-P6-22,
 * `tsir/0.16`): an array (`T[]`, `readonly T[]`) or an ES match array. Its mapping decides
 * ({@link mapArrayMember}); no other object member (a record, a map) is mapped here. */
function stringArrayCandidate(ctx: TypeMapContext, part: CheckerType): boolean {
  if (certain(() => ctx.adapter.typeFacts(part).has("array"))) return true
  const name = certain(() => ctx.adapter.libraryTypeName(part))
  return name !== undefined && MATCH_ARRAY_NAMES.has(name)
}

/** Whether a union member that is no primitive may be the `Date` member of a union of primitive members (T-P6-57,
 * `tsir/0.17`): the library's `Date`. Its mapping decides ({@link mapDateMember}): a program may augment it. */
function dateCandidate(ctx: TypeMapContext, part: CheckerType): boolean {
  return certain(() => ctx.adapter.libraryTypeName(part)) === "Date"
}

/** The `Date` member of a union of primitive members (`string | Date`, T-P6-57, `tsir/0.17`): the one object part, when it
 * maps to the ES-lib `Date` (ADR-EL-005, realm assumption 7). `undefined`, with the mapping rolled back, when it does not
 * (a user type named `Date`, a `Date` a program augments), or when the union also has an array part (`string | string[]
 * | Date`): the caller's rules apply. */
function mapDateMember(ctx: TypeMapContext, parts: readonly CheckerType[], at: Node, depth: number): TsirType | undefined {
  if (parts.length !== 1 || !dateCandidate(ctx, parts[0]!)) return undefined
  const checkpoint = checkpointTypeMap(ctx)
  const mapped = mapType(ctx, parts[0]!, at, depth + 1)
  if (!isDiagnostic(mapped) && isDateMember(mapped)) return mapped
  rollbackTypeMap(ctx, checkpoint)
  return undefined
}

/** The array member of a union of primitive members (T-P6-22, `tsir/0.16`): the parts the checker keeps apart
 * (`string[] | RegExpMatchArray`) are ONE member, since `Array.isArray` cannot tell them apart at run time. Each part
 * maps by the existing rules (`string[]` is an array of `str`, the match array is `(string | undefined)[]`); the member
 * is the array of their common element, the `undefined` option of it when one part's element is optional (an array of
 * strings is a match array whose captures all participated; the conversion catalogue rebuilds it). `undefined`, with
 * the mapping rolled back, when a part maps to no array of strings, or is refused (a user type named like a match
 * array): the caller's rules apply. Parts whose elements or `readonly` differ otherwise are refused `TSL-E103`. */
function mapArrayMember(ctx: TypeMapContext, parts: readonly CheckerType[], at: Node, depth: number): TsirType | Diagnostic | undefined {
  const checkpoint = checkpointTypeMap(ctx)
  const isEnum = (id: TypeId): boolean => caches(ctx).decls.get(id)?.k === "enum"
  const arrays: Extract<TsirType, { readonly k: "array" }>[] = []
  for (const part of parts) {
    const mapped = mapType(ctx, part, at, depth + 1)
    if (isDiagnostic(mapped) || mapped.k !== "array" || !isArrayMember(mapped, isEnum)) {
      rollbackTypeMap(ctx, checkpoint)
      return undefined
    }
    arrays.push(mapped)
  }
  const base = (a: Extract<TsirType, { readonly k: "array" }>): TsirType => (a.elem.k === "option" ? a.elem.some : a.elem)
  const first = arrays[0]!
  if (arrays.some((a) => canonicalJson(base(a)) !== canonicalJson(base(first)) || a.readonly !== first.readonly)) {
    const shown = (a: Extract<TsirType, { readonly k: "array" }>): string => `${a.readonly ? "readonly " : ""}${a.elem.k === "option" ? "(string | undefined)" : "string"}[]`
    return typeDiagnostic(ctx, "TSL-E103", at, `the array members of a union of a string and arrays differ (${arrays.map(shown).join(", ")}): \`Array.isArray\` cannot tell them apart`)
  }
  const optional = arrays.find((a) => a.elem.k === "option")
  return optional ?? first
}

/** The id and name of one variant's record. A union with a declared name (an
 * alias) names its variants after it; an unnamed union's variant is an
 * anonymous record, keyed by its fields (T-CHK-11): `{ kind: "x"; v: number[] }`
 * and `{ kind: "x"; v: string[] }` are two records. A named variant's readable
 * name `<alias><Tag>` is a concatenation (tags `a` and `A`, or `U` + `AB` and
 * `UA` + `B`, spell one name; T-P2-51): it is kept only when it is free, so a
 * collision takes the structural name keyed by the union and the tag. The
 * chosen name is reserved until {@link registerVariantRecords} registers it,
 * so neither a later variant of this union nor a declaration mapped while it
 * is in flight takes it. */
function variantRecordIdentity(
  ctx: TypeMapContext,
  union: string | undefined,
  namedId: TypeId | undefined,
  tagValue: TsirTag,
  fields: readonly TsirField[],
  constants: readonly TsirConstantField[],
  at: Node,
): { readonly id: TypeId; readonly name: string } | Diagnostic {
  if (union === undefined || namedId === undefined) return objectRecordIdentity(ctx, fields, constants, at)
  return namedVariantIdentity(ctx, union, namedId, tagValue, at)
}

/** The id and name of the record of a named union's variant ({@link variantRecordIdentity}): no field decides them. */
function namedVariantIdentity(ctx: TypeMapContext, union: string, namedId: TypeId, tagValue: TsirTag, at: Node): { readonly id: TypeId; readonly name: string } | Diagnostic {
  const identity = synthesizedIdentity(
    ctx,
    synthesizedName(union, [variantName(tagValue)]),
    canonicalJson({ tag: tagValue, union }),
    (existing) => isVariantOf(ctx, namedId, tagValue, existing.id),
    new Set([union, ...caches(ctx).reservedNames]),
    at,
  )
  if (!isDiagnostic(identity)) caches(ctx).reservedNames.add(identity.name)
  return identity
}

/** The id and name of a mapped union: a named union is its alias name; an
 * unnamed one is keyed by its tag field and variant records (their ids are
 * structural), so two unnamed unions over the same tags and different payloads
 * are two declarations. */
function unionIdentity(
  ctx: TypeMapContext,
  union: string | undefined,
  tagField: string,
  variants: readonly TsirVariant[],
  at: Node,
): { readonly id: TypeId; readonly name: string } | Diagnostic {
  const finalName = union ?? structuralName(synthesizedName("Union", variants.map((variant) => variantName(variant.tag))), canonicalJson({ tagField, variants }))
  const id = declIdOrRefusal(ctx, ctx.sourceFile, finalName, at)
  if (isDiagnostic(id)) return id
  if (union === undefined) {
    const existing = caches(ctx).decls.get(id)
    if (existing !== undefined && !(existing.k === "union" && canonicalJson({ tagField: existing.tagField, variants: existing.variants }) === canonicalJson({ tagField, variants }))) {
      return typeDiagnostic(ctx, "TSL-E108", at, `${finalName}: two different structural types have the same identity digest`)
    }
  }
  return { id, name: finalName }
}

/** Notes the types that the fields of another union with the variants of `union` have (T-P6-678). */
function noteVariants(ctx: TypeMapContext, union: TypeId, tags: readonly TsirTag[], fields: readonly (readonly TsirField[])[]): void {
  const decl = caches(ctx).decls.get(union)
  if (decl?.k !== "union") return
  for (const [index, tag] of tags.entries()) {
    const variant = decl.variants.find((one) => one.tag === tag)
    if (variant !== undefined) noteRecord(ctx.adapter, variant.record, fields[index]!)
  }
}

/** Notes the classes among the `members` of the registered union `union`, with their `tags` (T-P6-103). */
function noteClassMembers(ctx: TypeMapContext, union: TypeId, tags: readonly TsirTag[], members: readonly CheckerType[], at: Node): void {
  for (const [index, type] of members.entries()) {
    const symbol = certain(() => ctx.adapter.typeSymbol(type))
    if (symbol !== undefined && ctx.adapter.symbolFacts(symbol).has("class")) noteClassMember(ctx, union, { tag: tags[index]!, type, at })
  }
}

function mapDiscriminatedUnion(
  ctx: TypeMapContext,
  givenMembers: readonly CheckerType[],
  at: Node,
  depth: number,
  union?: string,
  givenNodes?: readonly Node[],
): TsirType | Diagnostic {
  if (givenMembers.length === 0) {
    return typeDiagnostic(ctx, "TSL-E103", at, "union without members")
  }
  const { discriminant, failures } = discriminantOf(ctx, givenMembers)
  if (discriminant !== undefined) {
    // The tags are known BEFORE the fields map, so the union's own name can
    // pre-register: a member field that references the union itself
    // (Matcher.matcher, Predicate.predicates) maps to the self ref instead of
    // re-expanding (T-P1-15): its members are the union's (`declaredUnionOf`).
    const { tagField } = discriminant
    // The records a declared union's collection chose for it (T-P6-208), in the order its alias writes the members.
    const chosen = union === undefined ? undefined : caches(ctx).chosenVariants.get(union)
    const written = chosen === undefined ? undefined : [...chosen.keys()]
    const order = discriminant.tags.map((tag, i) => ({ tag, i })).sort((a, b) => (written === undefined ? byVariantName(a.tag, b.tag) : written.indexOf(a.tag) - written.indexOf(b.tag)))
    const tags = order.map(({ tag }) => tag)
    const members = order.map(({ i }) => givenMembers[i]!)
    const memberNodes = givenNodes?.length === members.length ? order.map(({ i }) => givenNodes[i]!) : givenNodes
    const name = union ?? synthesizedName("Union", tags.map(variantName)).spelled
    // A NAMED union (an alias) has its declaration name, hence its id, before
    // its members map (a member field refers back to it). An unnamed union has
    // no self reference: its identity is its tag field and variant records, so
    // its id is decided once they are mapped (T-CHK-11).
    const namedId = union === undefined ? undefined : declIdOrRefusal(ctx, ctx.sourceFile, name, at)
    if (namedId !== undefined && isDiagnostic(namedId)) return namedId
    // Transaction (T-P0-29): members of a mutually recursive group register
    // and may finish while this union is in flight, holding refs to it. If
    // the union then fails to map, none of that may survive.
    const preRegistration = checkpointTypeMap(ctx)
    if (namedId !== undefined) caches(ctx).ids.set(name, namedId)

    // The fields, with the self ref already registered.
    const variants: TsirVariant[] = []
    const memberDecls: TsirTypeDecl[] = []
    const memberFields: (readonly TsirField[])[] = []
    // A variant record's site is its member's type node when the union was mapped from its syntax and the nodes align
    // with the members (an alias target `{ ... } | { ... }`), else the union's own site (T-P0-27).
    const memberSites: Node[] = []
    const alignedNodes = memberNodes !== undefined && memberNodes.length === members.length ? memberNodes : undefined
    // The first member field that failed to map: the union IS discriminated
    // by `tagField`, so its refusal is that field's, not "no tag".
    let memberFailure: Diagnostic | undefined
    for (const [memberIndex, member] of members.entries()) {
      const tagValue = tags[memberIndex]!
      const fields: TsirField[] = []
      // A tagged data class member contributes its declared data fields
      // only (EL-COMP-011 §6; the Error/Pipeable members are not data).
      const data = dataClassOfType(ctx.adapter, member)
      const props = orderedProperties(ctx.adapter, member, data)
      for (const prop of props) {
        if (data !== undefined && !data.fields.has(ctx.adapter.symbolName(prop))) continue
        const symbolKey = symbolKeyOf(ctx.adapter, prop)
        if (symbolKey !== undefined) {
          // A symbol-keyed member is no field (`symbolKeyOf`).
          memberFailure = symbolKeyRefusal(ctx, at, `union ${name}: `, symbolKey)
          break
        }
        const fieldName = exactPropertyName(ctx.adapter, ctx, prop)
        if (fieldName === undefined) {
          memberFailure = inexactNameRefusal(ctx, at, `union ${name}: `)
          break
        }
        const propType = certain(() => ctx.adapter.typeOfSymbol(prop))
        const mapped =
          propType === undefined
            ? typeDiagnostic(ctx, "TSL-E116", at, `no type found for property ${fieldName}`)
            : mapPropertyField(ctx, propertyShape(ctx.adapter, prop), propType, at, depth + 1, passthroughField(ctx, prop))
        if (isDiagnostic(mapped)) {
          memberFailure = { ...mapped, message: `union ${name} is refused, member ${tagValue}, field ${fieldName}: ${mapped.message}` }
          break
        }
        fields.push(recordField(ctx, fieldName, mapped, prop, propType!))
      }
      // A field the object may inherit from `Object.prototype` (T-P6-147).
      memberFailure ??= fields.map((field) => inheritedFieldRefusal(ctx, field, at, `union ${name} is refused: `)).find((refusal) => refusal !== undefined)
      if (memberFailure !== undefined) {
        // Undo the pre-registration and everything registered while the union was in flight.
        rollbackTypeMap(ctx, preRegistration)
        return memberFailure
      }
      const constants = constantFields(fields)
      const held = heldFields(fields, constants)
      const variantRecord = chosen?.get(tagValue) ?? variantRecordIdentity(ctx, union, namedId, tagValue, held, constants, at)
      if (isDiagnostic(variantRecord)) {
        rollbackTypeMap(ctx, preRegistration)
        return variantRecord
      }
      const { id: recordId, name: recordName } = variantRecord
      variants.push({ tag: tagValue, record: recordId })
      memberDecls.push({ k: "record", id: recordId, name: recordName, fields: held, exact: true, ...(constants.length === 0 ? {} : { constants }) })
      memberFields.push(fields)
      memberSites.push(alignedNodes?.[memberIndex] ?? at)
    }
    // An unnamed union with exactly the variants of ONE collected named
    // union (`Policy | undefined` flattens to its members, an array literal
    // of variants infers their union) is that union: a second same-shape
    // inductive would be a different Lean type.
    if (union === undefined) {
      const named = namedUnionOf(ctx, tagField, variants, memberFields, members)
      if (named !== undefined) {
        // Declared before this mapping, `named` needs nothing of what the mapping of its members registered again. Declared
        // within it (a generic record that holds the union was met on the way: `U<number>` → `A<number>` → `U<number>`), it is
        // this very union, and it stays with the types it names (T-P6-488).
        if (!declaredSince(ctx, preRegistration, named)) rollbackTypeMap(ctx, preRegistration)
        noteClassMembers(ctx, named, tags, members, at)
        noteVariants(ctx, named, tags, memberFields)
        // Its members are that union's members from now on (T-P2-82): a value of the inline union narrowed to one is
        // the named union's variant, not that of an earlier union of the same member shape.
        registerMemberUnion(ctx, members, named)
        const ref: TsirType = { k: "ref", decl: named }
        // A synthesized union met again (the same unnamed union at a second site) is noted here as at its first
        // mapping, its variant records with it; a named union keeps its statement and its records their member nodes
        // (T-P0-27). An unnamed union has no member nodes (only an alias target passes them, under its name), so `at`
        // is every site of this mapping.
        noteReusedSites(ctx, ref, at)
        return ref
      }
    }
    const identity = unionIdentity(ctx, union, tagField, variants, at)
    if (isDiagnostic(identity)) {
      rollbackTypeMap(ctx, preRegistration)
      return identity
    }
    const taken = registerVariantRecords(ctx, namedId, variants, memberDecls, at, memberSites)
    if (taken !== undefined) {
      rollbackTypeMap(ctx, preRegistration)
      return taken
    }
    caches(ctx).ids.set(identity.name, identity.id)
    declareType(ctx, { k: "union", id: identity.id, name: identity.name, tagField, variants }, at)
    noteClassMembers(ctx, identity.id, tags, members, at)
    registerMemberUnion(ctx, members, identity.id)
    return { k: "ref", decl: identity.id }
  }
  const inexactTag = givenMembers.some((m) => certain(() => ctx.adapter.properties(m)).some((p) => {
    if (!CONVENTIONAL_TAGS.includes(ctx.adapter.symbolName(p))) return false
    const t = certain(() => ctx.adapter.typeOfSymbol(p))
    return t !== undefined && inexactStringLiteral(ctx, t)
  }))
  if (inexactTag) {
    return typeDiagnostic(ctx, "TSL-E103", at, "a tag property's string literal holds U+FFFD, which the checker also reports for a lone surrogate, and no literal of the source spells it, so its exact UTF-16 code units are unknown")
  }
  // T-P6-160: records with no tag, told apart by the presence of their fields, are one open record.
  const beforeUntagged = checkpointTypeMap(ctx)
  const untagged = mapUntaggedRecords(ctx, givenMembers, at, depth)
  if (typeof untagged !== "string") {
    if (isDiagnostic(untagged)) rollbackTypeMap(ctx, beforeUntagged)
    return untagged
  }
  rollbackTypeMap(ctx, beforeUntagged)
  const failing = failures.map((f) => `\`${f.name}\` ${f.why}`).join("; ")
  return typeDiagnostic(
    ctx,
    "TSL-E103",
    at,
    `no common literal tag property (a property every member declares with a string or boolean literal type, distinct per member)${failing === "" ? `; ${untagged}` : ` — ${failing}`}`,
  )
}

/** The literal a union member declares for the property `symbol`, when it is a tag: a string literal (exact) or a
 * boolean literal (T-P6-14). Number literals are no tag: the TSIR union form carries strings and booleans. */
export function tagOfSymbol(ctx: TypeMapContext, symbol: SymbolRef): TsirTag | undefined {
  if (ctx.adapter.symbolFacts(symbol).has("optional")) return undefined
  const type = certain(() => ctx.adapter.typeOfSymbol(symbol))
  const literal = type === undefined ? undefined : literalValue(ctx, type)
  return typeof literal === "string" || typeof literal === "boolean" ? literal : undefined
}

/** The discriminant rule of a union of object members (T-P6-14, ADR-EL-001): TypeScript narrows on ANY property that
 * every member declares with a unit literal type, distinct per member. Of several, the discriminant is one with a
 * conventional name (`_tag`, `kind`, `type`, in this order: a union they already discriminated keeps its form), else the
 * first by name (code-unit order). `tags` holds the tag of each member. `failures` names each property every member
 * declares, as a literal in at least one, that is no discriminant, with the reason: the refusal's detail when there is none. */
export function discriminantOf(
  ctx: TypeMapContext,
  members: readonly CheckerType[],
): { readonly discriminant: { readonly tagField: string; readonly tags: readonly TsirTag[] } | undefined; readonly failures: readonly { readonly name: string; readonly why: string }[] } {
  const tables = members.map((m) => new Map(certain(() => ctx.adapter.properties(m)).map((p) => [ctx.adapter.symbolName(p), p] as const)))
  const common = [...(tables[0]?.keys() ?? [])].filter((name) => tables.every((t) => t.has(name))).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  const qualifying = new Map<string, readonly TsirTag[]>()
  const failures: { name: string; why: string }[] = []
  for (const name of common) {
    const symbols = tables.map((t) => t.get(name)!)
    const tags = symbols.flatMap((p) => tagOfSymbol(ctx, p) ?? [])
    const literals = symbols.map((p) => {
      const type = certain(() => ctx.adapter.typeOfSymbol(p))
      return type === undefined ? undefined : literalValue(ctx, type)
    })
    let why: string | undefined
    if (symbols.some((p) => ctx.adapter.symbolFacts(p).has("optional"))) why = "is optional in a member"
    else if (tags.length < symbols.length) {
      why = literals.every((l) => l !== undefined) ? "is a number literal in a member, and a tag is a string or boolean literal" : "is not a literal type in every member"
    }
    else if (new Set(tags.map((t) => typeof t)).size > 1) why = "is a string literal in one member and a boolean literal in another"
    else {
      const repeated = tags.find((t, i) => tags.indexOf(t) !== i)
      if (repeated !== undefined) why = `has the value ${JSON.stringify(repeated)} in two members`
    }
    if (why === undefined) qualifying.set(name, tags)
    else if (literals.some((l) => l !== undefined)) failures.push({ name, why })
  }
  const tagField = CONVENTIONAL_TAGS.find((name) => qualifying.has(name)) ?? [...qualifying.keys()][0]
  return { discriminant: tagField === undefined ? undefined : { tagField, tags: qualifying.get(tagField)! }, failures }
}

/** A field of an intersection, with the checker's type of the property it is from. */
interface MergedField {
  readonly field: TsirField
  readonly type: CheckerType
}

/** Whether the field may be there and hold `undefined`. (Not asked of the argument of a type parameter: no type but its own is within it, and the
 * field of the parameter then holds as it is.) */
const holdsUndefined = ({ field, type }: MergedField, adapter: CheckerAdapter): boolean =>
  isUnknownType(field.type) || field.type.k === "void" || certain(() => adapter.admitsUndefined(type))

/** The type of a field without its `undefined`, which `T | undefined` names twice where the argument of `T` does. An optional field has it on its
 * flags, except around a reference (`mapPropertyField`). */
const definedType = (type: TsirType): TsirType =>
  type.k !== "option" || type.none === "null" ? type : type.none === "undef" ? definedType(type.some) : { ...type, none: "null" }

/** (A field that may be absent and may be `null` is refused before, so no `null` comes here.) */
const withUndefined = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })

/** Is every value of `a` but `undefined` a value of `b`, and is there one? */
function isWithin(adapter: CheckerAdapter, a: CheckerType, b: CheckerType): boolean {
  if (certain(() => adapter.isAssignable(a, b)) === true) return true
  const parts = certain(() => adapter.unionParts(a))
  const defined = parts.filter((part) => !adapter.typeFacts(part).has("undefined"))
  return defined.length > 0 && defined.every((part) => certain(() => adapter.isAssignable(part, b)) === true)
}

const typeOfProperty = (adapter: CheckerAdapter, of: CheckerType, name: string): CheckerType | undefined => {
  const property = certain(() => adapter.propertyNamed(of, name))
  return property === undefined ? undefined : certain(() => adapter.typeOfSymbol(property))
}

/** The field that the members of an intersection give together (T-P6-438, T-P6-492). A value of the intersection is one of every member, so the
 * field may be absent, or hold `undefined`, only where every member allows it, and its type is the one whose every value is a value of the
 * others: `true` of `boolean` and `true`. The two are asked of all members at once and apart, as the narrowest type and the strictest
 * presence can be of two members. `read` is the checker's type of the property of the whole: what reads the field has that type, so the field
 * holds `undefined` where it does, even where no value can. Under `exactOptionalPropertyTypes` that is so for
 * `{ f?: true } & { f?: boolean | undefined } & { f: boolean }`, and not when the last one stands first. `undefined` when no member has the
 * narrowest type (`string & number`, `"a" | "b"` and `"b" | "c"`). */
function fieldOfAll(adapter: CheckerAdapter, all: readonly MergedField[], read: CheckerType | undefined): TsirField | undefined {
  if (all.length === 1) return all[0]!.field
  const optional = all.every(({ field }) => field.optional)
  // (Also the `undefined` of an absent key, another type under that option: the read shows it all the same.)
  const isRead = !optional && read !== undefined && certain(() => adapter.unionParts(read)).some((part) => adapter.typeFacts(part).has("undefined"))
  const isUndefinedToo = isRead || all.every((one) => holdsUndefined(one, adapter))
  const asItIs = (one: MergedField): boolean => one.field.optional === optional && holdsUndefined(one, adapter) === isUndefinedToo
  const key = ({ field }: MergedField): string => typeKey(definedType(field.type))
  const narrowest = all.filter((one) => all.every((other) => key(one) === key(other) || (isWithin(adapter, one.type, other.type) && !isWithin(adapter, other.type, one.type))))
  const exact = narrowest.find(asItIs)
  if (exact !== undefined) return exact.field
  const field = narrowest[0]?.field
  if (field === undefined) return undefined
  const type = definedType(field.type)
  // An optional one is not as it is only where another member forbids the `undefined` that it names; a reference has it all the same.
  if (optional) return { name: field.name, type: type.k === "ref" ? withUndefined(type) : type, optional }
  return { name: field.name, type: isUndefinedToo ? withUndefined(type) : type, optional }
}

export function mapIntersection(
  ctx: TypeMapContext,
  members: readonly CheckerType[],
  at: Node,
  depth: number,
  whole: CheckerType | undefined,
): TsirType | Diagnostic {
  if (members.some((m) => !ctx.adapter.typeFacts(m).has("object"))) {
    // A nominal brand on a string is its base string (T-P6-71, `./brand.ts`); every other non-object member refuses.
    const branded = brandedStringBase(ctx, members)
    if (branded !== undefined) return wider(branded, members)
    return typeDiagnostic(ctx, "TSL-E108", at, "intersection with a non-object member")
  }
  // A member that carries a call or construct signature would be merged by its properties alone, the signature dropped (T-CHK-29).
  for (const member of members) {
    const refusal = callableObjectRefusal(ctx, callableShape(ctx, member, true), at, "an intersection member")
    if (refusal !== undefined) return refusal
  }
  // The checker refuses synthesized intersection handles ("empty type
  // handle"), so members are merged field-by-field (`fieldOfAll`).
  const merged = new Map<string, MergedField[]>()
  for (const member of members) {
    for (const prop of orderedProperties(ctx.adapter, member)) {
      const symbolKey = symbolKeyOf(ctx.adapter, prop)
      if (symbolKey !== undefined) return symbolKeyRefusal(ctx, at, "", symbolKey)
      const fieldName = exactPropertyName(ctx.adapter, ctx, prop)
      if (fieldName === undefined) return inexactNameRefusal(ctx, at, "")
      const propType = certain(() => ctx.adapter.typeOfSymbol(prop))
      if (propType === undefined) {
        return typeDiagnostic(ctx, "TSL-E116", at, `no type found for property ${fieldName}`)
      }
      const mapped = mapPropertyField(ctx, propertyShape(ctx.adapter, prop), propType, at, depth + 1, passthroughField(ctx, prop))
      if (isDiagnostic(mapped)) return mapped
      const field = recordField(ctx, fieldName, mapped, prop, propType)
      const given = merged.get(fieldName)
      if (given === undefined) merged.set(fieldName, [{ field, type: propType }])
      else given.push({ field, type: propType })
    }
  }
  if (merged.size === 0) {
    return typeDiagnostic(ctx, "TSL-E108", at, "intersection has no mergeable properties")
  }
  const fields: TsirField[] = []
  for (const [name, all] of merged) {
    const field = fieldOfAll(ctx.adapter, all, whole === undefined ? undefined : typeOfProperty(ctx.adapter, whole, name))
    if (field === undefined) return typeDiagnostic(ctx, "TSL-E108", at, `conflicting types for property ${name}`)
    fields.push({ ...field, type: withMembers(field.type, all.map((one) => one.field.type)) })
  }
  fields.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  // Asked of the merged field (T-P6-147): one member that requires it makes it the object's own.
  const inherited = fields.map((field) => inheritedFieldRefusal(ctx, field, at, "")).find((refusal) => refusal !== undefined)
  if (inherited !== undefined) return inherited
  const registered = registerAnonymousRecord(ctx, "Merged", fields.map((f) => f.name), fields, at)
  if (isDiagnostic(registered)) return registered
  return { k: "ref", decl: registered.id }
}

/** The order of the variants of a union that no alias writes (T-P6-504): by the name each one gets; of two tags that spell one name (`a`, `A`)
 * the last in code-unit order is first. */
function byVariantName(a: TsirTag, b: TsirTag): number {
  const [x, y] = [a, b].map((tag) => synthesizedName("", [variantName(tag)]).spelled) as [string, string]
  return x === y ? (a < b ? 1 : -1) : x < y ? -1 : 1
}
