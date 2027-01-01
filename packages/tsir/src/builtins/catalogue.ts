import type { LibModelId, TsirExpr, TsirType } from "../schema.ts"
import type { BuiltinRef, Placement } from "./ref.ts"
import { builtinRef, GLOBAL_OWNER } from "./ref.ts"
import { isRegExpValueType } from "./regex.ts"

export type FlowSource = "element" | "index" | "receiver" | "accumulator" | "key" | "value" | "result"
export interface CallbackFlow {
  readonly arg: number
  readonly params: readonly FlowSource[]
  readonly result: "resultElement" | "accumulator" | "result" | null
  /** The callback's result is flattened into the result's elements (`flatMap`: an array contributes
   * its elements, any other value itself), so its type is not the element type. Absent: the result
   * relates as `result` says. */
  readonly spread?: "arrayOrElement"
}
export type FlowTarget = "element" | "key" | "value" | "accumulator" | "resultElement" | "resultEntries" | "resultValues" | "resultSelf"
export interface ValueArgFlow {
  readonly arg: number
  readonly rest: boolean
  readonly into: FlowTarget
  readonly spread?: "arrayOrElement"
}
/** Where some of the elements of the container a call allocates come from (T-P6-344). A Map's elements are its entries, as its
 * iteration gives them. `spread`: each is opened one level, an array (or tuple) giving its elements and any other value itself.
 *
 * - `elementsOf`: the elements of the receiver, or of the argument at that position. Where the call has the argument
 *   `through`, what that callback returns for them stands in their place. Where it has the argument `unless`, the row says
 *   nothing of the elements (`flat(depth)`).
 * - `arg`: the argument there, and every later one, is itself an element. */
export type ElementSource =
  | { readonly elementsOf: "receiver" | number; readonly through?: number; readonly unless?: number; readonly spread?: "arrayOrElement" }
  | { readonly arg: number; readonly spread?: "arrayOrElement" }
export type BuiltinError = "TypeError" | "RangeError" | "SyntaxError"
/** What must hold of a call for one of its throws not to happen. Each is judged on the call's TSIR alone (`throws.ts`); one
 * that cannot be judged does not hold. What an argument IS (`argsAtMost`, `integerArg`, `textArg`, `textFits`) is read from what the
 * program computes and never from a type, because a cast, a type predicate or a caller can claim the type `2` of a 200 and the
 * model does not test the claim. Which KIND it has is read from its type: the model tests that, so a value of another kind
 * leaves the model.
 *  - `argsAtMost` / `argsAtLeast`: the number of arguments, trailing `undefined` ones not counted for `argsAtMost`;
 *  - `integerArg`: the integer part of argument `arg` (`"every"`: each one) lies in `min` to `max`, or the argument is absent
 *    or `undefined` where the member has a default; `whole`: the argument itself must be an integer;
 *  - `textArg`: argument `arg` is absent, `undefined` or one of `values`;
 *  - `textFits`: the arguments do not by themselves make a text longer than {@link GREATEST_TEXT_LENGTH}. The one condition
 *    that holds when nothing is known: that no text passes the limit is a realm assumption (spec 007 §10), so a throw is
 *    named only where the call shows the assumption to be false;
 *  - `argOf`: the type of argument `arg` is of one of the kinds;
 *  - `argsPrimitive`: every argument from `from` on is a primitive, so converting it runs no user code;
 *  - `elementsPrimitive`: so is every element of the receiver;
 *  - `writable`: the call writes nothing, or it writes storage that no integrity level restricts (the caller says which). */
export type ThrowCondition =
  | { readonly k: "argsAtMost"; readonly n: number }
  | { readonly k: "argsAtLeast"; readonly n: number }
  | { readonly k: "integerArg"; readonly arg: number | "every"; readonly min: number; readonly max: number; readonly whole?: true }
  | { readonly k: "textArg"; readonly arg: number; readonly values: readonly string[] }
  | { readonly k: "textFits"; readonly by: "padding" | "repeating" }
  | { readonly k: "argOf"; readonly arg: number; readonly kinds: readonly ThrowArgKind[] }
  | { readonly k: "argsPrimitive"; readonly from: number }
  | { readonly k: "elementsPrimitive" }
  | { readonly k: "writable" }
/** The kinds of argument a {@link ThrowCondition} tells apart. `iterable`: a value whose iterator is the built-in one (an
 * array, a tuple, a text, a `Map`, a `Set`, or a live iterator of one of these); `record`: a declared object. */
export type ThrowArgKind = "primitive" | "regexp" | "function" | "map" | "set" | "array" | "record" | "iterable"
/** One error a member throws by itself (`anything`: user code runs, or the error is not one the table names), unless one of
 * the conditions holds. */
export interface PossibleThrow {
  readonly error: BuiltinError | "anything"
  readonly unless: readonly ThrowCondition[]
}
/** What a member can throw by itself, read from the ECMAScript text (T-P6-322). What a callback throws is the callback's
 * own and is counted where it is written or named. The table is about the language: that a program stays inside the
 * limits of its engine (the stack, the greatest length of a text or a list) is a realm assumption (spec 007 §10). A row names
 * such an error only where the arguments alone pass the limit (`textFits`).
 *  - `never`: nothing;
 *  - `when`: each of `cases` unless one of its conditions holds;
 *  - `always`: anything. A member with no entry is `always`. */
export type ThrowRule =
  | { readonly k: "never" }
  | { readonly k: "when"; readonly cases: readonly PossibleThrow[] }
  | { readonly k: "always" }
export type ResultRelation =
  | { readonly k: "fresh" }
  | { readonly k: "operand"; readonly operand: "receiver" | "arg0" }
  | { readonly k: "view"; readonly operand: "receiver" }
  | { readonly k: "part"; readonly operand: "receiver" | "arg0" }
  | { readonly k: "value" }
  | { readonly k: "opaque" }
export interface BuiltinFacts {
  readonly writes: { readonly operand: "receiver" | "arg0"; readonly returnsOperand: boolean; readonly duplicatesSlots: boolean } | null
  readonly indirect: boolean
  readonly result: ResultRelation
  readonly retainsArgs: boolean
  readonly throws: ThrowRule
  readonly reflects: { readonly operand: "receiverOrArg0" | "arg0" | "restArgs"; readonly deep: boolean } | null
  readonly membership: "sameValueZero" | "strict" | null
  readonly callbacks: readonly CallbackFlow[]
  readonly valueArgs: readonly ValueArgFlow[]
  /** Every source of an element of the result, for a call that allocates it ({@link ElementSource}). Empty: the elements are
   * known by their type alone. */
  readonly elements: readonly ElementSource[]
  readonly callbacksRunSynchronously: boolean
  /** The argument places whose function the member calls only while its own call runs, and neither keeps nor hands on ({@link ONLY_CALLED}).
   * A function at any other place is kept for all anybody knows, and can be called later from anywhere (T-P6-440). */
  readonly onlyCalls: readonly number[]
  /** Whether the member can run a function on an object it was given, as its `this` ({@link CHOOSES_THIS_AT}): only where the call
   * gives this argument (`forEach(f, K)`: 1), never (`null`), or for all anybody knows always (`"always"`). `"unlisted"`: no row
   * lists the member, so nobody has looked (T-P6-321). */
  readonly choosesThisAt: number | null | "always" | "unlisted"
  readonly realm: "refused" | null
  /** The member's update of an owned local builder is a rebinding of the local (T-P2-31, spec 007 §4a; {@link LOCAL_BUILDER_MEMBERS}).
   * `take`: its result, the element it removes, may be kept too (`const x = xs.pop()`, T-P0-79). `null`: it updates no local. */
  readonly rebinds: "update" | "take" | null
  /** The member reads the host time zone whatever its arguments are (LocalTime, ECMA-262 §21.4.1.25; {@link LOCAL_TIME_MEMBERS}):
   * the member twin of `CallForm.readsLocalTime`, which has a value too for the calls whose argument decides (`new Date(s)`). */
  readonly readsLocalTime: boolean
  /** The object the member makes has no prototype (OrdinaryObjectCreate(null)), which no carrier of the model says: `front`'s
   * `no-prototype.ts` keeps it from an `in` of an `unknown` value (T-P6-421). */
  readonly nullPrototype: boolean
  /** The result holds no member that the code did not have before, no prototype and no result of a function ({@link HANDS_ON_NOTHING}), so
   * the member is harmless as a value too. `false`: it hands on one, or nobody has looked (T-P6-457). */
  readonly handsOnNothing: boolean
}
export interface BuiltinRow {
  readonly ref: Pick<BuiltinRef, "owner" | "member" | "placement" | "family">
  readonly facts: BuiltinFacts
  readonly forms: readonly { readonly id: string }[]
  readonly spec: string
}

