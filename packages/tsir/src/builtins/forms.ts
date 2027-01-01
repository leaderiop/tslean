import { typeKey } from "../shared-types.ts"
import type { BuiltinError, BuiltinRow } from "./catalogue.ts"
import { builtinRow } from "./catalogue.ts"
import { builtinRef } from "./ref.ts"
import type { BuiltinRef } from "./ref.ts"
import { typeTable, unaliased } from "../decls.ts"
import { restSplit } from "../flows.ts"
import type { DeclTable } from "../decls.ts"
import type { TsirExpr, TsirField, TsirTag, TsirType } from "../schema.ts"
import { deeper, walked } from "../graph.ts"
import type { Walk } from "../graph.ts"
import { isUnknownType } from "../unknown.ts"
import { LASTINDEX_FREE_FORMS } from "./catalogue.ts"
import { isRegExpMatchResultType, isRegExpValueType, REGEXP_MATCH_ARRAY_TYPE } from "./regex.ts"

/** Every call form of the catalogue, as data: `libCall.form` (`tsir/0.3`) is one of these or `null`. */
export const FORM_IDS = [
  "Array.map",
  "Array.map:idx",
  "Array.filter",
  "Array.filter:idx",
  "Array.find",
  "Array.find:idx",
  "Array.some",
  "Array.some:idx",
  "Array.every",
  "Array.every:idx",
  "Array.reduce",
  "Array.reduce:idx",
  "Array.flat",
  "Array.slice",
  "Array.at",
  "Array.concat",
  "Array.includes:num",
  "Array.includes:unknown",
  "Array.indexOf:num",
  "Array.sort:default",
  "Array.sort:cmp",
  "Array.toSorted:default",
  "Array.toSorted:cmp",
  "Array.isArray",
  "String.split",
  "String.at",
  "String.includes",
  "String.trim",
  "String.trimStart",
  "String.trimEnd",
  "String.replace:regexp",
  "String.split:regexp",
  "RegExp.literal",
  "RegExp.test",
  "RegExp.exec",
  "String.match:regexp",
  "String.search:regexp",
  "String.replaceAll:regexp",
  "String.matchAll:regexp",
  "String.replace:regexp:fn",
  "String.replaceAll:regexp:fn",
  "Math.max",
  "Math.min",
  "Math.floor",
  "Math.ceil",
  "Math.trunc",
  "Math.round",
  "Math.abs",
  "Math.sign",
  "Math.pow",
  "Number.isInteger",
  "Number.isSafeInteger",
  "Number.isFinite",
  "Number.isNaN",
  "Set.has",
  "Map.has",
  "Map.get",
  "Map.new",
  "Map.new:copy",
  "Map.new:entries",
  "Set.new",
  "Set.new:array",
  "Set.new:copy",
  "JSON.stringify",
  "JSON.parse",
  "Object.hasOwn:unknown",
  "Object.keys:unknown",
  "Object.values:unknown",
  "Object.entries:record",
  "Object.keys:record",
  "Object.values:record",
  "Object.hasOwn:record",
  "Object.fromEntries:record",
  "Reflect.has:unknown",
  "globalThis.parseInt",
  "globalThis.parseFloat",
  "globalThis.isNaN",
  "globalThis.isFinite",
  "globalThis.String",
  "globalThis.Number",
  "globalThis.Boolean",
  "Error.new",
  "Date.UTC",
  "Date.new:time",
  "Date.new:copy",
  "Date.timeValue",
  "Date.getUTC",
  "Date.setUTC",
  "Date.getLocal",
  "Date.setLocal",
  "Date.new:parse",
  "Date.parse",
  "Date.now",
  "Date.new:now",
] as const

export type FormId = (typeof FORM_IDS)[number]

/** The constructors of the modelled error value (T-P6-17): `Error` (ECMA-262 §20.5.1.1) and the six NativeErrors
 * (§20.5.5, §20.5.6.1: `NativeError(message)` runs the same steps as `Error(message)`, with its own prototype). */
export const NATIVE_ERROR_CONSTRUCTORS: readonly string[] = ["Error", "EvalError", "RangeError", "ReferenceError", "SyntaxError", "TypeError", "URIError"]

/** The TSIR type of the value `new Error(m)` and every `new NativeError(m)` build (T-P6-17): ONE type for the whole
 * family, so a function that throws a `TypeError` on one path and an `Error` on another has a single thrown type
 * (no throw sum). Its value is the error record `{ name, message }` (`TsLean.JsError`, `lean/TsLean/Value.lean`):
 * `name` says which constructor built it; the prototype chain is not modelled, so `instanceof` stays refused. The type
 * is opaque to TSIR (the translator carries it as `TsLean.TslValue`, the error record's `tsl-value/0` encoding), and
 * `new X(m)` is its only producer: the TypeScript type `Error` itself is not mapped to it. */
export const ERROR_VALUE_TYPE: TsirType = { k: "opaque", origin: { k: "lib", name: "es/Error" } }

/** Whether a type is {@link ERROR_VALUE_TYPE}. */
export function isErrorValueType(type: TsirType): boolean {
  return type.k === "opaque" && type.origin.k === "lib" && type.origin.name === "es/Error"
}

/** The TSIR type of a `Date` object (T-P6-52, realm.7, spec 007 §10): the type mapper maps the ES-lib `Date` interface to it
 * by origin (ADR-EL-005), never by spelling. Opaque to TSIR; the translator carries it as the time-value cell
 * `TsLean.JsDate.Cell` (`lean/TsLean/Lib/Date.lean`): one time value, an integral Number within ±8.64e15 or NaN. A
 * `Date` is mutable storage, but the verified subset has no update of one that another name could observe: a setter on
 * anything but a fresh `new Date(…)` is refused (`TSL-E313`, spec 007 §4a), so the cell is a value. */
export const DATE_VALUE_TYPE: TsirType = { k: "opaque", origin: { k: "lib", name: "es/Date" } }

/** Whether a type is {@link DATE_VALUE_TYPE}. Total over every value the translator's type printer meets: a hand-built
 * opaque without its origin is not the Date value. */
export function isDateValueType(type: TsirType): boolean {
  return type.k === "opaque" && type.origin?.k === "lib" && type.origin.name === "es/Date"
}

/** The `Date` instance members a form models (T-P6-52), by form: the time value (`getTime`, `valueOf`), the UTC fields
 * (`getUTC*`, §21.4.4) and the setters that read no host time zone (`setTime`, `setUTC*`), each with the most arguments
 * its lib signature takes; and (T-P6-54, realm.8) the local-time fields (`getFullYear` … `getMilliseconds`, `getDay`,
 * `getTimezoneOffset`) and setters (`setFullYear` … `setMilliseconds`), over the parametric zone `TsLean.JsDate.Zone`. */
export const DATE_FORM_MEMBERS: ReadonlyMap<string, { readonly form: FormId; readonly maxArgs: number }> = new Map<string, { readonly form: FormId; readonly maxArgs: number }>([
  ["getTime", { form: "Date.timeValue" as const, maxArgs: 0 }],
  ["valueOf", { form: "Date.timeValue" as const, maxArgs: 0 }],
  ...["getUTCFullYear", "getUTCMonth", "getUTCDate", "getUTCDay", "getUTCHours", "getUTCMinutes", "getUTCSeconds", "getUTCMilliseconds"].map((m) => [m, { form: "Date.getUTC" as const, maxArgs: 0 }] as [string, { readonly form: FormId; readonly maxArgs: number }]),
  ["setTime", { form: "Date.setUTC" as const, maxArgs: 1 }],
  ["setUTCFullYear", { form: "Date.setUTC" as const, maxArgs: 3 }],
  ["setUTCMonth", { form: "Date.setUTC" as const, maxArgs: 2 }],
  ["setUTCDate", { form: "Date.setUTC" as const, maxArgs: 1 }],
  ["setUTCHours", { form: "Date.setUTC" as const, maxArgs: 4 }],
  ["setUTCMinutes", { form: "Date.setUTC" as const, maxArgs: 3 }],
  ["setUTCSeconds", { form: "Date.setUTC" as const, maxArgs: 2 }],
  ["setUTCMilliseconds", { form: "Date.setUTC" as const, maxArgs: 1 }],
  ...["getFullYear", "getMonth", "getDate", "getDay", "getHours", "getMinutes", "getSeconds", "getMilliseconds", "getTimezoneOffset"].map((m) => [m, { form: "Date.getLocal" as const, maxArgs: 0 }] as [string, { readonly form: FormId; readonly maxArgs: number }]),
  ["setFullYear", { form: "Date.setLocal" as const, maxArgs: 3 }],
  ["setMonth", { form: "Date.setLocal" as const, maxArgs: 2 }],
  ["setDate", { form: "Date.setLocal" as const, maxArgs: 1 }],
  ["setHours", { form: "Date.setLocal" as const, maxArgs: 4 }],
  ["setMinutes", { form: "Date.setLocal" as const, maxArgs: 3 }],
  ["setSeconds", { form: "Date.setLocal" as const, maxArgs: 2 }],
  ["setMilliseconds", { form: "Date.setLocal" as const, maxArgs: 1 }],
])

export interface CallForm {
  readonly id: FormId
  readonly args: { readonly min: number; readonly max: number }
  /** The function the call takes, and how many arguments the form passes it. One that declares fewer parameters takes the first of them, as in
   * JavaScript (ECMA-262 §10.2.11; T-P6-261). `all`: the form passes every argument that JavaScript does, so a rest parameter has them too. */
  readonly callback?: { readonly arg: number; readonly params: number; readonly indexAt?: number; readonly predicate?: boolean; readonly all?: true }
  readonly accepts: (call: FormCall, types: TypeResolver) => string | undefined
  readonly throws?: BuiltinError
  /** Where the operand of an opaque call of the form lands when its parameter is no declared record (T-TRK-51; the front
   * end's flow site, spec 007 §6). `unknown-own-keys`: an own-key read of an `unknown` value lands nothing;
   * `record-object`: the lib's index-signature or pair-list type; `regexp-protocol`: the lib's `Symbol.*` protocol type.
   * Absent: the call itself is the site. */
  readonly site?: "unknown-own-keys" | "record-object" | "regexp-protocol"
  /** The form is a TSIR type test of its one argument, not a `libCall` (T-TRK-51). Absent: a `libCall`. */
  readonly typeTest?: "isArray"
  /** A static call of the form's member that no form accepts is refused, never an opaque external (T-P6-32): an external
   * is one fixed function of its arguments, which neither the host clock (`Date.now`, ECMA-262 §21.4.3.1; T-P6-60) nor the
   * conversion of an argument that is no string (`Date.parse`, T-P6-55) is. Absent: the external stands for the call. */
  readonly neverExternal?: true
  /** What the form does with an `unknown` value (or a value holding one) among its operands (T-TRK-52; the front end's
   * unknown-use pass, spec 007). `inspected`: the call reads the carrier itself, so its operands may be `unknown` values or
   * lists of them (T-P0-45). `moved`: it carries values of a passthrough shape from its operands to its result without
   * inspecting them (T-P6-74): `Object.entries` of a string-keyed plain object and `Object.fromEntries` into one (the
   * carrier's own `obj` order kept by `TsLean.JsMap.ownEntries` / `fromEntries`), `Array#map`. `kept`: moved too, and the
   * result holds the receiver's own elements, whatever its type says (`Array#filter`: `filterM` keeps the receiver's
   * element type, so a predicate that narrows the element is not carried). Absent: the call takes no such operand. */
  readonly unknownOperands?: "inspected" | "moved" | "kept"
  /** The own keys the call reflects are those of its operand's carrier, never a declared subset (T-P6-46, T-TRK-52):
   * a `Record<string, V>` declares every string key, its `map` carrier holds every own enumerable key of the object (the
   * `tsl-value/0` codec, T-P2-158), and a record value never flows into one (the translation has no conversion,
   * TSL-E512). So the read needs no exact operand. Absent: the row's `facts.reflects` stands. */
  readonly reflectsCarrierKeys?: true
  /** The call also sees an own key that is not enumerable, which the carrier of a string-keyed plain object does not hold (T-P6-786): the operand is an
   * object that was made in the program and that no other code can have changed (the front end's R-Exact, spec 007 §6). Absent: it sees none. */
  readonly seesHiddenKeys?: true
  /** The call makes the string-keyed plain object that it answers, and each key of it is enumerable (CreateDataPropertyOrThrow, ECMA-262 §7.3.7; T-P6-786).
   * An object literal of that type is lowered to such a call. Absent: nothing says so. */
  readonly makesPlainObject?: true
  /** The form reads the host's local time (realm.8, T-P6-54; T-TRK-52): `always`, or `without-offset` for the string
   * parse, which reads it for a date-time string without an offset only (T-P6-55, ECMA-262 §21.4.3.2, §21.4.1.32).
   * Absent: it reads no time zone. */
  readonly readsLocalTime?: "always" | "without-offset"
  /** The form reads the host clock (T-P6-60, H-18; T-TRK-52): every evaluation is a fresh time value. */
  readonly readsClock?: true
  /** The call makes the object it gives, and that object holds none of the operands (T-P6-356). Said of the form where the member does not always do
   * so: `s.match(o)` gives what the `Symbol.match` of `o` returns. Absent: the row's `facts.result` stands. */
  readonly makesResult?: true
}
export interface FormCall {
  readonly receiver: TsirType | null
  readonly args: readonly TsirType[]
  readonly result: TsirType
  /** The argument EXPRESSIONS, when the caller has them (the front's lowering, the translator). Only a form whose
   * judgement depends on how a value was BUILT reads them: `JSON.stringify` of a record, whose JSON follows the runtime
   * key order of the object literal that built it (T-P5-10). Absent: every such judgement refuses, conservatively. */
  readonly argExprs?: readonly TsirExpr[]
}
export interface TypeResolver {
  /** Follows alias refs to their target; a ref the table does not know, and a record, union or enum
   * declaration, resolve to themselves. */
  readonly resolve: (type: TsirType) => TsirType
  /** Whether a `ref` names a record, union or enum declaration (never `undefined`), as opposed to an alias or
   * an unknown id. Absent: every unresolved ref is taken to be unknown, conservatively. */
  readonly declares?: (type: TsirType) => boolean
  /** Whether a type names an enum declaration (aliases followed): a string-literal union or a string `enum`, both
   * emitted `abbrev … := TsLean.JsString` (T-BLT-36). Absent: no ref is taken to be one, conservatively. */
  readonly enumerates?: (type: TsirType) => boolean
  /** The declared fields, in declaration order, of the record a type names (aliases followed); `undefined` for every
   * other type. Absent: no type is taken to name a record, conservatively (T-P5-10). */
  readonly fields?: (type: TsirType) => readonly TsirField[] | undefined
  /** The members of the union of values told apart by `typeof` (`string | number`, EL-COMP-005) that a type names;
   * `undefined` for every other type. Absent: no type is taken to name one (T-P6-339). */
  readonly members?: (type: TsirType) => readonly TsirType[] | undefined
  /** The constants of the record a type names, which its declaration leaves out, by field name (EL-COMP-018). Absent: not known. */
  readonly constants?: (type: TsirType) => ReadonlyMap<string, TsirTag>
  /** The tags a reader of the record a type names takes from the type and not from the value, by field name (T-P6-340). The
   * translator's, whose Lean records leave them out (`expr.ts#recordTags`). Absent: not known, which is not "none". */
  readonly tags?: (type: TsirType) => ReadonlyMap<string, TsirTag>
}
export interface CallShapeFacts {
  readonly callbacks: ReadonlyMap<number, { readonly params: number; readonly rest: boolean } | "no-single-signature">
  /** How the receiver of a `RegExp` member call holds its `lastIndex` (T-P6-07), read from the syntax by the front end:
   * `fresh` for a literal evaluated at the call (a write lands on an object nothing else can reach), `stateless` for a
   * `const` binding whose initializer is a literal without the `g` flag (`lastIndex` is neither read nor written: the
   * `y` flag is refused at the literal). Absent: unknown, so a form that needs one of the two is not selected. */
  readonly regexReceiver?: "fresh" | "stateless"
  /** Where the regular expression a `String` member takes as its first argument comes from (T-P6-07), read from the
   * syntax like {@link regexReceiver}: `fresh` and `stateless` as there, `global` for a `const` bound to a literal with
   * `g`. Absent: any other source (a parameter, a field, a call result, a `let`), whose value the model may not
   * represent (a sticky or `v` regex, a subclass overriding `[Symbol.replace]`/`[Symbol.split]`/`exec`, an own `exec`),
   * so the `:regexp` forms are not selected and the call stays the opaque external. */
  readonly regexArgument?: "fresh" | "stateless" | "global"
}

