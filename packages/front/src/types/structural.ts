import { refuse } from "../diagnostics.ts"
import type { Diagnostic } from "@ts-lean/tsir"
import { declarationGroups, idName, unaliased, variantName } from "@ts-lean/tsir"
import type { TsirTag, TsirType, TsirTypeDecl, TsirField, TsirVariant, TypeId, VariantTag } from "@ts-lean/tsir"
import type { Node, SignatureRef, SourceFile, SymbolRef } from "../tsapi.ts"
import type { TupleElementKind } from "../tsapi.ts"
import { SyntaxKind, certain } from "../tsapi.ts"
import { dataClassOfType, registerDataClassRecord } from "../adapters/effect.ts"
import { isEsLibraryPath } from "../origin.ts"
import { DATE_VALUE_TYPE, REGEXP_MATCH_ARRAY_TYPE, REGEXP_VALUE_TYPE } from "@ts-lean/tsir/builtins"
import { accessorRefusal } from "../ownership/realm.ts"
import { encodeTypeInstance } from "../mono.ts"
import { caches, checkpointTypeMap, declarations, declareType, noteDeclSite, noteReusedSites, retractType, rollbackTypeMap } from "./context.ts"
import type { CheckerType, ShapeRecord, TypeMapContext } from "./context.ts"
import { isDiagnostic, typeDiagnostic } from "./codes.ts"
import { DEFAULT_EXPORT, absentKinds, anonymousRecordIdentity, canonicalJson, declIdOrRefusal, declaredName, declaredTypeNames, exactPropertyName, inexactNameRefusal, isEsMapKey, isGenericDeclaration, isMapKey, isRealmMember, symbolKeyOf, symbolKeyRefusal, mapPropertyField, mapSetOf, memberKey, nonPositiveDeclarations, passthroughField, propertyShape, registerAnonymousRecord, relativeDeclFile, structuralName, synthesizedName, typeArgumentsOf, recordField } from "./naming.ts"
import { declaredVariantOf, mapType } from "./map-type.ts"

/** The refusal's phrase for the kind of the first offending tuple member (`required` is never refused). */
const TUPLE_MEMBER_PHRASE: Readonly<Record<TupleElementKind, string>> = {
  required: "a required",
  optional: "an optional",
  rest: "a rest",
  variadic: "a variadic",
}

/** The own names of `Object.prototype` (ECMA-262 §20.1.3 and §B.2.2), which every ordinary object inherits: the list of
 * `TsLean.Unknown.objectPrototypeKeys`, compared with the running Node in `test/object-prototype-field.test.ts`. */
export const OBJECT_PROTOTYPE_NAMES: ReadonlySet<string> = new Set([
  "constructor", "hasOwnProperty", "isPrototypeOf", "propertyIsEnumerable", "toLocaleString", "toString", "valueOf",
  "__proto__", "__defineGetter__", "__defineSetter__", "__lookupGetter__", "__lookupSetter__",
])

/** The refusal of a record field the model could read as absent where the object inherits it (T-P6-144): the field has the
 * name of an `Object.prototype` member and is optional or admits `undefined`. TypeScript lets an object without the key
 * flow into both (`const e = { n: 1 }; const c: { toLocaleString: (() => string) | undefined } = e`), and the model fills
 * the field with `none`, but a read of it finds the inherited member. A required field that does not admit `undefined`
 * has no absent value to fill in: the widening of an object without the key is refused by the translator (`TSL-E512`). */
export function inheritedFieldRefusal(ctx: TypeMapContext, field: TsirField, at: Node, label: string): Diagnostic | undefined {
  if (!OBJECT_PROTOTYPE_NAMES.has(field.name) || !(field.optional || absentKinds(field.type).has("undef"))) return undefined
  return refuse("TSL-E310", at, ctx.sourceFile, `${label}field \`${field.name}\` ${field.optional ? "is optional" : "admits `undefined`"} and \`Object.prototype\` has a member of that name (TSL-E310): on an object without its own \`${field.name}\`, a read answers the inherited member, not \`undefined\` — rename the field`, ctx.repoRoot)
}

export function mapTuple(
  ctx: TypeMapContext,
  type: CheckerType,
  at: Node,
  depth: number,
): TsirType | Diagnostic {
  const args = typeArgumentsOf(ctx, type)
  if (args === undefined || args.length === 0) {
    return typeDiagnostic(ctx, "TSL-E115", at, "tuple without element types")
  }
  // The adapter decodes the element kinds from `ElementFlags` (required, optional,
  // rest, variadic). Only a fixed tuple (every member required) is admitted; the
  // first offending member is refused by kind and index. Kinds that cannot be read
  // are a refusal, never a guess: an unaudited reading is not admitted (T-P0-67).
  const kinds = certain(() => ctx.adapter.tupleElements(type))
  if (kinds === undefined) {
    return typeDiagnostic(ctx, "TSL-E115", at, "tuple whose member kinds cannot be read")
  }
  const offending = kinds.findIndex((element) => element.kind !== "required")
  if (offending >= 0) {
    const kind = kinds[offending]!.kind
    return typeDiagnostic(ctx, "TSL-E115", at, `tuple with ${TUPLE_MEMBER_PHRASE[kind]} member (member index ${offending})`)
  }
  const elems: TsirType[] = []
  for (let i = 0; i < args.length; i += 1) {
    const mapped = mapType(ctx, args[i]!, at, depth + 1)
    if (isDiagnostic(mapped)) return mapped
    elems.push(mapped)
  }
  return { k: "tuple", elems, readonly: false }
}

/** Whether the library's `RegExp` (or `RegExpMatchArray` / `RegExpExecArray`, T-P6-44; `Date`, T-P6-52) is the library's
 * alone: every declaration of its symbol is in a lib file, so no program augments it. */
function isEsLibRegExp(ctx: TypeMapContext, type: CheckerType): boolean {
  const regExpSymbol = certain(() => ctx.adapter.typeSymbol(type))
  const paths = regExpSymbol === undefined ? [] : ctx.adapter.declarationPaths(regExpSymbol)
  return paths.length > 0 && paths.every(isEsLibraryPath)
}