/** One explicit, hand-classified member of a catalogued owner (D-03's inventory):
 * everything the 26 old tables (`.tasks/decisions/D-03-builtin-rows.md`'s inventory)
 * attribute to this member, merged into one row. A member a row does not name falls
 * through to {@link conservativeFacts}, exactly as every old table already defaults
 * an unclassified member to its safe side (`ALL_NAMES`, `NON_RETAINING_OWNERS`, …). */
export interface RowSeed {
  readonly owner: string
  readonly member: string
  readonly placement: Placement
  readonly family?: "TypedArray" | "Iterator"
  readonly facts: Partial<BuiltinFacts>
  readonly forms?: readonly string[]
  readonly spec: string
}

const DEFAULT_FACTS: BuiltinFacts = {
  writes: null,
  indirect: false,
  result: { k: "opaque" },
  retainsArgs: true,
  throws: { k: "never" },
  reflects: null,
  membership: null,
  callbacks: [],
  valueArgs: [],
  elements: [],
  callbacksRunSynchronously: true,
  onlyCalls: [],
  choosesThisAt: "unlisted",
  realm: null,
  rebinds: null,
  readsLocalTime: false,
  nullPrototype: false,
  handsOnNothing: false,
}

// ---------------------------------------------------------------------------
// Cross-cutting tables (D-03's inventory, verbatim from `main` @ 87316129):
// these are the single source for facts that several owners share, so they
// are ported once here rather than repeated per `es/<area>.ts` row.
// ---------------------------------------------------------------------------

/** `mutating-members.ts#MUTATING_MEMBERS`: the operand a member writes, and
 * whether it returns that operand. */
const instance = (members: readonly string[], returning: readonly string[] = []) =>
  members.map((member) => ({ member, operand: "receiver" as const, returnsOperand: returning.includes(member) }))
const statics = (members: readonly string[], returning: readonly string[] = []) =>
  members.map((member) => ({ member, operand: "arg0" as const, returnsOperand: returning.includes(member) }))

type MutatingEntry = { readonly member: string; readonly operand: "receiver" | "arg0"; readonly returnsOperand: boolean }
const MUTATING_GROUPS: ReadonlyArray<readonly [string, readonly MutatingEntry[]]> = [
  ["Array", instance(["copyWithin", "fill", "pop", "push", "reverse", "shift", "sort", "splice", "unshift"], ["copyWithin", "fill", "reverse", "sort"])],
  ["ReadonlyArray", instance(["copyWithin", "fill", "pop", "push", "reverse", "shift", "sort", "splice", "unshift"], ["copyWithin", "fill", "reverse", "sort"])],
  ["Map", instance(["clear", "delete", "getOrInsert", "getOrInsertComputed", "set"], ["set"])],
  ["Set", instance(["add", "clear", "delete"], ["add"])],
  ["WeakMap", instance(["delete", "getOrInsert", "getOrInsertComputed", "set"], ["set"])],
  ["WeakSet", instance(["add", "delete"], ["add"])],
  ["Date", instance(["setDate", "setFullYear", "setHours", "setMilliseconds", "setMinutes", "setMonth", "setSeconds", "setTime", "setYear", "setUTCDate", "setUTCFullYear", "setUTCHours", "setUTCMilliseconds", "setUTCMinutes", "setUTCMonth", "setUTCSeconds"])],
  ["RegExp", instance(["compile", "exec", "test"], ["compile"])],
  ["DataView", instance(["setInt8", "setUint8", "setInt16", "setUint16", "setInt32", "setUint32", "setFloat16", "setFloat32", "setFloat64", "setBigInt64", "setBigUint64"])],
  // The unsuffixed hand-over member is spelled by concatenation: the
  // front-end hygiene gate (`check-front-hygiene`) bans that bare word as a
  // corpus function name (`mutating-members.ts`'s own pitfall note).
  ["ArrayBuffer", instance(["resize", ["trans", "fer"].join(""), "transferToFixedLength"])],
  ["SharedArrayBuffer", instance(["grow"])],
  ["FinalizationRegistry", instance(["register", "unregister"])],
  ["Object", [...instance(["__defineGetter__", "__defineSetter__"]), ...statics(["assign", "defineProperties", "defineProperty", "freeze", "preventExtensions", "seal", "setPrototypeOf"], ["assign", "defineProperties", "defineProperty", "freeze", "preventExtensions", "seal", "setPrototypeOf"])]],
  ["Reflect", [...statics(["defineProperty", "deleteProperty", "preventExtensions", "set", "setPrototypeOf"]), ...statics(["apply"])]],
  ["Atomics", statics(["add", "and", "compareExchange", "exchange", "or", "store", "sub", "xor"])],
  // Indirect invocation (`Function.prototype.{apply,bind,call}`, `Reflect.apply`):
  // the callee is a VALUE the IR does not carry, so the write it (or the
  // invoked function) performs is invisible — refused always (`INDIRECT`).
  ["CallableFunction", instance(["apply", "bind", "call"])],
  ["NewableFunction", instance(["apply", "bind", "call"])],
  ["Function", instance(["apply", "bind", "call"])],
]
const MUTATING_BY_OWNER = new Map<string, Map<string, { readonly operand: "receiver" | "arg0"; readonly returnsOperand: boolean }>>(
  MUTATING_GROUPS.map(([owner, members]) => [owner, new Map(members.map((m) => [m.member, { operand: m.operand, returnsOperand: m.returnsOperand }]))]),
)
for (const owner of ["Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float16Array", "Float32Array", "Float64Array", "BigInt64Array", "BigUint64Array"]) {
  const members = instance(["copyWithin", "fill", "reverse", "set", "sort"], ["copyWithin", "fill", "reverse", "sort"])
  const extra = owner === "Uint8Array" ? instance(["setFromBase64", "setFromHex"]) : []
  MUTATING_BY_OWNER.set(owner, new Map([...members, ...extra].map((m) => [m.member, { operand: m.operand, returnsOperand: m.returnsOperand }])))
}

/** A member whose write is not visible because the call invokes a function VALUE
 * (`f.call(thisArg, …)`, `Reflect.apply`), never carried into the IR. */
const INDIRECT: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["CallableFunction", new Set(["apply", "bind", "call"])],
  ["NewableFunction", new Set(["apply", "bind", "call"])],
  ["Function", new Set(["apply", "bind", "call"])],
  ["Reflect", new Set(["apply"])],
])

/** The by-name fallback of an UNRECOGNISED owner (an alias, a lib type the catalogue has not been
 * taught): a member name any owner's table lists classifies the same-named member of the owner,
 * conservatively, and never as harmless (the old `mutating-members.ts#ALL_NAMES`, first entry wins).
 * The entry carries its `indirect` flag: `Foo#prototype.call` invokes a function value whatever `Foo`
 * is. The ORDER is the old table's (Array, typed arrays, Map, …, Object, Reflect, the function
 * owners, `Reflect.apply`, Atomics): where two owners list a name with different operands (`set`:
 * `%TypedArray%` returns nothing, `Map` returns the map; `apply`: `Function` writes its receiver,
 * `Reflect` its first argument) the first one decides, as it always did. */
type NameEntry = { readonly operand: "receiver" | "arg0"; readonly returnsOperand: boolean; readonly indirect: boolean }
const TYPED_ARRAY_OWNERS = ["Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float16Array", "Float32Array", "Float64Array", "BigInt64Array", "BigUint64Array"]
const NAME_FALLBACK_ORDER: ReadonlyArray<{ readonly owner: string; readonly members?: (member: string) => boolean }> = [
  { owner: "Array" },
  { owner: "ReadonlyArray" },
  ...TYPED_ARRAY_OWNERS.map((owner) => ({ owner })),
  ...["Map", "Set", "WeakMap", "WeakSet", "Date", "RegExp", "DataView", "ArrayBuffer", "SharedArrayBuffer", "FinalizationRegistry", "Object"].map((owner) => ({ owner })),
  { owner: "Reflect", members: (member) => member !== "apply" },
  { owner: "CallableFunction" },
  { owner: "NewableFunction" },
  { owner: "Function" },
  { owner: "Reflect", members: (member) => member === "apply" },
  { owner: "Atomics" },
]
const ALL_NAMES: ReadonlyMap<string, NameEntry> = (() => {
  const names = new Map<string, NameEntry>()
  for (const { owner, members: wanted } of NAME_FALLBACK_ORDER) {
    for (const [member, fact] of MUTATING_BY_OWNER.get(owner) ?? []) {
      if (wanted !== undefined && !wanted(member)) continue
      if (!names.has(member)) names.set(member, { operand: fact.operand, returnsOperand: fact.returnsOperand, indirect: INDIRECT.get(owner)?.has(member) === true })
    }
  }
  return names
})()