/** A reflective read of an `unknown` value (T-P0-45): its first argument is the carrier, a second one (`hasOwn`'s key) a
 * string. */
function unknownObjectForm(id: FormId, args: number, name: string): CallForm {
  return {
    id,
    args: { min: args, max: args },
    site: "unknown-own-keys",
    unknownOperands: "inspected",
    accepts: (call) => {
      if (call.receiver !== null) return `\`Object.${name}\` is a static call`
      if (call.args[0] === undefined || !isUnknownType(call.args[0])) return `an \`Object.${name}\` operand that is not an \`unknown\` value`
      if (args === 2) {
        const key = call.args[1]
        if (key === undefined || !(key.k === "str" || (key.k === "lit" && typeof key.value === "string"))) return `an \`Object.${name}\` key that is not a string`
      }
      return undefined
    },
  }
}

/** The string-keyed plain object a type is (T-P2-158: a TSIR `map` marked `plain`, `Record<string, V>` or an index
 * signature `{ [k: string]: V }`), aliases followed; `undefined` for every other type, an ES `Map` included. */
function plainObjectOf(type: TsirType | undefined, types: TypeResolver): Extract<TsirType, { readonly k: "map" }> | undefined {
  if (type === undefined || !isTypeShaped(type)) return undefined
  const resolved = types.resolve(type)
  return resolved.k === "map" && resolved.plain === true && stringCarried(resolved.key, types) ? resolved : undefined
}

/** The `[K, V]` pair type of a list of pairs (aliases followed), else `undefined`. */
function pairListOf(type: TsirType | undefined, types: TypeResolver): readonly [TsirType, TsirType] | undefined {
  if (type === undefined || !isTypeShaped(type)) return undefined
  const list = types.resolve(type)
  if (list.k !== "array") return undefined
  const pair = types.resolve(list.elem)
  return pair.k === "tuple" && pair.elems.length === 2 ? [pair.elems[0]!, pair.elems[1]!] : undefined
}

/** `Object.entries(m)` of a string-keyed plain object (T-P6-46, ECMA-262 §20.1.2.5): the `[key, value]` pairs of its own
 * enumerable string keys in [[OwnPropertyKeys]] order (§10.1.11.1), which the carrier keeps. The operand is the plain
 * object (never an ES `Map`, whose `entries` is the iterator member `Map#entries`, nor a record), and the result the list
 * of `[string, V]` pairs of its value type. */
const OBJECT_ENTRIES_RECORD: CallForm = {
  id: "Object.entries:record",
  args: { min: 1, max: 1 },
  site: "record-object",
  unknownOperands: "moved",
  reflectsCarrierKeys: true,
  accepts: (call, types) => {
    if (call.receiver !== null) return "`Object.entries` is a static call"
    const source = plainObjectOf(call.args[0], types)
    if (source === undefined) return "an `Object.entries` operand that is not a string-keyed plain object (`Record<string, V>`)"
    const pair = pairListOf(call.result, types)
    if (pair === undefined || !stringCarried(pair[0], types) || !sameType(pair[1], source.value, types)) return "an `Object.entries` result that is not the list of the object's `[string, V]` pairs"
    return undefined
  },
}

/** `Object.keys(m)`, `Object.values(m)` and `Object.hasOwn(m, k)` of a string-keyed plain object (T-P6-786, ECMA-262 §20.1.2.18, §20.1.2.23, §20.1.2.13):
 * the first and the second part of the pairs of {@link OBJECT_ENTRIES_RECORD}, in the same order, and whether one of them has the key `k`. */
function ownKeysForm(member: "keys" | "values" | "hasOwn"): CallForm {
  const args = member === "hasOwn" ? 2 : 1
  return {
    id: `Object.${member}:record`,
    args: { min: args, max: args },
    site: "record-object",
    unknownOperands: "moved",
    ...(member === "hasOwn" ? { seesHiddenKeys: true } : { reflectsCarrierKeys: true }),
    accepts: (call, types) => {
      if (call.receiver !== null) return `\`Object.${member}\` is a static call`
      const source = plainObjectOf(call.args[0], types)
      if (source === undefined) return `an \`Object.${member}\` operand that is not a string-keyed plain object (\`Record<string, V>\`)`
      if (member === "hasOwn") return call.args[1] !== undefined && stringCarried(call.args[1], types) ? undefined : "an `Object.hasOwn` key that is not a string (ToPropertyKey is not modelled)"
      const list = types.resolve(call.result)
      const elem = list.k === "array" ? list.elem : undefined
      if (elem === undefined || !(member === "keys" ? stringCarried(elem, types) : sameType(elem, source.value, types))) return `an \`Object.${member}\` result that is not the list of the object's ${member}`
      return undefined
    },
  }
}

/** `Object.fromEntries(xs)` of an array of `[string, V]` pairs into a string-keyed plain object (T-P6-46, ECMA-262
 * §20.1.2.7): each pair is defined in order by CreateDataPropertyOrThrow (§7.3.7), so a later duplicate key overwrites the
 * value and keeps the first key's position, and the object's own keys are in [[OwnPropertyKeys]] order. A key that is not
 * a string (ToPropertyKey of a number or a symbol), an argument that is not an array (an iterator or another iterable,
 * whose iteration may run user code) and a value of another type than the result's keep the opaque external. Over an
 * array of pairs nothing throws: an entry is a pair, an object (step 4.c of AddEntriesFromIterable). */
const OBJECT_FROM_ENTRIES_RECORD: CallForm = {
  id: "Object.fromEntries:record",
  args: { min: 1, max: 1 },
  site: "record-object",
  unknownOperands: "moved",
  makesPlainObject: true,
  accepts: (call, types) => {
    if (call.receiver !== null) return "`Object.fromEntries` is a static call"
    const result = plainObjectOf(call.result, types)
    if (result === undefined) return "an `Object.fromEntries` result that is not a string-keyed plain object (`Record<string, V>`)"
    const pair = pairListOf(call.args[0], types)
    if (pair === undefined) return "an `Object.fromEntries` argument that is not an array of `[key, value]` pairs (an iterator or another iterable)"
    if (!stringCarried(pair[0], types)) return "an `Object.fromEntries` key that is not a string (ToPropertyKey is not modelled)"
    if (!sameType(pair[1], result.value, types)) return "an `Object.fromEntries` value that is not of the result's value type"
    return undefined
  },
}

const isNumType = (type: TsirType): boolean => type.k === "num" || (type.k === "lit" && typeof type.value === "number")
/** A string or a string-literal type (no alias followed: the receivers of the `String` forms read the same way). */
const isStrType = (type: TsirType): boolean => type.k === "str" || (type.k === "lit" && typeof type.value === "string")

/** The primitive kind a conversion form reads its argument as (T-P6-18): `num` for a number or number literal, `str` for
 * a type whose Lean carrier is `TsLean.JsString` with nothing around it (`stringCarried`: a string, a string literal, a
 * string enum), `bool` for a boolean or boolean literal, aliases followed; `undefined` for every other type (an option,
 * a union, a record, an object: no conversion form reads it). The one decision the forms and the translator's
 * `FACADE` rows share, so the emitted function always matches the accepted argument. */
export function conversionKind(type: TsirType, types: TypeResolver): "num" | "str" | "bool" | undefined {
  const resolved = types.resolve(type)
  if (isNumType(resolved)) return "num"
  if (resolved.k === "bool" || (resolved.k === "lit" && typeof resolved.value === "boolean")) return "bool"
  return stringCarried(resolved, types) ? "str" : undefined
}

/** A global conversion of one primitive argument (`String(x)`, `Number(x)`, `Boolean(x)`, ECMA-262 §22.1.1.1, §21.1.1.1,
 * §20.3.1.1, called without `new`): a number, a string or a boolean. Any other argument is no form's call (an object
 * runs its own `toString` / `valueOf`: the front refuses it, T-P0-41). */
const conversionForm = (id: FormId, name: string): CallForm => ({
  id,
  args: { min: 1, max: 1 },
  accepts: (call, types) => (conversionKind(call.args[0]!, types) === undefined ? `a \`${name}\` argument that is not a number, a string or a boolean` : undefined),
})

/** The key kind of a comparator-less sort (`sort()` / `toSorted()`, ECMA-262 §23.1.3.30.2 SortCompare: `ToString` of each
 * element, compared by code units) over elements of `elem`, aliases followed: `str` for a string or a string-carried
 * enum declaration (a string-literal union or a string `enum`, emitted `abbrev … := TsLean.JsString`, T-BLT-36), whose
 * values are their own keys; `num` for a number, whose key is the `String()` row; `undefined` for every other element
 * type (a boolean, a record, a literal type, an option, an unknown ref: no default-sort row reads it). The one decision
 * the sort forms and the translator's `FACADE` rows share (T-P2-53), so an alias declared in another module (resolved
 * through the program's declarations) reaches the same row as the type it names. */
export function defaultSortKind(elem: TsirType, types: TypeResolver): "str" | "num" | undefined {
  const resolved = types.resolve(elem)
  if (resolved.k === "num") return "num"
  if (resolved.k === "str") return "str"
  return resolved.k === "ref" && types.enumerates?.(resolved) === true ? "str" : undefined
}

/** `xs.sort()` / `xs.toSorted()`: an array of strings or numbers (`defaultSortKind`) that cannot be `undefined`. */
function sortDefaultForm(id: FormId, member: "sort" | "toSorted"): CallForm {
  return {
    id,
    args: { min: 0, max: 0 },
    accepts: (call, types) => {
      if (call.receiver === null || call.receiver.k !== "array") return "the receiver is not an array value"
      const elem = call.receiver.elem
      if (mayHoldUndefined(elem, types)) return `a \`${member}\` over elements that may be \`undefined\``
      return defaultSortKind(elem, types) !== undefined ? undefined : `a comparator-less \`${member}\` over an element type that is not string or number`
    },
  }
}

/** `xs.sort(cmp)` / `xs.toSorted(cmp)`: a comparator over elements that cannot be `undefined`. JavaScript calls it with the two compared elements
 * and nothing else: it takes both, the first, neither (T-P6-261), or a list of them (a rest parameter of elements). */
function sortComparatorForm(id: FormId, member: "sort" | "toSorted"): CallForm {
  return {
    id,
    args: { min: 1, max: 1 },
    callback: { arg: 0, params: 2, all: true },
    accepts: (call, types) => {
      if (call.receiver === null || call.receiver.k !== "array") return "the receiver is not an array value"
      if (mayHoldUndefined(call.receiver.elem, types)) return `a \`${member}\` over elements that may be \`undefined\``
      const cmp = call.args[0]
      if (cmp === undefined) return undefined
      const shapeIssue = callbackShapeRejection(member, cmp, 2, 0, undefined)
      if (shapeIssue !== undefined) return shapeIssue
      if (cmp.k !== "fn") return `a \`${member}\` comparator that is not a function value`
      if (conversionKind(cmp.result, types) !== "num") return `a \`${member}\` comparator whose result is not a number`
      const taken = restSplit(cmp)
      if (taken.fixed.length > 2) return `the \`${member}\` comparator declares ${taken.fixed.length} parameters: JavaScript passes the two compared elements`
      const elem = call.receiver.elem
      return taken.elem === undefined || [...taken.fixed, taken.elem].every((type) => sameType(type, elem, types)) ? undefined : `the \`${member}\` comparator has a rest parameter, and does not take the elements as they are`
    },
  }
}

function mayHoldUndefined(type: TsirType, types: TypeResolver, seen: ReadonlySet<TsirType> = new Set()): boolean {
  switch (type.k) {
    case "undef":
    case "void":
    case "opaque":
    case "lib":
      return true
    case "option":
      return type.none !== "null"
    case "ref": {
      if (seen.has(type)) return true
      if (types.declares?.(type) === true) return false
      const resolved = types.resolve(type)
      return resolved === type ? true : mayHoldUndefined(resolved, types, new Set([...seen, type]))
    }
    default:
      return false
  }
}

/** The callback arity the facade forms model (T-P2-30): the value (and,
 * `reduce`, the accumulator) and optionally the index. `facts`, when given,
 * is the checker's own signature shape (arity including optional parameters,
 * and the rest-parameter bit), which a lowered `TsirType["k"] === "fn"` alone
 * cannot distinguish; when absent (the translator's checker-less
 * re-derivation, `libCallThrows`), the arity check is skipped — the front end
 * has already refused every shape it does not model before any TSIR exists. */
function callbackShapeRejection(member: string, callback: TsirType | undefined, expected: number, arg: number, facts: CallShapeFacts | undefined): string | undefined {
  if (callback === undefined || callback.k !== "fn") return `the \`${member}\` callback is not a function value`
  const shape = facts?.callbacks.get(arg)
  if (shape === undefined) return undefined
  if (shape === "no-single-signature") return `the \`${member}\` callback has no single call signature`
  if (shape.rest || (shape.params !== expected && shape.params !== expected + 1)) {
    return `the \`${member}\` callback declares ${shape.rest ? "a rest parameter" : `${shape.params} parameter(s)`}: JavaScript passes (value, index, array), the facade form passes ${expected === 2 ? "(accumulator, value[, index])" : "(value[, index])"} only`
  }
  return undefined
}

function indexParameterRejection(member: string, callback: TsirType | undefined, indexAt: number): string | undefined {
  if (callback === undefined || callback.k !== "fn") return undefined
  if (callback.params.length === indexAt + 1 && callback.params[indexAt]!.k !== "num") {
    return `the \`${member}\` callback's index parameter is not typed \`number\``
  }
  return undefined
}

