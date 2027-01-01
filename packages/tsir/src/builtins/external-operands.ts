/** What an external is applied to (T-P6-293; EL-COMP-013 §3).
 *
 * An `extCall` is one opaque Lean constant applied to its ENCODED operands, so two calls with equal encodings are equal. The
 * encoding drops details of a JavaScript value: a record has no key order, no undeclared key and no difference between an absent key and one that holds `undefined`, the
 * record of a variant has no tag (`{ k: "x", v: 1 }` and `{ k: "y", v: 1 }` are one structure), an
 * object has no identity and no frozen state (ADR-EL-012), a function has no text and one failure for all it cannot compute.
 * Two operands that differ only there may give two results, while Lean proves them equal. {@link externalOperands} judges
 * each operand of a call, whatever it is nested in, and answers one of six things for each detail its encoding drops:
 *
 *  - its type declares less than the place it moves to: a key it may hold unseen is read there, so the call has no value (`lost`,
 *    whatever the member does with the operand, {@link movedUnseen});
 *  - its type says it (a constant of a record, which nil a field holds): it is part of the name of the constant, whatever the member
 *    does with the operand, so calls that differ in it call two constants ({@link typeSays}, for every operand and the result);
 *  - the member does not read it: {@link ROWS}, a listed fact with its ECMA-262 clause. Default deny: an operand no row
 *    speaks of is read in full (`all`), and so is every operand of a function that is not an ES member;
 *  - the program fixes it at the call (`(0.25).toFixed(2)`, the key order of an object literal): it is part of
 *    that name too ({@link JudgedOperand.fixed});
 *  - the run sees it (a fraction): the call leaves the model there, as the modelled operations do
 *    ({@link OperandCheck}, emitted by `packages/translate/src/external-operands.ts`);
 *  - otherwise the call has no value in the model (`lost`): the front end refuses it, and so does the translator.
 *
 * Pure over TSIR: no checker, no `node:` import. */
import { allFields, fieldValueType, recordsOf, resolveDecl, unaliased, type DeclTable, type RecordDecl, type TypeTable, type UnionDecl, type VariantTag } from "../decls.ts"
import { alignFunctionParams } from "../flows.ts"
import { deeper, walked, type Walk } from "../graph.ts"
import type { TsirExpr, TsirTag, TsirType, TsirTypeDecl, TypeId } from "../schema.ts"
import { metAgain, partsOfType, sharedTypeIdentity, typeKey } from "../shared-types.ts"
import { isUnknownType } from "../unknown.ts"
import { writtenValues, type Initialiser } from "../written-value.ts"
import { builtinCallOf } from "./catalogue.ts"
import { isDateValueType } from "./forms.ts"
import { arrayLikeOf, BUILTIN_FLOW_FACTS, functionOperand, givenLength, indexKey, isJsonScalar, isText } from "./flow-facts.ts"
import { isRegExpValueType } from "./regex.ts"

export type ExternalCall = Extract<TsirExpr, { readonly k: "extCall" }>

/** A detail the encoding of an operand drops and a run does not see. */
export type OperandLoss = "keys" | "object" | "code" | "uninterpreted" | "void"

/** How a member reads an operand. What the type of the operand says is in the constant's name for each of them, so a value that is
 * moved to a place of another type (`U` for the variant `X`) keeps it:
 *  - `carry`: it moves the value into its result, or hands it to a callback, and looks at nothing of its encoding;
 *  - `iterate`: it moves the elements of an iterable (`Array.from(xs)`), or those of an exact object read by index
 *    below its `length` ({@link readByIndex}); any other value is read in full;
 *  - `value`: as a number or a key: ToIntegerOrInfinity (§7.1.5), ToInt32 and the like, SameValueZero
 *    (§7.2.11), IsStrictlyEqual (§7.2.15), or a function of numbers;
 *  - `text`: through ToString (§7.1.17) or its JSON text: the text of an array,
 *    a collection, a `Date` or a regular expression does not depend on which object it is or whether it is frozen;
 *  - `json`: as `text`, of an operand whose every object is exact;
 *  - `own`, `members`: the own keys of an exact object in their order, with their values moved, or which ones it has;
 *  - `entries`: the elements of an iterable of `[key, value]` pairs, each key through ToPropertyKey (§7.1.19), each value moved;
 *  - `all`: everything.
 *
 * An exact object has the keys of its type and no other (spec 007 R-Exact, `TSL-E305`, of the calls the catalogue's `reflects`
 * fact names, and of one that is read by index: only their operands may be `json`, `own` or `members`). Its keys are then known when each is required, and their
 * order when there is one; a plain object (`Record<string, V>`) has all of its keys, in order, in its encoding. */
export type OperandUse = "carry" | "iterate" | "value" | "text" | "json" | "own" | "members" | "entries" | "all"

/** The use of an operand that may hold others: `items` for its elements (the values of a map), `keys` for the keys of a map. */
interface HolderUse {
  readonly items: OperandUse
  readonly keys: OperandUse
}
type Operand = OperandUse | HolderUse
interface Reads {
  readonly receiver?: Operand
  readonly args?: readonly Operand[]
  /** The arguments after `args`. */
  readonly rest?: Operand
}

const KEYED: HolderUse = { items: "carry", keys: "value" }

/** The members that do not read everything of their operands, by canonical `owner#member` (an instance member after
 * `prototype.`). A member is here because its algorithm was read; what a row leaves out is `all`. An array, a set or a map
 * that is itself the operand of a listed member is read for its elements only, never for its identity or its frozen state. */