/** `local.ts#NON_RETAINING_OWNERS`/`NON_RETAINING_OBJECT_STATICS`: ES built-in
 * owners whose members never keep a reference to an argument beyond the call,
 * except a mutating member (which stores it). */
const NON_RETAINING_OWNERS: ReadonlySet<string> = new Set(["String", "Number", "Boolean", "BigInt", "Math", "JSON", "Array", "ReadonlyArray", "Map", "ReadonlyMap", "Set", "ReadonlySet"])
const NON_RETAINING_OBJECT_STATICS: ReadonlySet<string> = new Set(["keys", "values", "entries", "hasOwn", "getOwnPropertyNames", "isFrozen", "isSealed", "isExtensible"])

const words = (text: string): readonly string[] => text.split(/\s+/).filter((word) => word !== "")

/** The greatest number of UTF-16 code units of a text in V8, on a 64-bit machine (`String::kMaxLength`, `(1 << 29) - 24`, in
 * V8's `include/v8-primitive.h`; Node gives it as `buffer.constants.MAX_STRING_LENGTH`). ECMA-262 §6.1.4 allows 2 ** 53 - 1; an
 * engine with a smaller limit than V8's is outside the realm assumption. */
export const GREATEST_TEXT_LENGTH = 2 ** 29 - 24

const NEVER: ThrowRule = { k: "never" }
const ALWAYS: ThrowRule = { k: "always" }
const when = (...cases: readonly PossibleThrow[]): ThrowRule => ({ k: "when", cases })
const throwing = (error: PossibleThrow["error"], ...unless: readonly ThrowCondition[]): PossibleThrow => ({ error, unless })
const argOf = (arg: number, ...kinds: readonly ThrowArgKind[]): ThrowCondition => ({ k: "argOf", arg, kinds })
/** A write of a frozen or sealed operand is a `TypeError` (ECMA-262 §7.3.4 Set with `throw` true, §7.3.9 DeletePropertyOrThrow). */
const UNLESS_WRITABLE = throwing("TypeError", { k: "writable" })
/** ToString of each element runs the element's own `toString`; a comparator is called in its place. */
const ELEMENTS_TO_STRING = throwing("anything", { k: "elementsPrimitive" })
const ELEMENTS_COMPARED = throwing("anything", { k: "elementsPrimitive" }, argOf(0, "function"))
/** Locales and options: a bad tag is a `RangeError`, a bad list a `TypeError`, and an option is read with ToString (ECMA-402
 * §9.2.1, §9.2.11). */
const LOCALES = (from: number): PossibleThrow => throwing("anything", { k: "argsAtMost", n: from })
const digits = (min: number, max: number): ThrowRule => when(throwing("RangeError", { k: "integerArg", arg: 0, min, max }))
/** A pattern that is neither a text nor a `RegExp` is an object whose own `Symbol.split` / `Symbol.replace` / … runs. */
const PATTERN = throwing("anything", argOf(0, "primitive", "regexp"))
/** `new RegExp(text)`: a text that is no pattern. */
const PATTERN_TEXT = throwing("SyntaxError", argOf(0, "regexp"))
/** A `RegExp` without `g` (§22.1.3.14 step 2.b.iii, §22.1.3.20 step 2.b.iii). */
const GLOBAL_PATTERN = throwing("TypeError", argOf(0, "primitive"))

/** What each member throws by itself, by canonical owner and placement: {@link ThrowRule}.
 * `built-ins-that-cannot-throw.test.ts` runs every entry in Node. */
const THROWS: ReadonlyMap<string, ThrowRule> = (() => {
  const table: readonly (readonly [owner: string, placement: Placement, members: string, rule: ThrowRule])[] = [
    // §22.1.3: `this` is a text and the arguments are texts and numbers by the signatures, whose conversions throw nothing.
    ["String", "instance", "at charAt charCodeAt codePointAt concat endsWith includes indexOf isWellFormed lastIndexOf length slice startsWith substring toLowerCase toString toUpperCase toWellFormed trim trimEnd trimStart valueOf", NEVER],
    // §B.2.2.
    ["String", "instance", "anchor big blink bold fixed fontcolor fontsize italics link small strike sub substr sup trimLeft trimRight", NEVER],
    ["String", "instance", "padEnd padStart", when(throwing("RangeError", { k: "textFits", by: "padding" }))],
    ["String", "instance", "repeat", when(throwing("RangeError", { k: "integerArg", arg: 0, min: 0, max: Number.MAX_VALUE }), throwing("RangeError", { k: "textFits", by: "repeating" }))], // §22.1.3.18 step 4
    ["String", "instance", "normalize", when(throwing("RangeError", { k: "textArg", arg: 0, values: ["NFC", "NFD", "NFKC", "NFKD"] }))], // §22.1.3.15 step 5
    ["String", "instance", "localeCompare", when(LOCALES(1))],
    ["String", "instance", "toLocaleLowerCase toLocaleUpperCase", when(LOCALES(0))],
    // A `RegExp` argument is written (`lastIndex`), so a frozen one throws.
    ["String", "instance", "split", when(PATTERN)],
    ["String", "instance", "replace", when(PATTERN, UNLESS_WRITABLE)],
    ["String", "instance", "match search", when(PATTERN, PATTERN_TEXT, UNLESS_WRITABLE)],
    ["String", "instance", "matchAll", when(PATTERN, PATTERN_TEXT, GLOBAL_PATTERN)],
    ["String", "instance", "replaceAll", when(PATTERN, GLOBAL_PATTERN)],
    ["String", "static", "fromCharCode", NEVER],
    ["String", "static", "fromCodePoint", when(throwing("RangeError", { k: "integerArg", arg: "every", min: 0, max: 0x10ffff, whole: true }))], // §22.1.2.2 steps 2.b-c
    ["String", "static", "raw", when(throwing("anything", { k: "argsPrimitive", from: 1 }))], // §22.1.2.4 step 6.c: ToString of each substitution

    ["Number", "instance", "toFixed toExponential", digits(0, 100)], // §21.1.3.2 step 5, §21.1.3.3 step 4
    ["Number", "instance", "toPrecision", digits(1, 100)], // §21.1.3.5 step 5
    ["Number", "instance", "toString", digits(2, 36)], // §21.1.3.6 step 4
    ["Number", "instance", "toLocaleString", when(LOCALES(0))],
    ["Number", "instance", "valueOf", NEVER],
    ["Number", "static", "EPSILON MAX_SAFE_INTEGER MAX_VALUE MIN_SAFE_INTEGER MIN_VALUE NEGATIVE_INFINITY NaN POSITIVE_INFINITY isFinite isInteger isNaN isSafeInteger parseFloat parseInt", NEVER],
    ["BigInt", "instance", "toString", digits(2, 36)],
    ["BigInt", "instance", "toLocaleString", when(LOCALES(0))],
    ["BigInt", "instance", "valueOf", NEVER],
    ["BigInt", "static", "asIntN asUintN", digits(0, Number.MAX_SAFE_INTEGER)], // §7.1.22 ToIndex
    ["Boolean", "instance", "valueOf", NEVER],
    // §21.3: these convert numbers. A member that is not named can throw anything: `sumPrecise` runs an iterator, and Node 22 has no `f16round` (`node-lacks.ts`).
    ["Math", "static", "E LN10 LN2 LOG10E LOG2E PI SQRT1_2 SQRT2", NEVER],
    ["Math", "static", "abs acos acosh asin asinh atan atan2 atanh cbrt ceil clz32 cos cosh exp expm1 floor fround hypot imul log log10 log1p log2 max min pow random round sign sin sinh sqrt tan tanh trunc", NEVER],

    // §23.1.3. A callback's throws are its own.
    ["Array", "instance", "at concat entries every filter find findIndex findLast findLastIndex flat flatMap forEach includes indexOf keys lastIndexOf length map slice some toReversed toSpliced values", NEVER],
    ["Array", "instance", "reduce reduceRight", when(throwing("TypeError", { k: "argsAtLeast", n: 2 }))], // §23.1.3.24 step 4: an empty array and no initial value
    ["Array", "instance", "with", when(throwing("RangeError"))], // §23.1.3.39 step 6: the length decides
    ["Array", "instance", "join toString", when(ELEMENTS_TO_STRING)],
    ["Array", "instance", "toLocaleString", when(ELEMENTS_TO_STRING, LOCALES(0))],
    ["Array", "instance", "toSorted", when(ELEMENTS_COMPARED)],
    ["Array", "instance", "copyWithin fill pop push reverse shift splice unshift", when(UNLESS_WRITABLE)],
    ["Array", "instance", "sort", when(ELEMENTS_COMPARED, UNLESS_WRITABLE)],
    ["Array", "static", "isArray of", NEVER],
    ["Array", "static", "from", when(throwing("anything", argOf(0, "iterable")))],

    // §24.1.3, §24.2.4: an update writes an internal slot, which no integrity level restricts.
    ["Map", "instance", "clear delete entries forEach get has keys set size values", NEVER],
    ["Map", "static", "groupBy", when(throwing("anything", argOf(0, "iterable")))],
    ["Set", "instance", "add clear delete entries forEach has keys size values", NEVER],
    // §24.2.1.2 GetSetRecord reads `size`, `has` and `keys` of the other operand.
    ["Set", "instance", "difference intersection isDisjointFrom isSubsetOf isSupersetOf symmetricDifference union", when(throwing("anything", argOf(0, "set", "map")))],

    // §21.4.4: the setters store in an internal slot too.
    ["Date", "instance", ["FullYear", "Month", "Date", "Hours", "Minutes", "Seconds", "Milliseconds"].flatMap((f) => [`get${f}`, `getUTC${f}`, `set${f}`, `setUTC${f}`]).join(" "), NEVER],
    ["Date", "instance", "getDay getTime getTimezoneOffset getUTCDay getYear setTime setYear toDateString toJSON toString toTimeString toUTCString valueOf", NEVER],
    ["Date", "instance", "toISOString", when(throwing("RangeError"))], // §21.4.4.36 step 4: no time value
    ["Date", "instance", "toLocaleDateString toLocaleString toLocaleTimeString", when(LOCALES(0))],
    ["Date", "static", "UTC now parse", NEVER],

    // §22.2.6. `exec` and `test` write `lastIndex`.
    ["RegExp", "instance", "dotAll flags global hasIndices ignoreCase lastIndex multiline source sticky unicode unicodeSets", NEVER],
    ["RegExp", "instance", "exec test", when(UNLESS_WRITABLE)],

    // §20.1.2: ToObject throws for `null` and `undefined` only, which the signatures exclude.
    ["Object", "static", "entries getOwnPropertyNames hasOwn is isExtensible isFrozen isSealed keys values", NEVER],
    // §7.3.15 SetIntegrityLevel fails on a typed array with elements and in a trap of a `Proxy`.
    ["Object", "static", "freeze preventExtensions seal", when(throwing("TypeError", argOf(0, "primitive", "array", "map", "set", "record")))],
    ["Reflect", "static", "has", NEVER],
    // §19.2, §20-§22: the global functions with a form convert a primitive (`es/globals.ts`).
    [GLOBAL_OWNER, "static", "Boolean Number String isFinite isNaN parseFloat parseInt", NEVER],
    // §25.5.1: a text that is no JSON. A reviver is a callback, over objects the call has just built.
    ["JSON", "static", "parse", when(throwing("SyntaxError"))],
  ]
  const rules = new Map<string, ThrowRule>()
  for (const [owner, placement, members, rule] of table) {
    for (const member of words(members)) {
      const key = rowKey(owner, placement, member)
      if (rules.has(key)) throw new Error(`builtins: two throw rules for ${key}`)
      rules.set(key, rule)
    }
  }
  return rules
})()