function predicateResultRejection(member: string, callback: TsirType | undefined): string | undefined {
  if (callback === undefined || callback.k !== "fn") return undefined
  const result = callback.result
  if (result.k !== "bool" && !(result.k === "lit" && typeof result.value === "boolean")) {
    return `the \`${member}\` callback does not return a boolean (JavaScript tests its truthiness)`
  }
  return undefined
}

/** The form without the index takes a function of up to `values` parameters, and its sibling `<member>:idx` one that also declares the index.
 * A rest parameter would take the array too, which neither passes. */
function arityRejection(member: string, callback: Extract<TsirType, { readonly k: "fn" }>, idx: boolean, values: number): string | undefined {
  if (callback.rest === true) return `the \`${member}\` callback declares a rest parameter: JavaScript passes the array too`
  const count = callback.params.length
  return (idx ? count === values + 1 : count <= values) ? undefined : `the \`${member}\` callback declares ${count} parameter(s)`
}

const elementCallbackForm = (id: FormId, member: string, idx: boolean, predicate: boolean, resultFn?: "resultElement"): CallForm => ({
  id,
  args: { min: 1, max: 1 },
  callback: { arg: 0, params: idx ? 2 : 1, predicate, ...(idx ? { indexAt: 1 } : {}) },
  accepts: (call, types) => {
    const callback = call.args[0]
    if (callback === undefined || callback.k !== "fn") return `the \`${member}\` callback is not a function value`
    const arity = arityRejection(member, callback, idx, 1)
    if (arity !== undefined) return arity
    if (idx) {
      const indexIssue = indexParameterRejection(member, callback, 1)
      if (indexIssue !== undefined) return indexIssue
    }
    if (predicate) {
      const predicateIssue = predicateResultRejection(member, callback)
      if (predicateIssue !== undefined) return predicateIssue
    }
    if (call.receiver === null || (call.receiver.k !== "array" && call.receiver.k !== "tuple")) return "the receiver is not an array value"
    void types
    return undefined
  },
})

const reduceForm = (id: FormId, idx: boolean): CallForm => ({
  id,
  args: { min: 2, max: 2 },
  callback: { arg: 0, params: idx ? 3 : 2, ...(idx ? { indexAt: 2 } : {}) },
  accepts: (call) => {
    const callback = call.args[0]
    if (callback === undefined || callback.k !== "fn") return "the `reduce` callback is not a function value"
    const arity = arityRejection("reduce", callback, idx, 2)
    if (arity !== undefined) return arity
    if (idx) {
      const indexIssue = indexParameterRejection("reduce", callback, 2)
      if (indexIssue !== undefined) return indexIssue
    }
    if (call.receiver === null || (call.receiver.k !== "array" && call.receiver.k !== "tuple")) return "the receiver is not an array value"
    return undefined
  },
})

/** Two types are the same constructed type (aliases followed one level at each position the forms compare). */
function sameType(a: TsirType, b: TsirType, types: TypeResolver): boolean {
  return typeKey(types.resolve(a)) === typeKey(types.resolve(b))
}

/** Whether a type's Lean carrier is `TsLean.JsString` with nothing around it: `string`, a string literal, or an enum
 * declaration (a string-literal union or a string `enum`, `abbrev … := TsLean.JsString`), aliases followed (C03.45). A
 * number literal is `JsNum`, an option is `Option`, a record or union declaration its own structure: none is. */
function stringCarried(type: TsirType, types: TypeResolver): boolean {
  const resolved = types.resolve(type)
  if (resolved.k === "str") return true
  if (resolved.k === "lit") return typeof resolved.value === "string"
  return resolved.k === "ref" && types.enumerates?.(resolved) === true
}

/** The element compare of the Set constructor forms: the same constructed type, or two string-carried types (C03.45:
 * `new Set<string>(lits)` is the same Lean list and the same `JsKey.str` elements, the values unchanged). The criterion
 * is the Lean carrier, never TypeScript assignability (a record assignable to another is carried differently). */
function sameSetElement(source: TsirType, result: TsirType, types: TypeResolver): boolean {
  return sameType(source, result, types) || (stringCarried(source, types) && stringCarried(result, types))
}

const NOT_A_MAP = "a mismatched element type: the constructed Map's key or value type is not one the model represents (a Map key or value that maps to no TSIR type)"
const NOT_A_SET = "a mismatched element type: the constructed Set's element type is not one the model represents (an element that maps to no TSIR type)"

/** May a value of a map's argument land at the constructed map's value type, where its flow site converts it (`resultEntries`,
 * `flow-facts.ts`; T-P6-396)? Two scalars of different kinds never do. A flow with no conversion is refused by the translator. */
function mayLand(source: TsirType, result: TsirType, types: TypeResolver): boolean {
  const [from, to] = [conversionKind(source, types), conversionKind(result, types)]
  return from === undefined || to === undefined || from === to
}

/** Whether `arg` is an array of `[K, V]` tuples whose keys are carried as the constructed map's (`conversionKind`: a kind
 * the facade wraps in a `JsKey`, a literal of it included, T-P6-181) and whose values may land at its value type: `"ok"`
 * or `"mismatch"`. */
function entriesOf(arg: TsirType, result: Extract<TsirType, { readonly k: "map" }>, types: TypeResolver): "ok" | "mismatch" {
  const source = types.resolve(arg)
  if (source.k !== "array") return "mismatch"
  const entry = types.resolve(source.elem)
  if (entry.k !== "tuple" || entry.elems.length !== 2) return "mismatch"
  if (!mayLand(entry.elems[1]!, result.value, types)) return "mismatch"
  return sameKeyKind(entry.elems[0]!, result.key, types) ? "ok" : "mismatch"
}

/** Are both keys carried as one kind of `JsKey` (a literal and an enum of it included, T-P6-181)? */
function sameKeyKind(source: TsirType, result: TsirType, types: TypeResolver): boolean {
  const kind = conversionKind(result, types)
  return kind !== undefined && conversionKind(source, types) === kind
}

/** Why a `Map#get` call is not the `Map.get` form, or `undefined` (T-P2-138). The key is one the facade wraps (`JsKey`) and
 * the argument a value of that kind (in both places a literal or a string enum included: the same Lean carrier,
 * T-P6-181). The result is the value type or `undefined`, one option: a value `V | undefined` has one absent value in
 * JavaScript, so its option is the result (the emitter joins the two), and over a value that may be `null` the result has both nils. */
function mapGetRejection(call: FormCall, types: TypeResolver): string | undefined {
  const map = call.receiver === null ? undefined : types.resolve(call.receiver)
  if (map === undefined || map.k !== "map") return "the receiver is not a map value"
  const kind = conversionKind(map.key, types)
  if (kind === undefined) return "a `Map.prototype.get` over a key type that is not string, number or boolean"
  if (call.args[0] === undefined || conversionKind(call.args[0], types) !== kind) return "a `Map.prototype.get` argument of another kind than the key type"
  const value = types.resolve(map.value)
  const nils = value.k === "option" && value.none !== "undef" ? "both" : "undef"
  const result = types.resolve(call.result)
  return result.k === "option" && result.none === nils && sameType(result.some, value.k === "option" ? value.some : value, types) ? undefined : "a `Map.prototype.get` result that is not the map's value type or `undefined`"
}

/** The name of an argument's kind in a refusal detail (D-03 §4): a string, an iterator, a non-array iterable. */
function constructorArgKind(arg: TsirType): string {
  // An iterator (`m.keys()`, a generator call) is a library value whose type the model does not map: the front lowers
  // such an argument with no TSIR type, so it has no `k` to read.
  if (typeof (arg as { readonly k?: unknown }).k !== "string") return "an iterator or other non-array iterable argument (its type has no TSIR mapping)"
  switch (arg.k) {
    case "str":
      return "a string argument (iterating a string, code units or code points, is not modelled: EL-COMP-012)"
    case "lit":
      return typeof arg.value === "string" ? "a string argument (iterating a string, code units or code points, is not modelled: EL-COMP-012)" : "a non-iterable argument"
    case "undef":
    case "null":
    case "void":
      return "an undefined or null argument (write the no-argument constructor)"
    case "option":
      return "an optional argument (it may be undefined or null)"
    case "tuple":
      return "a non-array iterable argument (a tuple)"
    case "map":
      return "a non-array iterable argument (a Map)"
    case "set":
      return "a non-array iterable argument (a Set)"
    case "lib":
    case "opaque":
      return "an iterator or other non-array iterable argument"
    case "array":
      return "an array argument"
    case "ref":
      return "a non-array iterable or non-iterable argument (a record, union or class value)"
    default:
      return "a non-iterable argument"
  }
}

function mapConstructorRejection(arg: TsirType, result: Extract<TsirType, { readonly k: "map" }>, types: TypeResolver): string {
  const source = types.resolve(arg)
  if (source.k === "map") return "a mismatched element type: the argument Map's key or value type differs from the constructed Map's"
  if (source.k === "array") {
    const entry = types.resolve(source.elem)
    if (entry.k !== "tuple" || entry.elems.length !== 2) return "a mismatched element type: the array's elements are not [key, value] tuples"
    if (conversionKind(result.key, types) === undefined && sameType(entry.elems[0]!, result.key, types)) return "a Map key type that is not string, number or boolean (the entries form builds `JsKey`s)"
    return "a mismatched element type: the entries' key or value type differs from the constructed Map's"
  }
  return `${constructorArgKind(source)}: \`new Map\` is modelled for no argument, a Map of the same key and value types, or an array of [key, value] tuples`
}

function setConstructorRejection(arg: TsirType, result: TsirType, types: TypeResolver): string {
  const source = types.resolve(arg)
  void result
  if (source.k === "set") return "a mismatched element type: the argument Set's element type differs from the constructed Set's"
  // C03.23: an array whose element type is not the constructed Set's (`new Set<number | undefined>(nums)`).
  if (source.k === "array") return "a mismatched element type: the array's element type differs from the constructed Set's"
  return `${constructorArgKind(source)}: \`new Set\` is modelled for no argument, an array, or a Set of the same element type`
}

/** Whether a value is TSIR-type-shaped at all: a refusal diagnostic (it has no `k`) never is. */
function isTypeShaped(value: TsirType): boolean {
  return typeof (value as { readonly k?: unknown }).k === "string"
}

/** The reason a `new Map(arg)` / `new Set(arg)` whose constructed type the model does not represent is refused,
 * naming the argument's KIND (C03.26, D-03 §4): an argument of the constructor's own shape (a Map for `new Map`, an
 * array or a Set for `new Set`) is a mismatched element type; any other names its kind (`null`, `undefined`, a Set
 * where a Map is expected, an iterator). `undefined` for no argument: nothing to name, the caller refuses with the
 * type mapper's own refusal. The front calls this in place of `selectForm` when the result type is refused, so
 * `selectForm` never sees one (C03.22). */
export function constructorRefusalReason(owner: "Map" | "Set", args: readonly TsirType[], types: TypeResolver): string | undefined {
  const arg = args[0]
  if (arg === undefined) return undefined
  const source = isTypeShaped(arg) ? types.resolve(arg) : arg
  if (owner === "Map") {
    if (isTypeShaped(source) && (source.k === "map" || (source.k === "array" && types.resolve(source.elem).k === "tuple"))) return NOT_A_MAP
    return `${constructorArgKind(source)}: \`new Map\` is modelled for no argument, a Map of the same key and value types, or an array of [key, value] tuples`
  }
  if (isTypeShaped(source) && (source.k === "set" || source.k === "array")) return NOT_A_SET
  return `${constructorArgKind(source)}: \`new Set\` is modelled for no argument, an array, or a Set of the same element type`
}

/** The JSON text of a modelled `JSON.stringify` value, as a tree over its static type (T-P5-06, T-P5-10, `TsLean.Json`):
 * the translator spells one `TsLean.Json` encoder per node. `object` lists the record's members in the RUNTIME key order
 * of the object, each with the field it reads and whether an absent value (`none`) omits it. */
export type JsonShape =
  | { readonly k: "num" | "str" | "bool" | "nil" }
  | { readonly k: "nullable"; readonly some: JsonShape }
  | { readonly k: "array"; readonly elem: JsonShape }
  | { readonly k: "tuple"; readonly elems: readonly JsonShape[]; readonly type: TsirType }
  /** A value of one of several kinds that `typeof` tells apart, each with its own encoder (T-P6-339). */
  | { readonly k: "union"; readonly union: TsirType; readonly members: readonly JsonShape[] }
  | { readonly k: "object"; readonly record: TsirType; readonly members: readonly JsonMember[] }

/** One property of a serialized record: `"key":value`, or nothing when `omitNone` and the field's Lean value is `none`
 * (an optional field that is absent, or a field whose value is `undefined`: `SerializeJSONObject` skips both). `constant` is the value
 * of a key that the record leaves out: every object of the type has it there. */
export interface JsonMember {
  readonly key: string
  readonly value: JsonShape
  readonly omitNone: boolean
  readonly constant?: TsirTag
}

/** How the serialized value was built, which is what decides a record's key order (T-P5-10): the expression that builds
 * it (an object literal fixes the order, ECMA-262 `OrdinaryOwnPropertyKeys`), `absent` for a value that is `null` or
 * `undefined` (its encoder is never applied), or `unknown` (a parameter, a local, a call result: the order is not known). */
export type JsonWitness = TsirExpr | "absent" | "unknown"

/** The shapes of the tuples and the records met in one value, by what is known of how each was built: a tuple by its type, a record by its declaration. */
type JsonShapes = Map<TsirType | string, { readonly absent?: JsonShape; readonly unknown?: JsonShape }>

const IDENTITY_TYPES: TypeResolver = { resolve: (type) => type }

/** Are two shapes the same? Each pair of their parts is compared once: a part that several lead to is one object, and its text would double with each level. */
function isSame(a: unknown, b: unknown, met: Map<unknown, Set<unknown>> = new Map()): boolean {
  if (a === b) return true
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false
  const before = met.get(a) ?? new Set()
  if (before.has(b)) return true
  met.set(a, before.add(b))
  const [of, its] = [a, b].map((value) => new Map(Object.entries(value)))
  return of!.size === its!.size && [...of!].every(([key, part]) => its!.has(key) && isSame(part, its!.get(key), met))
}

/** An array index key (ECMA-262 §6.1.7: a canonical numeric string below 2^32 - 1): `OrdinaryOwnPropertyKeys` lists
 * these first, in ascending numeric order, whatever the insertion order. */
function isArrayIndexKey(key: string): boolean {
  return /^(0|[1-9][0-9]*)$/.test(key) && Number(key) < 2 ** 32 - 1
}

/** A string with a lone surrogate code unit (Lean's `String` cannot spell it as a key). */
function hasLoneSurrogate(s: string): boolean {
  return /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s)
}

/** The witness of a nested value of `witness`: the expression itself when it is a literal that builds the value, `absent`
 * for `null` / `undefined`, `unknown` otherwise. */
function nestedWitness(expr: TsirExpr): JsonWitness {
  if (expr.type.k === "null" || expr.type.k === "undef" || (expr.k === "lit" && expr.value === null)) return "absent"
  return expr.k === "object" || expr.k === "array" ? expr : "unknown"
}

