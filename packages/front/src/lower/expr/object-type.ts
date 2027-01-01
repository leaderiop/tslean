import { allFields, fieldValueType, recordOf, waysOf, waysThrough, writtenTag } from "@ts-lean/tsir"
import type { Diagnostic, ExprField, ObjectSource, TsirExpr, TsirField, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { holdsOpenRecord, typeKey } from "../../ownership/exact.ts"
import { certain } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { declarations, isErrorClassShape, isRecordClassRefusal, mapType, programClassOf, recordClassOf, recordClassShape } from "../../types.ts"
import type { CheckerType } from "../../types.ts"
import { unionMembers } from "../../types/substitution.ts"
import { refuseExpr } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { staticPropertyKey } from "../../literal-text.ts"
import { suppliedElementType } from "./checker-types.ts"
import { checkerContextualType, contextualType, demandingSite } from "./demanded-type.ts"
import { holdsLanded } from "./landing.ts"
import { ctxSpan, typeAt } from "./lowered.ts"
import type { TypeAt } from "./lowered.ts"
import { PROPERTY_ASSIGNMENT, SHORTHAND_PROPERTY_ASSIGNMENT } from "./syntax.ts"
import { isLiteralAsItself, isPlainRead } from "./total-pure.ts"
import { isTypeDiagnostic, presentType } from "./type-facts.ts"

type UnionDecl = Extract<TsirTypeDecl, { readonly k: "union" }>

/* The record an object literal is: its own type, or the one its position demands. */

/** The record an object literal is lowered at, with a spread or without (T-P6-263): the checker's own type of it, unless that
 * is not the type of the record built. It is not when it has no TSIR type (`{ ...r, kids: [] }` has a `never[]` member) or one that names no record (`{}`, or the union the
 * checker makes of `{ a: 1, ...(x ? { b: x } : { b: false }) }`, a member for each side, T-P6-287), when it holds records with no tag that only inference wrote (T-P6-160), or when a part of the literal is lowered at the type its
 * position demands ({@link LANDED}). The literal is then the record its own position demands, `demanded`; `undefined` where
 * the position demands none that these sources make. What holds a literal of a demanded type is typed by its position too. */
export function literalRecordType(ctx: LowerContext, node: Node, sources: readonly ObjectSource[]): { readonly typed: TypeAt; readonly demanded: TsirType | undefined } {
  const typed = typeAt(ctx, node)
  const landed = holdsLanded(writtenValues(sources))
  // Below a `satisfies` a literal with a type of the checker's own keeps it, a union of its sides too: what holds the literal has that type.
  const kept = "type" in typed && typed.type.k === "ref" && (recordOf(typed.type, declarations(ctx.types)) !== undefined || !isDemanded(ctx, node))
  const built = kept && !landed && !holdsOpenRecord(typed.type, declarations(ctx.types))
  return { typed, demanded: built ? undefined : demandedRecord(ctx, literalPlace(ctx, node), sources) }
}

/** Does the place the literal `node` lands at demand a type? A `satisfies` around it only checks. */
export function isDemanded(ctx: LowerContext, node: Node): boolean {
  const site = demandingSite(ctx, node)
  return site !== undefined && checkerContextualType(ctx, site) !== undefined
}

/** The type that the position of an object literal demands of it. */
export const literalPlace = (ctx: LowerContext, node: Node): TsirType | undefined => contextualType(ctx, node) ?? besideLists(ctx, node)

/** The type the position of an object literal demands where it takes a list of such values too, which the literal is not (`T |
 * ConcatArray<T>` of `concat`, T-P6-386): `T`, when it has a TSIR type. */
function besideLists(ctx: LowerContext, node: Node): TsirType | undefined {
  const context = checkerContextualType(ctx, node)
  const ids = (members: readonly CheckerType[]): string => members.map((member) => ctx.adapter.typeId(member)).sort().join()
  const members = context === undefined ? [] : unionMembers(ctx.adapter, context)
  const list = members.find((member) => suppliedElementType(ctx, member) !== undefined)
  const elem = list === undefined ? undefined : suppliedElementType(ctx, list)
  const named = elem !== undefined && ids(unionMembers(ctx.adapter, elem)) === ids(members.filter((member) => member !== list))
  const mapped = named ? mapType(ctx.types, elem, node, 0) : undefined
  return mapped === undefined || isTypeDiagnostic(mapped) ? undefined : mapped
}

/** The record that an object literal with these sources is at a position of type `context`: the record itself, also under a nil,
 * the record member of a union of kinds (T-P6-108), or the variant its tag names. It declares every key the literal writes (a
 * cast may name one that does not, T-P6-160), and the literal gives each of its required fields. */
function demandedRecord(ctx: LowerContext, context: TsirType | undefined, sources: readonly ObjectSource[]): TsirType | undefined {
  if (context === undefined) return undefined
  const decls = declarations(ctx.types)
  const present = presentType(ctx, context)
  const decl = present.k === "ref" ? decls.get(present.decl) : undefined
  switch (decl?.k) {
    case "typeofUnion":
      return decl.members.map((member) => demandedRecord(ctx, member, sources)).find((record) => record !== undefined)
    case "union": {
      const tag = writtenTag(sources, decl, decls)
      const variant = decl.variants.find((each) => each.tag === tag)
      return variant === undefined ? undefined : demandedRecord(ctx, { k: "ref", decl: variant.record }, sources)
    }
    case "record": {
      const given = givenKeys(ctx, sources)
      const fields = allFields(decl)
      const declared = new Set(fields.map((field) => field.name))
      const declares = ownKeysOf(sources).every((key) => declared.has(key))
      return declares && fields.every((field) => field.optional || given.has(field.name)) ? present : undefined
    }
    default:
      return undefined
  }
}

/** The most literals that one object literal is written as. A conditional whose arms each give the tag on one side only doubles them. */
const MOST_LITERALS = 64

/** The tagged union of `at`, also under a nil. */
export function unionAt(ctx: LowerContext, at: TsirType): { readonly type: TsirType; readonly decl: UnionDecl } | undefined {
  const type = presentType(ctx, at)
  const decl = type.k === "ref" ? declarations(ctx.types).get(type.decl) : undefined
  return decl?.k === "union" ? { type, decl } : undefined
}

/** The object literal with these sources at the tagged union of `place`: the variant it is, or, where a conditional spread decides which one
 * (T-P6-462), that conditional with a literal in each arm. `{ ...u, ...(c ? { x: 8 } : { k: "d", y: 4 }) }` is
 * `c ? { ...u, x: 8 } : { ...u, k: "d", y: 4 }`. Only the last conditional that gives the tag is split, and then the one
 * before it in each arm that leaves the tag as it was: at most {@link MOST_LITERALS} literals. The sources before it then run after its test, and those around it are written in both arms, so they are plain reads.
 * Where that is not so, it is one merge that makes the union ({@link mergesAtUnion}), and `undefined` where it is none, or `place` is no such union. */
export function literalAtUnion(ctx: LowerContext, node: Node, sources: readonly ObjectSource[], place: TsirType | undefined): TsirExpr | undefined {
  const at = place === undefined ? undefined : unionAt(ctx, place)
  if (at === undefined) return undefined
  const span = ctxSpan(ctx, node)
  let literals = 0
  const build = (all: readonly ObjectSource[]): TsirExpr | undefined => {
    const variant = demandedRecord(ctx, at.type, all)
    if (variant !== undefined) return ++literals > MOST_LITERALS ? undefined : { k: "spreadMerge", sources: all, type: variant, span }
    const i = all.findLastIndex((source) => source.k === "when" && writtenTag([source], at.decl, declarations(ctx.types)) !== undefined)
    const when = all[i]
    if (when?.k !== "when") return undefined
    const [before, after] = [all.slice(0, i), all.slice(i + 1)]
    if (![...before, ...after].every(isPlainSource) || (before.length > 0 && !isPlainRead(when.test))) return undefined
    const then = build([...before, ...when.then, ...after])
    const other = then === undefined ? undefined : build([...before.map(copyOf), ...when.else, ...after.map(copyOf)])
    return then === undefined || other === undefined ? undefined : { k: "cond", test: when.test, then, else: other, type: at.type, span }
  }
  return build(sources) ?? (mergesAtUnion(ctx, at, sources) ? { k: "spreadMerge", sources, type: at.type, span } : undefined)
}

/** Is an object literal with these sources one merge at the tagged union `at` (T-P6-346), which evaluates each source where JavaScript does?
 * Each way through its conditionals is then the variant that its tag names. A property is written once and lands once, so the
 * variants that have its field have it at one type. */
function mergesAtUnion(ctx: LowerContext, at: { readonly type: TsirType; readonly decl: UnionDecl }, sources: readonly ObjectSource[]): boolean {
  if (waysThrough(sources) > MOST_LITERALS || !waysOf(sources).every((way) => demandedRecord(ctx, at.type, way) !== undefined)) return false
  const decls = declarations(ctx.types)
  const records = at.decl.variants.flatMap(({ record }) => recordOf({ k: "ref", decl: record }, decls) ?? [])
  return [...new Set(ownKeysOf(sources))].every((key) => {
    if (key === at.decl.tagField) return true
    const held = records.flatMap((record) => record.fields.filter((field) => field.name === key).map((field) => typeKey(fieldValueType(field))))
    const constants = records.filter((record) => record.constants?.some((constant) => constant.name === key) === true).length
    return new Set(held).size + (constants === 0 ? 0 : 1) === 1
  })
}

/** A TSIR expression and an assumption each stand at one place. So the other arm has copies, where `"c" as const` is `"c"`. A type has no
 * place: it is the same object in both, which keeps what it shares. */
function copyOf<T>(part: T): T {
  if (Array.isArray(part)) return part.map(copyOf) as T
  if (typeof part !== "object" || part === null) return part
  if (isLiteralAsItself(part as unknown as TsirExpr)) return copyOf((part as unknown as { readonly arg: T }).arg)
  return Object.fromEntries(Object.entries(part).map(([key, value]) => [key, key === "type" || key === "to" ? value : copyOf(value)])) as T
}

const isPlainSource = (source: ObjectSource): boolean =>
  source.k === "props" ? source.fields.every((field) => isPlainRead(field.value))
  : source.k === "spread" ? isPlainRead(source.value)
  : isPlainRead(source.test) && [...source.then, ...source.else].every(isPlainSource)

/** The keys an object literal with these sources has in every run: a property written in it, a required field of a value it
 * spreads (its constants included), and what both sides of a conditional spread give. */
function givenKeys(ctx: LowerContext, sources: readonly ObjectSource[]): ReadonlySet<string> {
  const keys = new Set<string>()
  for (const source of sources) {
    if (source.k === "props") for (const field of source.fields) keys.add(field.name)
    else if (source.k === "spread") {
      const record = recordOf(source.value.type, declarations(ctx.types))
      if (record === undefined) continue
      for (const field of allFields(record)) if (!field.optional) keys.add(field.name)
    } else {
      const other = givenKeys(ctx, source.else)
      for (const key of givenKeys(ctx, source.then)) if (other.has(key)) keys.add(key)
    }
  }
  return keys
}

/** The values written in an object literal, those of the literals it spreads included. */
function writtenValues(sources: readonly ObjectSource[]): TsirExpr[] {
  return sources.flatMap((source) => (source.k === "props" ? source.fields.map((field) => field.value) : source.k === "when" ? [...writtenValues(source.then), ...writtenValues(source.else)] : []))
}

/** The record that a value of the record `base` is with `fields` written over it, each other field copied as it is: the record of
 * the value, when it has each written field at the type of what is written, or else `demanded`, when the two have the same other
 * fields (a key `demanded` does not declare is seen by the merge, whose value is not exact). `undefined` when it is neither. */
export function updatedRecord(ctx: LowerContext, base: TsirType, demanded: TsirType, fields: readonly ExprField[]): TsirType | undefined {
  const fieldsOf = (type: TsirType): readonly TsirField[] => {
    const record = recordOf(type, declarations(ctx.types))
    return record === undefined ? [] : allFields(record)
  }
  const own = new Map(fieldsOf(base).map((field) => [field.name, typeKey(field.type)] as const))
  if (fields.every((written) => own.get(written.name) === typeKey(written.value.type))) return base
  const copied = (type: TsirType): string[] =>
    fieldsOf(type)
      .filter((field) => !fields.some((written) => written.name === field.name))
      .map((field) => JSON.stringify([field.name, typeKey(fieldValueType(field))]))
      .sort()
  return JSON.stringify(copied(base)) === JSON.stringify(copied(demanded)) ? demanded : undefined
}

/** T-P6-62: an object literal at the type of an admitted record class (T-P6-05, T-P6-09) whose own property is a member of
 * the class that is not a field of its record (a `get` accessor, a method, own or inherited): the class type declares the
 * member, so TypeScript's excess-property check does not fire, and the record of the class would drop the own property
 * JavaScript keeps (`{ w: 1, h: 2, area: 7 }` returned as a `Rect` keeps `area`). Refused TSL-E214, located at the
 * property. The classes are the record-class parts of the literal's contextual type (`Rect`, `Rect | undefined`, an async
 * result's `Rect | PromiseLike<Rect>`, `TagA | TagC`, and `NoInfer` of or in any of them, T-P6-65); a key is judged by the members of the class's shape, so a literal
 * of another part of a union is not refused for a key that class does not declare. `undefined` when the literal gives no
 * such property. */
export function recordClassMemberProperty(ctx: LowerContext, node: Node, sources: readonly ObjectSource[]): Diagnostic | undefined {
  const contextual = certain(() => ctx.adapter.contextualType(node))
  if (contextual === undefined) return undefined
  const keys = ownKeysOf(sources)
  for (const part of unionMembers(ctx.adapter, contextual)) {
    const symbol = certain(() => ctx.adapter.typeSymbol(part))
    // The symbol of a type is its declaration's own (an import binding is an alias of it only at a reference).
    const program = symbol === undefined ? undefined : programClassOf(ctx, symbol)
    if (program === undefined) continue
    const mapped = mapType(ctx.types, part, node, 0)
    const recordClass = isTypeDiagnostic(mapped) || mapped.k !== "ref" ? undefined : recordClassOf(ctx.types, mapped.decl)
    const shape = recordClass === undefined ? undefined : recordClassShape(program.file, program.declaration, ctx)
    if (recordClass === undefined || shape === undefined || isRecordClassRefusal(shape) || isErrorClassShape(shape)) continue
    // The instance members that are not fields of the record (a field is no method or accessor: TypeScript refuses both).
    const members = new Set([...shape.methods, ...shape.getters].map((member) => member.key))
    const stray = keys.find((key) => members.has(key))
    if (stray === undefined) continue
    const kind = recordClass.getters.has(stray) ? "a get accessor" : "a member that is not a field (a method)"
    return refuseExpr(
      ctx,
      "TSL-E214",
      literalPropertyNamed(ctx, node, stray) ?? node,
      `object literal of class type ${recordClass.name} with its own property \`${stray}\`, ${kind} of the class: the record of ${recordClass.name} holds only its readonly fields (${[...recordClass.fields].join(", ")}), so it would drop the own property the object keeps; build the value with \`new ${recordClass.name}(…)\`, or give the literal an interface or alias type`,
    )
  }
  return undefined
}

/** The own keys an object literal's explicit properties give, in source order (both branches of a conditional spread of a
 * literal); a spread of a value gives the keys of its type, which the record check of the spread judges. */
function ownKeysOf(sources: readonly ObjectSource[]): string[] {
  const keys: string[] = []
  for (const source of sources) {
    if (source.k === "props") for (const field of source.fields) keys.push(field.name)
    else if (source.k === "when") for (const key of [...ownKeysOf(source.then), ...ownKeysOf(source.else)]) keys.push(key)
  }
  return keys
}

/** The property of the literal `node` (not inside a spread) whose static name is `key`, for the location of a refusal. */
function literalPropertyNamed(ctx: LowerContext, node: Node, key: string): Node | undefined {
  for (const property of (node as unknown as { readonly properties: readonly Node[] }).properties) {
    if (property.kind !== PROPERTY_ASSIGNMENT && property.kind !== SHORTHAND_PROPERTY_ASSIGNMENT) continue
    const kids: Node[] = []
    property.forEachChild((child: Node) => {
      kids.push(child)
    })
    // A computed name has no static key (`staticPropertyKey`): its refusal sits at the literal.
    if (kids[0] !== undefined && staticPropertyKey(ctx.sf, kids[0]) === key) return property
  }
  return undefined
}