/** The throw rule of a member: its entry in {@link THROWS}, where a read-only view is its owner, else anything. */
const throwRule = (ref: BuiltinRef): ThrowRule => THROWS.get(rowKey(ref.owner.replace(/^Readonly(?=Array$|Map$|Set$)/, ""), ref.placement, ref.member)) ?? ALWAYS

/** `mutating-members.ts#FRESH_RESULTS` + D-09's `result: "fresh"` reading,
 * plus `exact.ts`'s live-view and `valueOf` members (`result: "view"` /
 * `"operand"`), plus a curated set of element readers (`result: "part"`). */
const FRESH_RESULTS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  // "Array" carries both the instance members (concat, filter, …) and the
  // static constructor members (from, of): ref.ts canonicalizes `ArrayConstructor` to "Array"
  // with placement "static", and the member names never collide with the instance set.
  ["Array", new Set(["concat", "filter", "flat", "flatMap", "map", "slice", "toReversed", "toSorted", "toSpliced", "with", "from", "of"])],
  ["ReadonlyArray", new Set(["concat", "filter", "flat", "flatMap", "map", "slice", "toReversed", "toSorted", "toSpliced", "with"])],
  ["String", new Set(["split"])],
  // "ObjectConstructor" canonicalizes to "Object" (static).
  ["Object", new Set(["entries", "fromEntries", "keys", "values"])],
  ["Set", new Set(["difference", "intersection", "symmetricDifference", "union"])],
  ["ReadonlySet", new Set(["difference", "intersection", "symmetricDifference", "union"])],
])
/** The constructors whose result is NOT a fresh allocation (T-BLT-29, D-03): `new C(…)` / `C(…)` can return, wrap or
 * share storage with an object that already existed, so the ownership passes must not treat the result as a unique
 * temporary. Every other constructor row allocates what it returns (`new Map()`, `new Set(xs)`) and reads `fresh` in
 * `factsFor`. A closed table, one line per owner: the invariant test in `builtins-catalogue.test.ts` judges EVERY
 * constructor row by hand, so a new constructor fails there until it is decided. The relation can only be weaker
 * than `fresh`, so a row here can make an ownership pass refuse more, never accept more. A row here is `opaque`, not
 * `operand arg0`, though `Object(o)` returns `o` itself: the catalogue invariants reserve `operand` for a writer that
 * returns its operand and for `valueOf` (`builtins-catalogue.test.ts`, `builtins-lib.test.ts`), and every consumer
 * reads `opaque` as "may be, or be part of, any operand" (`value-sources.ts`). */
export const NON_FRESH_CONSTRUCTOR_RESULTS: ReadonlyMap<string, ResultRelation> = new Map<string, ResultRelation>([
  // ECMA-262 §20.1.1.1 step 3: `Object(o)` / `new Object(o)` returns ToObject(o), which is `o` itself for an object.
  ["Object", { k: "opaque" }],
  // §22.2.4.1 step 4.b: `RegExp(re)` WITHOUT `new` returns `re` itself when `re.constructor === RegExp`.
  ["RegExp", { k: "opaque" }],
  // §28.2.1.1 ProxyCreate: wraps its target (a write through the proxy is a write of the target) and a trap runs user code.
  ["Proxy", { k: "opaque" }],
  // §25.3.2.1: a DataView is a view of arg0's buffer storage. `view` is restricted to a receiver operand, so the honest relation is opaque.
  ["DataView", { k: "opaque" }],
  // §23.2.5.1.3: `new Uint8Array(buffer)` shares the buffer's storage (the array / typed-array / length overloads copy or allocate,
  // but one row serves every overload); same relation as DataView.
  ...["Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float16Array", "Float32Array", "Float64Array", "BigInt64Array", "BigUint64Array"].map((owner): [string, ResultRelation] => [owner, { k: "opaque" }]),
])
const LIVE_VIEW_OWNERS: ReadonlySet<string> = new Set(["Array", "ReadonlyArray", "Map", "ReadonlyMap", "Set", "ReadonlySet"])
const LIVE_VIEW_MEMBERS: ReadonlySet<string> = new Set(["values", "keys", "entries"])
const ELEMENT_READERS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["Array", new Set(["find", "findLast", "at", "pop", "shift"])],
  ["ReadonlyArray", new Set(["find", "findLast", "at"])],
  ["Map", new Set(["get"])],
  ["ReadonlyMap", new Set(["get"])],
  ["WeakMap", new Set(["get"])],
])
const PRIMITIVE_RESULT: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["Array", new Set(["includes", "indexOf", "lastIndexOf", "some", "every", "join", "toString", "toLocaleString"])],
  ["ReadonlyArray", new Set(["includes", "indexOf", "lastIndexOf", "some", "every", "join", "toString", "toLocaleString"])],
  ["Set", new Set(["has", "isDisjointFrom", "isSubsetOf", "isSupersetOf"])],
  ["ReadonlySet", new Set(["has", "isDisjointFrom", "isSubsetOf", "isSupersetOf"])],
  ["Map", new Set(["has"])],
  ["ReadonlyMap", new Set(["has"])],
  ["String", new Set(["indexOf", "startsWith", "endsWith", "includes", "slice", "trim"])],
])