/** The JSON shape of `JSON.stringify(v)` for a value of `type` built as `witness` says, or why it is not the modelled
 * form (a string). Modelled: numbers, strings, booleans and their literals, string enums, `null`, arrays and tuples of
 * modelled values, a union of such values that `typeof` tells apart (`string | number`), `T | null`, aliases followed, and, as an array or tuple ELEMENT (`element`), `undefined` and
 * `T | undefined` (an `undefined` element serializes as `null`, ECMA-262 §25.5.2.6 step 8.b). A RECORD is modelled only
 * where its runtime key order is known (T-P5-10): the value is an object literal (at every nesting level: a nested record
 * is a literal too, an array of records an array literal whose items are literals listing their keys in one order), whose
 * order is its spelling, array index keys first in ascending order (`OrdinaryOwnPropertyKeys`); a value that is `null`
 * or `undefined` is never serialized, so its encoder uses the declaration order. A record read from anywhere else (a
 * parameter, a local, a field, a call) has a key SET R-Exact fixes but an ORDER the model does not carry. Such a value
 * serializes without user code and without a JavaScript throw. A top-level value that may be `undefined` is not modelled
 * (`JSON.stringify(undefined)` is `undefined`, not a string), nor a union told apart by a tag, a `bigint` (a TypeError), a Map or Set
 * (`{}`). A call that is not modelled stays the opaque external only when it always answers a string (or throws): one
 * that may answer `undefined` is refused `TSL-E214` by the front end (T-P6-94, EL-COMP-011 §12). */
export function jsonStringifyShape(type: TsirType, element: boolean, witness: JsonWitness, types: TypeResolver, seen: ReadonlySet<string> = new Set(), known: JsonShapes = new Map()): JsonShape | string {
  if (!isTypeShaped(type)) return "a value whose type has no TSIR mapping"
  if (types.enumerates?.(type) === true) return { k: "str" }
  const resolved = types.resolve(type)
  switch (resolved.k) {
    case "num":
    case "str":
    case "bool":
      return { k: resolved.k }
    case "null":
      return { k: "nil" }
    case "lit":
      if (resolved.value !== null && typeof resolved.value === "object") return "a `bigint` value (`JSON.stringify` throws a TypeError)"
      return { k: typeof resolved.value === "string" ? "str" : typeof resolved.value === "number" ? "num" : typeof resolved.value === "boolean" ? "bool" : "nil" }
    case "undef":
      return element ? { k: "nil" } : "an `undefined` value (`JSON.stringify(undefined)` is `undefined`, not a string)"
    case "option": {
      if (resolved.none === "both") return "a value that may be both `null` and `undefined`"
      if (!element && resolved.none !== "null") return "a value that may be `undefined` (`JSON.stringify(undefined)` is `undefined`, not a string)"
      // The payload is built by the same expression, unless that is `null` / `undefined` (then it is never serialized).
      const some = jsonStringifyShape(resolved.some, element, typeof witness === "object" ? nestedWitness(witness) : witness, types, seen, known)
      return typeof some === "string" ? some : { k: "nullable", some }
    }
    case "array": {
      const items = typeof witness === "object" && witness.k === "array" ? witness.items : undefined
      if (items === undefined || items.length === 0 || items.some((item) => item.k !== "item")) {
        // No element to read the order from: none at all (`absent`, `[]`), or one the model cannot see (`unknown`).
        const elem = jsonStringifyShape(resolved.elem, true, witness === "absent" || items?.length === 0 ? "absent" : "unknown", types, seen, known)
        return typeof elem === "string" ? elem : { k: "array", elem }
      }
      const shapes = items.map((item) => jsonStringifyShape(resolved.elem, true, nestedWitness(item.value), types, seen, known))
      const reason = shapes.find((shape): shape is string => typeof shape === "string")
      if (reason !== undefined) return reason
      if (!shapes.every((shape) => isSame(shape, shapes[0]))) return "an array of records whose literals list their keys in different orders (one encoder serializes every element)"
      return { k: "array", elem: shapes[0] as JsonShape }
    }
    case "tuple": {
      const items = typeof witness === "object" && witness.k === "array" && witness.items.length === resolved.elems.length && witness.items.every((item) => item.k === "item") ? witness.items : undefined
      // A type that holds a tuple twice holds one object twice (`shared-types.ts`): without this, the walk doubles with each level.
      const before = typeof witness === "string" ? known.get(resolved)?.[witness] : undefined
      if (before !== undefined) return before
      const elems: JsonShape[] = []
      for (const [index, elem] of resolved.elems.entries()) {
        const shape = jsonStringifyShape(elem, true, items !== undefined ? nestedWitness(items[index]!.value) : witness === "absent" ? "absent" : "unknown", types, seen, known)
        if (typeof shape === "string") return shape
        elems.push(shape)
      }
      const shape: JsonShape = { k: "tuple", elems, type: resolved }
      if (typeof witness === "string") known.set(resolved, { ...known.get(resolved), [witness]: shape })
      return shape
    }
    case "ref": {
      const kinds = types.members?.(resolved)
      if (kinds !== undefined) {
        const members: JsonShape[] = []
        for (const kind of kinds) {
          const member = jsonStringifyShape(kind, element, witness, types, seen, known)
          if (typeof member === "string") return member
          members.push(member)
        }
        return { k: "union", union: resolved, members }
      }
      const fields = types.fields?.(resolved)
      if (fields === undefined) return "a value of a named type that is not a record (a union told apart by a tag, or a type the model does not resolve)"
      return jsonRecordShape(resolved, fields, witness, types, seen, known)
    }
    default:
      return `a \`${resolved.k}\` value (only numbers, strings, booleans, null, string enums, records, arrays and tuples of them are modelled)`
  }
}

/** The shape of a record value (`ref` names a record declaration with `fields`): its members in the runtime key order of
 * the object literal that built it (`witness`), or in declaration order when it is never serialized (`absent`). */
function jsonRecordShape(ref: Extract<TsirType, { readonly k: "ref" }>, fields: readonly TsirField[], witness: JsonWitness, types: TypeResolver, seen: ReadonlySet<string>, known: JsonShapes): JsonShape | string {
  let spelled: readonly { readonly name: string; readonly value: JsonWitness }[]
  if (witness === "absent") {
    // Never serialized: any order is the value's; a recursive record would need an infinite encoder.
    if (seen.has(ref.decl)) return "a recursive record that is never serialized"
    // It leads to none of the records that it is met in now: that one would be recursive, and no recursive record has a shape.
    const before = known.get(ref.decl)?.absent
    if (before !== undefined) return before
    spelled = fields.map((field) => ({ name: field.name, value: "absent" }))
  } else if (witness !== "unknown" && witness.k === "object") {
    const literal = types.resolve({ k: "ref", decl: witness.decl })
    if (literal.k !== "ref" || literal.decl !== ref.decl) return "an object literal of a different record than the serialized value's"
    spelled = witness.fields.map((field) => ({ name: field.name, value: nestedWitness(field.value) }))
  } else {
    return "a record value that is not an object literal (its JSON follows the runtime key ORDER of the object, which the model carries only for a literal)"
  }
  const names = spelled.map((field) => field.name)
  if (new Set(names).size !== names.length) return "an object literal that names a key twice"
  const ordered = [...spelled.filter((f) => isArrayIndexKey(f.name)).sort((a, b) => Number(a.name) - Number(b.name)), ...spelled.filter((f) => !isArrayIndexKey(f.name))]
  const inner = new Set([...seen, ref.decl])
  const members: JsonMember[] = []
  for (const { name, value } of ordered) {
    const field = fields.find((f) => f.name === name)
    const constant = field === undefined ? types.constants?.(ref).get(name) : undefined
    if (field === undefined && constant === undefined) return `an object literal key ${JSON.stringify(name)} that is not a field of the record`
    if (hasLoneSurrogate(name)) return `a record key with a lone surrogate (${JSON.stringify(name)})`
    if (field === undefined) {
      members.push({ key: name, value: { k: typeof constant === "string" ? "str" : "bool" }, omitNone: false, constant: constant! })
      continue
    }
    const slot = types.resolve(field.type)
    if (slot.k === "undef" || slot.k === "void") return `a field ${JSON.stringify(name)} that is always \`undefined\``
    if (slot.k === "option" && slot.none === "both") return `a field ${JSON.stringify(name)} that may be both \`null\` and \`undefined\``
    // The field's Lean value (`fieldValueType`): an optional field is `Option T`, one `Option` when its type is already
    // `T | undefined`. An optional `T | null` would be one `Option` for an absent key (omitted) and a `null` (`"k":null`),
    // and an optional alias of an option would be read twice: neither is modelled.
    if (field.optional && slot.k === "option" && !(slot.none === "undef" && field.type.k === "option")) {
      return `an optional field ${JSON.stringify(name)} whose type is a nullable or aliased option`
    }
    // `none` is omitted for an optional field and for a `T | undefined` one (`SerializeJSONObject` skips an `undefined`
    // value); a `T | null` field serializes its `none` as `null` (the payload's shape is `nullable`).
    const omitNone = field.optional || (slot.k === "option" && slot.none === "undef")
    const payload = slot.k === "option" && slot.none === "undef" ? slot.some : field.type
    // A present value of the slot is serialized as a top-level value of its payload type (`undefined` was taken off).
    const shape = jsonStringifyShape(payload, false, value, types, inner, known)
    if (typeof shape === "string") return shape
    members.push({ key: name, value: shape, omitNone })
  }
  const shape: JsonShape = { k: "object", record: ref, members }
  if (witness === "absent") known.set(ref.decl, { absent: shape })
  return shape
}

/** Why `JSON.stringify(v)` of a value of this type, built as `witness` says, is not the modelled form, `undefined` when
 * it is (`jsonStringifyShape`). Without a witness or a resolver, a record is never modelled. */
export function jsonStringifyRejection(type: TsirType, element: boolean, witness: JsonWitness = "unknown", types: TypeResolver = IDENTITY_TYPES): string | undefined {
  const shape = jsonStringifyShape(type, element, witness, types)
  return typeof shape === "string" ? shape : undefined
}

/** The value `JSON.parse(s) as T` decodes the parsed JSON value into, as a tree over `T` (T-P5-09, `TsLean.Json`): the
 * translator spells one `TsLean.Json` decoder per node. `object` lists the record's DECLARED fields (the JSON object's
 * other keys are dropped: the cast value is not exact, EL-COMP-007 §6), each `optional` when an absent key is the
 * field's absent value. `tags` are the tags a reader of the record takes from its type ({@link TypeResolver.tags}), which the
 * parsed object must have: `undefined` where the resolver does not say them, and then the shape has no decoder. */
export type JsonParseShape =
  | { readonly k: "num" | "str" | "bool" | "nil" }
  | { readonly k: "nullable"; readonly some: JsonParseShape }
  | { readonly k: "array"; readonly elem: JsonParseShape }
  | { readonly k: "object"; readonly record: TsirType; readonly fields: readonly JsonParseField[]; readonly tags: ReadonlyMap<string, TsirTag> | undefined }

/** One declared field of a decoded record: its key, its value's shape, and whether an absent key is admitted (`k?: T`
 * or `k: T | undefined`: the Lean value is `none`). */
export interface JsonParseField {
  readonly key: string
  readonly value: JsonParseShape
  readonly optional: boolean
}

/** The decoder shape of the target `T` of a cast `JSON.parse(s) as T` (T-P5-09), or why it is not modelled (a string).
 * A parsed JSON value is `null`, a boolean, a finite number, a string, an array or a plain object (H-14: `isJson`), so
 * modelled targets are built from exactly those: `number`, `string`, `boolean`, `null`, `T | null`, arrays (readonly or
 * not) and records (aliases followed) whose fields are such values, an optional field or a `T | undefined` one taking an
 * absent key. Not modelled: a literal or an enum (a value test the decoder does not make), a tuple, a union, a `Map` or
 * `Set` (no JSON value is one), `undefined` (no JSON value is), a recursive record, a field that may be both `null` and
 * absent, a field always `undefined`, a key with a lone surrogate. */
export const jsonParseShape = (type: TsirType, types: TypeResolver): JsonParseShape | string => walked(parseShape(type, types, new Set(), new Map()))

/** `within`: the records whose fields are being read. A reason ends the whole walk, so only a record that has its shape leaves it.
 * `known`: the shapes of those, each record once (T-P6-450). */
function* parseShape(type: TsirType, types: TypeResolver, within: Set<string>, known: Map<string, JsonParseShape>): Walk<JsonParseShape | string> {
  if (!isTypeShaped(type)) return "a target whose type has no TSIR mapping"
  if (types.enumerates?.(type) === true) return "an enum target (a value test the decoder does not make)"
  const resolved = types.resolve(type)
  switch (resolved.k) {
    case "num":
    case "str":
    case "bool":
      return { k: resolved.k }
    case "null":
      return { k: "nil" }
    case "option": {
      if (resolved.none !== "null") return "a target that may be `undefined` (no JSON value is `undefined`)"
      const some = yield* deeper(parseShape(resolved.some, types, within, known))
      if (typeof some === "string") return some
      if (some.k === "nullable" || some.k === "nil") return "a nested `null` option"
      return { k: "nullable", some }
    }
    case "array": {
      const elem = yield* deeper(parseShape(resolved.elem, types, within, known))
      return typeof elem === "string" ? elem : { k: "array", elem }
    }
    case "ref": {
      const fields = types.fields?.(resolved)
      if (fields === undefined) return "a named target that is not a record (a union, or a type the model does not resolve)"
      if (within.has(resolved.decl)) return "a recursive record target"
      const before = known.get(resolved.decl)
      if (before !== undefined) return before
      within.add(resolved.decl)
      const decoded: JsonParseField[] = []
      for (const field of fields) {
        if (hasLoneSurrogate(field.name)) return `a record key with a lone surrogate (${JSON.stringify(field.name)})`
        const slot = types.resolve(field.type)
        if (slot.k === "undef" || slot.k === "void") return `a field ${JSON.stringify(field.name)} that is always \`undefined\``
        if (slot.k === "option" && slot.none === "both") return `a field ${JSON.stringify(field.name)} that may be both \`null\` and \`undefined\``
        // An optional field is one `Option` (an alias of an option is read once more): an optional `T | null` would be one
        // `Option` for an absent key and for `null`, and an optional alias of an option two (as `JSON.stringify`'s rule).
        if (field.optional && slot.k === "option" && !(slot.none === "undef" && field.type.k === "option")) {
          return `an optional field ${JSON.stringify(field.name)} whose type is a nullable or aliased option`
        }
        const optional = field.optional || (slot.k === "option" && slot.none === "undef")
        const payload = slot.k === "option" && slot.none === "undef" ? slot.some : field.type
        const shape = yield* deeper(parseShape(payload, types, within, known))
        if (typeof shape === "string") return shape
        decoded.push({ key: field.name, value: shape, optional })
      }
      const tags = types.tags?.(resolved)
      const lone = [...(tags?.keys() ?? [])].find(hasLoneSurrogate)
      if (lone !== undefined) return `a record tag with a lone surrogate (${JSON.stringify(lone)})`
      within.delete(resolved.decl)
      const shape: JsonParseShape = { k: "object", record: resolved, fields: decoded, tags }
      known.set(resolved.decl, shape)
      return shape
    }
    default:
      return `a \`${resolved.k}\` target (only numbers, strings, booleans, null, arrays and records of them are modelled)`
  }
}