const GROUPS: ReadonlyArray<readonly [owner: string, members: string, reads: Reads]> = [
  // §23.1.3.18, §23.1.3.36: ToString of each element.
  ["Array#prototype.", "join toString", { receiver: "text", rest: "text" }],
  // §23.1.3.32: the `toLocaleString` of each element, `-0` for a negative zero.
  ["Array#prototype.", "toLocaleString", { receiver: "all" }],
  // §23.1.3.16, §23.1.3.17, §23.1.3.20: SameValueZero or IsStrictlyEqual, from an integer index.
  ["Array#prototype.", "includes indexOf lastIndexOf", { receiver: "value", rest: "value" }],
  // Elements moved, relative integer indices (§23.1.3.1, .4, .13, .22, .26, .27, .28, .33).
  ["Array#prototype.", "at copyWithin flat pop reverse shift slice toReversed", { receiver: "carry", rest: "value" }],
  ["Array#prototype.", "concat push unshift", { receiver: "carry", rest: "carry" }],
  ["Array#prototype.", "with", { receiver: "carry", args: ["value", "carry"] }],
  ["Array#prototype.", "splice toSpliced", { receiver: "carry", args: ["value", "value"], rest: "carry" }],
  ["Array#prototype.", "fill", { receiver: "carry", args: ["carry"], rest: "value" }],
  ["Array#prototype.", "entries keys values", { receiver: "carry" }],
  // The elements go to the callback, which is judged on its own (`callbackCheck`); an arrow function has no `this` for the last argument.
  ["Array#prototype.", "every filter find findIndex findLast findLastIndex flatMap forEach map reduce reduceRight some", { receiver: "carry", rest: "carry" }],
  // §23.1.3.30.2 step 4: without a comparator, the texts of the elements.
  ["Array#prototype.", "sort toSorted", { receiver: "text" }],
  ["Array#", "from", { args: ["iterate"] }],
  ["Array#", "of", { rest: "carry" }],
  // §24.1.3, §24.2.4: keys by SameValueZero, values moved.
  ["Map#prototype.", "delete get getOrInsert has set", { receiver: KEYED, args: ["value"], rest: "carry" }],
  ["Map#prototype.", "getOrInsertComputed", { receiver: KEYED, args: ["value"] }],
  ["Map#prototype.", "clear entries keys values", { receiver: "carry" }],
  ["Set#prototype.", "add delete difference has intersection isDisjointFrom isSubsetOf isSupersetOf symmetricDifference union", { receiver: "value", rest: "value" }],
  ["Set#prototype.", "clear entries keys values", { receiver: "carry" }],
  // §24.1.3.5, §24.2.4.8: the entries go to the callback.
  ["Map#prototype.", "forEach", { receiver: "carry", rest: "carry" }],
  ["Set#prototype.", "forEach", { receiver: "carry", rest: "carry" }],
  // §20.1.2.6, §20.1.2.18, §20.1.2.22: the operand itself. What changed is what `Object.isFrozen` reads, and that is refused.
  ["Object#", "freeze preventExtensions seal", { args: ["carry"] }],
  // §20.1.2.5, .19, .24 (EnumerableOwnProperties, §7.3.23), §20.1.2.14, §20.1.3.2, §20.1.3.4, §20.1.2.7 (AddEntriesFromIterable, §24.1.1.2).
  ["Object#", "entries keys values", { args: ["own"] }],
  ["Object#", "hasOwn", { args: ["members", "text"] }],
  ["Object#prototype.", "hasOwnProperty propertyIsEnumerable", { receiver: "members", args: ["text"] }],
  // §20.1.2.1: the values of the sources' own keys replace those of the target; the result is read at its type. A target that
  // is not fresh, or is frozen, has no call (`TSL-E313`).
  ["Object#", "assign", { args: ["carry"], rest: "members" }],
  ["Object#", "fromEntries", { args: ["entries"] }],
  // §7.3.36: the elements moved into groups; the key is what the callback answers.
  ["Map#", "groupBy", { args: ["iterate"] }],
  ["Object#", "groupBy", { args: ["iterate"] }],
  // §25.5.2: the text of a value, an allow-list of keys, an integer indent.
  ["JSON#", "stringify", { args: ["json", "text", "value"] }],
  // §21.1.3.2, .3, .5, .6: an integer number of digits or a radix.
  ["Number#prototype.", "toExponential toFixed toPrecision toString", { receiver: "text", rest: "value" }],
  ["Number#prototype.", "valueOf", { receiver: "carry" }],
  // §21.1.2.2, .3, .4, .5: false for what is no number, and one answer for every fraction.
  ["Number#", "isFinite isInteger isNaN isSafeInteger", { rest: "carry" }],
  ["Number#", "parseFloat parseInt", { rest: "value" }],
  ["BigInt#prototype.", "toString", { rest: "value" }],
  ["BigInt#", "asIntN asUintN", { rest: "value" }],
  ["globalThis#", "BigInt parseFloat parseInt", { rest: "value" }],
  // §19.2.2, §19.2.3: the same two questions of a number.
  ["globalThis#", "isFinite isNaN", { rest: "carry" }],
  ["globalThis#", "Number String", { rest: "text" }],
  // §22.1.3: positions and counts are integers.
  ["String#prototype.", "at charAt charCodeAt codePointAt endsWith includes indexOf lastIndexOf padEnd padStart repeat slice startsWith substr substring", { rest: "value" }],
  // A regular expression by its source and flags: each of these ignores its `lastIndex`, or sets it first (§22.2.6.8, .11,
  // .12, .14; `y` has no value in the model). `matchAll` copies it (§22.2.6.9 step 5) and is not here.
  ["String#prototype.", "match replace replaceAll search split", { args: ["text"], rest: "value" }],
  ["String#", "fromCharCode fromCodePoint", { rest: "value" }],
  // §21.3.2: functions of numbers.
  ["Math#", "abs acos acosh asin asinh atan atanh cbrt ceil clz32 cos cosh exp expm1 f16round floor fround hypot imul log log10 log1p log2 max min round sign sin sinh sqrt tan tanh trunc", { rest: "value" }],
]
const ROWS: ReadonlyMap<string, Reads> = new Map(GROUPS.flatMap(([owner, members, reads]) => members.split(" ").map((member) => [`${owner}${member}`, reads] as const)))

/** The members {@link externalOperands} reads a row for (`Array#prototype.join`). */
export function externalOperandRows(): readonly string[] {
  return [...ROWS.keys()]
}

/** What the call does with an encoded operand before it applies the constant to it. Each check but `none` leaves the model at
 * a value whose encoding dropped something the member reads:
 *  - `num`: at a fraction (`nonIntegral`);
 *  - `each`, `tuple`, `items`, `fields`, `option`, `map`, `set`, `sum`: at one held by the value. `items` is a list whose
 *    elements are written at the call, `fields` a record, `sum` a union of primitive members, `variant` a tagged union written as that variant, `pairs` a list of entries of
 *    which the keys are checked. `type` is that of a tuple or a record whose type alone says the check: one check for all its places;
 *  - `calls`, `folds`, `compares`: where the callback leaves the model. Lean holds every callback that does as one failing
 *    function (`(x) => x * 0.25 > 1` and `(x) => x * 0.75 > 1` at 3), so the constant is applied to a callback only after it
 *    answered each call the member can make, with an answer the encoding holds (`answer`, for a member that reads it: a group key):
 *    one call for each element of `over`, the calls of a fold on its running results (`init`: its seed, an argument; `null`: the first
 *    element is one), or one for every pair of elements of the receiver (`compares`, the comparator of a sort, whose answer is a number
 *    the encoding must hold). `args` is what the callback takes of a call, position by position. `optional`: it may be absent. */
export type OperandCheck =
  | { readonly k: "none" }
  | { readonly k: "num" }
  | { readonly k: "each"; readonly elem: OperandCheck }
  | { readonly k: "items" | "tuple"; readonly items: readonly OperandCheck[]; readonly type?: TsirType }
  | { readonly k: "fields"; readonly fields: readonly { readonly name: string; readonly check: OperandCheck }[]; readonly type?: TsirType }
  | { readonly k: "option"; readonly some: OperandCheck; readonly none: "undef" | "null" | "both" }
  | { readonly k: "map"; readonly key: OperandCheck; readonly value: OperandCheck }
  | { readonly k: "set"; readonly key: OperandCheck }
  | { readonly k: "pairs"; readonly first: OperandCheck }
  | { readonly k: "sum"; readonly union: TypeId; readonly members: readonly { readonly type: TsirType; readonly check: OperandCheck }[] }
  | { readonly k: "variant"; readonly union: TypeId; readonly tag: TsirTag; readonly check: OperandCheck }
  | { readonly k: "calls"; readonly over: CallsOver; readonly args: readonly CallbackArgument[]; readonly answer: OperandCheck; readonly optional: boolean }
  | { readonly k: "folds"; readonly right: boolean; readonly init: number | null; readonly args: readonly CallbackArgument[] }
  | { readonly k: "compares"; readonly args: readonly CallbackArgument[]; readonly optional: boolean }

/** What the member calls its callback for, in order:
 *  - `iteration`: what an iteration of the operand gives, or the entries of a map;
 *  - `members`: the values at `keys` of a tuple (its positions) or of an object read by index that has each of them, converted to
 *    `elem`, the type the callback takes; `null`: it takes none of them;
 *  - `indices`: each index below the `length` of an object read by index, with the value it has there or `undefined`, converted to `elem`;
 *  - `matches`: each position of a text at which the pattern, an argument, is replaced (`all`: every one, else the first);
 *  - `once`: one call. */
export type CallsOver =
  | { readonly k: "iteration"; readonly of: OperandIndex }
  | { readonly k: "members" | "indices"; readonly of: number; readonly keys: readonly IndexedElement[]; readonly elem: TsirType | null }
  | { readonly k: "matches"; readonly pattern: number; readonly all: boolean }
  | { readonly k: "once" }

/** An element at the key `name` of a value read by index. `constant`: the value of a constant of its record, which the structure of the value
 * does not have (EL-COMP-018). */
export interface IndexedElement {
  readonly name: string
  readonly type: TsirType
  readonly constant?: VariantTag["tag"]
}