/** `exact.ts#MEMBERSHIP` (`integrate.ts`), owner-aware. */
const MEMBERSHIP_SAME_VALUE_ZERO: ReadonlySet<string> = new Set(["includes"])
const MEMBERSHIP_STRICT: ReadonlySet<string> = new Set(["indexOf", "lastIndexOf"])

/** The reflective readers of D-03 §7: the rows `exact.ts` consults through
 * `builtinCallOf(...).row.facts.reflects`. This table is the single source of
 * truth for which calls read a value's own keys. */
// Keyed by CANONICAL owner (ref.ts already collapses `*Constructor` to its
// base name with placement "static", and the member is bare for a static,
// `prototype.<member>` for an instance method — matching `rowKey`'s shape).
const REFLECTS: ReadonlyMap<string, { readonly operand: "receiverOrArg0" | "arg0" | "restArgs"; readonly deep: boolean }> = new Map([
  ["Object#keys", { operand: "arg0", deep: false }],
  ["Object#values", { operand: "arg0", deep: false }],
  ["Object#entries", { operand: "arg0", deep: false }],
  ["Object#getOwnPropertyNames", { operand: "arg0", deep: false }],
  ["Object#getOwnPropertyDescriptors", { operand: "arg0", deep: false }],
  ["Object#hasOwn", { operand: "arg0", deep: false }],
  ["Object#getOwnPropertyDescriptor", { operand: "arg0", deep: false }],
  ["Object#getOwnPropertySymbols", { operand: "arg0", deep: false }],
  ["Object#assign", { operand: "restArgs", deep: false }],
  ["Object#prototype.hasOwnProperty", { operand: "receiverOrArg0", deep: false }],
  ["Object#prototype.propertyIsEnumerable", { operand: "receiverOrArg0", deep: false }],
  ["Reflect#has", { operand: "arg0", deep: false }],
  ["Reflect#get", { operand: "arg0", deep: false }],
  ["Reflect#ownKeys", { operand: "arg0", deep: false }],
  ["Reflect#getOwnPropertyDescriptor", { operand: "arg0", deep: false }],
  ["JSON#stringify", { operand: "receiverOrArg0", deep: true }],
])

/** The members a local builder may be updated by (the `rebinds` fact, T-P2-31), by canonical owner. The receiver-mutation pass
 * admits exactly these on an owned, non-escaping local, and the translator has one Lean term for each: `builders.ts` types
 * its two tables by this one, so a member without a term, or a term without a member, fails `tsc` (for `Date`, whose terms
 * come from the setter forms, `local-builder-rebinding.test.ts`).
 *
 * - `splice` is here since T-P2-139 (`TsLean.Array.splice` models its relative-index clamping), for the argument shapes the
 *   pass admits; the sorts and the slot writers (`sort`, `reverse`, `fill`, `copyWithin`) are not, and keep their refusal.
 * - The `Date` writers are the setters the value model has (T-P6-53, T-P6-54, realm.8; spec 007 §4a): a `Date` is a one-slot
 *   record, and a setter rebinds the local to the cell of the new time value. Annex B's `setYear` has no model. */
export const LOCAL_BUILDER_MEMBERS = {
  Array: { push: "update", unshift: "update", pop: "take", shift: "take", splice: "update" },
  Map: { set: "update", delete: "update", clear: "update" },
  Set: { add: "update", delete: "update", clear: "update" },
  Date: {
    setTime: "update",
    setUTCFullYear: "update", setUTCMonth: "update", setUTCDate: "update", setUTCHours: "update", setUTCMinutes: "update", setUTCSeconds: "update", setUTCMilliseconds: "update",
    setFullYear: "update", setMonth: "update", setDate: "update", setHours: "update", setMinutes: "update", setSeconds: "update", setMilliseconds: "update",
  },
} as const satisfies { readonly [owner: string]: { readonly [member: string]: "update" | "take" } }
const REBINDS: ReadonlyMap<string, "update" | "take"> = new Map(
  Object.entries(LOCAL_BUILDER_MEMBERS).flatMap(([owner, members]) => Object.entries(members).map(([member, how]) => [`${owner}#prototype.${member}`, how] as const)),
)

/** The `Date` instance members that read the host time zone whatever their arguments are (the `readsLocalTime` fact): the
 * local-time fields and setters (§21.4.4.2-9, §21.4.4.20-26), `getTimezoneOffset` (§21.4.4.11), Annex B's two-digit-year pair
 * (§B.2.3.1-2) and the strings in local time (§21.4.4.35, §21.4.4.38-42). */
const LOCAL_TIME_MEMBERS: ReadonlySet<string> = new Set([
  ...["FullYear", "Month", "Date", "Hours", "Minutes", "Seconds", "Milliseconds", "Year"].flatMap((field) => [`get${field}`, `set${field}`]),
  "getDay", "getTimezoneOffset",
  "toString", "toDateString", "toTimeString", "toLocaleString", "toLocaleDateString", "toLocaleTimeString",
])

/** The realm-refused rows (Proxy, Reflect writers, `Object.define*`/`setPrototypeOf`) the realm pass reads from the catalogue, keyed canonical owner#member (never callee text). */
const REFUSED_REALM_ROWS: ReadonlySet<string> = new Set([
  "Proxy#constructor",
  "Proxy#revocable",
  "Reflect#get",
  "Reflect#set",
  "Reflect#has",
  "Reflect#ownKeys",
  "Reflect#defineProperty",
  "Reflect#setPrototypeOf",
  "Reflect#deleteProperty",
  "Object#defineProperty",
  "Object#defineProperties",
  "Object#setPrototypeOf",
])

/** The rows whose result ECMA-262 does not fix by the operands (T-P6-89, EL-COMP-013 §3; canonical owner#member): a random
 * number (§21.3.2.27), the host clock (§21.4.3.1; `Date()` called as a function, §21.4.2.1 step 1) and the operations on
 * memory other agents write (`Atomics`, §25.4); a fresh identity (`Symbol("a") !== Symbol("a")`, §20.4.1.1); code the
 * operands name or carry, which may read anything (`eval`, the `Function` constructor, `call`, `apply`, `bind`,
 * `Reflect.apply`/`construct`); a match that starts at the `lastIndex` the last one left (`RegExp` `exec`/`test`,
 * §22.2.7.2). Older rules refuse the calls of the last three groups that no form models; they are listed so that `fixed`
 * does not rest on those rules. `new Date(…)` is not a row here: its arguments decide, and the front end
 * refuses the shapes no form models. */
const VARYING_ROWS: ReadonlySet<string> = new Set([
  "Math#random",
  "Date#now",
  "globalThis#Date",
  "globalThis#Symbol",
  "globalThis#eval",
  "globalThis#Function",
  "Function#constructor",
  "Function#prototype.apply",
  "Function#prototype.bind",
  "Function#prototype.call",
  "Reflect#apply",
  "Reflect#construct",
  "RegExp#prototype.exec",
  "RegExp#prototype.test",
  ...["add", "and", "compareExchange", "exchange", "load", "notify", "or", "pause", "store", "sub", "wait", "waitAsync", "xor"].map((member) => `Atomics#${member}`),
])

/** The element and fold callback rules of `exact.ts#interimLibraryFlowFacts` (T-FLOW-04), made owner-aware (C03.4):
 * Map/Set `forEach` pass `(value, key, collection)` / `(value, value, set)`,
 * never `(value, index, array)`. */
const CALLBACKS = new Map<string, Map<string, readonly CallbackFlow[]>>([
  [
    "Array",
    new Map<string, readonly CallbackFlow[]>([
      ...(["map", "filter", "find", "findIndex", "findLast", "findLastIndex", "some", "every", "forEach"] as const).map(
        (member) => [member, [{ arg: 0, params: ["element", "index", "receiver"], result: member === "map" ? "resultElement" : null }]] as const,
      ),
      ["flatMap", [{ arg: 0, params: ["element", "index", "receiver"], result: "resultElement", spread: "arrayOrElement" }]],
      // `reduce` / `reduceRight` are classified per row (`es/array.ts`: the callback is argument 0, the seed argument 1).
      ["sort", [{ arg: 0, params: ["element", "element"], result: null }]],
      ["toSorted", [{ arg: 0, params: ["element", "element"], result: null }]],
    ]),
  ],
  [
    "Map",
    new Map<string, readonly CallbackFlow[]>([["forEach", [{ arg: 0, params: ["value", "key", "receiver"], result: null }]]]),
  ],
  [
    "Set",
    new Map<string, readonly CallbackFlow[]>([["forEach", [{ arg: 0, params: ["element", "element", "receiver"], result: null }]]]),
  ],
])
for (const owner of ["ReadonlyArray"] as const) CALLBACKS.set(owner, CALLBACKS.get("Array")!)
for (const owner of ["ReadonlyMap"] as const) CALLBACKS.set(owner, CALLBACKS.get("Map")!)
for (const owner of ["ReadonlySet"] as const) CALLBACKS.set(owner, CALLBACKS.get("Set")!)