/** The result type of the `JSON.parse` form: the carrier `unknown` (a guarded result), or the target of a cast whose
 * decoder shape is modelled (`jsonParseShape`). */
function jsonParseResultRejection(result: TsirType, types: TypeResolver): string | undefined {
  if (isUnknownType(result)) return undefined
  const shape = jsonParseShape(result, types)
  return typeof shape === "string" ? `a \`JSON.parse\` cast to ${shape}` : undefined
}

/** A white-space trimming member (T-P6-99): no argument, over a string value. */
function trimForm(id: "String.trim" | "String.trimStart" | "String.trimEnd"): CallForm {
  return { id, args: { min: 0, max: 0 }, accepts: (call) => (call.receiver !== null && isStrType(call.receiver) ? undefined : "the receiver is not a string value") }
}

const FORMS: Record<FormId, CallForm> = {
  "Array.map": { ...elementCallbackForm("Array.map", "map", false, false), unknownOperands: "moved" },
  "Array.map:idx": elementCallbackForm("Array.map:idx", "map", true, false),
  "Array.filter": { ...elementCallbackForm("Array.filter", "filter", false, true), unknownOperands: "kept" },
  "Array.filter:idx": elementCallbackForm("Array.filter:idx", "filter", true, true),
  "Array.find": elementCallbackForm("Array.find", "find", false, true),
  "Array.find:idx": elementCallbackForm("Array.find:idx", "find", true, true),
  "Array.some": { ...elementCallbackForm("Array.some", "some", false, true), unknownOperands: "inspected" },
  "Array.some:idx": elementCallbackForm("Array.some:idx", "some", true, true),
  "Array.every": { ...elementCallbackForm("Array.every", "every", false, true), unknownOperands: "inspected" },
  "Array.every:idx": elementCallbackForm("Array.every:idx", "every", true, true),
  "Array.reduce": reduceForm("Array.reduce", false),
  "Array.reduce:idx": reduceForm("Array.reduce:idx", true),
  "Array.flat": {
    id: "Array.flat",
    args: { min: 0, max: 0 },
    accepts: (call) => (call.receiver !== null && (call.receiver.k === "array" || call.receiver.k === "tuple") ? undefined : "the receiver is not an array value"),
  },
  "Array.slice": {
    id: "Array.slice",
    args: { min: 0, max: 2 },
    accepts: (call) => {
      if (call.receiver === null || (call.receiver.k !== "array" && call.receiver.k !== "tuple")) return "the receiver is not an array value"
      return call.args.every(isNumType) ? undefined : "a `slice` bound that is not a plain number"
    },
  },
  // `xs.at(i)` (ECMA-262 §23.1.3.1): one plain-number index, over an ARRAY (a tuple is a product, its members have
  // different types, so the `T | undefined` of a list read does not describe it). Never a JavaScript throw: the index
  // goes through `ToIntegerOrInfinity`, which a number cannot make throw; a fractional index is a MODEL failure
  // (`nonIntegral`), not a throw, so the form has no `throws`.
  "Array.at": {
    id: "Array.at",
    args: { min: 1, max: 1 },
    accepts: (call, types) => {
      if (call.receiver === null || call.receiver.k !== "array") return "the receiver is not an array value"
      // `(W | undefined)[]` is modelled (T-BLT-15): the row's Lean result is `Option (Option W)` and the translator joins it
      // (`flattenOption`), because an element `undefined` and an index out of range are one JavaScript value. So is `(W | null)[]`,
      // whose `null` stays another value than the missing index (T-P6-792). An element that may be `undefined` in another way (`undefined`, `void`, `opaque`, `lib`, an unresolved `ref`) and an option of an option stay
      // the opaque external.
      const elem = types.resolve(call.receiver.elem)
      // (`mayHoldUndefined` is true of an option payload: an option of an option is not joined either.)
      const payload = elem.k === "option" ? types.resolve(elem.some) : elem
      if (mayHoldUndefined(payload, types)) return "an element type that may be undefined in a way the one-level join does not cover"
      return call.args[0] !== undefined && isNumType(call.args[0]) ? undefined : "an `at` index that is not a plain number"
    },
  },
  "Array.concat": {
    id: "Array.concat",
    args: { min: 1, max: 1 },
    accepts: (call) => {
      if (call.receiver === null || (call.receiver.k !== "array" && call.receiver.k !== "tuple")) return "the receiver is not an array value"
      const arg = call.args[0]
      if (arg === undefined) return "`concat` is modelled only for exactly one array argument"
      const elem = call.receiver.k === "array" ? call.receiver.elem : undefined
      return arg.k === "array" && elem !== undefined && typeKey(arg.elem) === typeKey(elem) ? undefined : "a `concat` argument of a different element type than the receiver"
    },
  },
  "Array.includes:num": {
    id: "Array.includes:num",
    args: { min: 1, max: 1 },
    accepts: (call) => {
      if (call.receiver === null || call.receiver.k !== "array") return "the receiver is not an array value"
      if (call.receiver.elem.k !== "num") return "an `includes` over an element type that is not number"
      return call.args[0] !== undefined && isNumType(call.args[0]) ? undefined : "an `includes` argument that is not a plain number"
    },
  },
  // `xs.includes(v)` over a list of `unknown` values (T-P0-45): SameValueZero over the carrier `TsLean.Unknown`
  // (ECMA-262 §7.2.11), a model failure where two objects meet (the carrier has no identity, R-Identity).
  "Array.includes:unknown": {
    id: "Array.includes:unknown",
    args: { min: 1, max: 1 },
    unknownOperands: "inspected",
    accepts: (call) => {
      if (call.receiver === null || call.receiver.k !== "array") return "the receiver is not an array value"
      if (!isUnknownType(call.receiver.elem)) return "an `includes` over an element type that is not `unknown`"
      return call.args[0] !== undefined && isUnknownType(call.args[0]) ? undefined : "an `includes` argument that is not an `unknown` value"
    },
  },
  "Array.indexOf:num": {
    id: "Array.indexOf:num",
    args: { min: 1, max: 1 },
    accepts: (call) => {
      if (call.receiver === null || call.receiver.k !== "array") return "the receiver is not an array value"
      if (call.receiver.elem.k !== "num") return "an `indexOf` over an element type that is not number"
      return call.args[0] !== undefined && isNumType(call.args[0]) ? undefined : "an `indexOf` argument that is not a plain number"
    },
  },
  "Array.sort:default": sortDefaultForm("Array.sort:default", "sort"),
  "Array.sort:cmp": sortComparatorForm("Array.sort:cmp", "sort"),
  // `xs.toSorted()` / `xs.toSorted(cmp)` (ECMA-262 §23.1.3.34, T-P2-53): the same element rule and comparator shape as
  // `sort`, on a copy (the receiver is never written, so no freshness condition applies). `toSorted` reads a hole as
  // `undefined` where `sort` skips it: vacuous over the element types admitted here, none of which may be `undefined`.
  "Array.toSorted:default": sortDefaultForm("Array.toSorted:default", "toSorted"),
  "Array.toSorted:cmp": sortComparatorForm("Array.toSorted:cmp", "toSorted"),
  "Array.isArray": { id: "Array.isArray", args: { min: 1, max: 1 }, typeTest: "isArray", accepts: () => undefined },
  // `Object.hasOwn(o, k)` / `Object.keys(o)` / `Object.values(o)` of an `unknown` value narrowed to an object (T-P0-45,
  // ECMA-262 §20.1.2.13, §20.1.2.18, §20.1.2.23): the carrier's `obj` payload, its own keys in [[OwnPropertyKeys]] order.
  // A value of another kind is a model failure (the checker's narrowing proved it an object).
  "Object.hasOwn:unknown": unknownObjectForm("Object.hasOwn:unknown", 2, "hasOwn"),
  "Object.keys:unknown": unknownObjectForm("Object.keys:unknown", 1, "keys"),
  "Object.values:unknown": unknownObjectForm("Object.values:unknown", 1, "values"),
  "Object.entries:record": OBJECT_ENTRIES_RECORD,
  "Object.keys:record": ownKeysForm("keys"),
  "Object.values:record": ownKeysForm("values"),
  "Object.hasOwn:record": ownKeysForm("hasOwn"),
  "Object.fromEntries:record": OBJECT_FROM_ENTRIES_RECORD,
  // `k in v` of an `unknown` value narrowed to an object (T-P0-77, ECMA-262 §13.10.1: HasProperty §7.3.12 of the object at
  // the key), on the row of `Reflect.has` (§28.1.9: the same HasProperty of an object target, the object first, the key
  // second). The front end builds it from the `in` operator alone: a source `Reflect.has` call is refused TSL-E310 by the
  // row's realm fact before any form is tried. A string key only (a number or symbol key stays TSL-E201).
  "Reflect.has:unknown": {
    id: "Reflect.has:unknown",
    args: { min: 2, max: 2 },
    unknownOperands: "inspected",
    accepts: (call) => {
      if (call.receiver !== null) return "`in` reads no receiver"
      if (!isUnknownType(call.args[0]!)) return "an `in` object that is not an `unknown` value"
      return isStrType(call.args[1]!) ? undefined : "an `in` key that is not a string"
    },
  },
  // A string-literal-typed receiver (`s: "a,b"`, a `const` of literal type) is a string value: one rule, here.
  // A regular-expression separator is the form `String.split:regexp` (T-P6-07), never this one.
  "String.split": {
    id: "String.split",
    args: { min: 0, max: 2 },
    accepts: (call, types) => {
      if (call.receiver === null || !isStrType(call.receiver)) return "the receiver is not a string value"
      const separator = call.args[0]
      if (separator === undefined) return undefined
      if (isRegExpValueType(separator)) return "a regular-expression separator (the `String.split:regexp` form)"
      if (conversionKind(separator, types) !== "str") return "a `split` separator that is not a string"
      return call.args[1] === undefined || conversionKind(call.args[1], types) === "num" ? undefined : "a `split` limit that is not a number"
    },
  },
  // `s.split(re)` / `s.split(re, limit)` (ECMA-262 §22.1.3.23, RegExp.prototype[@@split] §22.2.6.14; T-P6-07): pieces
  // between sticky matches of the modelled engine (`TsLean.JsString.splitRegExp`), the captures spliced in (an undefined
  // capture fails the model `unsupported`: a `string[]` holds no `undefined`). The splitter is a new object, so the
  // separator's `lastIndex` is never touched. The limit is a plain number (ToUint32). The separator is a literal at the
  // call or a `const` bound to one (`CallShapeFacts.regexArgument`, checked by `selectForm`).
  "String.split:regexp": {
    id: "String.split:regexp",
    args: { min: 0, max: 2 },
    site: "regexp-protocol",
    accepts: (call) => {
      if (call.receiver === null || !isStrType(call.receiver)) return "the receiver is not a string value"
      if (call.args[0] === undefined || !isRegExpValueType(call.args[0])) return "a separator that is not a regular expression"
      return call.args[1] === undefined || isNumType(call.args[1]) ? undefined : "a `split` limit that is not a plain number"
    },
  },
  // `s.replace(re, replacement)` (ECMA-262 §22.1.3.19, RegExp.prototype[@@replace] §22.2.6.11; T-P6-07): the first
  // match, or every match under `g`, replaced by GetSubstitution of a STRING replacement (`$&`, `$n`, …;
  // `TsLean.JsString.replaceRegExp`). A function replacement runs user code per match: it stays the opaque external.
  // Under `g` the call sets `lastIndex` to 0 before and after its loop, and without `g` it does not touch it: the form is
  // selected only for a fresh literal or a `const` bound to a literal without `g` (`LASTINDEX_FREE_FORMS`), where that
  // write is unobservable; any other source of the pattern stays the opaque external, which records the write
  // (`builtinCallOf`).
  "String.replace:regexp": {
    id: "String.replace:regexp",
    args: { min: 2, max: 2 },
    site: "regexp-protocol",
    accepts: (call) => {
      if (call.receiver === null || !isStrType(call.receiver)) return "the receiver is not a string value"
      if (call.args[0] === undefined || !isRegExpValueType(call.args[0])) return "a pattern that is not a regular expression"
      return call.args[1] !== undefined && isStrType(call.args[1]) ? undefined : "a replacement that is not a string (a function replacement runs user code per match)"
    },
  },
  // A regular-expression literal `/p/f` (ECMA-262 §13.2.7.3; T-P6-07): `new RegExp("p", "f")`, a fresh object at each
  // evaluation, its pattern compiled by `compileRegex` (`@ts-lean/tsir/builtins`): the two arguments are the literal's
  // pattern and flags as written. Only the front end's literal lowering builds it.
  "RegExp.literal": {
    id: "RegExp.literal",
    args: { min: 2, max: 2 },
    accepts: (call) => {
      if (call.receiver !== null) return "a regular-expression literal has no receiver"
      if (!isRegExpValueType(call.result)) return "the value is not the modelled regular expression"
      return call.args.every((a) => a.k === "lit" && typeof a.value === "string") ? undefined : "a pattern or flags that are not the literal's text"
    },
  },
  // `re.test(s)` (ECMA-262 §22.2.6.16; T-P6-07): whether the modelled engine finds a match (`TsLean.RegExp.test`), on a
  // receiver whose `lastIndex` is unobservable (`CallShapeFacts.regexReceiver`, checked by `selectForm`).
  "RegExp.test": {
    id: "RegExp.test",
    args: { min: 1, max: 1 },
    accepts: (call) => {
      if (call.receiver === null || !isRegExpValueType(call.receiver)) return "the receiver is not a regular expression"
      return call.args[0] !== undefined && isStrType(call.args[0]) ? undefined : "a `test` argument that is not a string (`ToString` of another value runs its own conversion)"
    },
  },
  // `re.exec(s)` (ECMA-262 §22.2.6.2, RegExpBuiltinExec §22.2.7.2; T-P6-44): the first match from position 0 as a match
  // array, `null` when there is none (`TsLean.RegExp.exec`). The array is `(string | undefined)[]`
  // (`REGEXP_MATCH_ARRAY_TYPE`): a capture that did not participate is `undefined`. The receiver rule is `RegExp.test`'s
  // (`CallShapeFacts.regexReceiver`, `LASTINDEX_FREE_FORMS`): from a fresh literal or a `const` bound to a literal
  // without `g`, `lastIndex` is 0 when the call reads it and its write is unobservable.
  "RegExp.exec": {
    id: "RegExp.exec",
    makesResult: true,
    args: { min: 1, max: 1 },
    accepts: (call, types) => {
      if (call.receiver === null || !isRegExpValueType(call.receiver)) return "the receiver is not a regular expression"
      if (call.args[0] === undefined || !isStrType(call.args[0])) return "an `exec` argument that is not a string (`ToString` of another value runs its own conversion)"
      return isRegExpMatchResultType(types.resolve(call.result)) ? undefined : "an `exec` result that is not the match array `RegExpExecArray | null`"
    },
  },
  // `s.match(re)` (ECMA-262 §22.1.3.13, RegExp.prototype[@@match] §22.2.6.8; T-P6-44): without `g` the `exec` match
  // array, with `g` the array of every matched string (an empty match advancing one character), `null` when nothing
  // matches (`TsLean.JsString.matchRegExp`). Under `g` the call sets `lastIndex` to 0 before its loop and leaves it 0:
  // selected only for a fresh literal or a `const` bound to a literal without `g` (`LASTINDEX_FREE_FORMS`).
  "String.match:regexp": {
    id: "String.match:regexp",
    makesResult: true,
    args: { min: 1, max: 1 },
    site: "regexp-protocol",
    accepts: (call, types) => {
      if (call.receiver === null || !isStrType(call.receiver)) return "the receiver is not a string value"
      if (call.args[0] === undefined || !isRegExpValueType(call.args[0])) return "a `match` argument that is not a regular expression (a string is compiled by `new RegExp`)"
      return isRegExpMatchResultType(types.resolve(call.result)) ? undefined : "a `match` result that is not the match array `RegExpMatchArray | null`"
    },
  },
  // `s.search(re)` (ECMA-262 §22.1.3.21, RegExp.prototype[@@search] §22.2.6.12; T-P6-44): the position of the first match
  // from 0, or -1 (`TsLean.JsString.searchRegExp`). The call saves `lastIndex`, sets it to 0 and restores it; the form
  // takes the `LASTINDEX_FREE_FORMS` sources like the other members.
  "String.search:regexp": {
    id: "String.search:regexp",
    args: { min: 1, max: 1 },
    site: "regexp-protocol",
    accepts: (call) => {
      if (call.receiver === null || !isStrType(call.receiver)) return "the receiver is not a string value"
      return call.args[0] !== undefined && isRegExpValueType(call.args[0]) ? undefined : "a `search` argument that is not a regular expression (a string is compiled by `new RegExp`)"
    },
  },
  // `s.replaceAll(re, replacement)` (ECMA-262 §22.1.3.20; T-P6-44): a regular expression without `g` throws a `TypeError`
  // (step 2.b), which the model does not throw, so the form is selected only for a literal at the call whose flags hold
  // `g` (its `RegExp.literal` argument, read from `argExprs`): then it is `replace` under `g`
  // (`TsLean.JsString.replaceAllRegExp`, GetSubstitution of a STRING replacement). A `const` bound to a `g` literal is not
  // `LASTINDEX_FREE_FORMS`-free (its `lastIndex` is shared state), and one without `g` always throws.
  "String.replaceAll:regexp": {
    id: "String.replaceAll:regexp",
    args: { min: 2, max: 2 },
    site: "regexp-protocol",
    accepts: (call) => {
      if (call.receiver === null || !isStrType(call.receiver)) return "the receiver is not a string value"
      if (call.args[0] === undefined || !isRegExpValueType(call.args[0])) return "a pattern that is not a regular expression"
      if (call.args[1] === undefined || !isStrType(call.args[1])) return "a replacement that is not a string (a function replacement runs user code per match)"
      const pattern = call.argExprs?.[0]
      const flags = pattern?.k === "libCall" && pattern.form === "RegExp.literal" ? pattern.args[1] : undefined
      return flags?.k === "lit" && typeof flags.value === "string" && flags.value.includes("g")
        ? undefined
        : "a `replaceAll` regular expression that is not a literal with the `g` flag at the call (without `g` the call throws a `TypeError`, ECMA-262 §22.1.3.20 step 2.b)"
    },
  },
  // `s.matchAll(re)` (ECMA-262 §22.1.3.14, RegExp.prototype[@@matchAll] §22.2.6.9, %RegExpStringIteratorPrototype%.next
  // §22.2.9.2.1; T-P6-73): the list of every match array, from `lastIndex = 0`, an empty match advancing one character
  // (`TsLean.JsString.matchAllRegExp`). The call returns an iterator, which TSIR has no value for: the front end types the
  // call as the list (`REGEXP_MATCH_LIST_TYPE`) only where the iterator is consumed at once (`for (const m of
  // s.matchAll(re))`, `[...s.matchAll(re)]`), so the list and the one pass over the iterator are the same values; any
  // other use keeps the iterator's own type, which no form accepts. Without `g` the call throws a `TypeError` (step
  // 2.b.iii): selected only for a literal with `g` at the call (`replaceAll`'s rule), whose clone starts at `lastIndex` 0.
  "String.matchAll:regexp": {
    id: "String.matchAll:regexp",
    args: { min: 1, max: 1 },
    accepts: (call, types) => {
      if (call.receiver === null || !isStrType(call.receiver)) return "the receiver is not a string value"
      if (call.args[0] === undefined || !isRegExpValueType(call.args[0])) return "a `matchAll` argument that is not a regular expression (a string is compiled by `new RegExp`)"
      if (!globalLiteralAtCall(call)) return "a `matchAll` regular expression that is not a literal with the `g` flag at the call (without `g` the call throws a `TypeError`, ECMA-262 §22.1.3.14 step 2.b.iii)"
      return isRegExpMatchListType(types.resolve(call.result)) ? undefined : "a `matchAll` result that is not consumed at once by `for…of` or an array spread (the iterator is no TSIR value)"
    },
  },
  // `s.replace(re, fn)` (ECMA-262 §22.1.3.19, RegExp.prototype[@@replace] §22.2.6.11 step 14.k; T-P6-73): every match
  // found first (all of them under `g`), then the function called once per match, in order, with the match, each capture
  // (`undefined` when it did not participate), the position and the string (`TsLean.JsString.replaceRegExpFn`). A
  // callback declaring fewer parameters takes a prefix; each declared parameter is read at its own type
  // (`replacerParamKind`): a `string` one that receives an undefined capture or the position, or a `number` one that
  // receives a string, fails the model, never a wrong value. The regular-expression rule is `String.replace:regexp`'s.
  "String.replace:regexp:fn": {
    id: "String.replace:regexp:fn",
    args: { min: 2, max: 2 },
    accepts: (call, types) => replacerFormRejection("replace", call, types),
  },
  // `s.replaceAll(re, fn)` (ECMA-262 §22.1.3.20; T-P6-73): `String.replace:regexp:fn` under `g`, selected only for a literal
  // with `g` at the call (`String.replaceAll:regexp`'s rule).
  "String.replaceAll:regexp:fn": {
    id: "String.replaceAll:regexp:fn",
    args: { min: 2, max: 2 },
    accepts: (call, types) => {
      const rejection = replacerFormRejection("replaceAll", call, types)
      if (rejection !== undefined) return rejection
      return globalLiteralAtCall(call) ? undefined : "a `replaceAll` regular expression that is not a literal with the `g` flag at the call (without `g` the call throws a `TypeError`, ECMA-262 §22.1.3.20 step 2.b)"
    },
  },
  // `s.at(i)` (ECMA-262 §22.1.3.2): the same, over a string value (a string-literal-typed receiver included).
  "String.at": {
    id: "String.at",
    args: { min: 1, max: 1 },
    accepts: (call) => {
      if (call.receiver === null || !(call.receiver.k === "str" || (call.receiver.k === "lit" && typeof call.receiver.value === "string"))) return "the receiver is not a string value"
      return call.args[0] !== undefined && isNumType(call.args[0]) ? undefined : "an `at` index that is not a plain number"
    },
  },
  // `s.includes(t)` / `s.includes(t, position)` (ECMA-262 §22.1.3.8, T-P0-78): a search over UTF-16 code units
  // (`TsLean.JsString.includes`; `"".includes("")` is `true`), over a string value (a string-literal-typed receiver
  // included). The needle must be a string: `ToString` of another value, and the `TypeError` a RegExp needle throws,
  // are not modelled. The position is a plain number (ToIntegerOrInfinity, clamped to `[0, len]`; a `frac` fails the
  // model `nonIntegral`).
  "String.includes": {
    id: "String.includes",
    args: { min: 1, max: 2 },
    accepts: (call) => {
      if (call.receiver === null || !isStrType(call.receiver)) return "the receiver is not a string value"
      if (call.args[0] === undefined || !isStrType(call.args[0])) return "an `includes` needle that is not a string"
      return call.args[1] === undefined || isNumType(call.args[1]) ? undefined : "an `includes` position that is not a plain number"
    },
  },
  // `s.trim()` / `s.trimStart()` / `s.trimEnd()` (ECMA-262 §22.1.3.32, .34, .33; T-P6-99): the string without the
  // WhiteSpace and LineTerminator code units at both ends, the start or the end (`TsLean.JsString.trim` and its two
  // halves, EL-COMP-012 §9), over a string value (a string-literal-typed receiver included). No argument, no throw.
  "String.trim": trimForm("String.trim"),
  "String.trimStart": trimForm("String.trimStart"),
  "String.trimEnd": trimForm("String.trimEnd"),
  "Math.max": { id: "Math.max", args: { min: 0, max: Infinity }, accepts: (call) => (call.args.every(isNumType) ? undefined : "a `Math.max` argument that is not a plain number") },
  "Math.min": { id: "Math.min", args: { min: 0, max: Infinity }, accepts: (call) => (call.args.every(isNumType) ? undefined : "a `Math.min` argument that is not a plain number") },
  "Math.floor": { id: "Math.floor", args: { min: 1, max: 1 }, accepts: (call) => (isNumType(call.args[0]!) ? undefined : "a `Math.floor` argument that is not a plain number") },
  "Math.ceil": { id: "Math.ceil", args: { min: 1, max: 1 }, accepts: (call) => (isNumType(call.args[0]!) ? undefined : "a `Math.ceil` argument that is not a plain number") },
  "Math.trunc": { id: "Math.trunc", args: { min: 1, max: 1 }, accepts: (call) => (isNumType(call.args[0]!) ? undefined : "a `Math.trunc` argument that is not a plain number") },
  "Math.round": { id: "Math.round", args: { min: 1, max: 1 }, accepts: (call) => (isNumType(call.args[0]!) ? undefined : "a `Math.round` argument that is not a plain number") },
  "Math.abs": { id: "Math.abs", args: { min: 1, max: 1 }, accepts: (call) => (isNumType(call.args[0]!) ? undefined : "a `Math.abs` argument that is not a plain number") },
  "Math.sign": { id: "Math.sign", args: { min: 1, max: 1 }, accepts: (call) => (isNumType(call.args[0]!) ? undefined : "a `Math.sign` argument that is not a plain number") },
  "Math.pow": { id: "Math.pow", args: { min: 2, max: 2 }, accepts: (call) => (call.args.every(isNumType) ? undefined : "a `Math.pow` argument that is not a plain number") },
  // `Number.isInteger` / `isFinite` / `isNaN` (ECMA-262 §21.1.2.10/.2/.4) over a plain number: total predicates (T-P2-26).
  // The parameter is `unknown` and the predicate does not coerce (`Number.isFinite("5")` is `false`): any other argument
  // type stays opaque.
  "Number.isInteger": { id: "Number.isInteger", args: { min: 1, max: 1 }, accepts: (call) => (isNumType(call.args[0]!) ? undefined : "a `Number.isInteger` argument that is not a plain number") },
  "Number.isSafeInteger": { id: "Number.isSafeInteger", args: { min: 1, max: 1 }, accepts: (call) => (isNumType(call.args[0]!) ? undefined : "a `Number.isSafeInteger` argument that is not a plain number") },
  "Number.isFinite": { id: "Number.isFinite", args: { min: 1, max: 1 }, accepts: (call) => (isNumType(call.args[0]!) ? undefined : "a `Number.isFinite` argument that is not a plain number") },
  "Number.isNaN": { id: "Number.isNaN", args: { min: 1, max: 1 }, accepts: (call) => (isNumType(call.args[0]!) ? undefined : "a `Number.isNaN` argument that is not a plain number") },
  // The ES global functions (ECMA-262 §19.2.5 `parseInt`, §19.2.4 `parseFloat`, §19.2.3 `isNaN`, §19.2.2 `isFinite`) and the
  // primitive conversions called without `new` (T-P6-18). The lib types `parseInt(string: string, radix?: number)`,
  // `parseFloat(string: string)`, `isNaN(number: number)` and `isFinite(number: number)`: ToNumber of a number is the
  // number itself, so the global predicates over a number are the `Number` ones (never over a string: no form).
  "globalThis.parseInt": {
    id: "globalThis.parseInt",
    args: { min: 1, max: 2 },
    accepts: (call, types) => {
      if (conversionKind(call.args[0]!, types) !== "str") return "a `parseInt` argument that is not a string"
      return call.args[1] === undefined || conversionKind(call.args[1], types) === "num" ? undefined : "a `parseInt` radix that is not a plain number"
    },
  },
  "globalThis.parseFloat": { id: "globalThis.parseFloat", args: { min: 1, max: 1 }, accepts: (call, types) => (conversionKind(call.args[0]!, types) === "str" ? undefined : "a `parseFloat` argument that is not a string") },
  "globalThis.isNaN": { id: "globalThis.isNaN", args: { min: 1, max: 1 }, accepts: (call, types) => (conversionKind(call.args[0]!, types) === "num" ? undefined : "an `isNaN` argument that is not a plain number") },
  "globalThis.isFinite": { id: "globalThis.isFinite", args: { min: 1, max: 1 }, accepts: (call, types) => (conversionKind(call.args[0]!, types) === "num" ? undefined : "an `isFinite` argument that is not a plain number") },
  "globalThis.String": conversionForm("globalThis.String", "String"),
  "globalThis.Number": conversionForm("globalThis.Number", "Number"),
  "globalThis.Boolean": conversionForm("globalThis.Boolean", "Boolean"),
  // `s.has(v)` (ECMA-262 §24.2.3.7): the element type and the argument are judged by their Lean carrier, a literal or a
  // string enum as its kind (T-P6-181).
  "Set.has": {
    id: "Set.has",
    args: { min: 1, max: 1 },
    accepts: (call, types) => {
      if (call.receiver === null || call.receiver.k !== "set") return "the receiver is not a set value"
      const kind = conversionKind(call.receiver.elem, types)
      if (kind === undefined) return "a `Set.prototype.has` over an element type that is not string, number or boolean"
      return call.args[0] !== undefined && conversionKind(call.args[0], types) === kind ? undefined : "a `Set.prototype.has` argument of another kind than the element type"
    },
  },
  // `m.has(k)` (ECMA-262 §24.1.3.7; T-P6-328): the key as for `m.get(k)`. The values do not count: a stored `undefined` or
  // `null` is an entry.
  "Map.has": {
    id: "Map.has",
    args: { min: 1, max: 1 },
    accepts: (call, types) => {
      const map = call.receiver === null ? undefined : types.resolve(call.receiver)
      if (map === undefined || map.k !== "map") return "the receiver is not a map value"
      const kind = conversionKind(map.key, types)
      if (kind === undefined) return "a `Map.prototype.has` over a key type that is not string, number or boolean"
      return call.args[0] !== undefined && conversionKind(call.args[0], types) === kind ? undefined : "a `Map.prototype.has` argument of another kind than the key type"
    },
  },
  // `m.get(k)` (ECMA-262 §24.1.3.6; T-P2-138): the value stored at the entry with key `k` (SameValueZero), or `undefined`.
  "Map.get": { id: "Map.get", args: { min: 1, max: 1 }, accepts: mapGetRejection },
  "Map.new": { id: "Map.new", args: { min: 0, max: 0 }, accepts: () => undefined },
  // `new Map(m)`, `new Map(entries)`, `new Set(s)` (D-03 §4; T-BLT-08): every argument that is not exactly the form's
  // shape is refused with the argument's KIND in the reason (a string, an iterator, a non-array iterable, a mismatched
  // element type), shared by the sibling forms so the reason `selectForm` ends with does not depend on the form order.
  "Map.new:copy": {
    id: "Map.new:copy",
    args: { min: 1, max: 1 },
    accepts: (call, types) => {
      const arg = call.args[0]
      const result = types.resolve(call.result)
      if (arg === undefined || result.k !== "map") return constructorRefusalReason("Map", call.args, types) ?? NOT_A_MAP
      const source = types.resolve(arg)
      return source.k === "map" && (sameType(source.key, result.key, types) || sameKeyKind(source.key, result.key, types)) && mayLand(source.value, result.value, types) ? undefined : mapConstructorRejection(arg, result, types)
    },
  },
  "Map.new:entries": {
    id: "Map.new:entries",
    args: { min: 1, max: 1 },
    accepts: (call, types) => {
      const arg = call.args[0]
      const result = types.resolve(call.result)
      if (arg === undefined || result.k !== "map") return constructorRefusalReason("Map", call.args, types) ?? NOT_A_MAP
      const entries = entriesOf(arg, result, types)
      return entries === "ok" ? undefined : mapConstructorRejection(arg, result, types)
    },
  },
  "Set.new": { id: "Set.new", args: { min: 0, max: 0 }, accepts: () => undefined },
  // C03.23: the array's element type is the constructed Set's own (`sameType`, as the copy forms compare), or, C03.45,
  // both are carried by `JsString` (`sameSetElement`).
  "Set.new:array": {
    id: "Set.new:array",
    args: { min: 1, max: 1 },
    accepts: (call, types) => {
      const arg = call.args[0]!
      const result = types.resolve(call.result)
      if (result.k !== "set") return constructorRefusalReason("Set", call.args, types) ?? NOT_A_SET
      const source = isTypeShaped(arg) ? types.resolve(arg) : arg
      return isTypeShaped(source) && source.k === "array" && sameSetElement(source.elem, result.elem, types) ? undefined : setConstructorRejection(arg, result, types)
    },
  },
  "Set.new:copy": {
    id: "Set.new:copy",
    args: { min: 1, max: 1 },
    accepts: (call, types) => {
      const arg = call.args[0]
      const result = types.resolve(call.result)
      if (arg === undefined || result.k !== "set") return constructorRefusalReason("Set", call.args, types) ?? NOT_A_SET
      const source = types.resolve(arg)
      // C03.45: the same carrier argument as `Set.new:array`; a `JsSet` holds `JsKey`s, so the copy is the same value.
      return source.k === "set" && sameSetElement(source.elem, result.elem, types) ? undefined : setConstructorRejection(arg, result, types)
    },
  },
  // `new Error()` / `new Error(message)` and the six NativeErrors (ECMA-262 §20.5.1.1, §20.5.6.1; T-P6-17): no argument, or
  // one string message, builds the error record (`ERROR_VALUE_TYPE`). With a string message the constructor runs no user
  // code and never throws (ToString of a string is the string, §20.5.1.1 step 3.a). Every other call is refused, located:
  // a message that is not a string (ToString of an object runs its own `toString`), and an `options` argument (`cause`,
  // §20.5.8.1 InstallErrorCause, reads the `cause` property: a getter runs user code).
  // `Date.UTC(year, month?, date?, hours?, minutes?, seconds?, ms?)` (ECMA-262 §21.4.3.4; T-P6-32): the UTC time value of
  // a calendar date, `TsLean.JsDate.utc` over the time-value model of `lean/TsLean/Lib/Date.lean`. It reads no host
  // state (no clock, no time zone). Every argument is a plain number: `ToNumber` of an object would run its `valueOf`.
  "Date.UTC": { id: "Date.UTC", args: { min: 1, max: 7 }, accepts: (call) => (call.args.every(isNumType) ? undefined : "a `Date.UTC` argument that is not a plain number") },
  // `new Date(t)` with a plain number `t` (ECMA-262 §21.4.2.1 step 4.b-c: `ToPrimitive` of a number is itself, then
  // `TimeClip(ToNumber(t))`; T-P6-52): the cell `TsLean.JsDate.ofTime t`. A string `t` is parsed (`Date.new:parse`,
  // T-P6-55) and an object runs its own `valueOf`: neither selects the form.
  "Date.new:time": {
    id: "Date.new:time",
    args: { min: 1, max: 1 },
    accepts: (call, types) => {
      if (call.receiver !== null) return "a `Date` is constructed with `new`, not on a receiver"
      if (!isDateValueType(call.result)) return "the constructed value is not the modelled `Date`"
      return call.args[0] !== undefined && isNumType(types.resolve(call.args[0])) ? undefined : "a `new Date` argument that is not a plain number (a string is parsed in the host time zone, an object runs its own `valueOf`)"
    },
  },
  // `new Date(s)` of a string (§21.4.2.1 step 4.b.ii: `parse(v)` as if by `Date.parse`; T-P6-55): the date the Date Time
  // String Format (§21.4.1.32) names, `TsLean.JsDate.ofString s` (`lean/TsLean/Lib/DateParse.lean`). A date-only form is
  // UTC, a date-time form with an offset applies it, one without is local time over the parametric zone (realm.8: the
  // call carries a located `a:realm.8.<name>.<n>`, spec 007 §10). A string outside the format fails `unsupported` at run
  // time: §21.4.3.2's implementation-specific fallback is never modelled. ToPrimitive of a string is the string itself.
  "Date.new:parse": {
    id: "Date.new:parse",
    args: { min: 1, max: 1 },
    readsLocalTime: "without-offset",
    accepts: (call, types) => {
      if (call.receiver !== null) return "a `Date` is constructed with `new`, not on a receiver"
      if (!isDateValueType(call.result)) return "the constructed value is not the modelled `Date`"
      return call.args[0] !== undefined && isStrType(types.resolve(call.args[0])) ? undefined : "a `new Date` argument that is not a string"
    },
  },
  // `Date.parse(s)` of a string (§21.4.3.2; T-P6-55): the time value of `new Date(s)`, `TsLean.JsDate.parse s`, under the
  // same model (realm.8 for a local date-time; `unsupported` outside the format). `ToString` of anything but a string
  // runs a conversion, so only a string argument selects the form.
  "Date.parse": {
    id: "Date.parse",
    args: { min: 1, max: 1 },
    neverExternal: true,
    readsLocalTime: "without-offset",
    accepts: (call, types) => {
      if (call.receiver !== null) return "`Date.parse` is a static of `Date`, not called on a receiver"
      return call.args[0] !== undefined && isStrType(types.resolve(call.args[0])) ? undefined : "a `Date.parse` argument that is not a string (`ToString` of another value runs its own conversion)"
    },
  },
  // `Date.now()` (§21.4.3.1) and `new Date()` (§21.4.2.1 step 3): a read of the host clock (T-P6-60, H-18 option (a)). Each
  // evaluation is a fresh time value, an input of the run: never a function of the call's (empty) arguments. The
  // translator emits it as `clock.now n` / `clock.date n`, a position in the function's `TsLean.JsDate.Clock` parameter
  // (`lean/TsLean/Lib/Clock.lean`), and refuses it where one position would stand for two reads (`../clock.ts`).
  "Date.now": {
    id: "Date.now",
    args: { min: 0, max: 0 },
    neverExternal: true,
    readsClock: true,
    accepts: (call) => (call.receiver === null ? undefined : "`Date.now` is a static of `Date`, not called on a receiver"),
  },
  "Date.new:now": {
    id: "Date.new:now",
    args: { min: 0, max: 0 },
    readsClock: true,
    accepts: (call) => {
      if (call.receiver !== null) return "a `Date` is constructed with `new`, not on a receiver"
      return isDateValueType(call.result) ? undefined : "the constructed value is not the modelled `Date`"
    },
  },
  // `new Date(d)` of a `Date` (§21.4.2.1 step 4.a: a value with a [[DateValue]] slot is read directly, `thisTimeValue`,
  // never through an overridable member; T-P6-52): a copy of the cell, `TsLean.JsDate.copy d`. The slot exists by
  // realm.7 for a `Date`-typed value.
  "Date.new:copy": {
    id: "Date.new:copy",
    args: { min: 1, max: 1 },
    accepts: (call) => {
      if (call.receiver !== null) return "a `Date` is constructed with `new`, not on a receiver"
      if (!isDateValueType(call.result)) return "the constructed value is not the modelled `Date`"
      return call.args[0] !== undefined && isDateValueType(call.args[0]) ? undefined : "a `new Date` argument that is not a `Date`"
    },
  },
  // `d.getTime()` / `d.valueOf()` (§21.4.4.10, §21.4.4.44; T-P6-52): the time value, NaN included. The front end also
  // selects it for the number-hint coercion of a `Date` (`+d`, `d - e`, `d < e`: ToPrimitive with hint number calls
  // `valueOf`, §21.4.4.45 and §7.1.1.1, under realm.1 the intrinsic one).
  "Date.timeValue": {
    id: "Date.timeValue",
    args: { min: 0, max: 0 },
    accepts: (call) => (call.receiver !== null && isDateValueType(call.receiver) ? undefined : "the receiver is not a `Date`"),
  },
  // `d.getUTCFullYear()` … `d.getUTCMilliseconds()`, `d.getUTCDay()` (§21.4.4.11-19; T-P6-52): a UTC field of the time
  // value, NaN for an invalid date (`TsLean.JsDate.getUTC*`). The member is the call's model.
  "Date.getUTC": {
    id: "Date.getUTC",
    args: { min: 0, max: 0 },
    accepts: (call) => (call.receiver !== null && isDateValueType(call.receiver) ? undefined : "the receiver is not a `Date`"),
  },
  // `d.setTime(t)` and `d.setUTC*(…)` (§21.4.4.27-35; T-P6-52): the new time value, TimeClip-ped, NaN kept on an invalid
  // date (except `setUTCFullYear`, which starts from +0, step 4). Every argument is a plain number (`ToNumber` of an
  // object runs its `valueOf`). The call WRITES its receiver: R-ReceiverMutation (`TSL-E313`, spec 007 §4a) admits it
  // only on fresh storage, where the result is the only thing anyone sees. The member is the call's model.
  "Date.setUTC": {
    id: "Date.setUTC",
    args: { min: 1, max: 4 },
    accepts: (call, types) => {
      if (call.receiver === null || !isDateValueType(call.receiver)) return "the receiver is not a `Date`"
      return call.args.every((a) => isNumType(types.resolve(a))) ? undefined : "a `Date` setter argument that is not a plain number (`ToNumber` of an object runs its own `valueOf`)"
    },
  },
  // `d.getFullYear()` … `d.getMilliseconds()`, `d.getDay()`, `d.getTimezoneOffset()` (§21.4.4.2-11; T-P6-54, realm.8): a
  // field of `LocalTime(t)` (§21.4.1.25), or `(t - LocalTime(t)) / msPerMinute`, NaN for an invalid date, over the
  // parametric zone `TsLean.JsDate.Zone` (`lean/TsLean/Lib/DateZone.lean`). The member is the call's model; the call
  // carries a located `a:realm.8.<name>.<n>` (spec 007 §10).
  "Date.getLocal": {
    id: "Date.getLocal",
    args: { min: 0, max: 0 },
    readsLocalTime: "always",
    accepts: (call) => (call.receiver !== null && isDateValueType(call.receiver) ? undefined : "the receiver is not a `Date`"),
  },
  // `d.setFullYear(…)` … `d.setMilliseconds(ms)` (§21.4.4.20-26; T-P6-54, realm.8): `TimeClip(UTC(MakeDate(…)))` of the
  // date's local time with the given fields, `UTC` derived from the zone's offset function per §21.4.1.26 (an overlap
  // takes the earliest instant, a gap the offset before the transition); NaN kept on an invalid date except by
  // `setFullYear` (from +0). Every argument is a plain number. Like `Date.setUTC` the call WRITES its receiver
  // (R-ReceiverMutation, `TSL-E313`, spec 007 §4a): admitted on fresh storage and, as a rebinding, on an owned local.
  "Date.setLocal": {
    id: "Date.setLocal",
    args: { min: 1, max: 4 },
    readsLocalTime: "always",
    accepts: (call, types) => {
      if (call.receiver === null || !isDateValueType(call.receiver)) return "the receiver is not a `Date`"
      return call.args.every((a) => isNumType(types.resolve(a))) ? undefined : "a `Date` setter argument that is not a plain number (`ToNumber` of an object runs its own `valueOf`)"
    },
  },
  "Error.new": {
    id: "Error.new",
    args: { min: 0, max: 2 },
    accepts: (call, types) => {
      if (call.receiver !== null) return "an error constructor is called with `new`, not on a receiver"
      if (!isErrorValueType(call.result)) return "the constructed value is not the modelled error record"
      if (call.args.length > 1) return "an `options` argument (`cause`) is not modelled: reading its `cause` property may run a getter"
      const message = call.args[0]
      if (message !== undefined && conversionKind(message, types) !== "str") return "a message that is not a string (`ToString` of another value runs its own conversion)"
      return undefined
    },
  },
  // `JSON.stringify(v)` (ECMA-262 §25.5.2.1): one argument, no replacer and no indent (both stay the opaque external), of a
  // value `jsonStringifyShape` admits, a record only as an object literal (its key order, T-P5-10); such a value never
  // makes it throw, so the form has no `throws` (T-P5-06).
  "JSON.stringify": {
    id: "JSON.stringify",
    args: { min: 1, max: 1 },
    accepts: (call, types) => (call.args[0] === undefined ? "no value to serialize" : jsonStringifyRejection(call.args[0], false, call.argExprs?.[0] ?? "unknown", types)),
  },
  // `JSON.parse(s)` (ECMA-262 §25.5.1, T-P5-09): one string argument, no reviver (a reviver calls user code: the call stays
  // the opaque external). Its result is chosen per call site by the front end: the carrier `unknown`, narrowed by
  // verified guards, or the target `T` of the ASSUMED cast `JSON.parse(s) as T`, decoded (`jsonParseShape`). A text that
  // is not JSON throws a `SyntaxError`.
  "JSON.parse": {
    id: "JSON.parse",
    args: { min: 1, max: 1 },
    throws: "SyntaxError",
    accepts: (call, types) => {
      if (call.receiver !== null) return "`JSON.parse` is a static call"
      const text = call.args[0]
      if (text === undefined || conversionKind(text, types) !== "str") return "a `JSON.parse` argument that is not a string (`ToString` of another value runs its own conversion)"
      return jsonParseResultRejection(call.result, types)
    },
  },
}