/** What the callback gets at one position: the element the call is made for (of an entry its `entryKey` or its `entryValue`), its index,
 * the running result, the second element of a comparison, the empty key, an operand, or `undefined` past what the member passes. */
export type CallbackArgument = "element" | "entryKey" | "entryValue" | "index" | "accumulator" | "other" | "emptyKey" | "undefined" | { readonly operand: OperandIndex }

/** An operand of the call: its receiver, or an argument by position. */
export type OperandIndex = "receiver" | number

/** One operand: the check its encoding needs, or what is lost; and what the call and the types fix of the details it drops, a text
 * that is part of the constant's name (absent: nothing). */
export type JudgedOperand = { readonly lost: OperandLoss } | { readonly check: OperandCheck; readonly fixed?: string }

const NONE: OperandCheck = { k: "none" }
const KEPT: JudgedOperand = { check: NONE }
const isLost = (o: JudgedOperand): o is { readonly lost: OperandLoss } => "lost" in o

/** The one number `expr` is, by what the program writes ({@link writtenValues}). */
function writtenNumber(expr: TsirExpr, initialiser: Initialiser): number | undefined {
  const [value, ...others] = writtenValues(expr, initialiser) ?? []
  return typeof value === "number" && others.length === 0 ? value : undefined
}

/** What is fixed of a value, from what is fixed of its parts: nothing when nothing is. */
const listed = (texts: readonly string[]): string => (texts.every((text) => text === "") ? "" : `[${texts.join(",")}]`)

/** A value of `parts`, or the first loss of one. `fixed` is the text of what they fix. */
function joined(parts: readonly JudgedOperand[], check: (checks: readonly OperandCheck[]) => OperandCheck, fixed: (texts: readonly string[]) => string = listed): JudgedOperand {
  const lost = parts.find(isLost)
  if (lost !== undefined) return lost
  const kept = parts as readonly { readonly check: OperandCheck; readonly fixed?: string }[]
  const checks = kept.map((p) => p.check)
  const text = fixed(kept.map((p) => p.fixed ?? ""))
  return { check: checks.every((c) => c.k === "none") ? NONE : check(checks), ...(text === "" ? {} : { fixed: text }) }
}

/** A value written at a place that holds it inside another: `check` is that of the whole. */
const within = (part: JudgedOperand, check: (inner: OperandCheck) => OperandCheck): JudgedOperand => (isLost(part) || part.check.k === "none" ? part : { ...part, check: check(part.check) })

/** Each of `parts` judged up to the first loss, which is the loss of the whole. */
function judgedEach<T>(parts: readonly T[], judged: (part: T) => JudgedOperand): readonly JudgedOperand[] {
  const made: JudgedOperand[] = []
  for (const part of parts) if (isLost(made[made.push(judged(part)) - 1]!)) break
  return made
}

/** For each table, the types that {@link judgeType} found nothing lost in, a declaration by its id, and what it found. A loss ends the whole walk, so each type is judged
 * once for each way it is read: a type that holds a part twice would double it with each level (T-P6-450). */
const judgements = new WeakMap<TypeTable, Map<TsirType | string, Map<string, JudgedOperand>>>()

/** A value of `type` read as `use`. `held`: it is no operand itself but held by one, so whose object it is counts. */
function judgeType(type: TsirType, use: Operand, held: boolean, types: TypeTable, open: ReadonlySet<string> = new Set()): JudgedOperand {
  let ofTable = judgements.get(types)
  if (ofTable === undefined) judgements.set(types, (ofTable = new Map()))
  const [of, way] = [type.k === "ref" ? type.decl : type, JSON.stringify([use, held])]
  const before = ofTable.get(of)?.get(way)
  if (before !== undefined) return before
  const judged = judgeTypeOnce(type, use, held, types, open)
  if (!isLost(judged)) ofTable.set(of, (ofTable.get(of) ?? new Map<string, JudgedOperand>()).set(way, judged))
  return judged
}

function judgeTypeOnce(type: TsirType, use: Operand, held: boolean, types: TypeTable, open: ReadonlySet<string>): JudgedOperand {
  const items = typeof use === "string" ? use : use.items
  const keys = typeof use === "string" ? use : use.keys
  if (items === "carry" && keys === "carry") return KEPT
  const resolved = types.resolve(type)
  if (resolved.k === "unresolved") return { lost: "uninterpreted" }
  // A type that holds itself (`type Nested = (string | Nested)[]`) has no finite check.
  if (type.k === "ref") {
    if (open.has(type.decl)) return { lost: "uninterpreted" }
    open = new Set([...open, type.decl])
  }
  if (resolved.k === "decl") {
    const decl = resolved.decl
    if (decl.k === "enum") return KEPT
    if (decl.k === "typeofUnion") return joined(judgedEach(decl.members, (m) => judgeType(m, use, held, types, open)), (checks) => ({ k: "sum", union: decl.id, members: decl.members.map((m, i) => ({ type: m, check: checks[i]! })) }))
    return decl.k === "record" ? judgeRecord(decl, items, types, open) : { lost: "keys" }
  }
  const t = resolved.ty
  /** An array or a collection: `parts` are judged unless which object it is can be read. */
  const holder = (parts: readonly TsirType[], check: (checks: readonly OperandCheck[]) => OperandCheck): JudgedOperand => {
    // Moved elements; the own keys of an array are its indices.
    if (items === "iterate" || items === "own" || items === "members") return KEPT
    if (held && items !== "text" && items !== "json") return { lost: "object" }
    return joined(judgedEach(parts, (part) => judgeType(part, items, true, types, open)), check)
  }
  // What is no iterable, or no object, is read in full by a member that expects one.
  const full = items === "iterate" || items === "own" || items === "members" || items === "entries" ? "all" : items
  switch (t.k) {
    case "num":
      return { check: { k: "num" } }
    case "lit":
      // A number of a literal type is any number: a cast or a predicate may claim the type (T-P6-407).
      return typeof t.value === "number" ? { check: { k: "num" } } : KEPT
    case "str":
    case "bool":
    case "bigint":
    case "undef":
    case "null":
      return KEPT
    // It may be any value (T-P6-262), and `TsLean.JsVoid` does not say which.
    case "void":
      return { lost: "void" }
    case "option":
      return joined([judgeType(t.some, use, held, types, open)], ([some]) => ({ k: "option", some: some!, none: t.none }))
    case "array": {
      const entry = items === "entries" ? types.resolve(t.elem) : undefined
      if (entry?.k === "type" && entry.ty.k === "tuple" && entry.ty.elems.length === 2) return joined([judgeType(entry.ty.elems[0]!, "text", true, types, open)], ([first]) => ({ k: "pairs", first: first! }))
      return holder([t.elem], ([elem]) => ({ k: "each", elem: elem! }))
    }
    case "tuple":
      return holder(t.elems, (checks) => ({ k: "tuple", items: checks, type: t }))
    case "set":
      return holder([t.elem], ([key]) => ({ k: "set", key: key! }))
    case "map": {
      // A plain object: every key it has is one of the encoding, in the order it was made.
      if (t.plain === true) return items === "json" ? joined([judgeType(t.key, items, true, types, open), judgeType(t.value, items, true, types, open)], ([key, value]) => ({ k: "map", key: key!, value: value! })) : items === "own" || items === "members" ? KEPT : { lost: "keys" }
      // The iteration of a `Map` gives its entries: each key is a property key, each value moved.
      if (items === "entries") return joined([judgeType(t.key, "text", true, types, open)], ([key]) => ({ k: "map", key: key!, value: NONE }))
      // A `Map` shares that encoding, and has none of the keys as its own (`JSON.stringify(new Map(...))` is `{}`).
      if (items === "json" || items === "own" || items === "members") return { lost: "object" }
      if (typeof use === "string") return holder([t.key, t.value], ([key, value]) => ({ k: "map", key: key!, value: value! }))
      return joined([judgeType(t.key, keys, true, types, open), judgeType(t.value, items, true, types, open)], ([key, value]) => ({ k: "map", key: key!, value: value! }))
    }
    case "fn":
      return { lost: "code" }
    default:
      if (isUnknownType(t)) return { lost: "uninterpreted" }
      // A `Date` is its time value (never -0 nor a fraction, TimeClip §21.4.1.31), a regular expression its source and flags.
      if (isDateValueType(t) || isRegExpValueType(t)) return full === "text" || full === "json" ? KEPT : { lost: "object" }
      return { lost: "uninterpreted" }
  }
}

