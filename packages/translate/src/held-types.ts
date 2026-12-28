import { allFields, canonicalJson, deeper, fieldValueType, givenArguments, pushAll, recordOf, recordsOf, restSplit, typeKey, unaliased, walked } from "@ts-lean/tsir"
import type { ArrayItem, ExprField, ObjectSource, Place, TsirExpr, TsirFunction, TsirModule, TsirParam, TsirStmt, TsirType, TsirTypeDecl, TypeId, Walk } from "@ts-lean/tsir"
import { BUILTIN_FLOW_FACTS, builtinCallOf } from "@ts-lean/tsir/builtins"
import type { BuiltinFacts } from "@ts-lean/tsir/builtins"
import { channelsIn, effectRowOf, handedByRow } from "./effect-types.ts"
import { assertNever } from "./refusal.ts"
import { memberOfTag, typeofUnionOf } from "./typeof-unions.ts"
import { isNilType } from "./types.ts"
import { constantsOf, tagOfRecord, unionOf } from "./unions.ts"

/* ------------------------------------------------------------------ *
 * The types values are held at (T-P6-225).
 *
 * A type predicate adds a field to the TYPE of a record and none to the value (`b is B & { z: number }`): the Lean value is
 * still the record its place is declared at (`expr/held.ts#heldRecord`, T-P6-223). TypeScript gives the claimed type to whatever is made
 * of the value too: `[b]` is an `Extra[]`, `{ e: b }` an `{ e: Extra }`, `() => b` a `() => Extra`, `xs.map((x) => x)` an `Extra[]`.
 * No place declares those types, so nothing asks for the field: this pass gives each of them the type of what it holds (`B[]`,
 * `{ e: B }`, `() => B`), before the program is indexed. Every later reader (the flow sites, the records declared, the emission)
 * then sees one type for the value, and a field the record lacks is refused where it is read, as for any place.
 *
 * One function of the expression decides ({@link Holder.expr}): the type of a literal follows its items, that of a function what it
 * returns, that of a library call its receiver or what its callback gives, and a read (`xs[0]`, `o.f`, `f()`) what it reads. A name
 * holds what its initialiser is. A type that is declared (a parameter, the result of a function of the module, a constant) is kept:
 * a value that lands there needs every field it names.
 *
 * A `void` is held as a `void` whatever is claimed of it: it may be any value, and none is there to check (`void-values.ts`, T-P6-262).
 *
 * A claim that the stored record can answer (each field it says is there) is no business of this pass: the value lands at the type
 * claimed, checked (`expr/claims.ts#checkHeldRecord`). One that adds a field and also changes the type of another holds the record claimed
 * without the field added: the value lands there, checked in the same way. So a type changes only where the value would have been
 * refused as it stood, and a program without such a claim is returned as it is.
 * ------------------------------------------------------------------ */

type FnType = Extract<TsirType, { readonly k: "fn" }>
type RecordDecl = Extract<TsirTypeDecl, { readonly k: "record" }>
type CallExpr = Extract<TsirExpr, { readonly k: "call" }>
type LibraryCall = Extract<TsirExpr, { readonly k: "libCall" | "extCall" }>

/** Which type each claimed declaration is replaced by: `Extra` by `B`. */
type Changes = ReadonlyMap<string, TsirType>
const NONE: Changes = new Map()

/** The facts of a row of the Effect adapter (`effect-types.ts#effectRowOf`), which answers for its callback itself. */
const EFFECT_FACTS = { callbacks: [] as BuiltinFacts["callbacks"] } as const

/** A part of an object literal: the fields it writes, or a record it spreads; `sometimes` for one under a condition. */
type Source = ({ readonly fields: ReadonlyMap<string, Held> } | { readonly spread: Held }) & { readonly sometimes?: boolean }

/** An expression after the pass: the type it was recorded at, and the type of its Lean value. A read of a claimed record keeps its
 * recorded type (`expr.type`), by which the emission refuses a field that is not there; anything else has the type it is held at. */
interface Held {
  readonly expr: TsirExpr
  readonly recorded: TsirType
  readonly held: TsirType
}

/** The program with each literal, function and library call at the type its value is held at, and the ids of the declarations added for
 * the records and unions no source type names. `modules` itself when there is none. */
export interface HeldProgram {
  readonly modules: readonly TsirModule[]
  readonly added: ReadonlySet<string>
}

/** The type `expr` was claimed at where the pass gave it the one its value is held at. The checker compared that type with every place
 * the value lands in, so a landing asks for no field the claim alone has ({@link lackedField}): an optional one would read as absent. */
type ClaimedExpr = TsirExpr & { readonly claimed?: TsirType }
export const claimedType = (expr: TsirExpr): TsirType | undefined => (expr as ClaimedExpr).claimed

/** A field lacked where a value lands ({@link lackedField}), and the record that lacks it. */
export interface Lacked {
  readonly name: string
  readonly record: TsirType
}

/** A field that the library call `expr` reads, or that its callback declares, of a value the call is given, and that only a claim says
 * the value has. */
type HandingCall = TsirExpr & { readonly lacks?: Lacked }
export const lackedByCall = (expr: TsirExpr): Lacked | undefined => (expr as HandingCall).lacks

/** A call whose arguments have no place in the parameters its callee is stored with ({@link passedTo}). */
type UnplacedCall = TsirExpr & { readonly unplaced?: true }
export const isUnplaced = (expr: TsirExpr): boolean => (expr as UnplacedCall).unplaced === true

/** The arguments of `call` for a callee stored as `fn` (T-P6-255). A call names no type for its callee, and the front-end passes the
 * arguments as the type the callee is read at says: one list for its rest parameter, or one for one. JavaScript passes the same values
 * whatever a type predicate claims of the function, so they are taken back one by one, and given as `fn` takes them.
 * One past the last parameter is evaluated and dropped (`expr/call.ts`). `undefined` where that is not known: a spread at a
 * parameter that is no list, or past the last one, and none for a parameter before the rest list. */
function passedTo(fn: FnType, call: CallExpr): readonly TsirExpr[] | undefined {
  const { items, packed } = givenArguments(call)
  const { fixed, elem } = restSplit(fn)
  if (packed === (elem !== undefined) && (packed ? call.args.length === fn.params.length : call.args.length <= fn.params.length)) return call.args
  const [own, rest] = [items.slice(0, fixed.length), items.slice(fixed.length)]
  if ((elem === undefined ? items : own).some((item) => item.k === "spread") || (elem !== undefined && own.length < fixed.length)) return undefined
  const args = (elem === undefined ? items : own).map((item) => item.value)
  return elem === undefined ? args : [...args, { k: "array", items: rest, type: fn.params.at(-1)!, span: call.span }]
}

/** A field that `claimed` says a record inside the value has, that the record it is held at, in `held`, lacks, and that the place `to`
 * the value lands in declares. `met` holds the types compared that hold a record, each with the type claimed of it and the place it
 * lands in: the first field found ends the search, so what is met again is recursive, or lacks none. */
export const lackedField = (claimed: TsirType, held: TsirType, to: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): Lacked | undefined => walked(lackedIn(claimed, held, to, decls, new Set()))

