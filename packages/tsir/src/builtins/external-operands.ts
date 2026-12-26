/** What an external is applied to (T-P6-293; EL-COMP-013 §3).
 *
 * An `extCall` is one opaque Lean constant applied to its ENCODED operands, so two calls with equal encodings are equal. The
 * encoding drops details of a JavaScript value: every fraction is the one `JsNum.frac`, both zeros are `int 0` (ADR-EL-008),
 * a record has no key order, no undeclared key and no difference between an absent key and one that holds `undefined`, the
 * record of a variant has no tag (`{ k: "x", v: 1 }` and `{ k: "y", v: 1 }` are one structure), an
 * object has no identity and no frozen state (ADR-EL-012), a function has no text and one failure for all it cannot compute.
 * Two operands that differ only there may give two results, while Lean proves them equal. {@link externalOperands} judges
 * each operand of a call, whatever it is nested in, and answers one of five things for each detail its encoding drops:
 *
 *  - its type says it (the tag of a variant, which nil a field holds): it is part of the name of the constant, whatever the member
 *    does with the operand, so calls that differ in it call two constants ({@link typeSays}, for every operand and the result);
 *  - the member does not read it: {@link ROWS}, a listed fact with its ECMA-262 clause. Default deny: an operand no row
 *    speaks of is read in full (`all`), and so is every operand of a function that is not an ES member;
 *  - the program fixes it at the call (`(0.25).toFixed(2)`, the key order of an object literal): it is part of
 *    that name too ({@link JudgedOperand.fixed});
 *  - the run sees it (a fraction, a zero): the call leaves the model there, as the modelled operations do
 *    ({@link OperandCheck}, emitted by `packages/translate/src/external-operands.ts`);
 *  - otherwise the call has no value in the model (`lost`): the front end refuses it, and so does the translator.
 *
 * Pure over TSIR: no checker, no `node:` import. */
import { fieldValueType, unaliased, type RecordDecl, type TypeTable, type VariantTag } from "../decls.ts"
import type { TsirExpr, TsirTag, TsirType, TsirTypeDecl, TypeId } from "../schema.ts"
import { isUnknownType } from "../unknown.ts"
import { builtinCallOf } from "./catalogue.ts"
import { isDateValueType } from "./forms.ts"
import { arrayLikeOf, BUILTIN_FLOW_FACTS, functionOperand, givenLength, indexKey, isJsonScalar, isText } from "./flow-facts.ts"
import { isRegExpValueType } from "./regex.ts"

export type ExternalCall = Extract<TsirExpr, { readonly k: "extCall" }>

/** A detail the encoding of an operand drops and a run does not see. */
export type OperandLoss = "zeroSign" | "keys" | "object" | "code" | "uninterpreted"