function libTypeFor(
  ctx: TypeMapContext,
  type: CheckerType,
  at: Node,
  properties: readonly unknown[],
  indexCount: number,
): TsirType | undefined {
  // Library types map to `lib` only when the handle is a NAMED reference
  // type (an Effect class or interface). An anonymous struct carrying real
  // properties or index signatures — e.g. the instance behind
  // `typeof Schema.Struct({...}).Type` — falls through to the record
  // construction in mapObject instead.
  //
  // A member-less object type here (the anonymous `{}` of
  // `Object.keys(o: {})`, whose checker symbol is `__type`; a member-less
  // library interface such as `Handle<T> {}`) has no library model: the
  // model id is spelled in the type-only `lib:ts/<name>#type` namespace
  // (that of `lib:ts/never#type`, which `builtinRef` does not parse), since
  // `LibModelId` requires `lib:<module>/<path>#<export>` and a symbol name
  // alone was rejected by the TSIR decoder, ending `ts-lean extract` in an
  // uncaught SchemaError (T-P0-72). It stays a `lib` type, a value the
  // model cannot see into: the translator gives it `TsLean.TslValue`, and
  // the call-flow relation (`reachesRecord`) counts it as one that may
  // hold a record, as before; only the spelling of the id changed.
  if (properties.length > 0 || indexCount > 0) return undefined
  // The name only labels the opaque id: a program's own member-less type is as opaque as the library's.
  const named = certain(() => ctx.adapter.typeSymbol(type))
  if (named === undefined) return undefined
  const args = typeArgumentsOf(ctx, type) ?? []
  const mappedArgs: TsirType[] = []
  for (const arg of args) {
    const mapped = mapType(ctx, arg, at, 0)
    if (isDiagnostic(mapped)) return undefined
    mappedArgs.push(mapped)
  }
  return { k: "lib", model: `lib:ts/${ctx.adapter.symbolName(named)}#type`, args: mappedArgs }
}