function* lackedIn(claimed: TsirType, held: TsirType, to: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>, met: Set<string>): Walk<Lacked | undefined> {
  const [c, h, t] = [present(claimed, decls), present(held, decls), present(to, decls)]
  const record = recordMemberOf(h, decls)
  const own = recordOf(record, decls)
  if (own !== undefined || c.k === "tuple" || c.k === "fn") {
    // A union of kinds is not its record: a list or an object read by key takes the record, and nothing of the union.
    const pair = `${typeKey(c)} ${typeKey(h)} ${typeKey(t)}`
    if (met.has(pair)) return undefined
    met.add(pair)
  }
  const inside = (a: TsirType, b: TsirType, at: TsirType): Walk<Lacked | undefined> => deeper(lackedIn(a, b, at, decls, met))
  // A list takes the elements of a tuple too, and a plain object read by key (`Record<string, Opt>`) each field of a record.
  if (t.k === "array" || t.k === "set") return yield* lackedMember(elementsOf(c, h, decls), t.elem, h, inside)
  if (t.k === "map") return c.k === "map" && h.k === "map" ? yield* inside(c.value, h.value, t.value) : yield* lackedMember(fieldsOf(c, h, decls), t.value, h, inside)
  if (c.k === "fn" && h.k === "fn" && t.k === "fn") return yield* inside(c.result, h.result, t.result)
  const parts = (type: TsirType): readonly TsirType[] | undefined => (type.k === "tuple" ? type.elems : type.k === "lib" ? type.args : undefined)
  const [says, holds, takes] = [parts(c), parts(h), parts(t)]
  if (says !== undefined && holds !== undefined && takes !== undefined) {
    for (const [i, e] of says.entries()) {
      const lacked = yield* inside(e, holds[i] ?? e, takes[i] ?? e)
      if (lacked !== undefined) return lacked
    }
    return undefined
  }
  const target = recordMemberOf(c, decls)
  if (target === undefined || record === undefined || own === undefined) return undefined
  const [claims, has] = [namesOf(target, decls), namesOf(record, decls)]
  const members = fieldsOf(target, record, decls)
  for (const place of recordsOf(recordMemberOf(t, decls) ?? t, decls)) {
    const name = [...namesOf({ k: "ref", decl: place.id }, decls)].find((n) => claims.has(n) && !has.has(n))
    if (name !== undefined) return { name, record }
    for (const f of place.fields) {
      const m = members?.find((g) => g.name === f.name)
      const lacked = m?.held === undefined ? undefined : yield* inside(m.claimed, m.held, fieldValueType(f))
      if (lacked !== undefined) return lacked
    }
  }
  return undefined
}

/** A value inside another one: its type as claimed and as held, `undefined` for a field the record is only claimed to have. */
interface Member {
  readonly name: string
  readonly claimed: TsirType
  readonly held: TsirType | undefined
}

/** A field lacked where each of `members`, those of a value of type `held`, lands at `to`. */
function* lackedMember(members: readonly Member[] | undefined, to: TsirType, held: TsirType, inside: (claimed: TsirType, held: TsirType, to: TsirType) => Walk<Lacked | undefined>): Walk<Lacked | undefined> {
  for (const m of members ?? []) {
    const lacked = m.held === undefined ? { name: m.name, record: held } : yield* inside(m.claimed, m.held, to)
    if (lacked !== undefined) return lacked
  }
  return undefined
}

/** The fields of a value of the record `claimed` that is held at the record `held`; `undefined` where either is none. */
function fieldsOf(claimed: TsirType, held: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): readonly Member[] | undefined {
  const [target, own] = [recordOf(claimed, decls), recordOf(held, decls)]
  if (own === undefined || target === undefined) return undefined
  const has = allFields(own)
  return allFields(target).map((f) => {
    const at = has.find((g) => g.name === f.name)
    return { name: f.name, claimed: fieldValueType(f), held: at === undefined ? undefined : fieldValueType(at) }
  })
}

/** What a reader of the elements of a present value is given, the value claimed at `c` and held at `h`: an element of a list or a set, an
 * entry of a map, each member of a tuple, and each index field of an array-like object (`{ length: 1, 0: b }`, ECMA-262 §23.1.2.1).
 * `undefined` where the types do not say. */
function elementsOf(c: TsirType, h: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): readonly Member[] | undefined {
  if (c.k === "tuple" && h.k === "tuple") return c.elems.map((elem, i) => ({ name: String(i), claimed: elem, held: h.elems[i] }))
  const [elem, own] = [iterated(c), iterated(h)]
  return elem !== undefined && own !== undefined ? [{ name: "0", claimed: elem, held: own }] : fieldsOf(c, h, decls)?.filter((f) => /^(0|[1-9][0-9]*)$/.test(f.name))
}

/** `type`, or the record member of it for a union of kinds. */
function recordMemberOf(type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): TsirType | undefined {
  const kinds = typeofUnionOf(type, decls)
  return kinds === undefined ? type : memberOfTag(kinds, "record", decls)
}

/** `modules`, one program, with the type of each value the one it is held at. */
export function atHeldTypes(modules: readonly TsirModule[]): HeldProgram {
  const decls = new Map<string, TsirTypeDecl>(modules.flatMap((m) => m.types.map((d) => [d.id as string, d] as const)))
  const constantTypes = new Map<string, TsirType>(modules.flatMap((m) => m.constants.map((c) => [c.id as string, c.type] as const)))
  const functionTypes = new Map<string, FnType>(modules.flatMap((m) => m.functions.map((f) => [f.id as string, functionType(f)] as const)))
  const added = new Set<string>()
  const held = modules.map((module) => {
    const holder = new Holder(module, decls, constantTypes, functionTypes)
    const functions = mapped(module.functions, (fn) => holder.fn(fn))
    const constants = mapped(module.constants, (c) => {
      const value = holder.expr(c.value, new Map()).expr
      return value === c.value ? c : { ...c, value }
    })
    for (const decl of holder.added) added.add(decl.id)
    return functions === module.functions && constants === module.constants ? module : { ...module, types: [...module.types, ...holder.added], functions, constants }
  })
  return held.every((m, i) => m === modules[i]) ? { modules, added } : { modules: held, added }
}

/** The type of the function `fn` of a module, as it is declared. */
export function functionType(fn: TsirFunction): FnType {
  return { k: "fn", params: fn.params.map((p) => p.type), result: fn.result, throws: fn.throws, ...(fn.params.at(-1)?.rest === true ? { rest: true } : {}) }
}

/** `list` with `f` of each item; `list` itself when no item changes. */
function mapped<T>(list: readonly T[], f: (item: T, index: number) => T): readonly T[] {
  const out = list.map(f)
  return out.every((item, i) => item === list[i]) ? list : out
}

const sameText = (a: TsirType, b: TsirType): boolean => typeKey(a) === typeKey(b)

/** The present value's type of `type`, aliases followed. */
export function present(type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): TsirType {
  const at = unaliased(type, decls)
  return at.k === "option" ? unaliased(at.some, decls) : at
}

/** What each step of the iteration of a value of `type` gives: an element of a list or a set, an entry of a map. `undefined` for any
 * other type, a tuple included: each of its members has its own ({@link elementsOf}). */
const iterated = (type: TsirType): TsirType | undefined => (type.k === "array" || type.k === "set" ? type.elem : type.k === "map" ? { k: "tuple", elems: [type.key, type.value], readonly: false } : undefined)

/** The constants of the record `record`, which its Lean record leaves out, as one text. */
const constantsText = (record: TypeId, decls: ReadonlyMap<string, TsirTypeDecl>): string => JSON.stringify([...constantsOf({ k: "ref", decl: record }, decls)].sort(([a], [b]) => (a < b ? -1 : 1)))

/** Is a value of the record `record` one of the tagged union `union`: does it say the tag of a variant, and have its fields? */
function isVariant(record: RecordDecl, union: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): boolean {
  const target = unionOf(union, decls)
  if (target === undefined) return false
  const tag = tagOfRecord(record, target.tagField, decls)
  const variant = target.variants.find((v) => v.tag === tag)
  return variant !== undefined && recordOf({ k: "ref", decl: variant.record }, decls)!.fields.every((f) => record.fields.some((g) => g.name === f.name))
}

/** Is a value of `a` one of `b` with no conversion: the same type, records by their fields and their constants? `met` holds the pairs of
 * records, of tuples and of function types compared: one met again is answered where it was first met, whether it is recursive or mentioned twice (compared again on
 * every path to it, a pair takes a time exponential in the depth of the records). The first difference ends the search. */