/** How a member reads an operand. What the type of the operand says is in the constant's name for each of them, so a value that is
 * moved to a place of another type (`U` for the variant `X`) keeps it:
 *  - `carry`: it moves the value into its result, or hands it to a callback, and looks at nothing of its encoding;
 *  - `iterate`: it moves the elements of an iterable (`Array.from(xs)`), or those of an object literal read by index
 *    below its `length` (another object may have an index key its type does not declare); any other value is read in full;
 *  - `value`: as a number or a key, both zeros alike: ToIntegerOrInfinity (§7.1.5), ToInt32 and the like, SameValueZero
 *    (§7.2.11), IsStrictlyEqual (§7.2.15), or a function whose results at the two zeros are one value of the model;
 *  - `text`: through ToString (§7.1.17) or its JSON text: both zeros print `0` (§6.1.6.1.20 step 2), and the text of an array,
 *    a collection, a `Date` or a regular expression does not depend on which object it is or whether it is frozen;
 *  - `json`: as `text`, of an operand whose every object is exact;
 *  - `own`, `members`: the own keys of an exact object in their order, with their values moved, or which ones it has;
 *  - `entries`: the elements of an iterable of `[key, value]` pairs, each key through ToPropertyKey (§7.1.19), each value moved;
 *  - `all`: everything.
 *
 * An exact object has the keys of its type and no other (spec 007 R-Exact, `TSL-E305`, of the calls the catalogue's `reflects`
 * fact names: only their operands may be `json`, `own` or `members`). Its keys are then known when each is required, and their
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
  // §25.5.2: the text of a value (a zero is `0`, §25.5.2.2 step 9), an allow-list of keys, an integer indent.
  ["JSON#", "stringify", { args: ["json", "text", "value"] }],
  // §21.1.3.2, .3, .5, .6: both zeros print alike; an integer number of digits or a radix.
  ["Number#prototype.", "toExponential toFixed toPrecision toString", { receiver: "text", rest: "value" }],
  ["Number#prototype.", "valueOf", { receiver: "carry" }],
  // §21.1.2.2, .3, .4, .5: false for what is no number, and one answer for every fraction and for both zeros.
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
  // §21.3.2: each result at -0 is the result at 0, or the negative of it, which is the same value of the model. Not `atan2`
  // (π or -π for a negative x) and not `pow` (an infinity of either sign).
  ["Math#", "abs acos acosh asin asinh atan atanh cbrt ceil clz32 cos cosh exp expm1 f16round floor fround hypot imul log log10 log1p log2 max min round sign sin sinh sqrt tan tanh trunc", { rest: "value" }],
]
const ROWS: ReadonlyMap<string, Reads> = new Map(GROUPS.flatMap(([owner, members, reads]) => members.split(" ").map((member) => [`${owner}${member}`, reads] as const)))

/** The members {@link externalOperands} reads a row for (`Array#prototype.join`). */
export function externalOperandRows(): readonly string[] {
  return [...ROWS.keys()]
}

/** What the call does with an encoded operand before it applies the constant to it. Each check but `none` leaves the model at
 * a value whose encoding dropped something the member reads:
 *  - `num`: at a fraction (`nonIntegral`), and with `sign` at a zero (`signOfZero`);
 *  - `each`, `tuple`, `items`, `fields`, `option`, `map`, `set`, `sum`: at one held by the value. `items` is a list whose
 *    elements are written at the call, `fields` a record, `sum` a union of primitive members, `variant` a tagged union written as that variant, `pairs` a list of entries of
 *    which the keys are checked;
 *  - `calls`, `folds`, `compares`: where the callback leaves the model. Lean holds every callback that does as one failing
 *    function (`(x) => x * 0.25 > 1` and `(x) => x * 0.75 > 1` at 3), so the constant is applied to a callback only after it
 *    answered each call the member can make, with an answer the encoding holds (`answer`, for a member that reads it: a group key):
 *    one call for each element of `over`, the calls of a fold on its running results (`init`: its seed, an argument; `null`: the first
 *    element is one), or one for every pair of elements of the receiver (`compares`, the comparator of a sort, whose answer is a number
 *    the encoding must hold). `args` is what the callback takes of a call, position by position. `optional`: it may be absent. */
export type OperandCheck =
  | { readonly k: "none" }
  | { readonly k: "num"; readonly sign: boolean }
  | { readonly k: "each"; readonly elem: OperandCheck }
  | { readonly k: "items" | "tuple"; readonly items: readonly OperandCheck[] }
  | { readonly k: "fields"; readonly fields: readonly { readonly name: string; readonly check: OperandCheck }[] }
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
  | { readonly k: "members" | "indices"; readonly of: number; readonly keys: readonly { readonly name: string; readonly type: TsirType }[]; readonly elem: TsirType | null }
  | { readonly k: "matches"; readonly pattern: number; readonly all: boolean }
  | { readonly k: "once" }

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

/** The number an expression is, as the program writes it: a literal or its negation, or a value of a literal type.
 * `signed`: the sign of a zero is known; a literal type does not have it (`const z = -0` has the type `0`). */