export function mapObject(
  ctx: TypeMapContext,
  type: CheckerType,
  at: Node,
  depth: number,
): TsirType | Diagnostic {
  // The library's own types alone, by their declaration (T-P6-206): a program's `interface Set<T>` is the record it declares.
  const refName = certain(() => ctx.adapter.libraryTypeName(type))
  // The ES `RegExp` (T-P6-07): the modelled regular-expression value (`TsLean.RegExp`), by the lib interface's name and
  // origin, never by an alias's spelling. A literal is its only producer; the members the model runs are call forms.
  if (refName === "RegExp" && isEsLibRegExp(ctx, type)) return REGEXP_VALUE_TYPE
  // The ES `Date` (T-P6-52, realm.7, spec 007 §10): the modelled time-value cell, by the lib interface's name and origin
  // only (ADR-EL-005; a user type named `Date`, or a lib `Date` a program augments, is no Date). Realm assumption 7 makes
  // a value of this type an object with a [[DateValue]] slot and the intrinsic prototype chain.
  if (refName === "Date" && isEsLibRegExp(ctx, type)) return DATE_VALUE_TYPE
  // The ES match arrays (T-P6-44): `RegExpMatchArray` / `RegExpExecArray` are `(string | undefined)[]`
  // (`REGEXP_MATCH_ARRAY_TYPE`): the lib types the elements `string`, but a capture that did not participate is
  // `undefined`, so the carrier keeps the absent value for every producer (a call form, a parameter, an opaque external).
  if ((refName === "RegExpMatchArray" || refName === "RegExpExecArray") && isEsLibRegExp(ctx, type)) return REGEXP_MATCH_ARRAY_TYPE
  if (refName === "Map" || refName === "ReadonlyMap") {
    const args = typeArgumentsOf(ctx, type)
    if (args === undefined || args.length !== 2) {
      return typeDiagnostic(ctx, "TSL-E112", at, "Map without exactly two type arguments")
    }
    const key = mapType(ctx, args[0]!, at, depth + 1)
    if (isDiagnostic(key)) return key
    if (!isEsMapKey(ctx, key)) {
      return typeDiagnostic(ctx, "TSL-E113", at, `map key type ${ctx.adapter.typeText(args[0]!)}`)
    }
    const value = mapType(ctx, args[1]!, at, depth + 1)
    if (isDiagnostic(value)) return value
    return { k: "map", key, value }
  }
  if (refName === "Set" || refName === "ReadonlySet") {
    const args = typeArgumentsOf(ctx, type)
    if (args === undefined || args.length !== 1) {
      return typeDiagnostic(ctx, "TSL-E112", at, "Set without exactly one element type")
    }
    return mapSetOf(ctx, args[0]!, at, depth)
  }

  // An unresolved mapped-type reference carries no properties, no index
  // signature and no supported generic shape (the `mapped` type fact is set):
  // refuse. A checker-typed `Record<string, V>` (a field, a parameter, a
  // result; `Readonly<…>` of one) is an instantiated mapped type with no
  // properties but one string index signature: it maps below through that
  // signature to the same `map` its alias declaration maps to from syntax
  // (T-P2-25).
  if (
    ctx.adapter.typeFacts(type).has("mapped") &&
    certain(() => ctx.adapter.properties(type)).length === 0 &&
    certain(() => ctx.adapter.indexInfos(type)).length === 0
  ) {
    return typeDiagnostic(ctx, "TSL-E106", at, "unresolved mapped type")
  }
  // A plain function type (`(a: T) => R`: one call signature, nothing else) maps through `mapSignature`; any other object type
  // that carries a call or construct signature is refused by kind (T-CHK-29), never mapped to a record or a function that drops a part.
  // A declared interface is read as a record wherever it is mapped: one of this module was refused at collection (pass 1) and
  // re-refuses through the name cache above; one declared in another module reaches here unregistered and is refused the same way.
  const interfaceName = declaredInterfaceName(ctx, type)
  const callable = callableShape(ctx, type, interfaceName !== undefined)
  if (callable.plainCall !== undefined) return mapSignature(ctx, callable.plainCall, at, depth)
  const callableRefusal = callableObjectRefusal(ctx, callable, at, interfaceName === undefined ? "an object type" : `interface ${interfaceName}`)
  if (callableRefusal !== undefined) return callableRefusal

  let indexInfos = certain(() => ctx.adapter.indexInfos(type))
  let properties = certain(() => ctx.adapter.properties(type))
  // An imported tagged data class instance (EL-COMP-011 §6, T-P5-02): only its
  // declared data fields are the record (its own module registered the class
  // by name; here it maps like the equivalent anonymous record).
  const dataClass = dataClassOfType(ctx.adapter, type)
  if (dataClass !== undefined) {
    properties = properties.filter((p) => dataClass.fields.has(ctx.adapter.symbolName(p)))
    indexInfos = []
  }

  // Property relations on anonymous object handles can come back empty when
  // the handle was acquired through a schema or wrapper path; the widened
  // (non-nullable) view carries them and is a different object, so the
  // single rescue pass cannot loop.
  if (properties.length === 0 && indexInfos.length === 0) {
    const widened = certain(() => ctx.adapter.nonNullable(type))
    if (widened !== undefined && ctx.adapter.typeId(widened) !== ctx.adapter.typeId(type)) {
      const widenedProps = certain(() => ctx.adapter.properties(widened))
      if (widenedProps.length > 0 || certain(() => ctx.adapter.indexInfos(widened)).length > 0) {
        return mapType(ctx, widened, at, depth)
      }
    }
  }

  const lib = dataClass === undefined ? libTypeFor(ctx, type, at, properties, indexInfos.length) : undefined
  if (lib !== undefined) return lib

  if (indexInfos.length > 0) {
    if (properties.length > 0 || indexInfos.length > 1) {
      return typeDiagnostic(ctx, "TSL-E104", at, "index signature mixed with properties")
    }
    const info = indexInfos[0]!
    if (info.key !== "string") {
      return typeDiagnostic(ctx, "TSL-E104", at, "numeric index signature")
    }
    // A non-numeric key is not necessarily `string`: `symbol` (`Record<symbol, V>`, `{ [k: symbol]: V }`) and a string
    // mapping (`Record<Uppercase<string>, V>`) also land here. The key type maps exactly as the `Record` branch above maps
    // the alias spelling's key: `symbol` is TSL-E102, a string mapping TSL-E110, a template literal `str` (T-P0-74), so
    // a checker-typed Record and an index signature never model a key the alias declaration refuses (T-P2-25).
    const key = mapType(ctx, info.keyType, at, depth + 1)
    if (isDiagnostic(key)) return key
    // Defensive: every key that maps is `str` today (`number` is refused above, a union key is one signature per member).
    if (!isMapKey(key)) return typeDiagnostic(ctx, "TSL-E113", at, "index signature key outside the map key types")
    const value = mapType(ctx, info.value, at, depth + 1)
    if (isDiagnostic(value)) return value
    // An index signature types a plain object (T-P2-158), as the alias spelling `Record<string, V>` does.
    return { k: "map", key, value, plain: true }
  }

  const realmRefusal = (prop: SymbolRef): Diagnostic | undefined => {
    if (!isRealmMember(ctx.adapter, prop)) return undefined
    return refuse("TSL-E310", at, ctx.sourceFile, accessorRefusal(ctx.adapter.typeText(type), ctx.adapter.symbolName(prop)), ctx.repoRoot)
  }

  // A member of a union the module declares is that union's variant, whatever its fields map to (T-P6-208).
  const ownRecord = isDeclaredInterface(ctx, type)
  const variant = ownRecord ? undefined : declaredVariantOf(ctx, type)
  if (variant !== undefined) {
    const refusal = properties.map(realmRefusal).find((found) => found !== undefined)
    if (refusal !== undefined) return refusal
    if (dataClass !== undefined) registerDataClassRecord(ctx, variant, dataClass)
    return { k: "ref", decl: variant }
  }

  // An object type expanded in place that mentions itself has no declaration
  // to refer to (a generic or anonymous recursive type: named non-generic
  // declarations resolve to a `ref` before reaching here). Expanding it
  // would only stop at the depth bound, exponentially late, so it refuses at
  // the first re-entry (T-P0-29). An instantiation of a generic interface is the exception (T-P0-31): the instantiation
  // itself becomes the declaration (`genericInstanceDeclaration`), so its re-entry is a `ref` to it.
  const expanding = caches(ctx).expanding
  const handleId = ctx.adapter.typeId(type)
  const instance = genericInstance(ctx, type)
  if (instance !== undefined) {
    const registered = caches(ctx).instances.get(handleId)
    if (registered !== undefined) {
      const ref: TsirType = { k: "ref", decl: registered }
      noteReusedSites(ctx, ref, at)
      return ref
    }
  }
  caches(ctx).asked.set(handleId, instance)
  if (expanding.has(handleId)) {
    if (instance !== undefined) {
      const chosen = caches(ctx).recursiveInstances.get(handleId) ?? genericInstanceId(ctx, instance, at, depth)
      if (isDiagnostic(chosen)) return chosen
      caches(ctx).recursiveInstances.set(handleId, chosen)
      return { k: "ref", decl: chosen }
    }
    return typeDiagnostic(
      ctx,
      "TSL-E118",
      at,
      `recursive type ${ctx.adapter.typeText(type)} has no non-generic declaration to refer to`,
    )
  }
  if (instance !== undefined && repeatedExpansion(ctx, instance)) {
    const { name } = instance
    return typeDiagnostic(ctx, "TSL-E118", at, `polymorphic recursion: ${name} re-enters itself at a type argument that contains an argument of the enclosing ${name} instantiation, so its instantiations never close`)
  }
  expanding.add(handleId)
  if (instance !== undefined) caches(ctx).expandingInstances.set(handleId, instance)
  // A plain record (no generic instance, no data class) may hold the `unknown` carrier in a field (T-P0-79, T-P0-46,
  // `mapPropertyField`).
  const unknownField = instance === undefined && dataClass === undefined
  const fields: TsirField[] = []
  let recursive: TypeId | undefined
  try {
    for (const prop of properties) {
      const realm = realmRefusal(prop)
      if (realm !== undefined) return realm
      const symbolKey = symbolKeyOf(ctx.adapter, prop)
      if (symbolKey !== undefined) return symbolKeyRefusal(ctx, at, "", symbolKey)
      const fieldName = exactPropertyName(ctx.adapter, ctx, prop)
      if (fieldName === undefined) return inexactNameRefusal(ctx, at, "")
      const propType = certain(() => ctx.adapter.typeOfSymbol(prop))
      if (propType === undefined) {
        return typeDiagnostic(ctx, "TSL-E116", at, `no type found for property ${fieldName}`)
      }
      const mapped = mapPropertyField(ctx, propertyShape(ctx.adapter, prop), propType, at, depth + 1, unknownField && passthroughField(ctx, prop))
      if (isDiagnostic(mapped)) return mapped
      const field = recordField(ctx, fieldName, mapped, prop, propType)
      const inherited = inheritedFieldRefusal(ctx, field, at, "")
      if (inherited !== undefined) return inherited
      fields.push(field)
    }
  } finally {
    expanding.delete(handleId)
    if (instance !== undefined) {
      caches(ctx).expandingInstances.delete(handleId)
      recursive = caches(ctx).recursiveInstances.get(handleId)
      caches(ctx).recursiveInstances.delete(handleId)
    }
  }
  if (recursive !== undefined) {
    const declared = genericInstanceDeclaration(ctx, recursive, fields, at)
    if (isDiagnostic(declared)) return declared
    caches(ctx).instances.set(handleId, recursive)
    return { k: "ref", decl: recursive }
  }
  const key = memberKey(ctx, type)
  const ownUnions = key === undefined ? undefined : caches(ctx).memberUnions.get(key)
  // A data class is the record of its data fields in every module (EL-COMP-011 §6), as an interface is, which takes no constant below.
  const constants = dataClass !== undefined ? [] : constantFields(fields)
  if (instance !== undefined) {
    const named = constants.length > 0 ? undefined : namedInstanceRecord(ctx, instance, fields, at, depth, ownUnions)
    if (named !== undefined) {
      if (isDiagnostic(named)) return named
      caches(ctx).instances.set(handleId, named)
      return { k: "ref", decl: named }
    }
  }
  const record = objectRecordOf(ctx, fields, at, ownRecord ? "none" : { ownUnions, constants })
  if (isDiagnostic(record)) return record
  if (dataClass !== undefined) registerDataClassRecord(ctx, record, dataClass)
  return { k: "ref", decl: record }
}