export function formById(id: FormId): CallForm {
  return FORMS[id]
}

/** The form a TSIR node names in its `form` property, or `undefined` for any value that is no form (`null`, an unknown
 * id): total over an untyped node, for the passes that walk one (T-TRK-52). */
export function formOfValue(id: unknown): CallForm | undefined {
  return typeof id === "string" && Object.hasOwn(FORMS, id) ? FORMS[id as FormId] : undefined
}

/** The `String` forms whose first argument is a regular expression (T-P6-07, T-P6-44): read from
 * `CallShapeFacts.regexArgument`. */
export const REGEX_ARGUMENT_FORM_IDS: ReadonlySet<string> = new Set(["String.replace:regexp", "String.split:regexp", "String.match:regexp", "String.search:regexp", "String.replaceAll:regexp", "String.matchAll:regexp", "String.replace:regexp:fn", "String.replaceAll:regexp:fn"])

/** The `RegExp` member forms whose receiver is the regular expression (T-P6-07, T-P6-44): read from
 * `CallShapeFacts.regexReceiver`. */
export const REGEX_RECEIVER_FORM_IDS: ReadonlySet<string> = new Set(["RegExp.test", "RegExp.exec"])

/** The TSIR type `String#matchAll` is lowered at where its iterator is consumed at once (T-P6-73): the list of its match
 * arrays, each `(string | undefined)[]` (`REGEXP_MATCH_ARRAY_TYPE`). */