/** The keys a value of the record has and its structure does not: its constants (EL-COMP-018), but for the key `told`. `undefined`: they are
 * not known. */
function tagsOf(record: RecordDecl, types: TypeTable, told: string | null = null): readonly VariantTag[] | undefined {
  const tags = types.variantTags(record.id)?.filter((tag) => tag.field !== told && record.fields.every((f) => f.name !== tag.field))
  // One key has one value.
  return tags === undefined || new Set(tags.map((tag) => tag.field)).size < tags.length ? undefined : tags
}

/** A constant as a key and its value, in the text of an object. */
const tagText = ({ field, tag }: VariantTag): string => `${JSON.stringify(field)}:${JSON.stringify(tag)}`

/** For each table, whether {@link typeSays} has a text for the parts of a type that is written once. */
const sayables = new WeakMap<TypeTable, Map<TsirType, boolean>>()

function sayable(type: TsirType, types: TypeTable): boolean {
  let known = sayables.get(types)
  if (known === undefined) sayables.set(types, (known = new Map()))
  let answer = known.get(type)
  if (answer === undefined) known.set(type, (answer = partsOfType(type).every((part) => typeSays(part, types) !== undefined)))
  return answer
}

/** What `type` says of its values and their encoding does not have, as a text: which nil an absent value is (`null` and `undefined`
 * are one `Option`), a constant of a record, a plain object where a `Map` has the same encoding, an empty tuple (as `undefined`, a
 * `Unit`), a rest parameter (one list), the class of a library value (one `TslValue`), each at its place in the type, whatever holds
 * it. Two values of one encoding whose types give one text are one value to JavaScript, as far as this file's other rules do not say
 * otherwise. `""`: the encoding has all the type says; `undefined`: what it says is not known.
 *
 * Fractions are not here: a run stops at each. The nils that the signature of the constant shows (`externals.ts` of the translator)
 * are left out, `shown`: those outside every declaration. A declaration is written once, and one that is met again is `#n`, where its text
 * is `#n=` that text: a reference names what the text shows, never a count of what it leaves out. So the text is as long as the type and
 * ends for one that holds itself. */
export function typeSays(type: TsirType, types: TypeTable): string | undefined {
  /** The mark of each declaration met; `null`: it says nothing. No text of a type has a line feed (JSON escapes it). */
  const met = new Map<string, string | null>()
  /** The marks of the declarations met again. */
  const again = new Set<string>()
  class Unknown extends Error {}
  /** The parts of a holder, nothing when no part says anything. */
  const parts = (texts: readonly string[], text: (joined: string) => string): string => (texts.every((t) => t === "") ? "" : text(texts.join(",")))
  const each = function* (types: readonly TsirType[], shown: boolean): Walk<readonly string[]> {
    const texts: string[] = []
    for (const t of types) texts.push(yield* says(t, shown))
    return texts
  }
  const says = function* (t: TsirType, shown: boolean): Walk<string> {
    // A type that is written once (T-P6-382) is a variable of the signature, which shows nothing of it: its digest says it all, when each
    // of its parts can be said.
    const once = sharedTypeIdentity(t)
    if (once !== undefined) {
      if (!sayable(t, types)) throw new Unknown()
      return JSON.stringify(once)
    }
    switch (t.k) {
      case "null":
        return shown ? "" : "null"
      case "tuple":
        return t.elems.length === 0 ? "[]" : parts(yield* each(t.elems, shown), (joined) => `[${joined}]`)
      case "array":
        return parts(yield* each([t.elem], shown), (joined) => `[${joined}]`)
      case "set":
        return parts(yield* each([t.elem], shown), (joined) => `set[${joined}]`)
      case "map": {
        // A key is a scalar today, which says nothing (a nil as a key is refused, `TSL-E205`); the test writes one that does.
        const held = yield* each([t.key, t.value], shown)
        return t.plain === true ? `plain[${held.join(",")}]` : parts(held, (joined) => `map[${joined}]`)
      }
      case "option": {
        const some = yield* says(t.some, shown)
        return t.none === "null" && !shown ? `null[${some}]` : parts([some], (joined) => `option[${joined}]`)
      }
      case "fn": {
        const held = [...(yield* each([...t.params, t.result], shown)), t.throws === null ? "" : yield* says(t.throws, shown)]
        return t.rest === true ? `rest[${held.join(",")}]` : parts(held, (joined) => `fn[${joined}]`)
      }
      case "lib":
        return `${JSON.stringify(t.model)}[${(yield* each(t.args, false)).join(",")}]`
      case "opaque":
        return isDateValueType(t) || isRegExpValueType(t) || isUnknownType(t) ? "" : JSON.stringify(t.origin)
      case "ref":
        return yield* deeper(declared(t.decl))
      default:
        return ""
    }
  }
  const declared = function* (id: string): Walk<string> {
    const known = met.get(id)
    if (known === null) return ""
    if (known !== undefined) {
      again.add(known)
      return `\n${known}\n`
    }
    const mark = String(met.size)
    met.set(id, mark)
    const decl = types.decl(id)
    if (decl === undefined) throw new Unknown()
    const text = yield* declarationSays(decl)
    if (text !== "") return `\n${mark}=\n${text}`
    met.set(id, null)
    return ""
  }
  const declarationSays = function* (decl: TsirTypeDecl): Walk<string> {
    switch (decl.k) {
      case "enum":
        return ""
      case "alias":
        return yield* says(decl.target, false)
      case "typeofUnion":
        return parts(yield* each(decl.members, false), (joined) => `[${joined}]`)
      // The value of a union has its tag; the record of the variant, what else it says.
      case "union": {
        const variants: string[] = []
        for (const v of decl.variants) {
          const own = yield* recordSays(v.record, decl.tagField)
          variants.push(own === "" ? "" : `${JSON.stringify(v.tag)}:${own}`)
        }
        return parts(variants, (joined) => `{${joined}}`)
      }
      case "record":
        return yield* recordSays(decl.id, null)
    }
  }
  /** `told`: the tag that the union the record is met in has. */
  const recordSays = function* (id: string, told: string | null): Walk<string> {
    const record = types.decl(id)
    const tags = record?.k === "record" ? tagsOf(record, types, told) : undefined
    if (record?.k !== "record" || tags === undefined) throw new Unknown()
    const texts = yield* each(record.fields.map((f) => f.type), false)
    const fields = record.fields.flatMap((f, i) => (texts[i] === "" ? [] : [`${JSON.stringify(f.name)}:${texts[i]}`]))
    return tags.length + fields.length === 0 ? "" : `{${[...tags.map(tagText), ...fields].join(",")}}`
  }
  try {
    // Numbered in the order the text has them, so that what says nothing changes no number.
    const order = new Map<string, number>()
    return walked(says(type, true)).replace(/\n(\d+)(=?)\n/g, (_, mark: string, given: string) => (again.has(mark) ? `#${order.get(mark) ?? order.set(mark, order.size).get(mark)!}${given}` : ""))
  } catch (error) {
    if (error instanceof Unknown) return undefined
    throw error
  }
}

/** `judged`, a value encoded at `type`, with what that type says. One whose type says what is not known is lost. */
function told(judged: JudgedOperand, type: TsirType, types: TypeTable): JudgedOperand {
  if (isLost(judged)) return judged
  const text = typeSays(type, types)
  if (text === undefined) return { lost: "uninterpreted" }
  return text === "" ? judged : { ...judged, fixed: `${judged.fixed ?? ""}type:${text}` }
}