/** The record an anonymous object type of these mapped fields denotes. */
function objectRecordOf(ctx: TypeMapContext, fields: readonly TsirField[], at: Node, member: "none" | { readonly ownUnions: readonly TypeId[] | undefined; readonly constants: readonly VariantTag[] }): TypeId | Diagnostic {
  // An object type whose tag literal names a variant of a collected union
  // and whose other fields are exactly that variant's is the VARIANT (a
  // narrowed `p` in `if (p._tag === "Rules")`, or the literal
  // `{ _tag: "Rules", rules }` built against the union): it refs the
  // variant's record, not a second anonymous record of the same shape
  // (T-P0-29). The tag itself is the union's constructor, not a field.
  // A union the collection has not finished is asked by `settledRecords`
  // below (T-P2-77, T-P6-208): a value of the type is mapped once every
  // declaration is, so the identity must not depend on their order.
  // A member of a collected union (a value of that union narrowed to it) is
  // asked of its OWN union first (`ownUnions`, T-P2-82): a union declared
  // earlier with a member of the same shape must not take it.
  const variant = member === "none" ? undefined : variantRecordOf(ctx, fields, member.ownUnions)
  if (variant !== undefined) return variant
  // An anonymous object type with exactly the fields of ONE collected
  // interface is that interface (`{ condition, effect }` built against
  // `Rule`): TypeScript compares records by shape, and a recursive
  // record is a distinct nominal Lean type, so the literal
  // must not become a second same-shape declaration. Two interfaces of one
  // shape are ambiguous and left to the structural shapes (T-P2-09-F4).
  const constants = member === "none" ? [] : member.constants
  const named = constants.length === 0 ? namedRecordOf(ctx, fields) : undefined
  if (named !== undefined) return named
  const held = heldFields(fields, constants)
  const identity = objectRecordIdentity(ctx, held, constants, at)
  if (isDiagnostic(identity)) return identity
  const settled = caches(ctx).settledRecords.get(identity.id)
  if (settled !== undefined) return settled
  const registered = registerAnonymousRecord(ctx, "Record", recordParts(held, constants), held, at, constants)
  if (isDiagnostic(registered)) return registered
  noteShapeRecord(ctx, registered.id, { instance: false, fields })
  return declareConstants(ctx, registered.id, constants, at) ?? registered.id
}

/** Notes a record that its fields alone decided. The fields are those of the id, so a record that is noted is not written again: a write
 * forgets every answer of `mappedOnce`. */
function noteShapeRecord(ctx: TypeMapContext, id: TypeId, shape: ShapeRecord): void {
  const { shapeRecords } = caches(ctx)
  if (shapeRecords.get(id)?.instance !== shape.instance) shapeRecords.set(id, shape)
}

/** The fields of an object type that are constants of the type (EL-COMP-018): each required one whose type is one string or boolean
 * literal. The record of the type leaves them out, whatever unions there are, and says them ({@link declareConstants}). A number literal
 * is no constant: `0` is the type of `-0` too. */
export function constantFields(fields: readonly TsirField[]): readonly VariantTag[] {
  return fields.flatMap(({ name, type, optional }) => (optional || type.k !== "lit" || typeof type.value === "number" ? [] : [{ field: name, tag: type.value }]))
    .sort((a, b) => (a.field < b.field ? -1 : 1))
}

/** The fields of an object type that its record holds. */
export const heldFields = (fields: readonly TsirField[], constants: readonly VariantTag[]): readonly TsirField[] =>
  constants.length === 0 ? fields : fields.filter((f) => !constants.some((c) => c.field === f.name))

/** The fields of the object types a record is of: those it holds, and its constants. */
export function allFields(ctx: TypeMapContext, record: Extract<TsirTypeDecl, { readonly k: "record" }>): readonly TsirField[] {
  const said = constantsOf(ctx, record.id)
  return said.length === 0 ? record.fields : [...record.fields, ...said.map(({ field, tag }): TsirField => ({ name: field, type: { k: "lit", value: tag }, optional: false }))]
}

/** The constants a record leaves out, as the unions with the record say them, once each. */
function constantsOf(ctx: TypeMapContext, record: TypeId): readonly VariantTag[] {
  const said = new Map<string, VariantTag>()
  for (const id of caches(ctx).unionsWithVariant(record)) {
    const decl = caches(ctx).decls.get(id)
    const variant = decl?.k === "union" ? decl.variants.find((each) => each.record === record) : undefined
    if (decl?.k === "union" && variant !== undefined) said.set(decl.tagField, { field: decl.tagField, tag: variant.tag })
  }
  return [...said.values()]
}

/** What the name of an anonymous record spells: its constants, or its fields when it has none. */
const recordParts = (held: readonly TsirField[], constants: readonly VariantTag[]): readonly string[] =>
  constants.length === 0 ? held.map((f) => f.name).sort() : constants.map((c) => variantName(c.tag))

/** The id and name of the record of an object type no declaration names: the fields it holds and its constants. */
export const objectRecordIdentity = (ctx: TypeMapContext, held: readonly TsirField[], constants: readonly VariantTag[], at: Node): { readonly id: TypeId; readonly name: string } | Diagnostic =>
  anonymousRecordIdentity(ctx, "Record", recordParts(held, constants), held, at, constants)

/** Declares the constants a record leaves out, each that no union of the module says as a union of the one variant. {@link isWitness}
 * takes it out where a union the source has says it too. */
export function declareConstants(ctx: TypeMapContext, record: TypeId, constants: readonly VariantTag[], at: Node): Diagnostic | undefined {
  for (const { field: tagField, tag } of constants) {
    // Not declared again: a write forgets every answer of `mappedOnce`.
    if (caches(ctx).variantTagFields(record).has(tagField)) continue
    const variants = [{ tag, record }]
    const name = structuralName(synthesizedName("Union", [variantName(tag)]), canonicalJson({ tagField, variants }))
    const id = declIdOrRefusal(ctx, ctx.sourceFile, name, at)
    if (isDiagnostic(id)) return id
    declareType(ctx, { k: "union", id, name, tagField, variants }, at)
  }
  return undefined
}