export const REGEXP_MATCH_LIST_TYPE: TsirType = { k: "array", elem: REGEXP_MATCH_ARRAY_TYPE, readonly: false }

/** Whether a type is {@link REGEXP_MATCH_LIST_TYPE} (the `String.matchAll:regexp` result). */
function isRegExpMatchListType(type: TsirType): boolean {
  return type.k === "array" && isRegExpMatchResultType({ k: "option", some: type.elem, none: "null" })
}

/** Whether the regular-expression argument of a call is a literal at the call whose flags hold `g` (its `RegExp.literal`
 * expression, read from `argExprs`): the rule of the members that throw a `TypeError` without `g` (`replaceAll`,
 * `matchAll`). Absent argument expressions: no. */
function globalLiteralAtCall(call: FormCall): boolean {
  const pattern = call.argExprs?.[0]
  const flags = pattern?.k === "libCall" && pattern.form === "RegExp.literal" ? pattern.args[1] : undefined
  return flags?.k === "lit" && typeof flags.value === "string" && flags.value.includes("g")
}

/** How a replacer function's parameter reads its argument (T-P6-73): `str` a `string` (the match, a capture that
 * participated, or the string searched), `opt` a `string | undefined` (a capture, `undefined` when it did not
 * participate), `num` a `number` (the match position). Aliases followed. `undefined` for every other type, which no
 * `:fn` form accepts. The one decision the forms and the translator's `FACADE` rows share, so the emitted reader always
 * matches the accepted parameter. */