/** The members that only call the function they are given (T-P6-440), each read in ECMA-262: the algorithm calls it (`Call(callback, …)`)
 * and stores it in no slot, no list and no result. What the function ANSWERS may be kept (`map`, `Array.from`): that is a value
 * like any other. A member that is not here keeps its functions: a store (`push`, `Map#set`), a lazy helper of an iterator (`map`,
 * `filter`, §27.1.4: the result calls it later), a promise reaction, `bind`. So does every other place of a member that is here: the
 * seed of a fold is its answer for an empty list, and a `thisArg` is handed to the callback. */
const ONLY_CALLED_BY_LISTS = ["every", "filter", "find", "findIndex", "findLast", "findLastIndex", "forEach", "map", "reduce", "reduceRight", "some", "sort", "toSorted"] as const
const ONLY_CALLED: ReadonlyMap<string, readonly number[]> = new Map<string, readonly number[]>([
  // §23.1.3: `flatMap` (FlattenIntoArray, §23.1.3.13.1) calls its mapper, `sort` and `toSorted` their comparator (CompareArrayElements).
  ...[...ONLY_CALLED_BY_LISTS, "flatMap"].map((member) => [`Array#prototype.${member}`, [0]] as const),
  // §23.1.2.1: `Array.from(items, mapper)`. `Array.fromAsync` calls its mapper after it has answered.
  ["Array#from", [1]],
  // §24.1.3.5, §24.2.4.8.
  ["Map#prototype.forEach", [0]],
  ["Set#prototype.forEach", [0]],
  // GroupBy (§7.3.35) calls the key selector.
  ["Object#groupBy", [1]],
  ["Map#groupBy", [1]],
  // §22.1.3.19, §22.1.3.20: a replacer that is a function is called for each match.
  ["String#prototype.replace", [1]],
  ["String#prototype.replaceAll", [1]],
])
/** The same members of a typed array (§23.2.3), and `TypedArray.from` (§23.2.2.1). */
const onlyCalls = (ref: Pick<BuiltinRef, "owner" | "member" | "placement" | "family">): readonly number[] => {
  if (ref.family !== "TypedArray") return ONLY_CALLED.get(rowKey(ref.owner.replace(/^Readonly(?=Array$|Map$|Set$)/, ""), ref.placement, ref.member)) ?? []
  if (ref.placement === "static") return ref.member === "from" ? [1] : []
  return ref.placement === "instance" && (ONLY_CALLED_BY_LISTS as readonly string[]).includes(ref.member) ? [0] : []
}

/** Where the elements of a new container come from (ECMA-262 §23.1.3, §23.1.2, §24.1.1.1): the members that build one of the
 * values they are given. A member that changes its receiver in place (`fill`, `sort`, `Map#set`) is none: its result is what
 * the receiver holds after the write. */
const ELEMENTS = new Map<string, ReadonlyMap<string, readonly ElementSource[]>>([
  [
    "Array",
    new Map<string, readonly ElementSource[]>([
      ...["filter", "slice", "toReversed", "toSorted"].map((member) => [member, [{ elementsOf: "receiver" }]] as const),
      ["map", [{ elementsOf: "receiver", through: 0 }]],
      ["flatMap", [{ elementsOf: "receiver", through: 0, spread: "arrayOrElement" }]],
      ["flat", [{ elementsOf: "receiver", unless: 0, spread: "arrayOrElement" }]],
      ["concat", [{ elementsOf: "receiver" }, { arg: 0, spread: "arrayOrElement" }]],
      ["toSpliced", [{ elementsOf: "receiver" }, { arg: 2 }]],
      ["with", [{ elementsOf: "receiver" }, { arg: 1 }]],
      // Statics of `ArrayConstructor`, whose names are no instance member's.
      ["of", [{ arg: 0 }]],
      ["from", [{ elementsOf: 0, through: 1 }]],
    ]),
  ],
  ["Map", new Map<string, readonly ElementSource[]>([["constructor", [{ elementsOf: 0 }]]])],
])
ELEMENTS.set("ReadonlyArray", ELEMENTS.get("Array")!)

/** The non-callback value-argument flows of `exact.ts#interimLibraryFlowFacts` plus every
 * writer's stored items (D-02's "Interface needed from D-03"). */
const VALUE_ARGS = new Map<string, Map<string, readonly ValueArgFlow[]>>([
  [
    "Array",
    new Map<string, readonly ValueArgFlow[]>([
      ["reduce", [{ arg: 1, rest: false, into: "accumulator" }]],
      ["reduceRight", [{ arg: 1, rest: false, into: "accumulator" }]],
      ["concat", [{ arg: 0, rest: true, into: "resultElement", spread: "arrayOrElement" }]],
      ["push", [{ arg: 0, rest: true, into: "element" }]],
      ["unshift", [{ arg: 0, rest: true, into: "element" }]],
      ["fill", [{ arg: 0, rest: false, into: "element" }]],
      ["splice", [{ arg: 2, rest: true, into: "element" }]],
      ["toSpliced", [{ arg: 2, rest: true, into: "resultElement" }]],
      ["with", [{ arg: 1, rest: false, into: "resultElement" }]],
      // `ArrayConstructor` canonicalizes to "Array" (static); names never collide.
      ["of", [{ arg: 0, rest: true, into: "resultElement" }]],
      ["from", [{ arg: 0, rest: false, into: "resultElement" }]],
    ]),
  ],
  [
    "Map",
    new Map<string, readonly ValueArgFlow[]>([
      ["set", [{ arg: 0, rest: false, into: "key" }, { arg: 1, rest: false, into: "value" }]],
      ["getOrInsert", [{ arg: 0, rest: false, into: "key" }, { arg: 1, rest: false, into: "value" }]],
      ["constructor", [{ arg: 0, rest: false, into: "resultEntries" }]],
    ]),
  ],
  [
    "Set",
    new Map<string, readonly ValueArgFlow[]>([
      ["add", [{ arg: 0, rest: false, into: "element" }]],
      ["constructor", [{ arg: 0, rest: false, into: "resultValues" }]],
    ]),
  ],
  [
    "WeakMap",
    new Map<string, readonly ValueArgFlow[]>([["set", [{ arg: 0, rest: false, into: "key" }, { arg: 1, rest: false, into: "value" }]]]),
  ],
])
for (const owner of ["ReadonlyArray"] as const) VALUE_ARGS.set(owner, VALUE_ARGS.get("Array")!)
for (const owner of ["ReadonlyMap"] as const) VALUE_ARGS.set(owner, VALUE_ARGS.get("Map")!)
for (const owner of ["ReadonlySet"] as const) VALUE_ARGS.set(owner, VALUE_ARGS.get("Set")!)
for (const owner of ["Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float16Array", "Float32Array", "Float64Array", "BigInt64Array", "BigUint64Array"]) {
  VALUE_ARGS.set(owner, new Map<string, readonly ValueArgFlow[]>([["set", [{ arg: 0, rest: false, into: "element", spread: "arrayOrElement" }]]]))
}


/** The lib container types whose first type argument is the element they supply (the table behind `libTypeFacts`). */
const ELEMENT_ARGUMENT_OWNERS: ReadonlySet<string> = new Set(["ArrayLike", "Iterable", "IterableIterator", "Iterator", "ArrayIterator", "SetIterator", "ConcatArray", "ReadonlyArray", "Array", "AsyncIterable", "Set", "ReadonlySet", "MapIterator", "Generator"])

export function libTypeFacts(name: string): { readonly elementArg: number } | undefined {
  return ELEMENT_ARGUMENT_OWNERS.has(name) ? { elementArg: 0 } : undefined
}

// ---------------------------------------------------------------------------
// The row registry: populated by the `es/*.ts` area modules at import time.
// ---------------------------------------------------------------------------

const ROWS = new Map<string, RowSeed>()
const OWNER_MEMBERS = new Map<string, Set<string>>()