/** A value of a record type. Its own keys are known when it is exact and declares each as required, their order when there is
 * one. A constant is a key too, which its structure does not have: the type says it ({@link typeSays}), but not its place. */
function judgeRecord(record: RecordDecl, use: OperandUse, types: TypeTable, open: ReadonlySet<string>): JudgedOperand {
  const { fields } = record
  if (use === "all") return { lost: "object" }
  // Read by index (§23.1.2.1 step 7), as one written at the call is ({@link judge}): an exact object has each index its type declares or none there
  // ({@link readByIndex}), and no other. The one declared with an absent value and the one that is not there give one element.
  if (use === "iterate" && fields.some((f) => f.name === "length")) return joined(fields.map((f) => (f.name === "length" ? judgeType(fieldValueType(f), "value", true, types, open) : KEPT)), (checks) => ({ k: "fields", fields: fields.map((f, i) => ({ name: f.name, check: checks[i]! })) }))
  if (use !== "json" && use !== "own" && use !== "members") return { lost: "keys" }
  const tags = tagsOf(record, types)
  // An absent key and one that holds `undefined` have one JSON text (§25.5.2.4 step 5).
  if (tags === undefined || (use !== "json" && fields.some((f) => f.optional)) || (use !== "members" && fields.length + tags.length > 1)) return { lost: "keys" }
  if (use !== "json") return KEPT
  return joined(judgedEach(fields, (f) => judgeType(fieldValueType(f), use, true, types, open)), (checks) => ({ k: "fields", fields: fields.map((f, i) => ({ name: f.name, check: checks[i]! })), type: { k: "ref", decl: record.id } }))
}

/** The operand `expr`, which lands at `target` (the calling type of its position, or its own type), read as `use`. */
function judge(expr: TsirExpr, target: TsirType, use: Operand, held: boolean, types: TypeTable, initialiser: Initialiser): JudgedOperand {
  const items = typeof use === "string" ? use : use.items
  if (use === "carry") return KEPT
  const written = writtenNumber(expr, initialiser)
  if (written !== undefined) {
    return Number.isInteger(written) ? KEPT : { check: NONE, fixed: String(written) }
  }
  const landing = types.resolve(target)
  if (landing.k === "type" && landing.ty.k === "option" && (expr.k === "array" || expr.k === "object")) {
    const { some, none } = landing.ty
    return within(judge(expr, some, use, held, types, initialiser), (check) => ({ k: "option", some: check, none }))
  }
  if (landing.k === "decl" && landing.decl.k === "union" && expr.k === "object") {
    const union = landing.decl
    const variant = union.variants.find((v) => v.record === expr.decl)
    if (variant !== undefined) return within(judge(expr, { k: "ref", decl: variant.record }, use, held, types, initialiser), (check) => ({ k: "variant", union: union.id, tag: variant.tag, check }))
  }
  if (expr.k === "array" && items !== "iterate" && items !== "entries" && landing.k === "type" && (landing.ty.k === "array" || landing.ty.k === "tuple") && expr.items.every((item) => item.k === "item")) {
    // A list written here: nobody holds or froze it, and each element is judged as it is written.
    const at = landing.ty
    const parts = expr.items.map((item, i) => judge(item.value, at.k === "array" ? at.elem : (at.elems[i] ?? item.value.type), items, true, types, initialiser))
    return joined(parts, (checks) => ({ k: at.k === "array" ? "items" : "tuple", items: checks }))
  }
  const reads = items === "json" || items === "text" || items === "value" ? items : items === "own" || items === "members" ? "carry" : "all"
  if (expr.k === "object" && landing.k === "decl" && landing.decl.k === "record" && landing.decl.id === expr.decl) {
    // A record written here: its keys, their order and its state are the literal's. A key its declaration does not have is a
    // constant of the type, whose value the structure does not have either.
    const fields = new Map(landing.decl.fields.map((f) => [f.name, f] as const))
    const tags = new Map(tagsOf(landing.decl, types)?.map((tag) => [tag.field, tag] as const))
    if (expr.fields.some((f) => !fields.has(f.name) && !tags.has(f.name))) return { lost: "keys" }
    // Read by index (§23.1.2.1 step 7): ToLength of its `length` (§7.1.20), and the values at the indices below it, moved. The order of
    // the keys is not seen, and an index it does not have and one that holds `undefined` give one element.
    if (items === "iterate" && fields.has("length")) return joined(expr.fields.map((f) => (f.name === "length" ? judge(f.value, f.value.type, "value", true, types, initialiser) : KEPT)), (checks) => ({ k: "fields", fields: expr.fields.map((f, i) => ({ name: f.name, check: checks[i]! })) }))
    const parts = expr.fields.map((f) => (fields.has(f.name) ? judge(f.value, fieldValueType(fields.get(f.name)!), reads, true, types, initialiser) : KEPT))
    return joined(parts, (checks) => ({ k: "fields", fields: expr.fields.map((f, i) => ({ name: f.name, check: checks[i]! })) }), (texts) => `{${expr.fields.map((f, i) => (fields.has(f.name) ? `${JSON.stringify(f.name)}:${texts[i]!}` : tagText(tags.get(f.name)!))).join(",")}}`)
  }
  const kept = judgeType(expr.type, use, held, types)
  // A value that needs no check needs none where it lands either (a `string` in a list of `string | number`).
  return isLost(kept) || kept.check.k === "none" ? kept : judgeType(target, use, held, types)
}

/** Does an iteration of a value of this type give a list the translator has a term for (`iteratedList`)? */
function isListed(type: TsirType | undefined): boolean {
  const key = type?.k === "set" ? type.elem : type?.k === "map" && type.plain !== true ? type.key : undefined
  return type?.k === "array" || type?.k === "str" || (type?.k === "lit" && typeof type.value === "string") || key?.k === "str" || key?.k === "num" || key?.k === "bool"
}

const isNumber = (type: TsirType): boolean => type.k === "num" || (type.k === "lit" && typeof type.value === "number")

/** What the source `source` of a row's callback is for one call, over the elements of `over`. */
const ARGUMENTS: Readonly<Partial<Record<string, CallbackArgument>>> = { element: "element", value: "entryValue", key: "entryKey", index: "index", accumulator: "accumulator", receiver: { operand: "receiver" } }

/** The calls the member can make of the callback at argument `i`, which lands at `calling`, as the check that runs them; `undefined`: they
 * are not known, and what the callback cannot compute would be lost. The values are those of `flow-facts.ts`: a row of the catalogue
 * says what a callback is handed, or the operands do (`handedByOperands`). */