export function replacerParamKind(type: TsirType, types: TypeResolver): "str" | "opt" | "num" | undefined {
  const resolved = types.resolve(type)
  if (resolved.k === "str") return "str"
  if (resolved.k === "num") return "num"
  if (resolved.k === "option" && resolved.none === "undef" && types.resolve(resolved.some).k === "str") return "opt"
  return undefined
}

/** Why a `replace`/`replaceAll` call with a function replacement is not the `:fn` form, or `undefined` (T-P6-73). */
function replacerFormRejection(member: string, call: FormCall, types: TypeResolver): string | undefined {
  if (call.receiver === null || !isStrType(call.receiver)) return "the receiver is not a string value"
  if (call.args[0] === undefined || !isRegExpValueType(call.args[0])) return "a pattern that is not a regular expression"
  const replacer = call.args[1]
  if (replacer === undefined || replacer.k !== "fn") return `a \`${member}\` replacement that is not a function value`
  if (replacer.rest === true) return `the \`${member}\` replacer declares a rest parameter (the call passes the match, the captures, the position and the string)`
  for (const [index, param] of replacer.params.entries()) {
    if (replacerParamKind(param, types) === undefined) return `the \`${member}\` replacer's parameter ${index + 1} is not a \`string\`, a \`string | undefined\` or a \`number\``
  }
  // A string, a string literal or a string enum: carried as `TsLean.JsString` (`conversionKind`). The checker already
  // requires a string-assignable result of the lib's replacer type; this keeps the form's own reading total.
  return conversionKind(replacer.result, types) === "str" ? undefined : `the \`${member}\` replacer does not return a string (the call converts its result with \`ToString\`)`
}

/** The checker-free derivation (the front's `selectForm` without checker facts, shared by the `tsir/0.2` migration): which
 * forms of a row apply, in declaration order, evaluated against `FormCall`'s
 * TSIR types alone. */
export function selectForm(row: { readonly forms: readonly { readonly id: string }[] }, call: FormCall, types: TypeResolver, facts?: CallShapeFacts):
  | { readonly k: "form"; readonly form: CallForm }
  | { readonly k: "unmodelled"; readonly reason: string } {
  if (row.forms.length === 0) return { k: "unmodelled", reason: "no facade row models this call" }
  // A refusal in the result slot is no type (C03.22): no form is tried over it, whatever its `accepts` reads. A Map
  // or Set constructor names the argument's kind, as it does for a constructed type the model does not represent.
  if (!isTypeShaped(call.result)) {
    const owner = row.forms.every(({ id }) => id.startsWith("Map.new")) ? "Map" : row.forms.every(({ id }) => id.startsWith("Set.new")) ? "Set" : undefined
    const reason = owner === undefined ? undefined : (constructorRefusalReason(owner, call.args, types) ?? (owner === "Map" ? NOT_A_MAP : NOT_A_SET))
    return { k: "unmodelled", reason: reason ?? "the call's result type has no TSIR form" }
  }
  let lastReason = "no facade form accepted this call"
  for (const { id } of row.forms) {
    const form = formById(id as FormId)
    if (call.args.length < form.args.min || call.args.length > form.args.max) {
      lastReason = `${id} expects ${form.args.min === form.args.max ? form.args.min : `${form.args.min}-${form.args.max}`} argument(s)`
      continue
    }
    if (form.callback !== undefined) {
      const shape = facts?.callbacks.get(form.callback.arg)
      if (shape !== undefined) {
        if (shape === "no-single-signature") {
          lastReason = `the callback has no single call signature`
          continue
        }
        const expected = form.callback.params
        if (shape.rest ? form.callback.all !== true : shape.params > expected) {
          lastReason = `the callback declares ${shape.rest ? "a rest parameter" : `${shape.params} parameter(s)`}, the form passes ${expected}`
          continue
        }
      }
    }
    const reason = form.accepts(call, types)
    if (reason !== undefined) {
      lastReason = reason
      continue
    }
    // A `:regexp` string form reads a regular expression the model represents only when it comes from a literal (at the
    // call, or the initializer of a `const`): another source may be sticky, `v`, a subclass or carry its own `exec`.
    const regexForm = REGEX_ARGUMENT_FORM_IDS.has(id)
    const regexSource = REGEX_RECEIVER_FORM_IDS.has(id) ? facts?.regexReceiver : regexForm ? facts?.regexArgument : undefined
    if (regexForm && regexSource === undefined) {
      lastReason = "a regular expression that is not a literal at the call or a `const` bound to one (a parameter, a field or a call result may be a value the model does not represent: a sticky or `v` regex, a subclass overriding `[Symbol.replace]`/`[Symbol.split]`, an own `exec`)"
      continue
    }
    // A form whose member writes `lastIndex` (`RegExp#test`, `String#replace` under `g`) is selected only where the
    // write is unobservable (`LASTINDEX_FREE_FORMS`, the catalogue's reading of the same set: the call then writes
    // nothing): a fresh literal, or a `const` bound to a literal without `g`.
    if (LASTINDEX_FREE_FORMS.has(id) && regexSource !== "fresh" && regexSource !== "stateless") {
      lastReason = "a regular expression whose `lastIndex` state is not known to be unobservable (a `g` flag on a value that is not a fresh literal, or flags the call site cannot see): `lastIndex` makes it state, not a value"
      continue
    }
    return { k: "form", form }
  }
  return { k: "unmodelled", reason: lastReason }
}

/** The type resolver over a document's declarations (the front's `typeResolverOf` is this one
 * over the mapper's declarations): alias refs followed, a ref that names a record, union or enum
 * declaration told apart from an unknown id, and an enum declaration told apart from the others (T-BLT-36). */
export function declResolver(decls: DeclTable): TypeResolver {
  const { decl: declOf, variantTags } = typeTable(decls)
  return {
    resolve: (type) => unaliased(type, decls),
    declares: (type) => {
      const resolved = unaliased(type, decls)
      return resolved.k === "ref" && (declOf(resolved.decl) ?? { k: "alias" }).k !== "alias"
    },
    enumerates: (type) => {
      const resolved = unaliased(type, decls)
      return resolved.k === "ref" && declOf(resolved.decl)?.k === "enum"
    },
    fields: (type) => {
      const resolved = unaliased(type, decls)
      const decl = resolved.k === "ref" ? declOf(resolved.decl) : undefined
      return decl?.k === "record" ? decl.fields : undefined
    },
    members: (type) => {
      const resolved = unaliased(type, decls)
      const decl = resolved.k === "ref" ? declOf(resolved.decl) : undefined
      return decl?.k === "typeofUnion" ? decl.members : undefined
    },
    constants: (type) => {
      const resolved = unaliased(type, decls)
      return new Map((resolved.k === "ref" ? variantTags(resolved.decl) : undefined)?.map(({ field, tag }) => [field, tag]))
    },
  }
}

type LibCall = Extract<TsirExpr, { readonly k: "libCall" }>

/** How a row's OWN result relates to the call's types (T-BLT-31, C03.38): `option` for a member whose result is
 * `U | undefined` for every instantiation (it can itself answer `undefined`), `seed` for a member whose result is the
 * type of its accumulator (`reduce`/`reduceRight`: an option exactly when the accumulator is one), and absent for every
 * other row, whose result is never the `undefined` an optional chain adds. Keyed by `owner#member` (instance rows). */
const OWN_RESULT: ReadonlyMap<string, "option" | "seed"> = new Map<string, "option" | "seed">([
  ["Array#find", "option"],
  ["Array#findLast", "option"],
  ["Array#at", "option"],
  ["Array#pop", "option"],
  ["Array#shift", "option"],
  ["String#at", "option"],
  ["Map#get", "option"],
  ["WeakMap#get", "option"],
  ["Array#reduce", "seed"],
  ["Array#reduceRight", "seed"],
])

/** The row's own result relation (see `OWN_RESULT`): `plain` for a row whose result is never an `undefined` of its own. */
export function ownResultOf(ref: Pick<BuiltinRef, "owner" | "member" | "placement">): "option" | "seed" | "plain" {
  return ref.placement === "instance" ? (OWN_RESULT.get(`${ref.owner}#${ref.member}`) ?? "plain") : "plain"
}

/** The member's OWN result type for a call on the payload of an optional chain (`o?.a.f(x)`, `xs?.f(x)`; T-BLT-31,
 * D-03 §3 "Decide once"): the one place that says whether `undefined` in the chain's type `U | undefined` is the
 * member's or the chain's. It is NOT "strip `undefined` off the chain type": `o?.a.reduce<number | undefined>(…)`
 * records `number | undefined` for both, and only the row tells them apart.
 *
 * - a row whose result is an option for every instantiation (`find`, `findLast`, `at`, `pop`, `shift`, `Map#get`)
 *   answers the chain type itself: the member's `undefined` and the chain's are one value (JavaScript has one
 *   `undefined`), so the translator flattens;
 * - `reduce`/`reduceRight` answer their accumulator's type: the callback's accumulator parameter (an explicit
 *   `reduce<U>` or the inferred one), else the seed's type;
 * - every other row answers the chain's payload `U` (the chain wraps it); a chain type that is no option (`void`)
 *   is the member's own.
 *
 * `payloadReceiver` is the receiver with the chain's option removed (`null` for a static call). For a call that is
 * not part of a chain the caller passes `callType` through unchanged (the row's result IS the call's type). */
export function memberResultOf(
  builtin: { readonly ref: Pick<BuiltinRef, "owner" | "member" | "placement">; readonly row?: BuiltinRow },
  payloadReceiver: TsirType | null,
  argTypes: readonly TsirType[],
  callType: TsirType,
  types?: Pick<TypeResolver, "resolve">,
): TsirType {
  void payloadReceiver
  const resolve = types?.resolve ?? ((t: TsirType) => t)
  const chain = resolve(callType)
  switch (ownResultOf(builtin.ref)) {
    case "option":
      return callType
    case "seed": {
      // The accumulator is the callback's first parameter (an explicit `reduce<U>` or the inferred `U`), never its
      // result: `(acc, x) => (acc === undefined ? x : acc + x)` returns `number` and accumulates `number | undefined`.
      const callback = argTypes[0] === undefined ? undefined : resolve(argTypes[0])
      if (callback !== undefined && callback.k === "fn" && callback.params[0] !== undefined) return callback.params[0]
      // A callback without parameters says nothing of the accumulator (T-P6-261): it is the start or an answer, and the chain's `undefined` is
      // its own too where one of these may be `undefined` or `null`.
      if (callback !== undefined && callback.k === "fn" && argTypes[1] !== undefined) {
        const own = [callback.result, argTypes[1]].some((type) => ["option", "undef", "void", "null"].includes(resolve(type).k))
        return own || chain.k !== "option" ? callType : chain.some
      }
      if (argTypes[1] !== undefined) return argTypes[1]
      break
    }
    case "plain":
      break
  }
  return chain.k === "option" ? chain.some : callType
}

/** The form `selectForm` derives for an ES `libCall` from its TSIR types alone (no checker facts): the
 * ONLY derivation path, used by the `tsir/0.2` migration (`schema.ts`).
 * `undefined` when the model is not an ES built-in (a `pkg:` model has no form). */
export function deriveLibCallForm(expr: LibCall, types: TypeResolver): ReturnType<typeof selectForm> | undefined {
  const ref = builtinRef(expr.model)
  if (ref === undefined) return undefined
  // A `libCall` whose receiver is an option is a call on the payload of an optional chain (the front records one only
  // for a chain, T-BLT-31): the form is selected on the payload, and against the member's own result, as the front does.
  const receiver = expr.receiver === null ? null : types.resolve(expr.receiver.type)
  const payload = receiver !== null && receiver.k === "option" ? types.resolve(receiver.some) : null
  const args = expr.args.map((a) => a.type)
  const call: FormCall =
    payload === null
      ? { receiver: expr.receiver === null ? null : expr.receiver.type, args, result: expr.type, argExprs: expr.args }
      : { receiver: payload, args, result: memberResultOf({ ref }, payload, args, expr.type, types), argExprs: expr.args }
  return selectForm(builtinRow(ref), call, types)
}

/** Whether a lowered ES `libCall` throws, and which named error: its recorded form's. `"unknown"` for a model that is
 * no ES built-in and for an ES call no form accepts (`form: null`). `_types` is unused (the form is recorded); it stays
 * so the callers in `front` keep their signature. */
export function libCallThrows(expr: LibCall, _types?: TypeResolver): BuiltinError | null | "unknown" {
  if (builtinRef(expr.model) === undefined) return "unknown"
  return expr.form === null ? "unknown" : (formById(expr.form).throws ?? null)
}