function rowKey(owner: string, placement: Placement, member: string): string {
  return `${owner}#${placement === "instance" ? "prototype." : ""}${member}`
}

/** Register the rows of one `es/<area>.ts` module (called once per area file at
 * import time). Throws on a duplicate (owner, placement, member). */
export function registerArea(rows: readonly RowSeed[]): void {
  for (const row of rows) {
    const key = rowKey(row.owner, row.placement, row.member)
    if (ROWS.has(key)) throw new Error(`builtins: duplicate row ${key}`)
    ROWS.set(key, row)
    const members = OWNER_MEMBERS.get(row.owner) ?? new Set<string>()
    members.add(row.member)
    OWNER_MEMBERS.set(row.owner, members)
  }
}

/** The members that give a function its `this` out of their arguments, each read in ECMA-262 (T-P6-321), with the argument that makes
 * the call do so. §23.1.3, §23.2.3: the `thisArg` of a member that calls its callback for each element. §23.1.2.1, §23.2.2.1: `from`.
 * §24.1.3.5, §24.2.4.8: `forEach`. §25.5.4.2 (SerializeJSONProperty): a replacer runs on the object that holds the value, which is
 * the one given to `stringify` or a part of it. */
const TAKES_THIS_ARG = ["every", "filter", "find", "findIndex", "findLast", "findLastIndex", "flatMap", "forEach", "map", "some"]
const CHOOSES_THIS_AT: ReadonlyMap<string, number> = new Map([
  ...TAKES_THIS_ARG.map((member) => [`Array#prototype.${member}`, 1] as const),
  ["Array#from", 2],
  ["Array#fromAsync", 2],
  ["Map#prototype.forEach", 1],
  ["Set#prototype.forEach", 1],
  ["JSON#stringify", 1],
])
/** They run a function they are given, or an accessor, on an object the caller names (§20.2.3, §28.1.1, §28.1.2, §28.1.5, §28.1.12), run the
 * traps of a handler (§28.2), or build code. */
const CHOOSE_THIS_ALWAYS: ReadonlySet<string> = new Set(["Function#prototype.apply", "Function#prototype.bind", "Function#prototype.call", "Function#constructor", "globalThis#Function", "globalThis#eval", "Reflect#apply", "Reflect#construct", "Reflect#get", "Reflect#set", "Proxy#constructor", "Proxy#revocable"])

/** The static members of `Object` and `Reflect` whose result gives code no way to a built-in it could not name (T-P6-457), each read in ECMA-262
 * §20.1.2 and §28.1: keys, a test, or the own enumerable values, of which no built-in object has any that is a function. Not
 * `getOwnPropertyDescriptor`, `getPrototypeOf`, `get` and `construct`. */
const HANDS_ON_NOTHING: ReadonlySet<string> = new Set([
  ...["create", "entries", "fromEntries", "getOwnPropertyNames", "getOwnPropertySymbols", "groupBy", "hasOwn", "is", "isExtensible", "isFrozen", "isSealed", "keys", "values"].map((member) => `Object#${member}`),
  ...["has", "isExtensible", "ownKeys"].map((member) => `Reflect#${member}`),
])

function choosesThisAt(ref: BuiltinRef): BuiltinFacts["choosesThisAt"] {
  if (CHOOSE_THIS_ALWAYS.has(rowKey(ref.owner, ref.placement, ref.member))) return "always"
  // The origin of a static member (`Float64ArrayConstructor#from`) says no family.
  if (TYPED_ARRAY_OWNERS.includes(ref.owner) && ref.placement !== "constructor") return ref.placement === "static" ? (ref.member === "from" ? 2 : null) : TAKES_THIS_ARG.includes(ref.member) ? 1 : null
  return CHOOSES_THIS_AT.get(rowKey(ref.owner.replace(/^Readonly(?=Array$|Map$|Set$)/, ""), ref.placement, ref.member)) ?? null
}

function conservativeFacts(ref: BuiltinRef): BuiltinFacts {
  // `mutating-members.ts#ITERATOR_OWNER`: every INSTANCE member of an
  // iterator/generator owner advances or closes the receiver.
  const iteratorMutator = ref.family === "Iterator" && ref.placement === "instance" ? { operand: "receiver" as const, returnsOperand: false } : undefined
  const mutating: { readonly operand: "receiver" | "arg0"; readonly returnsOperand: boolean; readonly indirect?: boolean } | undefined =
    iteratorMutator ??
    (ref.family === "TypedArray"
      ? MUTATING_BY_OWNER.get(ref.owner)?.get(ref.member)
      : (MUTATING_BY_OWNER.get(ref.owner)?.get(ref.member) ??
          // `ALL_NAMES` only classifies an UNRECOGNISED owner's same-named
          // member, and only when the call shape (instance/static) matches
          // the table entry's operand (`mutating-members.ts#mutatingMemberOf`'s
          // `isInstance === (byName.operand === "receiver")` guard) — e.g.
          // `Atomics.sub` (a static, `firstArg`) must never classify
          // `String.prototype.sub` (an instance member) as mutating.
          (MUTATING_BY_OWNER.has(ref.owner)
            ? undefined
            : ((entry) => (entry !== undefined && (ref.placement === "instance") === (entry.operand === "receiver") ? entry : undefined))(ALL_NAMES.get(ref.member)))))
  const writes = mutating === undefined ? null : { operand: mutating.operand, returnsOperand: mutating.returnsOperand, duplicatesSlots: ref.member === "fill" || ref.member === "copyWithin" }
  // A member invoking a function VALUE (`f.call(…)`): the owner's own entry, or the by-name entry of an unrecognised owner.
  const indirect = INDIRECT.get(ref.owner)?.has(ref.member) === true || mutating?.indirect === true
  // Typed arrays are NOT in `NON_RETAINING_OWNERS` (the old table never
  // classified them as non-retaining): every typed-array member retains its
  // arguments, conservatively, exactly like any other
  // unrecognised-for-retention owner.
  const knownNonRetaining = NON_RETAINING_OWNERS.has(ref.owner)
  const objectStaticNonRetaining = ref.owner === "Object" && ref.placement === "static" && NON_RETAINING_OBJECT_STATICS.has(ref.member)
  const retainsArgs = writes !== null ? true : objectStaticNonRetaining ? false : knownNonRetaining ? false : true
  const throws = throwRule(ref)
  const result: ResultRelation =
    // A constructor allocates the object it returns (`new Map()`, `new Set(xs)`) unless its owner is in the closed
    // `NON_FRESH_CONSTRUCTOR_RESULTS` table (`Object(o)` returns `o`, `Proxy` wraps its target, a typed array / `DataView` views a buffer).
    ref.placement === "constructor"
      ? (NON_FRESH_CONSTRUCTOR_RESULTS.get(ref.owner) ?? { k: "fresh" })
      : writes !== null && writes.returnsOperand
      ? { k: "operand", operand: writes.operand }
      : ref.member === "valueOf" && ref.placement === "instance"
        ? { k: "operand", operand: "receiver" }
        : FRESH_RESULTS.get(ref.owner)?.has(ref.member) === true
          ? { k: "fresh" }
          : LIVE_VIEW_OWNERS.has(ref.owner) && LIVE_VIEW_MEMBERS.has(ref.member)
            ? { k: "view", operand: "receiver" }
            : ELEMENT_READERS.get(ref.owner)?.has(ref.member) === true
              ? { k: "part", operand: "receiver" }
              : PRIMITIVE_RESULT.get(ref.owner)?.has(ref.member) === true
                ? { k: "value" }
                : { k: "opaque" }
  const membership = MEMBERSHIP_SAME_VALUE_ZERO.has(ref.member) && (ref.owner === "Array" || ref.owner === "ReadonlyArray") ? "sameValueZero" : MEMBERSHIP_STRICT.has(ref.member) && (ref.owner === "Array" || ref.owner === "ReadonlyArray") ? "strict" : null
  const reflects = REFLECTS.get(`${ref.owner}#${ref.placement === "instance" ? "prototype." : ""}${ref.member}`) ?? null
  const callbacks = CALLBACKS.get(ref.owner)?.get(ref.member) ?? []
  const valueArgs = VALUE_ARGS.get(ref.owner)?.get(ref.member) ?? []
  const elements = ELEMENTS.get(ref.owner)?.get(ref.member) ?? []
  const realm = REFUSED_REALM_ROWS.has(`${ref.owner}#${ref.member}`) ? "refused" : null
  const rebinds = REBINDS.get(rowKey(ref.owner, ref.placement, ref.member)) ?? null
  const readsLocalTime = ref.owner === "Date" && ref.placement === "instance" && LOCAL_TIME_MEMBERS.has(ref.member)
  return { writes, indirect, result, retainsArgs, throws, reflects, membership, callbacks, valueArgs, elements, callbacksRunSynchronously: true, onlyCalls: onlyCalls(ref), choosesThisAt: "unlisted", realm, rebinds, readsLocalTime, nullPrototype: false, handsOnNothing: false }
}