/** Whether `decl` only says a constant of a record ({@link declareConstants}) that another union of the module says too. */
export function isWitness(ctx: TypeMapContext, decl: TsirTypeDecl): boolean {
  if (decl.k !== "union" || decl.variants.length !== 1) return false
  return [...caches(ctx).unionsWithVariant(decl.variants[0]!.record)].some((id) => {
    const other = caches(ctx).decls.get(id)
    return id !== decl.id && other?.k === "union" && other.tagField === decl.tagField
  })
}

/** Structural type equality for shape matching. `readonly` is not part of a
 * TypeScript type's identity for assignability (a `T[]` flows into a
 * `ReadonlyArray<T>` and back through a read), and Lean's `List` is the same
 * carrier either way, so it is ignored (as in the translator's shapes). */
const sameType = (a: TsirType, b: TsirType): boolean => shapeKey(a) === shapeKey(b)
const shapeKey = (type: TsirType): string => JSON.stringify(type, (key, value) => (key === "readonly" ? undefined : value))

/** Whether two fields of one name are one field: the same optionality, the same marker of a present `undefined` (T-P6-277: a type
 * that excludes it is not read as a declared one that admits it) and the same type. */
const sameField = (a: TsirField, b: TsirField): boolean => a.optional === b.optional && a.admitsUndefined === b.admitsUndefined && sameType(a.type, b.type)

/** A record's fields as one key: name, optionality, marker and `shapeKey` of each, in name order. Two field lists with unique
 * names have the same signature exactly when each field of one has a field of the other of the same name and `sameField`
 * (what `namedRecordOf` matches), so the signature selects its candidates. */
export function fieldSignature(fields: readonly TsirField[]): string {
  const keyed = fields.map((f) => [f.name, f.optional, f.admitsUndefined === true, shapeKey(f.type)] as const)
  keyed.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return JSON.stringify(keyed)
}

/** The collected NAMED union (a registered alias) whose tag field, tags and
 * variant fields equal these. Of several, the one union that has one of these
 * member type literals as its own member (`memberUnions`, T-P2-82): `Q | undefined`
 * flattens to `Q`'s own members, so it is `Q` even beside a union `P` of the
 * same variants. Members of both (or of neither) leave it ambiguous. */
export function namedUnionOf(
  ctx: TypeMapContext,
  tagField: string,
  variants: readonly TsirVariant[],
  memberFields: readonly (readonly TsirField[])[],
  members: readonly CheckerType[],
): TypeId | undefined {
  const matches: TypeId[] = []
  const wanted = new Map<TsirTag, readonly TsirField[]>()
  for (const [i, variant] of variants.entries()) {
    wanted.set(variant.tag, memberFields[i]!)
  }
  for (const decl of caches(ctx).unions()) {
    if (decl.k !== "union" || !caches(ctx).isNamed(decl.id) || decl.tagField !== tagField || decl.variants.length !== variants.length) continue
    const covered = [...wanted].every(([tag, fields]) => {
      const own = decl.variants.find((v) => v.tag === tag)
      const record = own === undefined ? undefined : caches(ctx).decls.get(own.record)
      return record?.k === "record" && fieldSignature(allFields(ctx, record)) === fieldSignature(fields)
    })
    if (covered) matches.push(decl.id)
  }
  if (matches.length <= 1) return matches[0]
  const own = matches.filter((union) => members.some((member) => {
    const key = memberKey(ctx, member)
    return key !== undefined && caches(ctx).memberUnions.get(key)?.includes(union) === true
  }))
  return own.length === 1 ? own[0] : undefined
}

/** The one collected interface whose record has exactly these fields (names,
 * optionality, types), or undefined when none or several do. */
function namedRecordOf(ctx: TypeMapContext, fields: readonly TsirField[]): TypeId | undefined {
  if (fields.length === 0) return undefined
  const matches: TypeId[] = []
  // Only a record of the same field signature can match (the index of `decls` by signature, T-CHK-45); the check below
  // is the definition, kept as it was.
  for (const decl of caches(ctx).recordsShaped(fieldSignature(fields))) {
    if (decl.k !== "record" || !caches(ctx).isNamed(decl.id) || decl.fields.length !== fields.length) continue
    const same = decl.fields.every((own) => {
      const given = fields.find((f) => f.name === own.name)
      return given !== undefined && sameField(given, own)
    })
    if (same) matches.push(decl.id)
    // A second match already makes the answer "ambiguous" (T-CHK-45: N same-shape interfaces are N candidates).
    if (matches.length > 1) return undefined
  }
  return matches.length === 1 ? matches[0] : undefined
}

/** The variant record of a collected union that these mapped fields denote:
 * a literal field (string or boolean) named like the union's tag field selects the
 * variant, and the remaining fields must be the variant record's own (same
 * names, optionality and types). Undefined when no union claims them. */
function variantRecordOf(ctx: TypeMapContext, fields: readonly TsirField[], ownUnions: readonly TypeId[] | undefined): TypeId | undefined {
  const declared = [...caches(ctx).chosenVariants.keys()].flatMap((alias) => caches(ctx).decls.get(caches(ctx).ids.get(alias) ?? "") ?? [])
  // The fields' own unions first (T-P2-82): the unions whose member type literal they were mapped from. Only when none of
  // them claims the fields (an instantiation whose fields differ) does every union compete.
  if (ownUnions !== undefined) {
    const own = claimantOf(ctx, fields, declared.filter((decl) => ownUnions.includes(decl.id)))
    if (own !== undefined) return own
  }
  return claimantOf(ctx, fields, declared)
}

/** The variant record of the first union of `unions` that claims these fields (`variantRecordOf`). */
function claimantOf(ctx: TypeMapContext, fields: readonly TsirField[], unions: Iterable<TsirTypeDecl>): TypeId | undefined {
  // The first union in declaration order that claims the fields: the unions come from an index in no order, so the
  // claimant of the lowest rank wins, as the walk of every declaration in order found it (T-CHK-45).
  let found: { readonly id: TypeId; readonly union: TypeId; readonly rank: number } | undefined
  const signature = fieldSignature(fields)
  for (const decl of unions) {
    if (decl.k !== "union" || caches(ctx).unclaimableUnions.has(decl.id)) continue
    const rank = caches(ctx).rankOf(decl.id)
    if (found !== undefined && found.rank < rank) continue
    const tagged = fields.find((f) => f.name === decl.tagField)
    // A tag that may be absent is no tag: the variant is always read with it (T-P6-337).
    if (tagged === undefined || tagged.optional || tagged.type.k !== "lit" || (typeof tagged.type.value !== "string" && typeof tagged.type.value !== "boolean")) continue
    const wantedTag = tagged.type.value
    const variant = decl.variants.find((v) => v.tag === wantedTag)
    const record = variant === undefined ? undefined : caches(ctx).decls.get(variant.record)
    if (record === undefined || record.k !== "record") continue
    if (fieldSignature(allFields(ctx, record)) === signature) found = { id: record.id, union: decl.id, rank }
  }
  if (found !== undefined) caches(ctx).claimedUnions.add(found.union)
  return found?.id
}