function writtenNumber(expr: TsirExpr, type: TsirType): { readonly value: number; readonly signed: boolean } | undefined {
  if (expr.k === "lit" && typeof expr.value === "number") return { value: expr.value, signed: true }
  if (expr.k === "num" && expr.op === "neg" && expr.args[0]?.k === "lit" && typeof expr.args[0].value === "number") return { value: -expr.args[0].value, signed: true }
  return type.k === "lit" && typeof type.value === "number" ? { value: type.value, signed: false } : undefined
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

/** A value of `type` read as `use`. `held`: it is no operand itself but held by one, so whose object it is counts. */
function judgeType(type: TsirType, use: Operand, held: boolean, types: TypeTable, open: ReadonlySet<string> = new Set()): JudgedOperand {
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
    if (decl.k === "typeofUnion") return joined(decl.members.map((m) => judgeType(m, use, held, types, open)), (checks) => ({ k: "sum", union: decl.id, members: decl.members.map((m, i) => ({ type: m, check: checks[i]! })) }))
    return decl.k === "record" ? judgeRecord(decl, items, types, open) : { lost: "keys" }
  }
  const t = resolved.ty
  /** An array or a collection: `parts` are judged unless which object it is can be read. */
  const holder = (parts: readonly TsirType[], check: (checks: readonly OperandCheck[]) => OperandCheck): JudgedOperand => {
    // Moved elements; the own keys of an array are its indices.
    if (items === "iterate" || items === "own" || items === "members") return KEPT
    if (held && items !== "text" && items !== "json") return { lost: "object" }
    return joined(parts.map((part) => judgeType(part, items, true, types, open)), check)
  }
  // What is no iterable, or no object, is read in full by a member that expects one.
  const full = items === "iterate" || items === "own" || items === "members" || items === "entries" ? "all" : items
  switch (t.k) {
    case "num":
      return { check: { k: "num", sign: full === "all" } }
    case "lit":
      if (typeof t.value !== "number" || (Number.isInteger(t.value) && (t.value !== 0 || full !== "all"))) return KEPT
      return { check: { k: "num", sign: full === "all" } }
    case "str":
    case "bool":
    case "bigint":
    case "undef":
    case "null":
    case "void":
      return KEPT
    case "option":
      return joined([judgeType(t.some, use, held, types, open)], ([some]) => ({ k: "option", some: some!, none: t.none }))
    case "array": {
      const entry = items === "entries" ? types.resolve(t.elem) : undefined
      if (entry?.k === "type" && entry.ty.k === "tuple" && entry.ty.elems.length === 2) return joined([judgeType(entry.ty.elems[0]!, "text", true, types, open)], ([first]) => ({ k: "pairs", first: first! }))
      return holder([t.elem], ([elem]) => ({ k: "each", elem: elem! }))
    }
    case "tuple":
      return holder(t.elems, (checks) => ({ k: "tuple", items: checks }))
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

/** The keys a value of the record has and its structure does not: the tag of a variant, but for the key `told`. `undefined`: they are
 * not known. */
function tagsOf(record: RecordDecl, types: TypeTable, told: string | null = null): readonly VariantTag[] | undefined {
  const tags = types.variantTags(record.id)?.filter((tag) => tag.field !== told && record.fields.every((f) => f.name !== tag.field))
  // One key has one value.
  return tags === undefined || new Set(tags.map((tag) => tag.field)).size < tags.length ? undefined : tags
}

/** The tag of a variant as a key and its value, in the text of an object. */
const tagText = ({ field, tag }: VariantTag): string => `${JSON.stringify(field)}:${JSON.stringify(tag)}`

/** What `type` says of its values and their encoding does not have, as a text: which nil an absent value is (`null` and `undefined`
 * are one `Option`), the tag of a variant, a plain object where a `Map` has the same encoding, an empty tuple (as `undefined`, a
 * `Unit`), a rest parameter (one list), the class of a library value (one `TslValue`), each at its place in the type, whatever holds
 * it. Two values of one encoding whose types give one text are one value to JavaScript, as far as this file's other rules do not say
 * otherwise. `""`: the encoding has all the type says; `undefined`: what it says is not known.
 *
 * Fractions are not here: a run stops at each. The nils that the signature of the constant shows (`externals.ts` of the translator)
 * are left out, `shown`: those outside every declaration. A declaration is written once and named by its number after that, so
 * the text is as long as the type and ends for one that holds itself. */
export function typeSays(type: TsirType, types: TypeTable): string | undefined {
  /** The number of each declaration met; `null`: it says nothing. */
  const met = new Map<string, number | null>()
  class Unknown extends Error {}
  /** The parts of a holder, nothing when no part says anything. */
  const parts = (texts: readonly string[], text: (joined: string) => string): string => (texts.every((t) => t === "") ? "" : text(texts.join(",")))
  const says = (t: TsirType, shown: boolean): string => {
    switch (t.k) {
      case "null":
        return shown ? "" : "null"
      case "tuple":
        return t.elems.length === 0 ? "[]" : parts(t.elems.map((e) => says(e, shown)), (joined) => `[${joined}]`)
      case "array":
        return parts([says(t.elem, shown)], (joined) => `[${joined}]`)
      case "set":
        return parts([says(t.elem, shown)], (joined) => `set[${joined}]`)
      case "map": {
        const held = [says(t.key, shown), says(t.value, shown)]
        return t.plain === true ? `plain[${held.join(",")}]` : parts(held, (joined) => `map[${joined}]`)
      }
      case "option": {
        const some = says(t.some, shown)
        return t.none === "null" && !shown ? `null[${some}]` : parts([some], (joined) => `option[${joined}]`)
      }
      case "fn": {
        const held = [...t.params.map((p) => says(p, shown)), says(t.result, shown), t.throws === null ? "" : says(t.throws, shown)]
        return t.rest === true ? `rest[${held.join(",")}]` : parts(held, (joined) => `fn[${joined}]`)
      }
      case "lib":
        return `${JSON.stringify(t.model)}[${t.args.map((arg) => says(arg, false)).join(",")}]`
      case "opaque":
        return isDateValueType(t) || isRegExpValueType(t) || isUnknownType(t) ? "" : JSON.stringify(t.origin)
      case "ref":
        return declared(t.decl)
      default:
        return ""
    }
  }
  const declared = (id: string): string => {
    const known = met.get(id)
    if (known !== undefined) return known === null ? "" : `"${known}"`
    const number = met.size
    met.set(id, number)
    const decl = types.decl(id)
    if (decl === undefined) throw new Unknown()
    const text = declarationSays(decl)
    if (text === "") met.set(id, null)
    return text
  }
  const declarationSays = (decl: TsirTypeDecl): string => {
    switch (decl.k) {
      case "enum":
        return ""
      case "alias":
        return says(decl.target, false)
      case "typeofUnion":
        return parts(decl.members.map((m) => says(m, false)), (joined) => `[${joined}]`)
      // The value of a union has its tag; the record of the variant, what else it says.
      case "union":
        return parts(decl.variants.map((v) => { const own = recordSays(v.record, decl.tagField); return own === "" ? "" : `${JSON.stringify(v.tag)}:${own}` }), (joined) => `{${joined}}`)
      case "record":
        return recordSays(decl.id, null)
    }
  }
  /** `told`: the tag that the union the record is met in has. */
  const recordSays = (id: string, told: string | null): string => {
    const record = types.decl(id)
    const tags = record?.k === "record" ? tagsOf(record, types, told) : undefined
    if (record?.k !== "record" || tags === undefined) throw new Unknown()
    const fields = record.fields.flatMap((f) => { const text = says(fieldValueType(f), false); return text === "" ? [] : [`${JSON.stringify(f.name)}:${text}`] })
    return tags.length + fields.length === 0 ? "" : `{${[...tags.map(tagText), ...fields].join(",")}}`
  }
  try {
    return says(type, true)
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
 * one. The tag of a variant is a key too, which its structure does not have: the type says it ({@link typeSays}), but not its place. */
function judgeRecord(record: RecordDecl, use: OperandUse, types: TypeTable, open: ReadonlySet<string>): JudgedOperand {
  const { fields } = record
  if (use === "all") return { lost: "object" }
  if (use !== "json" && use !== "own" && use !== "members") return { lost: "keys" }
  const tags = tagsOf(record, types)
  // An absent key and one that holds `undefined` have one JSON text (§25.5.2.4 step 5).
  if (tags === undefined || (use !== "json" && fields.some((f) => f.optional)) || (use !== "members" && fields.length + tags.length > 1)) return { lost: "keys" }
  if (use !== "json") return KEPT
  return joined(fields.map((f) => judgeType(fieldValueType(f), use, true, types, open)), (checks) => ({ k: "fields", fields: fields.map((f, i) => ({ name: f.name, check: checks[i]! })) }))
}

/** The operand `expr`, which lands at `target` (the calling type of its position, or its own type), read as `use`. */
function judge(expr: TsirExpr, target: TsirType, use: Operand, held: boolean, types: TypeTable): JudgedOperand {
  const items = typeof use === "string" ? use : use.items
  if (use === "carry") return KEPT
  const own = unaliased(expr.type, { resolve: (id) => types.decl(id) })
  const written = writtenNumber(expr, own)
  if (written !== undefined) {
    if (!Number.isInteger(written.value)) return { check: NONE, fixed: String(written.value) }
    if (written.value !== 0 || items === "value" || items === "text" || items === "json") return KEPT
    return written.signed ? { check: NONE, fixed: Object.is(written.value, -0) ? "-0" : "0" } : { lost: "zeroSign" }
  }
  const landing = types.resolve(target)
  if (landing.k === "type" && landing.ty.k === "option" && (expr.k === "array" || expr.k === "object")) {
    const { some, none } = landing.ty
    return within(judge(expr, some, use, held, types), (check) => ({ k: "option", some: check, none }))
  }
  if (landing.k === "decl" && landing.decl.k === "union" && expr.k === "object") {
    const union = landing.decl
    const variant = union.variants.find((v) => v.record === expr.decl)
    if (variant !== undefined) return within(judge(expr, { k: "ref", decl: variant.record }, use, held, types), (check) => ({ k: "variant", union: union.id, tag: variant.tag, check }))
  }
  if (expr.k === "array" && items !== "iterate" && items !== "entries" && landing.k === "type" && (landing.ty.k === "array" || landing.ty.k === "tuple") && expr.items.every((item) => item.k === "item")) {
    // A list written here: nobody holds or froze it, and each element is judged as it is written.
    const at = landing.ty
    const parts = expr.items.map((item, i) => judge(item.value, at.k === "array" ? at.elem : (at.elems[i] ?? item.value.type), items, true, types))
    return joined(parts, (checks) => ({ k: at.k === "array" ? "items" : "tuple", items: checks }))
  }
  const reads = items === "json" || items === "text" || items === "value" ? items : items === "own" || items === "members" ? "carry" : "all"
  if (expr.k === "object" && landing.k === "decl" && landing.decl.k === "record" && landing.decl.id === expr.decl) {
    // A record written here: its keys, their order and its state are the literal's. A key its declaration does not have is the
    // tag of a variant, whose value the structure does not have either.
    const fields = new Map(landing.decl.fields.map((f) => [f.name, f] as const))
    const tags = new Map(tagsOf(landing.decl, types)?.map((tag) => [tag.field, tag] as const))
    if (expr.fields.some((f) => !fields.has(f.name) && !tags.has(f.name))) return { lost: "keys" }
    // Read by index (§23.1.2.1 step 7): ToLength of its `length` (§7.1.20), and the values at the indices below it, moved. The order of
    // the keys is not seen, and an index it does not have and one that holds `undefined` give one element.
    if (items === "iterate" && fields.has("length")) return joined(expr.fields.map((f) => (f.name === "length" ? judge(f.value, f.value.type, "value", true, types) : KEPT)), (checks) => ({ k: "fields", fields: expr.fields.map((f, i) => ({ name: f.name, check: checks[i]! })) }))
    const parts = expr.fields.map((f) => (fields.has(f.name) ? judge(f.value, fieldValueType(fields.get(f.name)!), reads, true, types) : KEPT))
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
    const indexed = record.fields.filter((field) => indexKey(field.name) !== undefined).map((field) => ({ name: field.name, type: fieldValueType(field) }))
    const length = givenLength(call.args[0]!)
    return calls(length === undefined ? { k: "indices", of: 0, keys: indexed, elem: elem(taken(passed)) } : { k: "members", of: 0, keys: Array.from({ length }, (_, at) => indexed.find((field) => field.name === String(at))!), elem: elem(taken(passed)) }, passed)
  }
  // What the operands decide. The first text of a replacer is the pattern itself; where a regular expression matches is not known.
  if (owner === "String" && (member === "replace" || member === "replaceAll") && isText(typeOf(call.args[0])!, decls)) return calls({ k: "matches", pattern: 0, all: member === "replaceAll" }, [{ operand: 0 }, "element", { operand: "receiver" }], "text")
  // A scalar answer is written as it is (§25.5.2.2); any other is visited, and the calls on what it holds are not known.
  if (owner === "JSON" && member === "stringify" && isJsonScalar(fn.result, decls)) return calls({ k: "once" }, ["emptyKey", { operand: 0 }], "json")
  return undefined
}

/** The operands of an external call, each judged: the receiver (at the payload of an optional chain) and the arguments at
 * the types they land at. Every one goes through {@link told}, whatever its member reads: what its type says is in the constant's
 * name, and what the type of the result says is, when it says something (`result`; a list of functions may be moved to a type whose
 * parameters say more than those of the operand). */
export function externalOperands(call: ExternalCall, types: TypeTable): { readonly receiver?: JudgedOperand; readonly args: readonly JudgedOperand[]; readonly result?: JudgedOperand } {
  const builtin = builtinCallOf(call)
  const instance = builtin?.ref.placement === "instance"
  const row = builtin === undefined ? undefined : ROWS.get(`${builtin.ref.owner}#${instance ? "prototype." : ""}${builtin.ref.member}`)
  // A sort with a comparator reads the elements through it alone.
  const compares = builtin?.row.facts.callbacks[0]?.params.join(" ") === "element element" && call.args[0]?.type.k === "fn"
  const reads: Reads | undefined = compares && row !== undefined ? { ...row, receiver: "carry" } : row
  const targets = BUILTIN_FLOW_FACTS.parameterTypes(call, types)
  // An operand of a member no row names is read for its identity and its state too.
  const held = reads === undefined
  const receiverType = call.receiver?.type
  const payload = receiverType?.k === "option" ? receiverType.some : receiverType
  const receiver = call.receiver === undefined || payload === undefined ? undefined : call.receiver.type === payload ? judge(call.receiver, payload, reads?.receiver ?? "all", held, types) : judgeType(payload, reads?.receiver ?? "all", held, types)
  const argument = (arg: TsirExpr, i: number): JudgedOperand => {
    if (functionOperand(arg.type, { resolve: (id) => types.decl(id) }) !== undefined) {
      const check = callbackCheck(call, i, targets?.[i], types)
      if (check !== undefined) return { check }
      // A function a member calls is no value it only carries, whatever the row says of its position.
      if (builtin === undefined || builtin.row.facts.callbacks.some((flow) => flow.arg === i)) return { lost: "code" }
    }
    return judge(arg, targets?.[i] ?? arg.type, reads?.args?.[i] ?? reads?.rest ?? "all", held, types)
  }
  const args = call.args.map((arg, i) => told(argument(arg, i), targets?.[i] ?? arg.type, types))
  const result = told(KEPT, call.type, types)
  return { ...(receiver === undefined ? {} : { receiver: told(receiver, payload!, types) }), args, ...(result === KEPT ? {} : { result }) }
}