export function sameType(a: TsirType, b: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): boolean {
  const met = new Set<string>()
  // What waits is in a list, so a chain of records may be as long as the program is.
  const open: (readonly [TsirType, TsirType])[] = [[a, b]]
  /** The pairs of the parts of two types that are otherwise the same; `undefined`: they are not. */
  const partsOfPair = (x: TsirType, y: TsirType): readonly (readonly [TsirType, TsirType])[] | undefined => {
    const all = (xs: readonly TsirType[], ys: readonly TsirType[]) => (xs.length === ys.length ? xs.map((t, i) => [t, ys[i]!] as const) : undefined)
    const firstMet = (pair: string): boolean => met.size < met.add(pair).size
    if (((x.k === "tuple" && y.k === "tuple") || (x.k === "fn" && y.k === "fn")) && !firstMet(`${typeKey(x)} ${typeKey(y)}`)) return []
    if (x.k === "ref" && y.k === "ref") {
      if (x.decl === y.decl) return []
      const [from, to] = [recordOf(x, decls), recordOf(y, decls)]
      if (from === undefined || to === undefined || constantsText(from.id, decls) !== constantsText(to.id, decls)) return undefined
      if (!firstMet(`${from.id} ${to.id}`)) return []
      const others = from.fields.map((f) => to.fields.find((g) => g.name === f.name))
      return from.fields.length === to.fields.length && others.every((f) => f !== undefined) ? all(from.fields.map(fieldValueType), others.map((f) => fieldValueType(f!))) : undefined
    }
    if (x.k === "array" && y.k === "array") return all([x.elem], [y.elem])
    if (x.k === "set" && y.k === "set") return all([x.elem], [y.elem])
    if (x.k === "map" && y.k === "map") return all([x.key, x.value], [y.key, y.value])
    if (x.k === "tuple" && y.k === "tuple") return all(x.elems, y.elems)
    if (x.k === "option" && y.k === "option") return x.none === y.none ? all([x.some], [y.some]) : undefined
    // A function that takes a rest list is called in another way than one that takes a list (T-P6-255).
    if (x.k === "fn" && y.k === "fn") return x.rest === y.rest ? all([...x.params, x.result], [...y.params, y.result]) : undefined
    return undefined
  }
  for (let pair = open.pop(); pair !== undefined; pair = open.pop()) {
    const [x, y] = [unaliased(pair[0], decls), unaliased(pair[1], decls)]
    if (typeKey(x) === typeKey(y)) continue
    const parts = partsOfPair(x, y)
    if (parts === undefined) return false
    pushAll(open, parts)
  }
  return true
}

/** The names a value of the record or of the tagged union `type` answers a field read for: its fields, those of each variant, and
 * the constants, which its Lean record leaves out. */
export function namesOf(type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): ReadonlySet<string> {
  return new Set(recordsOf(type, decls).flatMap((r) => {
    return [...r.fields.map((f) => f.name), ...constantsOf({ k: "ref", decl: r.id }, decls).keys()]
  }))
}

/** Is each field of the record `at` that the record `claimed` has too the `same` in both? */
export function keepsFields(at: TsirType, claimed: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>, same: (own: TsirType, read: TsirType) => boolean): boolean {
  const [stored, target] = [recordOf(at, decls), recordOf(claimed, decls)]
  if (stored === undefined || target === undefined) return false
  const fields = allFields(stored)
  return allFields(target).every((f) => {
    const own = fields.find((g) => g.name === f.name)
    return own === undefined || same(fieldValueType(own), fieldValueType(f))
  })
}

/** The expressions one of which gives the record that is the value of `expr`: `undefined` for one that is none of its own operands. The
 * left operand of a `&&` gives none: it is yielded when it is falsy, and a record is truthy (ECMA-262 §7.1.2). */
export function valueBranches(expr: TsirExpr): readonly TsirExpr[] | undefined {
  return expr.k === "cond" ? [expr.then, expr.else] : expr.k === "logic" ? (expr.op === "and" ? [expr.r] : [expr.l, expr.r]) : expr.k === "assumeCast" ? [expr.arg] : undefined
}

/** What a value stored at one record and claimed to be another is: the one `claimed`, or can be taken to it; the one `stored`; a record of
 * its own; or, `unnarrowed`, one that would have to be taken to a recursive record, which no finite text does: a use of it as the one
 * claimed is checked where it is made. */
type HeldRecord = "claimed" | "stored" | "unnarrowed" | TsirType

/** The comparison of a `pair` of records. */
interface Comparison {
  readonly pair: string
  /** The outermost comparison that this one leads back to, by its place in the ones that are open: its own when it leads to none before it. */
  back: number
  /** It leads back to itself. */
  recursive: boolean
  /** A claim changes the type of a field, whatever the pairs it leads back to are. */
  changes: boolean
  /** The pairs it leads back to by a field that holds the record: a change of one is a change of this one. A field that is a union of
   * kinds holds the one stored. */
  readonly leads: string[]
  /** The comparisons that lead back to this one, itself first. */
  readonly group: Comparison[]
  /** What {@link Holder.#heldAt} said of the tuples and the function types met in its fields: a type that holds one twice holds one object. */
  readonly types: HeldTypesOf
}

/** The type of the value of a read, by the type it is read at and the one it is stored at. */
type HeldTypesOf = Map<TsirType, Map<TsirType, TsirType>>

class Holder {
  readonly #module: TsirModule
  readonly #decls: Map<string, TsirTypeDecl>
  /** The types the constants of the program are declared at. */
  readonly #constants: ReadonlyMap<string, TsirType>
  /** The types of the functions of the program. */
  readonly #functions: ReadonlyMap<string, FnType>
  /** What a value stored at one record and claimed to be another is, by the pair of them ({@link #heldRecord}). */
  readonly #heldRecords = new Map<string, HeldRecord>()
  /** The pairs being compared, the outermost first. */
  readonly #comparing: Comparison[] = []
  /** What {@link #heldAt} says of two tuples or two function types outside every comparison; inside one, {@link Comparison.types}. */
  readonly #heldTypes: HeldTypesOf = new Map()
  /** The pairs that were compared inside one of {@link #comparing} that they lead back to, with the place of that one there. One that has
   * its answer in {@link #heldRecords} is not looked up here. */
  readonly #unsettled = new Map<string, number>()
  /** The declarations this module gains. */
  readonly added: TsirTypeDecl[] = []

  constructor(module: TsirModule, decls: Map<string, TsirTypeDecl>, constants: ReadonlyMap<string, TsirType>, functions: ReadonlyMap<string, FnType>) {
    this.#module = module
    this.#decls = decls
    this.#constants = constants
    this.#functions = functions
  }

  fn(fn: TsirFunction): TsirFunction {
    const body = this.#block(fn.body, new Map(fn.params.map((p) => [String(p.id), p.type])), [])
    return body === fn.body ? fn : { ...fn, body }
  }

  /* ---- types ---- */