/** The records of this collection pass that their fields alone decided, and that are another declaration now that every
 * declaration is mapped (T-P6-208): the record a value of the type has. A union or an interface may be mapped after an object
 * of its shape, or hold that object, so no order of the declarations decides them all in one pass. */
export function unsettledRecords(ctx: TypeMapContext): ReadonlyMap<TypeId, TypeId> {
  const found = new Map<TypeId, TypeId>()
  for (const [id, { instance, fields }] of caches(ctx).shapeRecords) {
    if (!caches(ctx).decls.has(id)) continue
    const settled = variantRecordOf(ctx, fields, undefined) ?? (instance || constantFields(fields).length > 0 ? undefined : namedRecordOf(ctx, fields))
    if (settled !== undefined) found.set(id, settled)
  }
  return found
}

/** The signatures and members of an object type, read once (T-CHK-29). `plainCall` is set only for a plain function type: exactly
 * one call signature and nothing else (no construct signature, property, index signature or type argument; a generic interface's
 * instantiation is a reference with type arguments, an anonymous function type is not). A type read as a record (a declared
 * interface, an intersection member: only its properties are kept) is never a plain function type, even with a single call
 * signature and no member: its record would drop the signature. */
type CallableShape = {
  readonly calls: number
  readonly constructs: number
  readonly plainCall: SignatureRef | undefined
}

export function callableShape(ctx: TypeMapContext, type: CheckerType, readAsRecord = false): CallableShape {
  const calls = certain(() => ctx.adapter.callSignatures(type))
  const constructs = certain(() => ctx.adapter.constructSignatures(type))
  if (calls.length === 0 && constructs.length === 0) return { calls: 0, constructs: 0, plainCall: undefined }
  const plain =
    !readAsRecord &&
    calls.length === 1 &&
    constructs.length === 0 &&
    certain(() => ctx.adapter.properties(type)).length === 0 &&
    certain(() => ctx.adapter.indexInfos(type)).length === 0 &&
    (typeArgumentsOf(ctx, type) ?? []).length === 0
  return { calls: calls.length, constructs: constructs.length, plainCall: plain ? calls[0] : undefined }
}

/** The name of the interface `type` is an instance of, when its symbol is a declared interface (own or of another module). */
function declaredInterfaceName(ctx: TypeMapContext, type: CheckerType): string | undefined {
  const symbol = certain(() => ctx.adapter.typeSymbol(type))
  if (symbol === undefined || !ctx.adapter.symbolFacts(symbol).has("interface")) return undefined
  const name = ctx.adapter.symbolName(symbol)
  // The declaration is read for a default export only: any other symbol has its name (T-P6-148).
  return name === DEFAULT_EXPORT ? declaredName(name, certain(() => ctx.adapter.primaryDeclaration(symbol))) : name
}

/** Whether an interface with no type parameters declares the type: it has a record of its own, with every field, in each module. */
const isDeclaredInterface = (ctx: TypeMapContext, type: CheckerType): boolean => hasOwnRecord(ctx, type, [SyntaxKind.InterfaceDeclaration])

/** Whether `type` is a declaration of one of `kinds` that is not generic: its record holds every field. */
export function hasOwnRecord(ctx: TypeMapContext, type: CheckerType, kinds: readonly SyntaxKind[] = [SyntaxKind.InterfaceDeclaration, SyntaxKind.ClassDeclaration]): boolean {
  const symbol = certain(() => ctx.adapter.typeSymbol(type))
  const declaration = symbol === undefined ? undefined : certain(() => ctx.adapter.primaryDeclaration(symbol))
  return declaration !== undefined && kinds.includes(declaration.kind) && !isGenericDeclaration(declaration)
}

/** An instantiation of a generic interface (T-P0-31): the generic's symbol id and declared name (`declaredName`), and its type arguments in the
 * checker's order (those of enclosing declarations first, then its own). */
export interface GenericInstance {
  readonly symbolId: number
  readonly name: string
  readonly args: readonly CheckerType[]
  /** The file that declares the generic, or `undefined` when the checker does not say. */
  readonly home: SourceFile | undefined
}

/** The generic declaration `type` instantiates (T-P6-13): a generic interface (of any module, T-P0-31), or a generic type
 * alias of an object type declared by the module being mapped (`type Pair<A, B = string> = { … }` met as `Pair<number>`,
 * its arguments with the defaults applied). `undefined` for any other type: a non-generic declaration, an anonymous
 * object, a generic alias of another module (it keeps the structural record of the module that maps it). */
function genericInstance(ctx: TypeMapContext, type: CheckerType): GenericInstance | undefined {
  return genericInterfaceInstance(ctx, type) ?? genericAliasInstance(ctx, type)
}

/** The generic type alias of this module that `type` was named through, with the checker's alias type arguments. */
function genericAliasInstance(ctx: TypeMapContext, type: CheckerType): GenericInstance | undefined {
  const instanceAlias = certain(() => ctx.adapter.aliasSymbol(type))
  if (instanceAlias === undefined) return undefined
  const aliasDeclaration = certain(() => ctx.adapter.primaryDeclaration(instanceAlias))
  if (aliasDeclaration === undefined || aliasDeclaration.kind !== SyntaxKind.TypeAliasDeclaration || !isGenericDeclaration(aliasDeclaration)) return undefined
  const aliasHome = certain(() => ctx.adapter.sourceFileOf(aliasDeclaration))
  if (aliasHome === undefined || aliasHome.fileName.toLowerCase() !== ctx.sourceFile.fileName.toLowerCase()) return undefined
  const aliasArgs = certain(() => ctx.adapter.aliasTypeArguments(type))
  if (aliasArgs === undefined) return undefined
  return { symbolId: ctx.adapter.symbolId(instanceAlias), name: ctx.adapter.symbolName(instanceAlias), args: aliasArgs, home: aliasHome }
}

/** The generic interface `type` instantiates, or `undefined` for any other type (a non-generic interface, an anonymous
 * object, a generic type alias: {@link genericAliasInstance}). */