function callbackCheck(call: ExternalCall, i: number, calling: TsirType | undefined, types: TypeTable): OperandCheck | undefined {
  const decls = { resolve: (id: string) => types.decl(id) }
  const builtin = builtinCallOf(call)
  const [operand, landing] = [functionOperand(call.args[i]!.type, decls), functionOperand(calling, decls)?.fn]
  // Without a calling type nothing says what the callback is given; `TsLean.External.given` reads an option of one nil.
  if (builtin === undefined || operand === undefined || landing === undefined || operand.none === "both" || !builtin.row.facts.callbacksRunSynchronously) return undefined
  const { fn } = operand
  const optional = operand.none !== undefined
  const typeOf = (e: TsirExpr | undefined): TsirType | undefined => (e === undefined ? undefined : unaliased(e.type, decls))
  const receiver = typeOf(call.receiver)
  const over = receiver?.k === "option" ? unaliased(receiver.some, decls) : receiver
  const { owner, member, placement } = builtin.ref
  const sources = builtin.row.facts.callbacks.find((flow) => flow.arg === i)?.params ?? []
  /** The arguments of one call, of the values the member passes: the callback takes as many as it declares, and one with a rest parameter,
   * which the emission adapts to the calling type, takes them all. */
  const taken = (passed: readonly CallbackArgument[]): readonly CallbackArgument[] => landing.params.slice(0, fn.rest === true ? undefined : fn.params.length).map((_, p) => passed[p] ?? "undefined")
  const calls = (over: CallsOver, passed: readonly CallbackArgument[], use: OperandUse = "carry"): OperandCheck | undefined => {
    // The check of what the callback answers, read as `use`; none when the member may read what no answer has.
    const answer = judgeType(fn.result, use, true, types)
    return isLost(answer) ? undefined : { k: "calls", over, args: taken(passed), answer: answer.check, optional }
  }
  if (sources.join(" ") === "element element" && over?.k === "array") return isNumber(fn.result) ? { k: "compares", args: taken(["element", "other"]), optional } : undefined
  const passed = sources.flatMap((source) => ARGUMENTS[source] ?? [])
  if (passed[0] === "accumulator" && over?.k === "array") return optional ? undefined : { k: "folds", right: member === "reduceRight", init: call.args.length > 1 ? 1 : null, args: taken(passed) }
  const elem = (args: readonly CallbackArgument[]): TsirType | null => (args.includes("element") ? landing.params[0]! : null)
  // `m.getOrInsertComputed(k, f)` calls it once, on the key it is given, or not at all.
  if (sources[0] === "key") return calls({ k: "once" }, [{ operand: 0 }])
  if (placement === "instance" && passed.length > 0) return passed.length === sources.length && isListed(over) ? calls({ k: "iteration", of: "receiver" }, passed) : undefined
  // `Array.from` (§23.1.2.1) and `groupBy` (§7.3.36) call it on each element of the first argument, with the index; the answer is the
  // element, or the key of its group.
  if (placement === "static" && passed.length > 0) {
    const first = typeOf(call.args[0])
    const use = member !== "groupBy" ? "carry" : owner === "Map" ? "value" : "text"
    if (isListed(first)) return calls({ k: "iteration", of: 0 }, passed, use)
    if (first?.k === "tuple") return calls({ k: "members", of: 0, keys: first.elems.map((type, at) => ({ name: String(at), type })), elem: elem(taken(passed)) }, passed, use)
    const record = arrayLikeOf(first, decls)
    if (record === undefined) return undefined
    const constants = new Map(record.constants?.map(({ name, value }) => [name, value]))
    const indexed = allFields(record).filter((field) => indexKey(field.name) !== undefined).map((field): IndexedElement => {
      const constant = constants.get(field.name)
      return { name: field.name, type: fieldValueType(field), ...(constant === undefined ? {} : { constant }) }
    })
    const length = givenLength(call.args[0]!)
    return calls(length === undefined ? { k: "indices", of: 0, keys: indexed, elem: elem(taken(passed)) } : { k: "members", of: 0, keys: Array.from({ length }, (_, at) => indexed.find((field) => field.name === String(at))!), elem: elem(taken(passed)) }, passed)
  }
  // What the operands decide. The first text of a replacer is the pattern itself; where a regular expression matches is not known.
  if (owner === "String" && (member === "replace" || member === "replaceAll") && isText(typeOf(call.args[0])!, decls)) return calls({ k: "matches", pattern: 0, all: member === "replaceAll" }, [{ operand: 0 }, "element", { operand: "receiver" }], "text")
  // A scalar answer is written as it is (§25.5.2.2); any other is visited, and the calls on what it holds are not known.
  if (owner === "JSON" && member === "stringify" && isJsonScalar(fn.result, decls)) return calls({ k: "once" }, ["emptyKey", { operand: 0 }], "json")
  return undefined
}

/** The types a structural type holds, one level down; `undefined`: it is no container. A library type holds its arguments. */
function heldBy(type: TsirType): readonly TsirType[] | undefined {
  switch (type.k) {
    case "option":
      return [type.some]
    case "array":
    case "set":
      return [type.elem]
    case "tuple":
      return type.elems
    case "map":
      return [type.key, type.value]
    case "lib":
      return type.args
    default:
      return undefined
  }
}

/** A value an operand gives away: its type, and the expression where the call writes it. */
interface Given {
  readonly type: TsirType
  readonly expr?: TsirExpr
  /** The keys that the result does not have from it, whatever it holds: one an exact value does not have (R-Exact; what it holds is not known
   * to be exact), one that another operand gives. */
  readonly without?: (key: string) => boolean
}

/** Could a value of `given` hold a key that its type does not declare and `to` does (T-P6-293)? The encoding has no such key, so what the
 * result says there is not fixed by it: with `x: { v: number }` and `W = { v: number; k?: string }`, `Array.of<W>(x)[0].k` is the `k` of
 * whatever `x` is. It is the question `TSL-E305` asks at a flow site (`missingOnWidening` of the front end); an operand of an external
 * lands at none, but for those of `parameterTypes`. A required key counts as an optional one: a predicate claims it
 * (`xs.findLast((x): x is W => true)`). So does a constant of `to`, the tag of a union among them: the result says it, whatever the value holds. A type of which nothing is known is refused by what it says ({@link told}). */
function mayGainKey(given: Given, to: TsirType, types: TypeTable): boolean {
  const seen = new Set<string>()
  // What is still to ask stands in a list, so a chain of declarations may be as long as the program is.
  const open: (readonly [Given, TsirType])[] = [[given, to]]
  const later = (part: Given, at: TsirType): false => {
    open.push([part, at])
    return false
  }
  for (let next = open.pop(); next !== undefined; next = open.pop()) if (gainsKey(next[0], next[1], types, seen, later)) return true
  return false
}