  /** A record or a union of kinds like `like`, with other parts: the one declared already, or a new declaration of the module. */
  #declare(like: Extract<TsirTypeDecl, { readonly k: "record" | "typeofUnion" }>, parts: Pick<RecordDecl, "fields"> | { readonly members: readonly TsirType[] }): TsirType {
    // The constants of a record are among the `parts`.
    const { span: _, constants: __, ...decl } = { constants: undefined, ...like, ...parts }
    const text = (d: TsirTypeDecl): string => canonicalJson({ ...d, id: "", name: "", span: undefined })
    // A record that leaves a constant out is another type: the text has them, but for the tag that a union alone says.
    const known = [...this.#module.types, ...this.added].find((d) => text(d) === text(decl as TsirTypeDecl) && constantsOf({ k: "ref", decl: d.id }, this.#decls).size === 0)
    if (known !== undefined) return { k: "ref", decl: known.id }
    let name = `${like.name}Held`
    for (let i = 2; this.#decls.has(`t:${this.#module.path}#${name}`); i++) name = `${like.name}Held${i}`
    const own = { ...decl, id: `t:${this.#module.path}#${name}` as TypeId, name } as TsirTypeDecl
    this.#decls.set(own.id, own)
    this.added.push(own)
    return { k: "ref", decl: own.id }
  }

  /** The record `like` with `fields`. A variant of a tagged union that holds another record is no variant of it any more: it is a record
   * with the tag, where the value has it (`names`, those the value answers for; a literal has every one). */
  #declareRecord(like: RecordDecl, fields: RecordDecl["fields"], names?: ReadonlySet<string>): TsirType {
    const constants = [...constantsOf({ k: "ref", decl: like.id }, this.#decls)].filter(([name]) => names?.has(name) !== false)
    return this.#declare(like, { fields: [...constants.map(([name, value]) => ({ name, type: { k: "lit", value }, optional: false }) as const), ...fields] })
  }

  /** The type of the Lean value of a read at the type `read` of a place that holds `stored`: `read`, with the stored record wherever a
   * type predicate claims that it is another one with a field it lacks. */
  #heldAt(read: TsirType, stored: TsirType): TsirType {
    if (read.k !== "tuple" && read.k !== "fn") return this.#heldNow(read, stored)
    const types = this.#comparing.at(-1)?.types ?? this.#heldTypes
    let known = types.get(read)
    if (known === undefined) types.set(read, (known = new Map()))
    const held = known.get(stored) ?? this.#heldNow(read, stored)
    known.set(stored, held)
    return held
  }

  #heldNow(read: TsirType, stored: TsirType): TsirType {
    const [r, s] = [unaliased(read, this.#decls), unaliased(stored, this.#decls)]
    const inside = (a: TsirType, b: TsirType): TsirType => this.#heldAt(a, b)
    const changed = (was: readonly TsirType[], now: readonly TsirType[]): boolean => now.some((t, i) => t !== was[i])
    // A `void` may be any value, whatever is claimed of it (T-P6-262): no value of the model can answer the claim.
    if (s.k === "void") return r.k === "void" ? read : stored
    if (r.k === "option" || s.k === "option") {
      if (r.k !== "option") return inside(read, (s as Extract<TsirType, { readonly k: "option" }>).some)
      const some = inside(r.some, s.k === "option" ? s.some : s)
      return some === r.some ? read : { ...r, some }
    }
    if ((r.k === "array" && s.k === "array") || (r.k === "set" && s.k === "set")) {
      const elem = inside(r.elem, s.elem)
      return elem === r.elem ? read : { ...r, elem }
    }
    if (r.k === "map" && s.k === "map") {
      const value = inside(r.value, s.value)
      return value === r.value ? read : { ...r, value }
    }
    if (r.k === "tuple" && s.k === "tuple" && r.elems.length === s.elems.length) {
      const elems = r.elems.map((t, i) => inside(t, s.elems[i]!))
      return changed(r.elems, elems) ? { ...r, elems } : read
    }
    if (r.k === "fn" && s.k === "fn") {
      const result = inside(r.result, s.result)
      return result === r.result ? read : { ...r, result }
    }
    if (r.k === "lib" && s.k === "lib" && r.model === s.model) {
      const args = r.args.map((t, i) => inside(t, s.args[i] ?? t))
      return changed(r.args, args) ? { ...r, args } : read
    }
    return this.#heldRecord(read, stored) ?? read
  }

  /** {@link #heldAt} of a read at a record, a tagged union or a union of kinds: `undefined` when the value is what `read` says, or can
   * be taken to it. `member`: the two are the records of unions of kinds. */
  #heldRecord(read: TsirType, stored: TsirType, member = false): TsirType | undefined {
    const decls = this.#decls
    const [kinds, claimedKinds] = [typeofUnionOf(stored, decls), typeofUnionOf(read, decls)]
    if (kinds !== undefined && claimedKinds !== undefined) {
      const [own, claimed] = [recordMemberOf(stored, decls), recordMemberOf(read, decls)]
      return own !== undefined && claimed !== undefined && this.#heldRecord(claimed, own, true) !== undefined ? stored : undefined
    }
    const place = recordMemberOf(stored, decls)
    const record = place === undefined ? undefined : recordOf(place, decls)
    const claims = recordsOf(read, decls)
    if (place === undefined || record === undefined || claims.length === 0 || sameType(read, place, decls)) return undefined
    const own = namesOf(place, decls)
    const lacks = unionOf(read, decls) !== undefined || [...namesOf(read, decls)].some((name) => !own.has(name))
    const target = recordOf(read, decls)
    // A function of the module may give one variant where its constant says the union: the value converts (`expr/claims.ts#widening`).
    if (isVariant(record, read, decls)) return undefined
    // A tagged union claimed of a record: no variant is the value (`expr/claims.ts#checkHeldRecord`).
    if (target === undefined) return lacks ? place : undefined
    const answer = this.#heldPair(target, record, lacks, own, member)
    return answer === "claimed" || answer === "unnarrowed" ? undefined : answer === "stored" ? place : answer
  }

  /** What a value of the record `record` is where it is read at the record `target`, that has a field it `lacks` or not; `names` are those
   * it answers for. Each pair is answered once: compared again on every path to it, it takes a time exponential in the depth of the
   * records.
   *
   * The pairs that lead back to each other are answered together, when the outermost of them is done (Tarjan's strongly connected
   * components), so no answer depends on the one that is asked first. Until then each is taken for the record stored. */
  #heldPair(target: RecordDecl, record: RecordDecl, lacks: boolean, names: ReadonlySet<string>, member: boolean): HeldRecord {
    const pair = `${target.id} ${record.id}`
    const known = this.#heldRecords.get(pair)
    if (known !== undefined) return known
    const outer = this.#comparing.at(-1)
    /** The pair around this one leads back to the comparison at `back`. */
    const leadsBack = (back: number): HeldRecord => {
      outer!.back = Math.min(outer!.back, back)
      outer!.recursive = true
      if (!member) outer!.leads.push(pair)
      return "stored"
    }
    const open = this.#comparing.findIndex((c) => c.pair === pair)
    const back = open < 0 ? this.#unsettled.get(pair) : open
    if (back !== undefined) return leadsBack(back)
    const at = this.#comparing.length
    const own: Comparison = { pair, back: at, recursive: false, changes: false, leads: [], group: [], types: new Map() }
    own.group.push(own)
    this.#comparing.push(own)
    let inner = false
    const fields = target.fields.flatMap((f) => {
      const declared = record.fields.find((g) => g.name === f.name)
      if (declared === undefined) return []
      const [claimed, stored] = [fieldValueType(f), fieldValueType(declared)]
      const now = this.#heldAt(claimed, stored)
      if (!sameType(now, stored, this.#decls)) own.changes = true
      if (now !== claimed) inner = true
      return [now === claimed ? f : { ...f, type: now }]
    })
    this.#comparing.pop()
    if (own.back < at) {
      for (const compared of own.group) outer!.group.push(compared)
      this.#unsettled.set(pair, own.back)
      return leadsBack(own.back)
    }
    if (own.recursive) return this.#settle(own)
    // A claim that changes the type of a field the record has is checked where the value lands (T-P6-197): the value is taken to the
    // record claimed, without the fields it lacks.
    const answer = !lacks && !inner ? "claimed" : own.changes ? this.#declareRecord(target, fields, names) : "stored"
    this.#heldRecords.set(pair, answer)
    return answer
  }

  /** Answers the pairs that lead back to each other: a change of one is a change of each that has it in a field. */
  #settle({ pair, group }: Comparison): HeldRecord {
    const changed = new Set(group.filter((c) => c.changes).map((c) => c.pair))
    for (let size = -1; size < changed.size; ) {
      size = changed.size
      for (const c of group) if (c.leads.some((to) => changed.has(to))) changed.add(c.pair)
    }
    for (const c of group) this.#heldRecords.set(c.pair, changed.has(c.pair) ? "unnarrowed" : "stored")
    return this.#heldRecords.get(pair)!
  }

  /** What the parts of `recorded` are where the value is of type `held`: the changes that take the one to the other. */
  *#changes(recorded: TsirType, held: TsirType, into: Map<string, TsirType>, met: Set<string>): Walk<void> {
    if (recorded === held) return
    const [r, h] = [unaliased(recorded, this.#decls), unaliased(held, this.#decls)]
    if (r.k === "tuple" || r.k === "fn") {
      const pair = `${typeKey(r)} ${typeKey(h)}`
      if (met.has(pair)) return
      met.add(pair)
    }
    if (r.k === "option") return yield* deeper(this.#changes(r.some, h.k === "option" ? h.some : h, into, met))
    if ((r.k === "array" && h.k === "array") || (r.k === "set" && h.k === "set")) return yield* deeper(this.#changes(r.elem, h.elem, into, met))
    if (r.k === "map" && h.k === "map") return yield* deeper(this.#changes(r.value, h.value, into, met))
    if (r.k === "tuple" && h.k === "tuple") for (const [i, t] of r.elems.entries()) yield* deeper(this.#changes(t, h.elems[i] ?? t, into, met))
    else if (r.k === "lib" && h.k === "lib") for (const [i, t] of r.args.entries()) yield* deeper(this.#changes(t, h.args[i] ?? t, into, met))
    else if (r.k === "fn" && h.k === "fn") return yield* deeper(this.#changes(r.result, h.result, into, met))
    else if (r.k === "ref" && h.k === "ref" && r.decl !== h.decl) {
      // Another union of kinds may hold the same record (a field of the type `false | Extra`).
      const [kinds, own] = [typeofUnionOf(r, this.#decls), typeofUnionOf(h, this.#decls)]
      if (kinds !== undefined && own !== undefined) yield* deeper(this.#changes(recordMemberOf(r, this.#decls) ?? r, recordMemberOf(h, this.#decls) ?? r, into, met))
      const known = into.get(r.decl)
      // Of two records claimed to be one, the one every value has the fields of.
      if (known === undefined || namesOf(h, this.#decls).size < namesOf(known, this.#decls).size) into.set(r.decl, h)
      // What a call takes out of the record (`Object.values`) is what its fields hold.
      const [from, at] = [recordOf(r, this.#decls), recordOf(h, this.#decls)]
      if (known === undefined) for (const f of from?.fields ?? []) {
        const own = at?.fields.find((g) => g.name === f.name)
        if (own !== undefined) yield* deeper(this.#changes(f.type, own.type, into, met))
      }
    }
  }

  #changesOf(values: readonly Held[], type: (value: Held) => TsirType = (v) => v.held): Changes {
    const into = new Map<string, TsirType>()
    for (const v of values) walked(this.#changes(v.recorded, type(v), into, new Set()))
    return into
  }

  /** `type`, the type of a place that takes each of `values`, as they are held: what they hold where they are all of that type and hold
   * one type (a tuple `[b, e]` whose second member has the field keeps it), else `type` with each claimed declaration replaced. */
  #follow(type: TsirType, values: readonly Held[], as: (value: Held) => TsirType = (v) => v.held): TsirType {
    const [first] = values
    if (first !== undefined && values.every((v) => sameText(v.recorded, type) && sameText(as(v), as(first)))) return as(first)
    return this.#changed(type, this.#changesOf(values, as))
  }

  /** `type` with each claimed declaration replaced; `type` itself when it names none. */
  #changed(type: TsirType, changes: Changes, made: Map<TsirType, TsirType> = new Map()): TsirType {
    if (changes.size === 0) return type
    const at = (t: TsirType): TsirType => {
      const now = made.get(t) ?? this.#changed(t, changes, made)
      if (t.k === "tuple" || t.k === "fn") made.set(t, now)
      return now
    }
    switch (type.k) {
      case "ref": {
        const named = unaliased(type, this.#decls)
        if (named.k !== "ref") {
          const target = at(named)
          return target === named ? type : target
        }
        const own = changes.get(named.decl)
        if (own !== undefined) return own
        const union = typeofUnionOf(type, this.#decls)
        const members = union === undefined ? undefined : mapped(union.members, at)
        return union === undefined || members === union.members ? type : this.#declare(union, { members: members! })
      }
      case "option": {
        const some = at(type.some)
        return some === type.some ? type : { ...type, some }
      }
      case "array":
      case "set": {
        const elem = at(type.elem)
        return elem === type.elem ? type : { ...type, elem }
      }
      case "map": {
        const value = at(type.value)
        return value === type.value ? type : { ...type, value }
      }
      case "tuple": {
        const elems = mapped(type.elems, at)
        return elems === type.elems ? type : { ...type, elems }
      }
      case "fn": {
        const result = at(type.result)
        return result === type.result ? type : { ...type, result }
      }
      case "lib": {
        const args = mapped(type.args, at)
        return args === type.args ? type : { ...type, args }
      }
      default:
        return type
    }
  }

  /* ---- expressions ---- */

  /** `expr` with its type as it is held, and the one it was claimed at ({@link claimedType}). */
  #as(expr: TsirExpr, held: TsirType): TsirExpr {
    return held === expr.type ? expr : ({ ...expr, type: held, claimed: expr.type } as ClaimedExpr)
  }

  /** The read `expr` of a place that holds `stored`. A claimed record, or union of kinds, keeps the type it is read at where the emission
   * finds the place it is stored in (`expr/held.ts#storedType`: a name, a field, an element); `place` is false for any other read. */
  #read(expr: TsirExpr, recorded: TsirType, stored: TsirType | undefined, place = true): Held {
    if (stored === undefined) return { expr, recorded, held: recorded }
    const held = this.#heldAt(recorded, stored)
    if (held === recorded) return { expr, recorded, held }
    const [claimed, at] = [present(recorded, this.#decls), present(stored, this.#decls)]
    const direct = place && claimed.k === "ref" && at.k === "ref" && this.#adds(claimed, at)
    return { expr: direct ? expr : this.#as(expr, held), recorded, held }
  }

  /** Is `claimed` the record `at` with more fields, those they share as they are, or a union of kinds with such a record: the claim the
   * emission reads from the place itself (`expr/held.ts#heldRecord`, `heldKinds`)? */
  #adds(claimed: TsirType, at: TsirType): boolean {
    const decls = this.#decls
    const [target, record] = [recordMemberOf(claimed, decls), recordMemberOf(at, decls)]
    if (recordOf(target, decls) === undefined || recordOf(record, decls) === undefined) return true
    return keepsFields(record!, target!, decls, (own, read) => sameType(own, read, decls))
  }

  /** `value` where its consumer takes it at the type recorded and says so nowhere (an operation of a port, a merge): a cast to that type,
   * where the value lands and is refused ({@link lackedField}). */
  #pinned(value: Held): TsirExpr {
    if (value.expr.type === value.recorded) return value.expr
    return { k: "assumeCast", arg: value.expr, to: value.recorded, type: value.recorded, span: value.expr.span, assumption: `a:${this.#module.path}#held` } as unknown as TsirExpr
  }

  /** The expression of the type `recorded`, whose value is that of one of `branches`. */
  #joined(expr: TsirExpr, recorded: TsirType, branches: readonly Held[]): Held {
    const held = this.#follow(recorded, branches)
    if (sameText(held, recorded)) return { expr, recorded, held }
    // Branches that are all reads of claimed records keep the type claimed: the emission holds their one record. Beside a branch that is
    // the record its type names, each lands at the record they share.
    const claims = branches.every((b) => b.held !== b.recorded || isNilType(b.recorded))
    const reads = claims && this.#changesOf(branches, (b) => b.expr.type).size === 0 && recordsOf(present(recorded, this.#decls), this.#decls).length > 0
    return { expr: reads ? expr : this.#as(expr, held), recorded, held }
  }

  /** The type of what `id` names, as it is declared: a local, a constant or a function of the program. */
  #declared(id: string, env: ReadonlyMap<string, TsirType>): TsirType | undefined {
    return env.get(id) ?? this.#constants.get(id) ?? this.#functions.get(id)
  }

  /** `expr`, and the type of its Lean value where `env` gives that of each local. */
  expr(expr: TsirExpr, env: ReadonlyMap<string, TsirType>): Held {
    const recorded = expr.type
    const go = (e: TsirExpr): Held => this.expr(e, env)
    const same = (e: TsirExpr): Held => ({ expr: e, recorded, held: recorded })
    const plain = (e: TsirExpr): TsirExpr => go(e).expr
    const keep = <E extends TsirExpr>(e: E, parts: Partial<E>): E => (Object.entries(parts).every(([key, v]) => (e as unknown as Record<string, unknown>)[key] === v) ? e : { ...e, ...parts })
    switch (expr.k) {
      case "lit":
      case "libConst":
        return same(expr)
      case "var":
        return this.#read(expr, recorded, this.#declared(String(expr.ref), env))
      case "field": {
        const obj = go(expr.obj)
        const field = recordOf(present(obj.held, this.#decls), this.#decls)?.fields.find((f) => f.name === expr.name)
        return this.#read(keep(expr, { obj: obj.expr }), recorded, field === undefined ? undefined : fieldValueType(field))
      }
      case "index": {
        const [arr, index] = [go(expr.arr), plain(expr.index)]
        const at = present(arr.held, this.#decls)
        const stored = at.k === "array" ? at.elem : at.k === "map" ? at.value : at.k === "tuple" && expr.index.k === "lit" ? at.elems[Number(expr.index.value)] : undefined
        return this.#read(keep(expr, { arr: arr.expr, index }), recorded, stored, at.k !== "map")
      }
      case "call": {
        const args = mapped(expr.args, plain)
        const callee = this.#declared(String(expr.callee), env)
        const fn = callee === undefined ? undefined : present(callee, this.#decls)
        const held = fn?.k === "fn" ? this.#heldAt(recorded, fn.result) : recorded
        const call = keep(expr, { args })
        const passed = fn?.k === "fn" ? passedTo(fn, call) : args
        return { expr: this.#as(passed === undefined ? ({ ...call, unplaced: true } as UnplacedCall) : keep(call, { args: passed }), held), recorded, held }
      }
      case "libCall":
      case "extCall":
        return this.#libraryCall(expr, env)
      case "num":
        return same(keep(expr, { args: mapped(expr.args, plain) }))
      case "strConcat":
        return same(keep(expr, { parts: mapped(expr.parts, plain) }))
      case "eq":
        return same(keep(expr, { l: plain(expr.l), r: plain(expr.r) }))
      case "rel":
        return same(keep(expr, { l: plain(expr.l), r: plain(expr.r) }))
      case "not":
      case "typeTest":
        return same(keep(expr, { arg: plain(expr.arg) }))
      case "yieldStar": {
        const arg = go(expr.arg)
        return this.#read(keep(expr, { arg: arg.expr }), recorded, channelsIn(arg.held, this.#decls)?.A, false)
      }
      case "logic": {
        const [l, r] = [go(expr.l), go(expr.r)]
        const joined = this.#joined(keep(expr, { l: l.expr, r: r.expr }), recorded, valueBranches(expr)!.map((branch) => (branch === expr.l ? l : r)))
        if (expr.op !== "and" || joined.expr.type === recorded) return joined
        // It is tested, and its falsy part yielded, as it is held.
        return { ...joined, expr: { ...joined.expr, l: this.#as(l.expr, l.held) } as TsirExpr }
      }
      case "cond": {
        const [test, then, other] = [plain(expr.test), go(expr.then), go(expr.else)]
        return this.#joined(keep(expr, { test, then: then.expr, else: other.expr }), recorded, [then, other])
      }
      case "assumeCast": {
        const arg = go(expr.arg)
        const cast = keep(expr, { arg: arg.expr })
        const joined = this.#joined(cast, recorded, [arg])
        return joined.expr.type === recorded ? joined : { ...joined, expr: this.#as({ ...cast, to: joined.held }, joined.held) }
      }
      case "array": {
        const items = expr.items.map((item) => go(item.value))
        const list = mapped(expr.items, (item, i): ArrayItem => {
          const value = items[i]!.expr
          return value === item.value ? item : { ...item, value }
        })
        const type = present(recorded, this.#decls)
        const literal = keep(expr, { items: list })
        // Each member of a tuple is its own place.
        if (type.k === "tuple") {
          const elems = type.elems.map((t, i) => (expr.items[i]?.k === "item" ? this.#follow(t, [items[i]!]) : t))
          const held = elems.every((t, i) => t === type.elems[i]) ? recorded : { ...type, elems }
          return { expr: this.#as(literal, held), recorded, held }
        }
        const listed = type.k === "array" && expr.items.every((item) => item.k === "item") ? this.#follow(type.elem, items) : undefined
        const held = listed === undefined ? this.#changed(recorded, this.#changesOf(items)) : type.k !== "array" || sameText(listed, type.elem) ? recorded : { ...type, elem: listed }
        return { expr: this.#as(literal, held), recorded, held }
      }
      case "object": {
        const values = expr.fields.map((f) => go(f.value))
        const fields = this.#fields(expr.fields, values)
        const held = this.#recordWith(recorded, [{ fields: new Map(expr.fields.map((f, i) => [f.name, values[i]!])) }])
        const literal = keep(expr, { fields })
        return { expr: held === recorded ? literal : this.#as({ ...literal, decl: (held as Extract<TsirType, { readonly k: "ref" }>).decl }, held), recorded, held }
      }
      case "spreadUpdate": {
        const base = go(expr.base)
        const values = expr.fields.map((f) => go(f.value))
        const fields = this.#fields(expr.fields, values)
        const held = this.#recordWith(recorded, [{ spread: base }, { fields: new Map(expr.fields.map((f, i) => [f.name, values[i]!])) }])
        return { expr: this.#as(keep(expr, { base: base.expr, fields }), held), recorded, held }
      }
      case "spreadMerge": {
        const given: Source[] = []
        const sources = this.#sources(expr.sources, env, given)
        // A field written before a record that is only claimed to have it: which of the two decides is not known.
        if (this.#clashes(recorded, given)) return same(keep(expr, { sources: this.#sources(expr.sources, env, [], { pinned: true }) }))
        const held = this.#recordWith(recorded, given)
        return { expr: this.#as(keep(expr, { sources }), held), recorded, held }
      }
      case "lambda":
        return this.#lambda(expr, env)
      default:
        return assertNever(expr, "TSIR expression")
    }
  }

  #fields(fields: readonly ExprField[], values: readonly Held[]): readonly ExprField[] {
    return mapped(fields, (f, i) => {
      const value = values[i]!.expr
      return value === f.value ? f : { ...f, value }
    })
  }

  /** The sources of a merge; what each gives goes to `given`, in order. */
  #sources(sources: readonly ObjectSource[], env: ReadonlyMap<string, TsirType>, given: Source[], how: { readonly sometimes?: boolean; readonly pinned?: boolean } = {}): readonly ObjectSource[] {
    const sometimes = how.sometimes === true
    return mapped(sources, (source): ObjectSource => {
      if (source.k === "props") {
        const values = source.fields.map((f) => this.expr(f.value, env))
        given.push({ fields: new Map(source.fields.map((f, i) => [f.name, values[i]!])), sometimes })
        const fields = this.#fields(source.fields, values)
        return fields === source.fields ? source : { ...source, fields }
      }
      if (source.k === "spread") {
        const value = this.expr(source.value, env)
        given.push({ spread: value, sometimes })
        const own = how.pinned === true ? this.#pinned(value) : value.expr
        return own === source.value ? source : { ...source, value: own }
      }
      if (source.k !== "when") return assertNever(source, "object source")
      const test = this.expr(source.test, env).expr
      const [then, other] = [this.#sources(source.then, env, given, { ...how, sometimes: true }), this.#sources(source.else, env, given, { ...how, sometimes: true })]
      return test === source.test && then === source.then && other === source.else ? source : { ...source, test, then, else: other }
    })
  }

  /** What gives the field `name` of an object literal, and whether it is `lacked`: a field that only a claim says a spread record has,
   * and that no source after it always gives. */
  #suppliers(name: string, sources: readonly Source[]): { readonly gives: readonly Held[]; readonly lacked: boolean } {
    const gives: Held[] = []
    let lacked = false
    for (const source of sources) {
      if ("fields" in source) {
        const value = source.fields.get(name)
        if (value === undefined) continue
        gives.push(value)
        if (source.sometimes !== true) lacked = false
        continue
      }
      const [claimed, own] = [source.spread.recorded, source.spread.held].map((t) => {
        const record = recordOf(present(t, this.#decls), this.#decls)
        return record === undefined ? undefined : allFields(record).find((g) => g.name === name)
      })
      if (claimed === undefined) continue
      if (own === undefined) lacked = true
      else {
        gives.push({ expr: source.spread.expr, recorded: fieldValueType(claimed), held: this.#heldAt(fieldValueType(claimed), fieldValueType(own)) })
        if (source.sometimes !== true && !own.optional) lacked = false
      }
    }
    return { gives, lacked }
  }

  /** Is a field of `recorded` lacked ({@link #suppliers}) and given by another source? */
  #clashes(recorded: TsirType, sources: readonly Source[]): boolean {
    const record = recordOf(recorded, this.#decls)
    return record !== undefined && allFields(record).some((f) => {
      const { gives, lacked } = this.#suppliers(f.name, sources)
      return lacked && gives.length > 0
    })
  }

  /** The type of an object literal of type `recorded` made of `sources`: a record that holds what they give, without a field that only a
   * claim about a spread record says is there. */
  #recordWith(recorded: TsirType, sources: readonly Source[]): TsirType {
    const decl = recordOf(recorded, this.#decls)
    if (decl === undefined) return recorded
    const names = namesOf(recorded, this.#decls)
    const kept = new Set([...names].filter((name) => !this.#suppliers(name, sources).lacked))
    const fields = decl.fields.filter((f) => kept.has(f.name)).map((f) => {
      const type = this.#follow(f.type, this.#suppliers(f.name, sources).gives)
      return sameText(type, f.type) ? f : { ...f, type }
    })
    if (kept.size === names.size && fields.every((f, i) => f === decl.fields[i])) return recorded
    return this.#declareRecord(decl, fields, kept)
  }

  /** A function: its type gives what it returns. `params` are the types its caller gives, for a callback of a library call. */
  #lambda(expr: Extract<TsirExpr, { readonly k: "lambda" }>, env: ReadonlyMap<string, TsirType>, changes: Changes = NONE): Held {
    const recorded = expr.type
    const params = mapped(expr.params, (p): TsirParam => {
      const type = this.#changed(p.type, changes)
      return type === p.type ? p : { ...p, type }
    })
    const inner = new Map([...env, ...params.map((p) => [String(p.id), p.type] as const)])
    const returned: Held[] = []
    let body: typeof expr.body
    if (Array.isArray(expr.body)) body = this.#block(expr.body as readonly TsirStmt[], inner, returned)
    else {
      const value = this.expr(expr.body as TsirExpr, inner)
      returned.push(value)
      body = value.expr
    }
    if (recorded.k !== "fn") return { expr: body === expr.body ? expr : { ...expr, body }, recorded, held: recorded }
    const followed = this.#follow(recorded.result, returned)
    const result = sameText(followed, recorded.result) ? recorded.result : followed
    const held: FnType = params === expr.params && result === recorded.result ? recorded : { ...recorded, params: params === expr.params ? recorded.params : params.map((p) => p.type), result }
    return { expr: held === recorded && body === expr.body ? expr : this.#as({ ...expr, params, body }, held), recorded, held }
  }

  /** A library call. A built-in is generic in what its receiver and its arguments hold (EL-COMP-006), with a facade row or as an external,
   * so its callback is given what they hold, and its result holds that too, or what the callback gives where the catalogue says so
   * (`map`). It lists the keys of no claimed record: the front-end refuses that of a value it does not know to be exact. A row that keeps the elements a type
   * predicate is true of (`filter`, `find`) keeps them as they are held. The parameter a callback declares is a place its values land in
   * ({@link #lackedByCall}). Any other library says nothing: it takes what is recorded. */
  #libraryCall(expr: LibraryCall, env: ReadonlyMap<string, TsirType>): Held {
    const recorded = expr.type
    const builtin = builtinCallOf(expr)?.row.facts
    const facts = builtin ?? (effectRowOf(expr) === undefined ? undefined : EFFECT_FACTS)
    const receiver = expr.receiver === null || expr.receiver === undefined ? undefined : this.expr(expr.receiver, env)
    const parts = (own: TsirExpr | undefined, args: readonly TsirExpr[]): LibraryCall => ((own === undefined || own === expr.receiver) && args === expr.args ? expr : ({ ...expr, ...(own === undefined ? {} : { receiver: own }), args } as LibraryCall))
    if (facts === undefined) {
      const call = parts(receiver === undefined ? undefined : this.#pinned(receiver), mapped(expr.args, (a) => this.#pinned(this.expr(a, env))))
      return { expr: call, recorded, held: recorded }
    }
    const values = expr.args.map((a): Held | undefined => {
      if (a.k === "lambda") return undefined
      const value = this.expr(a, env)
      // With no receiver no place says what the argument lands at: it is what it is held at (`Array.of(b)`).
      return receiver === undefined ? { ...value, expr: this.#as(value.expr, value.held) } : value
    })
    // A value stored into the receiver is one of its elements; a call with no receiver is made of its arguments.
    const given = this.#changesOf(receiver === undefined ? values.flatMap((v) => v ?? []) : [receiver])
    const callbacks = expr.args.map((a) => (a.k === "lambda" ? this.#lambda(a, env, given) : undefined))
    const call = parts(receiver?.expr, mapped(expr.args, (_, i) => (callbacks[i] ?? values[i])!.expr))
    const returns = facts.callbacks.some((c) => c.result !== null) ? callbacks.flatMap((c) => c ?? []) : []
    let held = facts === EFFECT_FACTS ? this.#changed(this.#changed(recorded, this.#changesOf(callbacks.flatMap((c) => c ?? []))), given) : this.#changed(recorded, returns.length > 0 && facts.callbacks.some((c) => c.result === "resultElement") ? this.#changesOf(returns) : given)
    // What a test keeps of a list (`filter`, `find`, `findLast`) is an element of it, what it counts or answers is not (`findIndex`, `some`).
    if (receiver !== undefined && builtin !== undefined && builtin.result.k !== "value" && builtin.result.k !== "opaque" && builtin.callbacks.some((c) => c.result === null)) {
      const list = present(receiver.held, this.#decls)
      if (list.k === "array") held = this.#heldAt(held, held.k === "array" ? list : list.elem)
    }
    const typed = this.#as(call, held)
    const lacks = typed === expr ? undefined : this.#lackedByCall(expr, typed as LibraryCall, facts)
    return { expr: lacks === undefined ? typed : ({ ...typed, lacks } as HandingCall), recorded, held }
  }

  /** The values the library hands to its callback, the argument `arg` of the call, for each parameter in order: what the catalogue says
   * of the receiver and the result (`flow-facts.ts`), the elements of the first argument where there is no receiver (`Array.from(xs, f)`),
   * and the success or the failure of the computation an Effect row is given. None for a function that is only stored (`fs.push(f)`).
   * `undefined` where that is not known. */
  #handed(claimed: LibraryCall, held: LibraryCall, arg: number, facts: Partial<BuiltinFacts>): readonly (readonly Member[])[] | undefined {
    const [says, holds] = [claimed.args[0]?.type, held.args[0]?.type]
    if (facts === EFFECT_FACTS) {
      const [given, own] = [handedByRow(claimed, this.#decls), handedByRow(held, this.#decls)]
      return given === undefined || own === undefined ? undefined : [[{ name: "0", claimed: given, held: own }]]
    }
    const flow = facts.callbacks?.find((f) => f.arg === arg)
    if (flow === undefined) return facts.valueArgs?.some((f) => f.arg === arg || (f.rest && arg > f.arg)) === true ? [] : undefined
    if (held.receiver !== null && held.receiver !== undefined) {
      const [calls, called] = [claimed, held].map((call) => BUILTIN_FLOW_FACTS.parameterTypes(call)?.[arg])
      return calls?.k === "fn" && called?.k === "fn" ? calls.params.map((type, i) => [{ name: String(i), claimed: type, held: called.params[i] }]) : undefined
    }
    const elements = says === undefined || holds === undefined ? undefined : elementsOf(says, holds, this.#decls)
    return elements === undefined ? undefined : flow.params.map((source) => (source === "element" ? elements : []))
  }

  /** A field that the call `claimed`, `held` with each type the one its value is held at, needs of a value it is given, and that only a
   * claim says the value has: one the callback declares, as its parameter is a place the value lands in ({@link lackedField}), or an
   * index field of an array-like object. Where what the callback is handed is not known, it is taken to need all that is claimed. */
  #lackedByCall(claimed: LibraryCall, held: LibraryCall, facts: Partial<BuiltinFacts>): Lacked | undefined {
    const [says, holds] = [claimed.args[0]?.type, held.args[0]?.type]
    const lands = (c: TsirType, h: TsirType, to: TsirType): Walk<Lacked | undefined> => lackedIn(c, h, to, this.#decls, new Set())
    for (const [i, callback] of held.args.entries()) {
      const takes = present(callback.type, this.#decls)
      if (takes.k !== "fn" || takes.params.length === 0) continue
      const [handed, { fixed, elem }] = [this.#handed(claimed, held, i, facts), restSplit(takes)]
      const given = (call: LibraryCall): readonly (TsirExpr | null | undefined)[] => [call.receiver, ...call.args.map((a, j) => (j === i ? null : a))]
      const lacked = handed === undefined
        ? given(claimed).map((c, j) => (c == null ? undefined : lackedField(c.type, given(held)[j]!.type, c.type, this.#decls)))
        : handed.map((members, j) => {
          const to = fixed[j] ?? elem
          return to === undefined ? undefined : walked(lackedMember(members, to, holds!, lands))
        })
      const [first] = lacked.flatMap((l) => l ?? [])
      if (first !== undefined) return first
    }
    // With no callback the elements are those of the result (`Array.from(o)`), which is typed by what they hold.
    const reads = held.receiver == null && facts.callbacks?.some((f) => f.result === "resultElement" && held.args[f.arg] === undefined) === true
    const absent = reads && says !== undefined && holds !== undefined ? elementsOf(says, holds, this.#decls)?.find((m) => m.held === undefined) : undefined
    return absent === undefined ? undefined : { name: absent.name, record: holds! }
  }

  /* ---- statements ---- */

  /** `body` in the scope `outer`, whose own names end with it; the values it returns go to `returned`. */
  #block(body: readonly TsirStmt[], outer: ReadonlyMap<string, TsirType>, returned: Held[]): readonly TsirStmt[] {
    const env = new Map(outer)
    return mapped(body, (s) => this.#stmt(s, env, returned))
  }

  #place(place: Place, env: ReadonlyMap<string, TsirType>): Place {
    switch (place.k) {
      case "local":
        return place
      case "field": {
        const base = this.#place(place.base, env)
        return base === place.base ? place : { ...place, base }
      }
      case "index": {
        const [base, index] = [this.#place(place.base, env), this.expr(place.index, env).expr]
        return base === place.base && index === place.index ? place : { ...place, base, index }
      }
      default:
        return assertNever(place, "assignment place")
    }
  }

  #stmt(s: TsirStmt, env: Map<string, TsirType>, returned: Held[]): TsirStmt {
    const value = (e: TsirExpr): TsirExpr => this.expr(e, env).expr
    const block = (body: readonly TsirStmt[], scope: ReadonlyMap<string, TsirType> = env): readonly TsirStmt[] => this.#block(body, scope, returned)
    const keep = <T extends TsirStmt>(stmt: T, parts: Partial<T>): T => (Object.entries(parts).every(([key, v]) => (stmt as unknown as Record<string, unknown>)[key] === v) ? stmt : { ...stmt, ...parts })
    switch (s.k) {
      case "let": {
        if (s.init === null) {
          env.set(String(s.id), s.type)
          return s
        }
        const init = this.expr(s.init, env)
        // The name holds the value: at its declared type, with what the value holds in the place of what is claimed.
        env.set(String(s.id), this.#follow(s.type, [init]))
        return keep(s, { init: init.expr, type: init.expr.type === init.recorded ? s.type : this.#follow(s.type, [init], (v) => v.expr.type) })
      }
      case "assign":
        return keep(s, { target: this.#place(s.target, env), value: value(s.value) })
      case "expr":
        return keep(s, { expr: value(s.expr) })
      case "if":
        return keep(s, { cond: value(s.cond), then: block(s.then), else: block(s.else) })
      case "switch":
        return keep(s, {
          scrutinee: value(s.scrutinee),
          cases: mapped(s.cases, (c) => {
            const body = block(c.body)
            return body === c.body ? c : { ...c, body }
          }),
          default: s.default === null ? null : block(s.default),
        })
      case "forOf": {
        const iterable = this.expr(s.iterable, env)
        const elem = iterated(present(iterable.held, this.#decls))
        // The id of a local is its own in the whole function, so a name no type is known for shadows none.
        const inner = new Map(env)
        if (elem !== undefined) inner.set(String(s.binding), elem)
        return keep(s, { iterable: iterable.expr, body: block(s.body, inner) })
      }
      case "loop": {
        const inner = new Map(env)
        const init = mapped(s.init, (i) => this.#stmt(i, inner, returned))
        const cond = s.cond === null ? null : this.expr(s.cond, inner).expr
        return keep(s, { init, cond, update: block(s.update, inner), body: block(s.body, inner) })
      }
      case "break":
      case "continue":
        return s
      case "return": {
        if (s.value === null) return s
        const result = this.expr(s.value, env)
        returned.push(result)
        return keep(s, { value: result.expr })
      }
      case "throw":
        return keep(s, { value: value(s.value) })
      case "try":
        return keep(s, { body: block(s.body), handler: s.handler === null ? null : block(s.handler), finalizer: s.finalizer === null ? null : block(s.finalizer) })
      case "genBlock":
        return keep(s, { body: block(s.body) })
      default:
        return assertNever(s, "TSIR statement")
    }
  }
}