function genericInterfaceInstance(ctx: TypeMapContext, type: CheckerType): GenericInstance | undefined {
  const symbol = certain(() => ctx.adapter.typeSymbol(type))
  if (symbol === undefined || !ctx.adapter.symbolFacts(symbol).has("interface")) return undefined
  const declaration = certain(() => ctx.adapter.primaryDeclaration(symbol))
  if (declaration === undefined || declaration.kind !== SyntaxKind.InterfaceDeclaration || !isGenericDeclaration(declaration)) return undefined
  const args = typeArgumentsOf(ctx, type)
  if (args === undefined) return undefined
  const home = certain(() => ctx.adapter.sourceFileOf(declaration))
  return { symbolId: ctx.adapter.symbolId(symbol), name: declaredName(ctx.adapter.symbolName(symbol), declaration), args, home }
}

/** The declaration id of a recursive instantiation (T-P0-31): `<generic>__<key>` in the module being mapped, the key the
 * monomorphizer's encoding of the mapped type arguments joined by `_` (`Role<string>` → `Role__str`), so the id is a pure
 * function of the instantiation and every context that maps it (a lowering, the mono planner's `mapArg`) chooses the
 * same one. A name that a declaration of the module spells is refused, never shared.
 *
 * Only the generic's own module declares its recursive instantiations: a module that maps an instantiation of a generic
 * declared elsewhere is refused TSL-E118 (the T-P0-29 refusal, with the reason). A declaration of its own would be a
 * second record of the same instantiation (`t:a.ts#Chain__num` beside `t:b.ts#Chain__num`), and a value crossing the
 * module boundary would change type, which no conversion bridges (a recursive record). */
function genericInstanceId(ctx: TypeMapContext, instance: GenericInstance, at: Node, depth: number): TypeId | Diagnostic {
  const home = instance.home
  if (home === undefined || home.fileName.toLowerCase() !== ctx.sourceFile.fileName.toLowerCase()) {
    const where = home === undefined ? "an unknown module" : (relativeDeclFile(ctx, home) ?? "a file outside the repository root")
    return typeDiagnostic(
      ctx,
      "TSL-E118",
      at,
      `recursive instantiation of the generic ${instance.name} of another module (${where}): only that module declares its recursive instantiations, so this module has no declaration to refer to`,
    )
  }
  const name = instanceName(ctx, instance, at, depth)
  return isDiagnostic(name) ? name : instanceDeclId(ctx, name, at)
}

/** The name of an instantiation: `<generic>__<key>`, the key the monomorphizer's encoding of the mapped type arguments
 * joined by `_` (T-P0-31), or the refusal of the first argument that does not map. */
function instanceName(ctx: TypeMapContext, instance: GenericInstance, at: Node, depth: number): string | Diagnostic {
  const keys: string[] = []
  for (const arg of instance.args) {
    const mapped = mapType(ctx, arg, at, depth + 1)
    if (isDiagnostic(mapped)) return mapped
    keys.push(encodeTypeInstance(mapped))
  }
  return `${instance.name}__${keys.join("_")}`
}

/** The declaration id of the instantiation `name` in the module being mapped; a name a declaration of the module spells
 * is refused TSL-E108, never shared. */
function instanceDeclId(ctx: TypeMapContext, name: string, at: Node): TypeId | Diagnostic {
  if (declaredTypeNames(ctx.sourceFile).has(name)) {
    return typeDiagnostic(ctx, "TSL-E108", at, `the instantiation ${name} is named like a declaration of its module`)
  }
  return declIdOrRefusal(ctx, ctx.sourceFile, name, at)
}

/** The named declaration of a non-recursive instantiation of a generic declared by the module being mapped (T-P6-13):
 * `Box<string>` is the record `t:<module>#Box__str`, the way T-P0-31 names a recursive one, so every use of one
 * instantiation is one declaration and two instantiations never share one. `undefined` (the caller keeps the structural
 * record) when the generic is another module's (only its own module declares its instantiations, T-P0-31), when a
 * collected union claims the fields as one of its variants (the variant is the type, T-P0-29), when a type argument
 * does not map (an argument the body never reads: the record does not depend on it), or when a declaration of the module
 * spells the instantiation's name (the name is never shared). */
function namedInstanceRecord(
  ctx: TypeMapContext,
  instance: GenericInstance,
  fields: readonly TsirField[],
  at: Node,
  depth: number,
  ownUnions: readonly TypeId[] | undefined,
): TypeId | Diagnostic | undefined {
  const home = instance.home
  if (home === undefined || home.fileName.toLowerCase() !== ctx.sourceFile.fileName.toLowerCase()) return undefined
  if (variantRecordOf(ctx, fields, ownUnions) !== undefined) return undefined
  const checkpoint = checkpointTypeMap(ctx)
  const name = instanceName(ctx, instance, at, depth)
  // A name a declaration of the module spells (`Wrap<number>` beside `interface Wrap__num`) is never shared: the
  // instantiation keeps its structural record, as before T-P6-13 (a recursive one has no structural record and refuses).
  if (isDiagnostic(name) || declaredTypeNames(ctx.sourceFile).has(name)) {
    rollbackTypeMap(ctx, checkpoint)
    return undefined
  }
  const id = instanceDeclId(ctx, name, at)
  if (isDiagnostic(id)) return id
  const settled = caches(ctx).settledRecords.get(id)
  if (settled !== undefined) return settled
  const declared = genericInstanceDeclaration(ctx, id, fields, at)
  if (!isDiagnostic(declared)) noteShapeRecord(ctx, declared, { instance: true, fields })
  return declared
}

/** Polymorphic recursion (T-P0-31): `instance` re-enters a generic whose expansion is in flight at a type argument that
 * properly contains a type argument of that enclosing instantiation (`Nest<number>` → `Nest<Nest<number>>`, or
 * `Nest<number[]>`). Each such step is a new instantiation, so the set never closes: it is refused, never expanded until
 * the depth bound. Conservative: a growing argument whose own instantiation would close is refused as well. */
export function repeatedExpansion(ctx: TypeMapContext, instance: GenericInstance): boolean {
  for (const outer of caches(ctx).expandingInstances.values()) {
    if (outer.symbolId !== instance.symbolId) continue
    const outerIds = new Set(outer.args.map((arg) => ctx.adapter.typeId(arg)))
    if (instance.args.some((arg) => properlyContains(ctx, arg, outerIds, 0))) return true
  }
  return false
}

/** Whether a type argument of `type` (of a reference: an instantiation, an array), at any depth up to the bound, has one
 * of `ids`. A growth hidden in a union argument (`Nest<Nest<T> | undefined>`) is not seen here; it still stops, at the
 * mapper depth bound (TSL-E118). */