/** {@link mayGainKey} of the value itself. `later` takes the parts that are to be asked too, and answers nothing yet. */
function gainsKey(given: Given, to: TsirType, types: TypeTable, seen: Set<string>, later: (part: Given, at: TsirType) => false): boolean {
  const [from, into] = [types.resolve(given.type), types.resolve(to)]
  if (from.k === "unresolved" || into.k === "unresolved") return false
  const [src, dst] = [from.ty, into.ty]
  const again = (type: TsirType, at: TsirType, expr?: TsirExpr): boolean => later({ type, ...(expr === undefined ? {} : { expr }) }, at)
  if (src.k === "option") return later({ ...given, type: src.some }, dst)
  if (dst.k === "option") return later(given, dst.some)
  const written = given.expr?.k === "object" || given.expr?.k === "array" ? given.expr : undefined
  if (written === undefined) {
    if (sameType(src, dst)) return false
    const pair = `${typeText(src)} ${typeText(dst)} ${given.without !== undefined}`
    if (seen.has(pair)) return false
    seen.add(pair)
  }
  if (into.k === "decl" && into.decl.k === "typeofUnion") return into.decl.members.some((member) => later(given, member))
  if (from.k === "decl") {
    if (from.decl.k === "enum") return false
    if (from.decl.k === "typeofUnion") return from.decl.members.some((member) => again(member, dst))
    if (isOpen(dst)) return true
    // The value of a plain object keeps each of its keys, one its type does not declare too.
    if (dst.k === "map") return dst.plain === true
    // A library type that names nothing (`{}`) may be any object; another has it where it names it.
    if (into.k !== "decl") return dst.k === "lib" && (dst.args.length === 0 || dst.args.some((arg) => again(src, arg)))
    if (into.decl.k !== "record" && into.decl.k !== "union") return false
    const [sources, targets] = [recordsWithTags(from.decl, types), recordsWithTags(into.decl, types)]
    return sources.some((source) => targets.some((target) => {
      if (source.tags === undefined || target.tags === undefined) return false
      const { record, tags } = source
      // A value with one tag has no other: it is not of this variant.
      const differ = (of: TaggedRecord, tag: VariantTag): boolean => { const own = tagAt(of, tag.field); return own !== undefined && own !== tag.tag }
      if (target.tags.some((tag) => differ(source, tag)) || tags.some((tag) => differ(target, tag))) return false
      const constants = new Set(target.record.constants?.map((constant) => constant.name))
      return allFields(target.record).some((slot) => {
        const field = record.fields.find((f) => f.name === slot.name)
        const value = written?.k === "object" ? written.fields.find((f) => f.name === slot.name)?.value : undefined
        // A constant is read as the type says it: a value whose own type says less may hold another one.
        if (constants.has(slot.name) && field !== undefined) return tagAt(source, slot.name) === undefined
        // A key that an object written here leaves out is absent.
        if (field !== undefined) return (written?.k !== "object" || value !== undefined) && again(fieldValueType(field), fieldValueType(slot), value)
        if (tags.some((own) => own.field === slot.name)) return false
        return written?.k === "object" ? value !== undefined : given.without?.(slot.name) !== true
      })
    }))
  }
  if (isOpen(src)) return holdsKeys(dst, types, src)
  if (isOpen(dst)) return holdsKeys(src, types)
  if (src.k === "fn" && dst.k === "fn") {
    // A parameter is given from the other side.
    return alignFunctionParams(src, dst).some((pair) => again(pair.dst, pair.src)) || again(src.result, dst.result) || (src.throws !== null && dst.throws !== null && again(src.throws, dst.throws))
  }
  // A plain object has its keys in its encoding, and its values may be those of a record; no other container is a value of a record type
  // (`TSL-E305`).
  const slots = (): readonly TsirType[] => (src.k === "map" && src.plain === true ? recordsOf(dst, { resolve: (id) => types.decl(id) }).flatMap((record) => record.fields.map(fieldValueType)) : [])
  const places = heldBy(dst) ?? slots()
  const held = heldBy(src) ?? []
  if (written?.k === "array" && written.items.every((item) => item.k === "item")) {
    return written.items.some((item, i) => (dst.k === "tuple" ? dst.elems.slice(i, i + 1) : places).some((place) => again(src.k === "tuple" ? (src.elems[i] ?? item.value.type) : held[0]!, place, item.value)))
  }
  // Position by position where both have the same ones; a library type may take what its arguments name, too.
  const pairwise = held.length === places.length && (src.k === "lib" && dst.k === "lib" ? src.model === dst.model : src.k === dst.k)
  if (pairwise) return held.some((type, i) => again(type, places[i]!) || (src.k === "lib" && again(places[i]!, type)))
  return held.some((type) => places.some((place) => again(type, place)))
}

/** A type with its aliases followed. */
const withoutAliases = (type: TsirType, types: TypeTable): TsirType | undefined => { const resolved = types.resolve(type); return resolved.k === "unresolved" ? undefined : resolved.ty }
const sameType = (a: TsirType, b: TsirType): boolean => typeText(a) === typeText(b)
const typeText = (type: TsirType): string => typeKey(type)

/** A value the model holds by name, which shows whatever keys it has: `unknown`, or a class of the library. */
const isOpen = (type: TsirType): boolean => type.k === "opaque" && !isDateValueType(type) && !isRegExpValueType(type)

/** A record with the tags a value of it has; `undefined`: they are not known. */
interface TaggedRecord {
  readonly record: RecordDecl
  readonly tags: readonly VariantTag[] | undefined
}

/** The records a value of the declaration may be of. */
function recordsWithTags(decl: RecordDecl | UnionDecl, types: TypeTable): readonly TaggedRecord[] {
  if (decl.k === "record") return [{ record: decl, tags: tagsOf(decl, types) }]
  return decl.variants.flatMap(({ record: id, tag }) => {
    const record = types.decl(id)
    if (record?.k !== "record") return []
    const others = tagsOf(record, types, decl.tagField)
    return [{ record, tags: others === undefined ? undefined : [{ field: decl.tagField, tag }, ...others] }]
  })
}

/** The tag at `name`: one its type says it has, or one its record keeps as a field (`{ k: "x" }` that is no variant of a union). */
function tagAt({ record, tags }: TaggedRecord, name: string): VariantTag["tag"] | undefined {
  const own = record.fields.find((f) => f.name === name)
  return tags?.find((tag) => tag.field === name)?.tag ?? (own !== undefined && own.type.k === "lit" && typeof own.type.value !== "number" ? own.type.value : undefined)
}

/** Does a value of `type` hold an object with keys, one of the type `but` left out? */
function holdsKeys(type: TsirType, types: TypeTable, but?: TsirType, seen: Set<string | object> = new Set()): boolean {
  if (metAgain(type, seen)) return false
  if (type.k === "ref") {
    if (seen.has(type.decl)) return false
    seen.add(type.decl)
  }
  const resolved = types.resolve(type)
  if (resolved.k === "unresolved") return false
  if (resolved.k === "decl") return resolved.decl.k === "typeofUnion" ? resolved.decl.members.some((member) => holdsKeys(member, types, but, seen)) : resolved.decl.k !== "enum"
  return (isOpen(resolved.ty) && (but === undefined || !sameType(resolved.ty, but))) || (heldBy(resolved.ty)?.some((held) => holdsKeys(held, types, but, seen)) ?? false)
}

/** What a value gives away when its elements are moved: each of them, and with `fields` the values of an object, read by key or by index. */
function partsOf({ type, expr }: Given, types: TypeTable, fields: boolean): readonly Given[] {
  const resolved = types.resolve(type)
  if (resolved.k === "decl" && resolved.decl.k !== "enum" && resolved.decl.k !== "typeofUnion") {
    if (!fields) return []
    const written = expr?.k === "object" ? expr : undefined
    return recordsOf(type, { resolve: (id) => types.decl(id) }).flatMap((record) => record.fields.map((f) => { const value = written?.fields.find((own) => own.name === f.name)?.value; return { type: fieldValueType(f), ...(value === undefined ? {} : { expr: value }) } }))
  }
  if (resolved.k !== "type") return []
  const held = resolved.ty
  if (held.k === "option") return partsOf({ type: held.some, ...(expr === undefined ? {} : { expr }) }, types, fields)
  if (expr?.k === "array" && (held.k === "array" || held.k === "tuple") && expr.items.every((item) => item.k === "item")) return expr.items.map((item, i) => ({ type: held.k === "array" ? held.elem : (held.elems[i] ?? item.value.type), expr: item.value }))
  return (heldBy(held) ?? []).map((part) => ({ type: part }))
}

/** The places of a value of `type` that a member can put a moved value at: the value itself, and what the containers in it hold, at any
 * depth; nothing inside an object, which the member did not make. `inside`: the member makes the outermost container, an object of
 * groups too, so the value is no place itself. A type met again (`met`) has its places in the answer already. */
function placesOf(type: TsirType, types: TypeTable, inside: boolean, seen: Set<string> = new Set(), met: Set<object> = new Set()): readonly TsirType[] {
  if (metAgain(type, met)) return []
  if (type.k === "ref") {
    if (seen.has(type.decl)) return []
    seen = new Set([...seen, type.decl])
  }
  const resolved = types.resolve(type)
  if (resolved.k === "unresolved") return [type]
  if (resolved.k === "decl") return inside && resolved.decl.k === "record" ? resolved.decl.fields.flatMap((f) => placesOf(fieldValueType(f), types, false, seen, met)) : [type]
  const held = heldBy(resolved.ty)
  return held === undefined ? [type] : [...(inside ? [] : [type]), ...held.flatMap((part) => placesOf(part, types, false, seen, met))]
}

/** Could the member move a value of the operand to a place of the result that declares a key the value may hold unseen? No row says where a
 * member puts what it moves: each value it may take is asked at each place, so a member nobody thought of is refused, not trusted. */