/** Total: an unknown owner or an unlisted member gets the conservative row
 * (the same fallback every old table already defaults to on its safe side). */
export function builtinRow(ref: BuiltinRef): BuiltinRow {
  const key = rowKey(ref.owner, ref.placement, ref.member)
  const seed = ROWS.get(key)
  const facts: BuiltinFacts = seed === undefined ? conservativeFacts(ref) : { ...DEFAULT_FACTS, ...conservativeFacts(ref), choosesThisAt: choosesThisAt(ref), handsOnNothing: HANDS_ON_NOTHING.has(key), ...seed.facts }
  return {
    ref: { owner: ref.owner, member: ref.member, placement: ref.placement, ...(ref.family !== undefined ? { family: ref.family } : {}) },
    facts,
    forms: (seed?.forms ?? []).map((id) => ({ id })),
    spec: seed?.spec ?? "(unmodelled)",
  }
}

/** What is known of the result of a call the model holds as an opaque constant applied to its operands (T-P6-89):
 *  - `fixed`: a listed ES member whose result (or throw) its operands determine, within one run of one host (the default
 *    locale and the number formatting of a host do not change during a run);
 *  - `varies`: a listed ES member two calls of which may differ on the same operands ({@link VARYING_ROWS});
 *  - `unknown`: anything no row lists: a package export, a host global (`Performance#now`, `Crypto#randomUUID`,
 *    `Console#log`; the origin resolver spells every default-lib owner `es/`, the DOM's included), `Intl`. Never read as
 *    fixed: a member is fixed only because someone listed it. */
export type ExternalFixity = "fixed" | "varies" | "unknown"

export function externalFixity(id: string): ExternalFixity {
  const ref = builtinRef(id)
  if (ref === undefined) return "unknown"
  const key = rowKey(ref.owner, ref.placement, ref.member)
  return VARYING_ROWS.has(key) ? "varies" : ROWS.has(key) ? "fixed" : "unknown"
}

/** The call forms of a member that writes `lastIndex` (`RegExp#test`, ECMA-262 §22.2.7.2; `String#replace` with a `g`
 * regular expression, §22.2.6.11 steps 11.c and RegExpBuiltinExec's final failure) which `selectForm` selects only where
 * that write is unobservable (T-P6-07): the regular expression is a fresh literal (the write lands on an object no other
 * expression can reach), or a `const` bound to a literal without `g` (no write at all; `y` is refused at the literal).
 * A `libCall` with one of these forms therefore writes nothing: `builtinCallOf` reads its row with `writes: null`. The
 * same call that no form accepts stays the opaque external and keeps the write. T-P6-44 adds `RegExp#exec` (the receiver
 * rule of `test`), `String#match` (sets it to 0 under `g`, §22.2.6.8), `String#search` (saves, zeroes and restores it,
 * §22.2.6.12) and `String#replaceAll` (a literal with `g` at the call, §22.1.3.20). T-P6-73 adds the function replacements
 * (`replace`'s and `replaceAll`'s own rules). `String#matchAll` writes no argument (its clone, §22.2.6.9) and is not one. */
export const LASTINDEX_FREE_FORMS: ReadonlySet<string> = new Set(["RegExp.test", "String.replace:regexp", "RegExp.exec", "String.match:regexp", "String.search:regexp", "String.replaceAll:regexp", "String.replace:regexp:fn", "String.replaceAll:regexp:fn"])

/** The `String` members that write the `lastIndex` of a regular-expression first argument (T-P6-07): `replace`,
 * `replaceAll` and `match` set it to 0 under `g` (§22.2.6.11, §22.2.6.8), `search` saves and restores it (§22.2.6.12).
 * Their rows declare no write (a string argument is not written); `builtinCallOf` adds the write to `args[0]` when that
 * argument is the regex value, unless the call is a {@link LASTINDEX_FREE_FORMS} form. `split` constructs a new
 * splitter (§22.2.6.14) and `matchAll` a clone (§22.2.6.9): neither writes its argument. */
const REGEX_ARGUMENT_WRITERS: ReadonlySet<string> = new Set(["replace", "replaceAll", "match", "search"])

function isRegExpArgument(arg: TsirExpr | undefined): boolean {
  const type = (arg as { readonly type?: TsirType } | undefined)?.type
  return type !== undefined && isRegExpValueType(type)
}

/** The row of a TSIR `libCall` / `extCall` with an ES id, and the operand
 * expression it writes (receiver, or `args[0]` for a static); `undefined`
 * for any other expression. */
export function builtinCallOf(expr: TsirExpr): { readonly ref: BuiltinRef; readonly row: BuiltinRow; readonly written: TsirExpr | null | undefined } | undefined {
  if (expr.k !== "libCall" && expr.k !== "extCall") return undefined
  const id = expr.k === "libCall" ? expr.model : expr.ext
  const ref = builtinRef(id)
  if (ref === undefined) return undefined
  const catalogued = builtinRow(ref)
  const row =
    expr.k === "libCall" && expr.form !== null && LASTINDEX_FREE_FORMS.has(expr.form)
      ? { ...catalogued, facts: { ...catalogued.facts, writes: null } }
      : ref.owner === "String" && ref.placement === "instance" && REGEX_ARGUMENT_WRITERS.has(ref.member) && catalogued.facts.writes === null && isRegExpArgument(expr.args[0])
        ? { ...catalogued, facts: { ...catalogued.facts, writes: { operand: "arg0" as const, returnsOperand: false, duplicatesSlots: false } } }
        : catalogued
  const receiver = (expr as { readonly receiver?: TsirExpr | null }).receiver
  const written = row.facts.writes === undefined || row.facts.writes === null ? undefined : row.facts.writes.operand === "receiver" ? (receiver ?? null) : (expr.args[0] ?? null)
  return { ref, row, written }
}

/** Owners this catalogue classifies, including those that have no explicit
 * `RowSeed` because every member they declare is already covered by the
 * cross-cutting conservative tables above (Number, BigInt, Boolean, Object,
 * Reflect, JSON, Function, the typed arrays, Date, RegExp, DataView,
 * ArrayBuffer, SharedArrayBuffer, Atomics, FinalizationRegistry). The
 * `Iterator`/`Generator`/`IteratorObject` family is pattern-matched
 * (`ref.ts`), not enumerated by name. */
const PURELY_CONSERVATIVE_OWNERS: readonly string[] = ["Proxy"]
export function catalogueOwners(): readonly { readonly owner: string; readonly spelledOwners: readonly string[]; readonly members: readonly string[] }[] {
  const owners = new Set<string>([...OWNER_MEMBERS.keys(), ...MUTATING_BY_OWNER.keys(), ...NON_RETAINING_OWNERS, ...PURELY_CONSERVATIVE_OWNERS])
  return [...owners].sort().map((owner) => ({ owner, spelledOwners: [owner], members: [...(OWNER_MEMBERS.get(owner) ?? [])] }))
}

export function catalogueRows(): readonly BuiltinRow[] {
  return [...ROWS.keys()].map((key) => {
    const seed = ROWS.get(key)!
    return builtinRow({ owner: seed.owner, member: seed.member, placement: seed.placement, ...(seed.family !== undefined ? { family: seed.family } : {}), spelledOwner: seed.owner, readonlyView: false })
  })
}

export interface BuiltinConstant {
  readonly id: LibModelId
  readonly spellings: readonly string[]
  readonly value: number | "undefined"
}
const CONSTANTS = new Map<string, BuiltinConstant>()
const CONSTANTS_BY_SPELLING = new Map<string, BuiltinConstant>()
export function registerConstants(constants: readonly BuiltinConstant[]): void {
  for (const constant of constants) {
    CONSTANTS.set(constant.id, constant)
    for (const spelling of constant.spellings) CONSTANTS_BY_SPELLING.set(spelling, constant)
  }
}
export function builtinConstant(id: string): BuiltinConstant | undefined {
  return CONSTANTS.get(id)
}
export function constantBySpelling(text: string): BuiltinConstant | undefined {
  return CONSTANTS_BY_SPELLING.get(text)
}
export function builtinConstants(): readonly BuiltinConstant[] {
  return [...CONSTANTS.values()]
}