function properlyContains(ctx: TypeMapContext, type: CheckerType, ids: ReadonlySet<number>, depth: number): boolean {
  if (depth > 16) return false
  return (typeArgumentsOf(ctx, type) ?? []).some((part) => ids.has(ctx.adapter.typeId(part)) || properlyContains(ctx, part, ids, depth + 1))
}

/** Registers the record of a recursive instantiation under the id its re-entry chose (T-P0-31). The same instantiation
 * mapped again registers the same record; a different record at that id is refused (TSL-E108). A recursion through a
 * Map/Set value or a function type is refused TSL-E109, as for a named interface (T-P0-29 positivity). */
function genericInstanceDeclaration(ctx: TypeMapContext, id: TypeId, fields: readonly TsirField[], at: Node): TypeId | Diagnostic {
  const decl: TsirTypeDecl = { k: "record", id, name: idName(id), fields, exact: true }
  const decls = caches(ctx).decls
  const existing = decls.get(id)
  if (existing !== undefined) {
    if (canonicalJson(existing) !== canonicalJson(decl)) {
      return typeDiagnostic(ctx, "TSL-E108", at, `${decl.name}: two different records of one instantiation have the same declaration id`)
    }
    noteDeclSite(ctx, id, at)
    return id
  }
  declareType(ctx, decl, at)
  const nonPositive = nonPositiveDeclarations(decls)
  const reason = (declarationGroups(decls).get(id) ?? [id]).map((member) => nonPositive.get(member)).find((found) => found !== undefined)
  if (reason !== undefined) {
    retractType(ctx, id)
    return typeDiagnostic(ctx, "TSL-E109", at, `${decl.name} ${reason}`)
  }
  return id
}

/** The refusal of an object type that carries a call or construct signature and is not a plain function type (T-CHK-29, C09.29):
 * `TSL-E230` (the unsupported-shape row a type can be refused with) for a call signature, `TSL-E107` for a construct signature. */
export function callableObjectRefusal(ctx: TypeMapContext, shape: CallableShape, at: Node, label: string): Diagnostic | undefined {
  if (shape.plainCall !== undefined) return undefined
  // More than one call signature (an overload set, `typeof` an overloaded declaration included) is never plain either: TSIR has
  // one signature per function type. Refused here with its count (T-CHK-30, C09.30: `overloaded-function-types.test.ts`); only
  // the call-visible list counts, so the implementation signature of an overloaded declaration is never an overload.
  if (shape.calls > 1) {
    return typeDiagnostic(ctx, "TSL-E230", at, `${label} with ${shape.calls} call signatures: an overload set is outside v0 (one signature per function type)`)
  }
  if (shape.calls > 0) {
    return typeDiagnostic(ctx, "TSL-E230", at, `${label} with a call signature: a callable object type is outside v0 (its record would drop the signature)`)
  }
  if (shape.constructs > 0) {
    return typeDiagnostic(ctx, "TSL-E107", at, `${label} with a construct signature: constructor signatures are outside v0`)
  }
  return undefined
}

function mapSignature(
  ctx: TypeMapContext,
  signature: SignatureRef,
  at: Node,
  depth: number,
): TsirType | Diagnostic {
  const shape = ctx.adapter.signatureShape(signature)
  const parameterTypes: TsirType[] = []
  const rest = certain(() => shape.rest) ?? false
  let isRest = false
  const parameters = certain(() => shape.parameters) ?? []
  for (const [index, parameter] of parameters.entries()) {
    const type = certain(() => ctx.adapter.typeOfSymbol(parameter))
    if (type === undefined) {
      return typeDiagnostic(ctx, "TSL-E116", at, `no type found for parameter ${ctx.adapter.symbolName(parameter)}`)
    }
    // A fixed parameter takes the signature's type at its position (`getTypeOfParameter`), not its symbol's: a parameter
    // with a default value (`(x: T = d) => …`) is `T | undefined` there, as the definition's own parameter is (T-P6-31,
    // `lower/default-params.ts`), while its symbol is the `T` the body reads. A rest parameter's symbol is its list.
    const atCall = rest && index === parameters.length - 1 ? type : certain(() => ctx.adapter.parameterType(signature, index))
    if (atCall === undefined) {
      return typeDiagnostic(ctx, "TSL-E116", at, `no type found at the position of parameter ${ctx.adapter.symbolName(parameter)}`)
    }
    const mapped = mapType(ctx, atCall, at, depth + 1)
    if (isDiagnostic(mapped)) return mapped
    // A REST parameter takes its arguments as separate values (`f(1, 2)` for `(...xs: number[]) => …`): the function type
    // carries the list as its last parameter and the rest flag (`tsir/0.6`, T-CHK-25), and a call packs the trailing
    // arguments into one list. A TUPLE rest takes its members as separate arguments of different types, which no list
    // models (T-P0-67, T-CHK-06): refused by kind.
    if (rest && index === parameters.length - 1) {
      const list = restListOf(ctx, mapped)
      if (list.k === "list") {
        parameterTypes.push(list.type)
        isRest = true
        continue
      }
      const name = ctx.adapter.symbolName(parameter)
      return typeDiagnostic(
        ctx,
        "TSL-E230",
        at,
        list.k === "tuple"
          ? `a function type with a tuple-typed rest parameter \`...${name}\`: a call passes its members as separate arguments`
          : `a function type with a rest parameter \`...${name}\` that is neither an array nor a tuple`,
      )
    }
    parameterTypes.push(mapped)
  }
  const returnType = certain(() => shape.returnType)
  if (returnType === undefined) {
    return typeDiagnostic(ctx, "TSL-E116", at, "signature without a return type")
  }
  const mapped = mapType(ctx, returnType, at, depth + 1)
  if (isDiagnostic(mapped)) return mapped
  return isRest ? { k: "fn", params: parameterTypes, result: mapped, throws: null, rest: true } : { k: "fn", params: parameterTypes, result: mapped, throws: null }
}

/** What a REST parameter's mapped type is (T-CHK-25): a list (the array, alias-resolved: a rest parameter is an ordinary list
 * parameter and a call packs its trailing arguments into it), a tuple (refused: its members are separate arguments of
 * their own types), or neither. */
export function restListOf(ctx: TypeMapContext, mapped: TsirType): { readonly k: "list"; readonly type: Extract<TsirType, { readonly k: "array" }> } | { readonly k: "tuple" } | { readonly k: "other" } {
  const resolved = unaliased(mapped, declarations(ctx))
  if (resolved.k === "array") return { k: "list", type: resolved }
  return resolved.k === "tuple" ? { k: "tuple" } : { k: "other" }
}