function movedUnseen(call: ExternalCall, operand: Given, use: OperandUse, types: TypeTable): boolean {
  const inside = use === "iterate" || use === "own" || use === "entries"
  const places = placesOf(call.type, types, inside)
  const parts = partsOf(operand, types, inside)
  /** What the elements hold too, at any depth, for a member that takes them apart. Two values no expression writes are one when their types are. */
  const met = new Set<object>()
  const flattened = (given: readonly Given[], seen: ReadonlySet<string> = new Set()): readonly Given[] =>
    given.flatMap((part) => (seen.has(typeText(part.type)) || (part.expr === undefined && metAgain(part.type, met)) ? [] : [part, ...flattened(partsOf(part, types, false), new Set([...seen, typeText(part.type)]))]))
  // An iteration of a map gives its pairs, one of a list the elements, which are pairs.
  const moved = use === "entries" && withoutAliases(operand.type, types)?.k !== "map" ? parts.flatMap((pair) => partsOf(pair, types, false)) : builtinCallOf(call)?.ref.member === "flat" ? flattened(parts) : parts
  const given = [...(inside ? [] : [operand]), ...moved]
  return given.some((value) => places.some((place) => mayGainKey(value, place, types)))
}

/** The operands of an external call, each judged: the receiver (at the payload of an optional chain) and the arguments at
 * the types they land at. Every one goes through {@link told}, whatever its member reads: what its type says is in the constant's
 * name, and what the type of the result says is, when it says something (`result`; a list of functions may be moved to a type whose
 * parameters say more than those of the operand). `initialiser` gives the constants behind the names of the call: a number they write is
 * known as one written in the call is. */
export function externalOperands(call: ExternalCall, types: TypeTable, initialiser: Initialiser): { readonly receiver?: JudgedOperand; readonly args: readonly JudgedOperand[]; readonly result?: JudgedOperand } {
  const builtin = builtinCallOf(call)
  const instance = builtin?.ref.placement === "instance"
  const row = builtin === undefined ? undefined : ROWS.get(`${builtin.ref.owner}#${instance ? "prototype." : ""}${builtin.ref.member}`)
  // A sort with a comparator reads the elements through it alone.
  const compares = builtin?.row.facts.callbacks[0]?.params.join(" ") === "element element" && call.args[0]?.type.k === "fn"
  const reads: Reads | undefined = compares && row !== undefined ? { ...row, receiver: "carry" } : row
  const targets = BUILTIN_FLOW_FACTS.parameterTypes(call, types)
  // An operand of a member no row names is read for its identity and its state too.
  const held = reads === undefined
  // Where the answers of a callback make the result (`map`, a fold), each operand gets there through it, or as the seed: both are flow sites.
  const answered = builtin?.row.facts.callbacks.some((flow) => (flow.result === "resultElement" || flow.result === "accumulator") && call.args[flow.arg]?.type.k === "fn") === true
  const argumentUse = (i: number): Operand => reads?.args?.[i] ?? reads?.rest ?? "all"
  /** The keys the exact operands have, which replace those of the target they are merged into (`Object.assign`). */
  const merged = new Set(call.args.flatMap((arg, i) => (argumentUse(i) === "members" ? recordsOf(arg.type, { resolve: (id) => types.decl(id) }).flatMap((record) => [...record.fields.map((f) => f.name), ...(types.variantTags(record.id) ?? []).map((tag) => tag.field)]) : [])))
  /** `judged`, unless a key that the operand may hold unseen is read where the member moves it. */
  const moved = (judged: JudgedOperand, operand: Given, use: Operand): JudgedOperand => {
    if (isLost(judged) || answered) return judged
    const given = { ...operand, without: use === "members" ? () => true : (key: string) => merged.has(key) }
    return movedUnseen(call, given, typeof use === "string" ? use : use.items, types) ? { lost: "keys" } : judged
  }
  const receiverType = call.receiver?.type
  const payload = receiverType?.k === "option" ? receiverType.some : receiverType
  const receives = reads?.receiver ?? "all"
  const receiver = call.receiver === undefined || payload === undefined ? undefined : moved(call.receiver.type === payload ? judge(call.receiver, payload, receives, held, types, initialiser) : judgeType(payload, receives, held, types), { type: payload, expr: call.receiver }, receives)
  const argument = (arg: TsirExpr, i: number): JudgedOperand => {
    if (functionOperand(arg.type, { resolve: (id) => types.decl(id) }) !== undefined) {
      const check = callbackCheck(call, i, targets?.[i], types)
      if (check !== undefined) return { check }
      // A function a member calls is no value it only carries, whatever the row says of its position.
      if (builtin === undefined || builtin.row.facts.callbacks.some((flow) => flow.arg === i)) return { lost: "code" }
    }
    const [target, use] = [targets?.[i] ?? arg.type, argumentUse(i)]
    return moved(judge(arg, target, use, held, types, initialiser), { type: target, expr: arg }, use)
  }
  const args = call.args.map((arg, i) => told(argument(arg, i), targets?.[i] ?? arg.type, types))
  const result = told(KEPT, call.type, types)
  return { ...(receiver === undefined ? {} : { receiver: told(receiver, payload!, types) }), args, ...(result === KEPT ? {} : { result }) }
}

/** Can a value of `type` be an object read by index, in each place where {@link judgeType} takes one: the type itself, a member of a union, what an option holds? */
function holdsArrayLike(type: TsirType, decls: DeclTable, open: readonly string[] = []): boolean {
  const resolved = unaliased(type, decls)
  if (resolved.k === "option") return holdsArrayLike(resolved.some, decls, open)
  const decl = resolveDecl(resolved, decls)
  if (decl?.k !== "typeofUnion") return arrayLikeOf(resolved, decls) !== undefined
  return !open.includes(decl.id) && decl.members.some((member) => holdsArrayLike(member, decls, [...open, decl.id]))
}

/** The operand that `call` may read by index below its `length` (`Array.from(o)`, §23.1.2.1 step 7): it must be exact, since an index that its type
 * does not declare may be there. One whose type holds no such object, also not in a union, has each element in the model. */
export function readByIndex(call: TsirExpr, decls: DeclTable): TsirExpr | undefined {
  if (call.k !== "extCall" && call.k !== "libCall") return undefined
  const builtin = builtinCallOf(call)
  if (builtin?.ref.placement !== "static" || ROWS.get(`${builtin.ref.owner}#${builtin.ref.member}`)?.args?.[0] !== "iterate") return undefined
  const [first] = call.args
  return first !== undefined && holdsArrayLike(first.type, decls) ? first : undefined
}

/** Does the call `call` of a built-in read a `void`, which may be any value (T-P6-262): an operand the member does more with than move it
 * ({@link externalOperands}), or the answer of a callback it does not only collect or drop? */
export function readsVoid(call: Extract<TsirExpr, { readonly k: "libCall" | "extCall" }>, types: TypeTable): boolean {
  const builtin = builtinCallOf(call)
  // It gives each item to its callback only, and drops every answer.
  if (builtin?.ref.member === "forEach") return false
  const facts = builtin?.row.facts
  const isVoid = (type: TsirType): boolean => withoutAliases(type, types)?.k === "void"
  const answers = call.args.some((arg, i) => {
    const fn = withoutAliases(arg.type, types)
    if (fn?.k !== "fn" || !isVoid(fn.result)) return false
    const flow = facts?.callbacks.find((c) => c.arg === i)
    return flow !== undefined && (flow.spread !== undefined || flow.result === null)
  })
  // `concat` asks whether an argument is a list.
  const spread = facts?.valueArgs.some((flow) => flow.spread !== undefined && call.args.some((arg, i) => (flow.rest ? i >= flow.arg : i === flow.arg) && isVoid(arg.type)))
  if (answers || spread === true) return true
  if (facts === undefined && call.k === "libCall") return false
  // What a name was given does not matter here: a `void` is told by its type.
  const { receiver, args } = externalOperands(call as unknown as ExternalCall, types, () => undefined)
  return [...(receiver === undefined ? [] : [receiver]), ...args].some((operand) => isLost(operand) && operand.lost === "void")
}
