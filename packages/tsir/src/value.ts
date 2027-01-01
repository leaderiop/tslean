import { types } from "node:util"
import { fieldValueType } from "./decls.ts"
import type { TypeTable, VariantTag } from "./decls.ts"
import { deeper, listed, settle, textOf, walked } from "./graph.ts"
import type { Walk } from "./graph.ts"
import type { MemberKind, TsirTag, TsirType, TsirTypeDecl, TypeId, TypeofTag } from "./schema.js"
import { isDateMember, memberKindOf, typeofOfKind, variantName } from "./schema.ts"
import { isUnknownType } from "./unknown.ts"

/** The format identifier committed in golden files (EL-COMP-009, tsl-value/0). */
export const TSL_VALUE_FORMAT = "tsl-value/0"

/**
 * tsl-value/0 — the canonical JSON encoding of modeled values (EL-COMP-009).
 *
 * A value is one of:
 * - `{ int: "<digits>" }`  an integral number, exact base-10 digits
 * - `{ negZero: true }`    negative zero
 * - `{ frac: "<decimal>" }` a finite non-integer number (shortest decimal)
 * - `"NaN"`, `"+Inf"`, `"-Inf"`  the IEEE sentinels
 * - `true` / `false`       booleans
 * - `{ undef: true }`      `undefined`
 * - `{ null: true }`       `null`
 * - `{ date: "<digits>" }` a `Date` by its time value, in ms since the epoch;
 *                          `{ date: "NaN" }` the invalid one
 * - a JSON string          a string with no lone surrogate
 * - `{ utf16: [units] }`   a string containing a lone surrogate, as UTF-16 units
 *                          (a wire form only: in memory it is a plain `str`)
 * - `{ arr: [v, …] }`      an array / list
 * - `{ rec: [[k, v], …] }` an exact record, fields in declaration order
 * - `{ map: [[k, v], …] }` a Map, insertion-ordered entries
 * - `{ set: [v, …] }`      a Set, insertion-ordered distinct values
 * - `{ variant: [tag, v] }` a discriminated-union value by tag
 * - `{ ref: n }`           a shared reference to slot `n` of the nearest
 *                          enclosing `{ shared: … }` envelope
 *
 * A captured root may additionally be `{ shared: { slots: [v, …], root: v } }`
 * (acyclic; a slot may reference earlier slots). JSON numbers occur only for
 * UTF-16 code units and slot indices — never for modeled values — so no
 * encoding depends on float precision. `null` and `undefined` are two values, each
 * with its own form (T-P6-56, T-P6-632).
 *
 * Canonical rule (spec 009 §6). `int` digits are `-?(0|[1-9][0-9]*)` and never
 * `-0` (negative zero is `{negZero: true}` only); `{negZero}` and `{undef}`
 * payloads are exactly `true`; `{frac}` carries a string; `{utf16}` units are
 * integers in [0, 0xFFFF]; every object has exactly one tag key. `fromJson`
 * rejects anything else with a `TslValueError` rather than guessing, and the
 * Lean decoder rejects the same list (the golden corpus pins both).
 *
 * One in-memory string: `{ k: "str" }` holds ANY UTF-16 unit sequence (a JS
 * string already does, lone surrogates included, ADR-EL-009). `toJson` picks
 * the wire form: `{utf16}` for a lone surrogate or a sentinel spelling, the
 * plain JSON string otherwise; `fromJson` accepts both and returns `str`.
 *
 * Laws (property-tested in `value.property.test.ts`):
 *  P1  fromJson(toJson(v)) ≡ v                  (structural; envelopes kept)
 *  P2  toJson(fromJson(j)) is byte-equal to j   for every `isCanonical(j)`
 * `fromJson` validates `{ref}`s without substituting them; `resolveShared` is
 * the one substitution.
 */

/** The decoded in-memory form; `toJson`/`fromJson` convert to the JSON shape
 * above. `int` digits are exact base-10 (BigInt on the TS side). */
export type TslValue =
  | { readonly k: "int"; readonly digits: string }
  | { readonly k: "negZero" }
  | { readonly k: "frac"; readonly decimal: string }
  | { readonly k: "nan" }
  | { readonly k: "posInf" }
  | { readonly k: "negInf" }
  | { readonly k: "bool"; readonly value: boolean }
  | { readonly k: "undef" }
  | { readonly k: "null" }
  /** A `Date` by its time value (T-P6-632; ECMA-262 §21.4.1.1): the digits of an integer of at most {@link MAX_TIME_VALUE} in magnitude; `null`: the invalid one. */
  | { readonly k: "date"; readonly time: string | null }
  | { readonly k: "str"; readonly value: string }
  | { readonly k: "arr"; readonly items: ReadonlyArray<TslValue> }
  | { readonly k: "rec"; readonly fields: ReadonlyArray<readonly [string, TslValue]> }
  | { readonly k: "map"; readonly entries: ReadonlyArray<readonly [TslValue, TslValue]> }
  | { readonly k: "set"; readonly values: ReadonlyArray<TslValue> }
  | { readonly k: "variant"; readonly tag: string; readonly value: TslValue }
  | { readonly k: "ref"; readonly slot: number }
  | { readonly k: "shared"; readonly slots: ReadonlyArray<TslValue>; readonly root: TslValue }
  /** What the Lean side left out because it lies below the last level it writes (`fromJson`, `unwritten`): it says nothing of the value there. Only
   * in an answer of Lean; no codec makes it, and it is equal to no value (T-P6-598). */
  | { readonly k: "unwritten" }

/** The largest time value of a `Date`, and the magnitude of the smallest (ECMA-262 §21.4.1.1). */
export const MAX_TIME_VALUE = 8.64e15

/** A `Date` as a value: its own time value, whatever members were put on the object. */
export const encodeDate = (x: Date): Extract<TslValue, { readonly k: "date" }> => {
  const time = Date.prototype.getTime.call(x)
  return { k: "date", time: Number.isNaN(time) ? null : String(time) }
}
const decodeDate = (time: string | null): Date => new Date(time === null ? Number.NaN : Number(time))
/** A `Date` of this realm or another: the slot decides, so `Object.create(Date.prototype)` is none. */
export const isDate = (x: unknown): x is Date => types.isDate(x)

const isLoneHigh = (s: string, i: number): boolean => {
  const u = s.charCodeAt(i)
  if (!(u >= 0xd800 && u <= 0xdbff)) return false
  if (i + 1 >= s.length) return true
  const next = s.charCodeAt(i + 1)
  return !(next >= 0xdc00 && next <= 0xdfff)
}

const isUnpairedLow = (s: string, i: number): boolean => {
  const u = s.charCodeAt(i)
  if (!(u >= 0xdc00 && u <= 0xdfff)) return false
  if (i === 0) return true
  const prev = s.charCodeAt(i - 1)
  return !(prev >= 0xd800 && prev <= 0xdbff)
}

/** Whether `s` contains an unpaired (lone) surrogate code unit — the only
 * strings that need the `{utf16}` form (JSON mangling pitfall, §3). */
export function hasLoneSurrogate(s: string): boolean {
  for (let i = 0; i < s.length; i += 1) {
    if (isLoneHigh(s, i) || isUnpairedLow(s, i)) return true
  }
  return false
}

/** JS `number` → tagged number value (exact for every double: integral
 * values become BigInt digits, fractions keep their shortest decimal). */
export function encodeNumber(x: number): TslValue {
  if (Number.isNaN(x)) return { k: "nan" }
  if (x === Infinity) return { k: "posInf" }
  if (x === -Infinity) return { k: "negInf" }
  if (Object.is(x, -0)) return { k: "negZero" }
  if (Number.isInteger(x)) return { k: "int", digits: BigInt(x).toString() }
  return { k: "frac", decimal: String(x) }
}

/** Malformed wire (spec 009 §6): carries the JSON path of the offending node. */
export class TslValueError extends Error {
  readonly path: string
  /** The message without the `tsl-value:` prefix and the path suffix. */
  readonly reason: string
  constructor(message: string, path: string) {
    super(`tsl-value: ${message} (at ${path})`)
    this.name = "TslValueError"
    this.path = path
    this.reason = message
  }
}

const CANONICAL_INT = /^-?(0|[1-9][0-9]*)$/

/** The one place a string becomes UTF-16 units (code units, never code
 * points: a string iterator would pair surrogates, T-P2-47). */
const utf16Units = (s: string): number[] => Array.from({ length: s.length }, (_, i) => s.charCodeAt(i))

const isUnit = (u: unknown): u is number => typeof u === "number" && Number.isInteger(u) && u >= 0 && u <= 0xffff

const isSlot = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0

/** Decode the JSON shape back to `TslValue`, validating every tag and
 * payload strictly (spec 009 §6). `{ref}`s inside a `{shared}` envelope are
 * checked (each must name an earlier slot) but NOT substituted — see
 * `resolveShared`. A `{ref}` outside an envelope decodes as a `ref` value.
 *
 * `writer`: the side that wrote this gives only the first `levels` levels of a value and a bare `null` for what lies at the next one. That
 * `null` is `unwritten`, and `met` is called; at any other level a `null` is malformed. */
export function fromJson(raw: unknown, writer?: { readonly levels: number; readonly met: () => void }): TslValue {
  return walked(decode(raw, "$", undefined, writer))
}

/** `scope`: the number of slots a `{ref}` here may name; `undefined` outside any envelope. */
function* decode(raw: unknown, path: string, scope: number | undefined, writer: Parameters<typeof fromJson>[1]): Walk<TslValue> {
  if (raw === "NaN") return { k: "nan" }
  if (raw === "+Inf") return { k: "posInf" }
  if (raw === "-Inf") return { k: "negInf" }
  if (typeof raw === "string") return { k: "str", value: raw }
  if (typeof raw === "boolean") return { k: "bool", value: raw }
  if (raw === null) {
    // The path of a part has one index for each level above it.
    if (writer === undefined || path.split("[").length - 1 !== writer.levels) throw new TslValueError("bare JSON null is not a tsl-value", path)
    writer.met()
    return { k: "unwritten" }
  }
  if (typeof raw !== "object" || Array.isArray(raw)) {
    throw new TslValueError("bare JSON number/array is not a tsl-value", path)
  }
  const obj = raw as Record<string, unknown>
  const keys = Object.keys(obj)
  const tag = keys.length === 1 ? keys[0] : undefined
  if (tag === undefined) throw new TslValueError("a tagged encoding must have exactly one key", path)
  const payload = obj[tag]
  const at = `${path}.${tag}`
  const sub = (x: unknown, i: number): Walk<TslValue> => deeper(decode(x, `${at}[${i}]`, scope, writer))
  switch (tag) {
    case "int": {
      if (typeof payload !== "string" || !CANONICAL_INT.test(payload) || payload === "-0") {
        throw new TslValueError("{int} payload must be canonical digits -?(0|[1-9][0-9]*), never -0", at)
      }
      return { k: "int", digits: payload }
    }
    case "negZero":
      if (payload !== true) throw new TslValueError("{negZero} payload must be true", at)
      return { k: "negZero" }
    case "frac": {
      if (typeof payload !== "string") throw new TslValueError("{frac} payload must be a decimal string", at)
      const x = /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/.test(payload) ? Number(payload) : NaN
      if (!Number.isFinite(x) || Number.isInteger(x)) throw new TslValueError(`{frac} payload names no fraction: ${JSON.stringify(payload)}`, at)
      return { k: "frac", decimal: payload }
    }
    case "undef":
      if (payload !== true) throw new TslValueError("{undef} payload must be true", at)
      return { k: "undef" }
    case "null":
      if (payload !== true) throw new TslValueError("{null} payload must be true", at)
      return { k: "null" }
    case "date": {
      if (payload === "NaN") return { k: "date", time: null }
      if (typeof payload !== "string" || !/^(?:0|-?[1-9][0-9]*)$/.test(payload) || Math.abs(Number(payload)) > MAX_TIME_VALUE) throw new TslValueError("{date} payload must be \"NaN\" or the digits of a time value", at)
      return { k: "date", time: payload }
    }
    case "utf16": {
      if (!Array.isArray(payload)) throw new TslValueError("{utf16} payload must be a unit array", at)
      let value = ""
      // Unit by unit: String.fromCodePoint / for…of would pair surrogates (T-P2-47).
      for (const u of payload) {
        if (!isUnit(u)) throw new TslValueError("{utf16} units must be integers in [0, 0xFFFF]", at)
        value += String.fromCharCode(u)
      }
      return { k: "str", value }
    }
    case "arr":
    case "set": {
      if (!Array.isArray(payload)) throw new TslValueError(`{${tag}} payload must be an array`, at)
      const items: TslValue[] = []
      for (let i = 0; i < payload.length; i += 1) items.push(yield* sub(payload[i], i))
      return tag === "arr" ? { k: "arr", items } : { k: "set", values: items }
    }
    case "rec":
    case "map": {
      if (!Array.isArray(payload)) throw new TslValueError(`{${tag}} payload must be a pair array`, at)
      const entries = payload.map((pair, i): readonly [unknown, unknown] => {
        if (!Array.isArray(pair) || pair.length !== 2) throw new TslValueError(`{${tag}} entries must be [k, v] pairs`, `${at}[${i}]`)
        return [pair[0], pair[1]]
      })
      if (tag === "rec") {
        const fields: (readonly [string, TslValue])[] = []
        for (const [i, [k, v]] of entries.entries()) {
          let name = k
          // A name with a lone surrogate, which only a plain object that is no declared record has (T-P6-430).
          if (typeof k === "object" && k !== null && "utf16" in k) {
            const spelled = yield* sub(k, i)
            name = spelled.k === "str" ? spelled.value : undefined
          }
          if (typeof name !== "string") throw new TslValueError("{rec} keys must be strings", `${at}[${i}]`)
          fields.push([name, yield* sub(v, i)])
        }
        return { k: "rec", fields }
      }
      const pairs: (readonly [TslValue, TslValue])[] = []
      for (const [i, [k, v]] of entries.entries()) pairs.push([yield* sub(k, i), yield* sub(v, i)])
      return { k: "map", entries: pairs }
    }
    case "variant": {
      if (!Array.isArray(payload) || payload.length !== 2 || typeof payload[0] !== "string") {
        throw new TslValueError("{variant} payload must be [tag, value]", at)
      }
      return { k: "variant", tag: payload[0], value: yield* sub(payload[1], 1) }
    }
    case "ref": {
      if (!isSlot(payload)) throw new TslValueError("{ref} must be a non-negative slot index", at)
      if (scope !== undefined && payload >= scope) throw new TslValueError("forward or out-of-range {ref}", at)
      return { k: "ref", slot: payload }
    }
    case "shared": {
      if (scope !== undefined) throw new TslValueError("{shared} envelopes do not nest", at)
      if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
        throw new TslValueError("{shared} payload must be {slots, root}", at)
      }
      const env = payload as { slots?: unknown; root?: unknown }
      const envKeys = Object.keys(env).sort()
      if (envKeys.length !== 2 || envKeys[0] !== "root" || envKeys[1] !== "slots") {
        throw new TslValueError("{shared} payload must be exactly {slots, root}", at)
      }
      if (!Array.isArray(env.slots)) throw new TslValueError("{shared} slots must be an array", at)
      // Slot i may reference slots 0..i-1; the root may reference any slot.
      const slots: TslValue[] = []
      for (const x of env.slots as readonly unknown[]) slots.push(yield* deeper(decode(x, `${at}.slots[${slots.length}]`, slots.length, writer)))
      const root = yield* deeper(decode(env.root, `${at}.root`, slots.length, writer))
      return { k: "shared", slots, root }
    }
    // What a report has for a value that was too long for it (`reported-value.ts`).
    case "cut":
      throw new TslValueError("this value was cut when the report was written, so it is only the beginning of one and cannot be run: draw it again with the replay command, or write the report with a higher --value-limit", path)
    default:
      throw new TslValueError(`unknown tag ${tag}`, path)
  }
}

/** Substitute every `{ref}` of a `{shared}` envelope (spec 009 §5) in every
 * container kind and return the resolved root, flattened: the one ref
 * substitution (the comparator and the Lean decoder both compare the resolved
 * root). A `{ref}` outside an envelope, or a forward one, throws. */
export function resolveShared(v: TslValue): TslValue {
  return walked(resolved(v, null))
}

/** The types and the values that have no parts: they are answered without a walk of their own, since most parts of a value are such. */
type LeafType = Extract<TsirType, { readonly k: "num" | "str" | "bool" | "void" | "undef" | "null" | "bigint" | "fn" | "lit" }>
const isLeafType = (ty: TsirType): ty is LeafType => {
  switch (ty.k) {
    case "num": case "str": case "bool": case "void": case "undef": case "null": case "bigint": case "fn": case "lit": return true
    default: return false
  }
}
const isLeaf = (v: TslValue): boolean => {
  switch (v.k) {
    case "arr": case "set": case "rec": case "map": case "variant": case "ref": case "shared": return false
    default: return true
  }
}

function* resolved(x: TslValue, slots: readonly TslValue[] | null): Walk<TslValue> {
  const all = function* (parts: readonly TslValue[]): Walk<TslValue[]> {
    const out: TslValue[] = []
    for (const part of parts) out.push(isLeaf(part) ? part : yield* deeper(resolved(part, slots)))
    return out
  }
  if (leafParts(x)) return x
  switch (x.k) {
    case "ref": {
      const hit = slots?.[x.slot]
      if (hit === undefined) throw new TslValueError(`{ref ${x.slot}} is unresolved (outside an envelope or forward)`, "$")
      return hit
    }
    case "shared": {
      const known: TslValue[] = []
      for (const slot of x.slots) known.push(yield* deeper(resolved(slot, known)))
      return yield* deeper(resolved(x.root, known))
    }
    case "arr": return { k: "arr", items: yield* all(x.items) }
    case "set": return { k: "set", values: yield* all(x.values) }
    case "rec": {
      const parts = yield* all(x.fields.map(([, f]) => f))
      return { k: "rec", fields: x.fields.map(([n], i) => [n, parts[i]!] as const) }
    }
    case "map": {
      const parts = yield* all(x.entries.flat())
      return { k: "map", entries: x.entries.map((_, i) => [parts[2 * i]!, parts[2 * i + 1]!] as const) }
    }
    case "variant": return { k: "variant", tag: x.tag, value: yield* deeper(resolved(x.value, slots)) }
    default: return x
  }
}

/** A string whose units spell exactly one of the IEEE sentinels shares its
 * bare JSON form with that sentinel (spec 009 §1): canonically `{utf16}`,
 * never the plain string, so no decoder reads it as a number (T-BUG-03,
 * T-P4-12). */
const NUMBER_SENTINEL_TEXTS: ReadonlySet<string> = new Set(["NaN", "+Inf", "-Inf"])

/** Serialize a `TslValue` to the canonical JSON shape (§1–§5). The wire laws
 * (see the header): `fromJson(toJson(v)) ≡ v`, and `toJson(fromJson(j))` is
 * byte-equal to `j` for every canonical `j`. A string carrying a lone
 * surrogate, or spelled exactly like a number sentinel ("NaN", "+Inf",
 * "-Inf"), serializes to the `{utf16}` unit-array form (§3); every other
 * string is the plain JSON string. */
export function toJson(v: TslValue): unknown {
  return walked(jsonOf(v))
}

/** Whether `v` has parts and all of them are leaves. */
const leafParts = (v: TslValue): boolean => {
  switch (v.k) {
    case "arr": return v.items.every(isLeaf)
    case "set": return v.values.every(isLeaf)
    case "rec": return v.fields.every(([, x]) => isLeaf(x))
    case "map": return v.entries.every(([k, x]) => isLeaf(k) && isLeaf(x))
    case "variant": return isLeaf(v.value)
    default: return false
  }
}

function leafJson(v: TslValue): unknown {
  switch (v.k) {
    case "int": return { int: v.digits }
    case "negZero": return { negZero: true }
    case "frac": return { frac: v.decimal }
    case "nan": return "NaN"
    case "posInf": return "+Inf"
    case "negInf": return "-Inf"
    case "bool": return v.value
    case "undef": return { undef: true }
    case "null": return { null: true }
    case "date": return { date: v.time ?? "NaN" }
    case "unwritten": return null // as Lean writes it
    case "str":
      return hasLoneSurrogate(v.value) || NUMBER_SENTINEL_TEXTS.has(v.value)
        ? { utf16: utf16Units(v.value) }
        : v.value
    default: throw new Error(`ts-lean/tsir: ${v.k} is no leaf`)
  }
}

function* allJson(parts: readonly TslValue[]): Walk<unknown[]> {
  const out: unknown[] = []
  for (const part of parts) out.push(isLeaf(part) ? leafJson(part) : yield* deeper(jsonOf(part)))
  return out
}

function* jsonOf(v: TslValue): Walk<unknown> {
  // One function less to enter for most parts of a value.
  const flat = leafParts(v)
  switch (v.k) {
    case "arr": return { arr: flat ? v.items.map(leafJson) : yield* allJson(v.items) }
    case "rec": {
      const own = v.fields.map(([, x]) => x)
      const parts = flat ? own.map(leafJson) : yield* allJson(own)
      return { rec: v.fields.map(([k], i) => [hasLoneSurrogate(k) ? { utf16: utf16Units(k) } : k, parts[i]]) }
    }
    case "map": {
      const parts = yield* allJson(v.entries.flat())
      return { map: v.entries.map((_, i) => [parts[2 * i], parts[2 * i + 1]]) }
    }
    case "set": return { set: flat ? v.values.map(leafJson) : yield* allJson(v.values) }
    case "variant": return { variant: [v.tag, yield* deeper(jsonOf(v.value))] }
    case "ref": return { ref: v.slot }
    case "shared": return { shared: { slots: yield* allJson(v.slots), root: yield* deeper(jsonOf(v.root)) } }
    default: return leafJson(v)
  }
}

/** What an exhausted stack says. */
export const STACK_LIMIT = "Maximum call stack size exceeded"
export const isStackLimit = (failure: unknown): failure is RangeError => failure instanceof RangeError && failure.message === STACK_LIMIT

/** Why a value that holds itself has no encoding: written out, it has no end. */
export const CYCLIC = "a cyclic value has no tsl-value/0 encoding"
/** The most parts (numbers, texts, lists, records, ...) of one value that are written. An object that is there twice is written twice, so 40 levels that each
 * hold the next one twice would be 2^40 parts. At this limit an encoding takes about 1 GB (T-P6-831). */
export const PART_LIMIT = 4_000_000
export const TOO_MANY_PARTS = "the value has more parts than are written out, each shared one counted wherever it stands"

/** `JSON.stringify(data)` for plain data of any depth: that of Node 22 ends in a stack overflow at some 1,400 records, each in the one before
 * (T-P6-598). `data` is no cycle, holds no `toJSON`, and is itself no `undefined`. */
export function jsonText(data: unknown): string {
  try {
    return JSON.stringify(data)
  } catch (failure) {
    if (!isStackLimit(failure)) throw failure
  }
  const piece = (x: unknown): string | object => (typeof x === "object" && x !== null ? x : (JSON.stringify(x) ?? "null"))
  return textOf(data as object, (part) => [
    ...(Array.isArray(part)
      ? listed("[", (part as readonly unknown[]).map((x) => [piece(x)]), "]", ",")
      : listed("{", Object.entries(part).filter(([, x]) => x !== undefined).map(([k, x]) => [`${JSON.stringify(k)}:`, piece(x)]), "}", ",")),
  ])
}

/** Whether `raw` is a canonical tsl-value: it decodes strictly and
 * re-encodes to the same JSON (so a `{utf16}` spelling of a plain string is
 * not canonical, and neither is a plain string with a lone surrogate). */
export function isCanonical(raw: unknown): boolean {
  try {
    return jsonText(toJson(fromJson(raw))) === jsonText(raw)
  } catch (e) {
    if (e instanceof TslValueError) return false
    throw e
  }
}

/** TS decoding: numbers return as doubles (exact — every `{int}` digit
 * string was produced from a double by this package). */
export function decodeNumber(v: TslValue): number {
  switch (v.k) {
    case "nan": return NaN
    case "posInf": return Infinity
    case "negInf": return -Infinity
    case "negZero": return -0
    case "int": return Number(v.digits)
    case "frac": return Number(v.decimal)
    default: throw new Error("tsl-value: not a number encoding")
  }
}

/* ======================================================================
 * The typed codec (T-VAL-03, D-04 Decision 4, D-10 §1)
 *
 * `valueCodec(types)` is the one answer to "does this TSIR type have a
 * tsl-value/0 form, and which". `form` decides; `encode`/`encodeAt`/
 * `decode`/`inhabits` are type-directed walks through the declaration lens
 * (`decls.ts`) that agree with it, and `inhabits` is exactly what the Lean
 * decoders (`lean/TsLean/Oracle.lean`) accept.
 * ====================================================================== */

/** Which primitive keys a `Map`/`Set` key type admits (`TsLean.Oracle.KeyKind`). */
export type KeyForm =
  | { readonly k: "num" | "str" | "bool" | "any" }
  | { readonly k: "strIn"; readonly members: readonly string[] }
  | { readonly k: "numIn"; readonly members: readonly number[] }
  | { readonly k: "boolIn"; readonly members: readonly boolean[] }

export type ValueForm =
  | { readonly k: "num" } | { readonly k: "str" } | { readonly k: "bool" } | { readonly k: "undef" } | { readonly k: "void" }
  | { readonly k: "numLit"; readonly value: number } | { readonly k: "strIn"; readonly members: readonly string[] }
  | { readonly k: "boolLit"; readonly value: boolean }
  | { readonly k: "list"; readonly elem: ValueForm } | { readonly k: "tuple"; readonly elems: readonly ValueForm[]; readonly type: TsirType }
  | { readonly k: "option"; readonly some: ValueForm }
  /** `T | null | undefined` (the option whose `none` is `both`, T-P6-56): `{undef}`, `{null}` or the payload's encoding. */
  | { readonly k: "nilable"; readonly some: ValueForm }
  /** `T | null` (T-P6-632): `{null}` or the payload's encoding, never `{undef}`. */
  | { readonly k: "nullable"; readonly some: ValueForm }
  /** `null` alone, and a `Date` (T-P6-632). */
  | { readonly k: "null" } | { readonly k: "date" }
  | { readonly k: "map"; readonly key: KeyForm; readonly value: ValueForm; /** A string-keyed plain object, not a `Map`. */ readonly plain?: true } | { readonly k: "set"; readonly key: KeyForm }
  | { readonly k: "record"; readonly decl: TypeId } | { readonly k: "union"; readonly decl: TypeId } // by id: recursion stays finite
  /** A `typeofUnion` declaration (`tsir/0.7`): the value is its member's own encoding, the member chosen by the value's
   * kind (a string, a number, a boolean, an array: `tsir/0.16`, a record: `tsir/0.18`); `members` are the member forms in
   * declaration order, with their kinds (`tag`). The record member is a `record` form, by id, so a record that holds the union
   * keeps the form finite. */
  | { readonly k: "typeofUnion"; readonly decl: TypeId; readonly members: readonly { readonly tag: MemberKind; readonly form: ValueForm }[] }
  /** A value typed `unknown` (`TsLean.Unknown`, T-P6-412): `{undef}`, `{null}`, a primitive, `{arr}`, or a plain object as `{map}`
   * with string keys in [[OwnPropertyKeys]] order, at every depth. */
  | { readonly k: "unknown" }
  | { readonly k: "raw" } // any other lib / opaque

export type FormOutcome = { readonly form: ValueForm } | { readonly refused: string }

export type EncodeResult =
  | { readonly ok: true; readonly value: TslValue }
  | { readonly ok: false; readonly path: string; readonly reason: string }

export interface ValueCodec {
  readonly types: TypeTable
  /** The only place that decides whether `ty` has a tsl-value/0 form (and why not). Memoised. */
  form(ty: TsirType): FormOutcome
  recordForm(id: TypeId): FormOutcome & { readonly fields?: readonly { readonly name: string; readonly optional: boolean; readonly form: ValueForm }[] }
  unionForm(id: TypeId): FormOutcome & { readonly tagField?: string; readonly variants?: readonly { readonly tag: TsirTag; readonly record: TypeId }[] }
  /** Exact on inhabitants; throws `TslValueError(path)` when `x` has no encoding at `ty`. */
  encode(x: unknown, ty: TsirType): TslValue
  /** `encode` that never throws (the probe, DRT capture — D-06). A `void` may be any value and the model holds none of
   * them (`TsLean.JsVoid`), so a value there that is not `undefined` has no encoding, unless the caller gives `dropped`:
   * then it is left out as `undefined`, and its path is added to the list (T-P6-262). */
  encodeAt(x: unknown, ty: TsirType, dropped?: string[]): EncodeResult
  /** Structural; for raw positions only (opaque thrown values, lib values, untyped report fields). */
  encodeUntyped(x: unknown): TslValue
  /** Exact inverse of `encode` on inhabitants; throws `TslValueError` when `v` does not inhabit `ty`.
   * `records` is given the object of each value of a declared record, the inner ones first, and whether the record is open (`exact: false`: the one
   * that a union of records with no tag maps to, whose declaration does not say what a member has). The type says nothing of the order of its keys. */
  decode(v: TslValue, ty: TsirType, records?: Map<object, { readonly open: boolean }>): unknown
  /** Exactly the Lean decoders' acceptance: `null` = inhabits, else the first mismatch (with its path). */
  inhabits(v: TslValue, ty: TsirType): string | null
  /** The second channel of the Lean decoders: `"outside: nonIntegral"` when decoding `v` at `ty` reaches
   * `checkDistinct`'s `.outside` answer (two `frac` keys in one map/set, which the model does not compare)
   * before any malformed encoding; otherwise `null`. Such a `v` still has `inhabits(v, ty) === null`
   * (the oracle declines to answer; it is not an ill-typed sample). */
  outside(v: TslValue, ty: TsirType): string | null
}

/** The longest reason that is written out. A record says why the record it holds has no codec, and so on to the end of the chain, so the texts
 * of a chain of records together grow with the square of its length: 1,600 records made 100 MB of comments in the Lean file. */
const WRITTEN_REASON = 1000

/** `why`, or where it begins and how it ends, which is the reason itself. No character is cut in two (a name may have one of two units). */
const shortened = (why: string): string =>
  why.length > WRITTEN_REASON ? `${why.slice(0, WRITTEN_REASON / 2).replace(/[\uD800-\uDBFF]$/, "")} … ${why.slice(-WRITTEN_REASON / 2).replace(/^[\uDC00-\uDFFF]/, "")}` : why

/** The refusal texts. They are byte-equal to the translator oracle's `Refused`
 * messages (`packages/translate/src/oracle.ts`), which T-VAL-05 makes reuse them. */
export const FORM_REFUSALS = {
  null: "a `null` that no type names has no tsl-value/0 encoding (EL-COMP-009 §1)",
  bigint: "`bigint` has no tsl-value/0 encoding (EL-COMP-009 §1)",
  date: "a `Date` that no type names has no tsl-value/0 encoding (EL-COMP-009 §1)",
  fn: "a function value cannot cross the oracle boundary",
  /** A value the carrier holds only as `TsLean.Unknown.other` (T-P6-412): its contents are not in the model. */
  other: (what: string): string => `${what} typed \`unknown\` has no tsl-value/0 encoding: the model keeps only its \`typeof\` (\`TsLean.Unknown.other\`, EL-COMP-009 §1)`,
  noDeclaration: (id: string): string => `type ${id} has no declaration`,
  aliasRecursion: (name: string): string => `type alias ${name} is recursive through aliases only`,
  noCodec: (name: string, why: string): string => `type ${name} has no codec: ${shortened(why)}`,
} as const

const NUMBER_KINDS: ReadonlySet<TslValue["k"]> = new Set(["int", "negZero", "frac", "nan", "posInf", "negInf"])
const isNumberValue = (v: TslValue): boolean => NUMBER_KINDS.has(v.k)
const isPrimitiveKey = (v: TslValue): boolean => isNumberValue(v) || v.k === "str" || v.k === "bool"

/** `decLitNum`: `m` is the literal's model image. An integral literal is an exact `int`,
 * and -0 is a value of the literal `0`; a fractional one is the `frac` of the same double. */
function numberMatches(v: TslValue, m: number): boolean {
  if (Number.isNaN(m)) return v.k === "nan"
  if (m === Infinity) return v.k === "posInf"
  if (m === -Infinity) return v.k === "negInf"
  if (Number.isInteger(m)) return v.k === "int" ? v.digits === BigInt(m).toString() : v.k === "negZero" && m === 0
  return v.k === "frac" && Number(v.decimal) === m
}

/** `keyAdmits` (Oracle.lean). */
function keyAdmits(kf: KeyForm, v: TslValue): boolean {
  switch (kf.k) {
    case "any": return isPrimitiveKey(v)
    case "num": return isNumberValue(v)
    case "str": return v.k === "str"
    case "bool": return v.k === "bool"
    case "strIn": return v.k === "str" && kf.members.includes(v.value)
    case "numIn": return kf.members.some((m) => numberMatches(v, m))
    case "boolIn": return v.k === "bool" && kf.members.includes(v.value)
  }
}

/** The SameValueZero identity of a key (ECMA-262 §7.2.11), or `undefined` for a `frac`
 * (the model does not compare two fractions: the oracle answers `outside`, so they
 * count as distinct) and for a non-primitive. Integers compare exactly, not as doubles. */
function keyIdentity(k: TslValue): string | undefined {
  switch (k.k) {
    case "int": return `n:${BigInt(k.digits)}`
    case "negZero": return "n:0" // `Map` and `Set` keep 0 for it
    case "nan": case "posInf": case "negInf": return `n:${k.k}`
    case "bool": return `b:${k.value}`
    case "str": return `s:${k.value}` // code-unit equality; never normalised
    default: return undefined
  }
}

/** The first key identity that occurs twice, or `undefined`. */
function duplicateKey(keys: readonly TslValue[]): number | undefined {
  const seen = new Set<string>()
  for (let i = 0; i < keys.length; i += 1) {
    const id = keyIdentity(keys[i]!)
    if (id === undefined) continue
    if (seen.has(id)) return i
    seen.add(id)
  }
  return undefined
}

function decodePrimitive(v: TslValue): unknown {
  if (isNumberValue(v)) return decodeNumber(v)
  if (v.k === "str" || v.k === "bool") return v.value
  throw new TslValueError(`not a primitive key (${v.k})`, "$")
}

/** A plain object (T-P2-158): a non-null object that is not an array, whose prototype is `Object.prototype` or `null`
 * (a `Map`, a `Set`, a class instance and a `Date` are not). */
const isOrdinaryObjectValue = (x: unknown): boolean => {
  if (x === null || typeof x !== "object" || Array.isArray(x)) return false
  const proto = Object.getPrototypeOf(x) as unknown
  return proto === Object.prototype || proto === null
}

/** An array index name (ECMA-262 §6.1.7: the canonical numeric string of an integer in [0, 2³² − 2]). */
const isArrayIndexName = (k: string): boolean => /^(?:0|[1-9][0-9]*)$/.test(k) && Number(k) <= 4294967294

/** String keys in [[OwnPropertyKeys]] order (ECMA-262 §10.1.11.1): array-index names first, ascending by value, then the
 * other names in their given (creation) order. */
const ownKeyOrder = (keys: readonly string[]): readonly string[] => [
  ...keys.filter(isArrayIndexName).sort((a, b) => Number(a) - Number(b)),
  ...keys.filter((k) => !isArrayIndexName(k)),
]

const describeJs = (x: unknown): string =>
  x === null ? "null" : Array.isArray(x) ? "an array" : x instanceof Map ? "a Map" : x instanceof Set ? "a Set" : isDate(x) ? "a Date" : `a ${typeof x}`

/** What an object is whose prototype is not `Object.prototype`, for a message. */
const notPlain = (x: object): string => {
  if (Object.getPrototypeOf(x) === null) return "an object without a prototype"
  const ctor = (x as { readonly constructor?: unknown }).constructor
  if (ctor === Object) return "an object with another prototype"
  return `an instance of ${typeof ctor === "function" && ctor.name !== "" ? ctor.name : "an anonymous class"}`
}

/** The first mismatch `f` finds in `xs`. */
function* firstMismatch<T>(xs: readonly T[], f: (x: T, i: number) => Walk<Mismatch | null>): Walk<Mismatch | null> {
  for (let i = 0; i < xs.length; i += 1) {
    const bad = yield* deeper(f(xs[i]!, i))
    if (bad !== null) return bad
  }
  return null
}

const EMPTY_TYPES: ReadonlySet<TsirType> = new Set()

/** The constants every value of the record `decl` has and no encoding of it holds: its own (EL-COMP-018), and its tag in each union that has it
 * as a variant (EL-COMP-005 §3). A value without one of them is no value of the record, so whoever reads, makes or draws one asks here (T-P6-352). Throws for a table
 * that cannot say: a constant nobody checks is a wrong value that agrees. */
export function tagsLeftOut(decl: Extract<TsirTypeDecl, { readonly k: "record" }>, types: TypeTable): readonly VariantTag[] {
  const tags = types.variantTags(decl.id)
  if (tags === undefined) throw new TslValueError(`the declarations do not say whether ${decl.name} is a variant of a union`, "$")
  return tags.filter((tag) => decl.fields.every((f) => f.name !== tag.field))
}

/** `out` with each of `tags`. */
function withTags(out: Record<string, unknown>, tags: readonly VariantTag[]): Record<string, unknown> {
  for (const { field, tag } of tags) out[field] = tag
  return out
}

type DeclOutcome = { readonly refused: string } | { readonly ok: true }
interface DeclDep { readonly id: string; readonly wrap: (why: string) => string }
interface Mismatch { readonly path: string; readonly reason: string; readonly outside?: true }

export function valueCodec(types: TypeTable, partLimit: number = PART_LIMIT): ValueCodec {
  const formMemo = new WeakMap<object, FormOutcome>()
  const tuples = new Map<TsirType, FormOutcome>()
  const scanned = new WeakMap<DeclDep[], Map<TsirType, FormOutcome>>()
  /** The forms of the tuples built so far for the same question. A refusal is not kept: that of an alias under way is of its path only. */
  const builtIn = (deps: DeclDep[] | null): Map<TsirType, FormOutcome> => {
    if (deps === null) return tuples
    let built = scanned.get(deps)
    if (built === undefined) scanned.set(deps, (built = new Map()))
    return built
  }
  const declMemo = new Map<string, DeclOutcome>()
  const recordMemo = new Map<string, ReturnType<ValueCodec["recordForm"]>>()
  const unionMemo = new Map<string, ReturnType<ValueCodec["unionForm"]>>()
  const keyMemo = new WeakMap<object, KeyForm>()

  /** The kind of a member of a well-formed `typeofUnion` (the decoders checked it). */
  const kindOfMember = (member: TsirType): MemberKind => {
    const kind = memberKindOf(member, (id) => types.decl(id)?.k)
    if (kind === undefined) throw new Error(`ts-lean/tsir: a typeofUnion member without a typeof tag: ${JSON.stringify(member)}`)
    return kind
  }
  const memberTag = (member: TsirType): TypeofTag => typeofOfKind(kindOfMember(member))
  /** The kind of member a JS value is: an array is the array member (`object`, `tsir/0.16`, T-P6-22), any other object but
   * `null` the record member (`tsir/0.18`, T-P6-135; no union that has a form holds another object). */
  const jsKind = (x: unknown): MemberKind | undefined =>
    typeof x === "string" ? "string" : typeof x === "number" ? "number" : typeof x === "boolean" ? "boolean" : typeof x === "bigint" ? "bigint" : Array.isArray(x) || isDate(x) ? "object" : typeof x === "object" && x !== null ? "record" : undefined
  /** The kind of member a tsl-value encodes (`bigint` has no encoding; a list `{arr}` is the array member, a `{rec}` the
   * record member). */
  const valueKind = (v: TslValue): MemberKind | undefined =>
    v.k === "str" ? "string" : v.k === "bool" ? "boolean" : isNumberValue(v) ? "number" : v.k === "arr" || v.k === "date" ? "object" : v.k === "rec" ? "record" : undefined
  /** The member of `decl` of kind `kind`. */
  const memberOf = (decl: Extract<TsirTypeDecl, { k: "typeofUnion" }>, kind: MemberKind | undefined): TsirType | undefined =>
    kind === undefined ? undefined : decl.members.find((m) => kindOfMember(m) === kind)

  /* ---------------- form ---------------- */

  const unresolvedText = (r: { readonly reason: "unknown-id" | "alias-cycle"; readonly detail: string }): string => {
    if (r.reason === "unknown-id") return FORM_REFUSALS.noDeclaration(r.detail)
    const last = r.detail.split(" -> ").pop() ?? r.detail
    return FORM_REFUSALS.aliasRecursion(types.decl(last)?.name ?? last)
  }

  /** `deps` non-null = scanning a declaration group: an unsettled record/union is assumed
   * well-formed and recorded as a dependency (`settle` closes refusals over them), with the text its refusal takes at
   * `ty`: the same text as when it was settled before. */
  const build = (ty: TsirType, aliases: ReadonlySet<string>, deps: DeclDep[] | null): FormOutcome => {
    switch (ty.k) {
      case "num": return { form: { k: "num" } }
      case "str": return { form: { k: "str" } }
      case "bool": return { form: { k: "bool" } }
      case "undef": return { form: { k: "undef" } }
      case "void": return { form: { k: "void" } }
      case "null": return { form: { k: "null" } }
      case "bigint": return { refused: FORM_REFUSALS.bigint }
      case "fn": return { refused: FORM_REFUSALS.fn }
      case "lib": case "opaque": return { form: { k: isUnknownType(ty) ? "unknown" : isDateMember(ty) ? "date" : "raw" } }
      case "lit":
        if (typeof ty.value === "string") return { form: { k: "strIn", members: [ty.value] } }
        if (typeof ty.value === "number") return { form: { k: "numLit", value: ty.value } }
        return { form: { k: "boolLit", value: ty.value } }
      case "array": {
        const inner = build(ty.elem, aliases, deps)
        return "refused" in inner ? inner : { form: { k: "list", elem: inner.form } }
      }
      case "tuple": {
        // A type that holds a tuple twice holds one object twice (`shared-types.ts`): it is built once for each scan, and the
        // declarations it depends on are among `deps` already.
        const built = builtIn(deps)
        const known = built.get(ty)
        if (known !== undefined) return known
        const elems: ValueForm[] = []
        for (const e of ty.elems) {
          const inner = build(e, aliases, deps)
          if ("refused" in inner) return inner
          elems.push(inner.form)
        }
        const outcome: FormOutcome = { form: { k: "tuple", elems, type: ty } }
        built.set(ty, outcome)
        return outcome
      }
      case "option": {
        const inner = build(ty.some, aliases, deps)
        if ("refused" in inner) return inner
        return { form: { k: ty.none === "both" ? "nilable" : ty.none === "null" ? "nullable" : "option", some: inner.form } }
      }
      case "map": {
        const value = build(ty.value, aliases, deps)
        return "refused" in value ? value : { form: { k: "map", key: keyFormOf(ty.key), value: value.form, ...(ty.plain === true ? { plain: true as const } : {}) } }
      }
      case "set": return { form: { k: "set", key: keyFormOf(ty.elem) } }
      case "ref": return buildRef(ty, aliases, deps)
    }
  }

  const buildRef = (ty: Extract<TsirType, { k: "ref" }>, aliases: ReadonlySet<string>, deps: DeclDep[] | null): FormOutcome => {
    const r = types.resolve(ty)
    if (r.k === "unresolved") return { refused: unresolvedText(r) }
    if (r.k === "decl") {
      const decl = r.decl
      if (decl.k === "enum") return { form: { k: "strIn", members: decl.members } }
      if (decl.k === "typeofUnion") {
        // The members are primitives, enums, an array of strings, a `Date` and a record (`tsir/0.18`, T-P6-135). The record
        // is settled with the declaration group that mentions the union, which may be its own (`interface Tree { left:
        // string | Tree }`): the union is no node of the group, only a step in the text of a refusal.
        const members: { tag: MemberKind; form: ValueForm }[] = []
        for (const member of decl.members) {
          const kind = kindOfMember(member)
          const at = (why: string): string => FORM_REFUSALS.noCodec(decl.name, `member ${kind}: ${why}`)
          const local: DeclDep[] | null = deps === null ? null : []
          const inner = build(member, aliases, local)
          if ("refused" in inner) return { refused: at(inner.refused) }
          for (const dep of local ?? []) deps!.push({ id: dep.id, wrap: (why) => at(dep.wrap(why)) })
          members.push({ tag: kind, form: inner.form })
        }
        return { form: { k: "typeofUnion", decl: decl.id, members } }
      }
      return declRef(decl, deps)
    }
    // An alias of a structural type: expand it, once per path (the oracle's rule).
    const chain: string[] = []
    for (let cur: TsirType = ty; cur.k === "ref"; ) {
      const d = types.decl(cur.decl)
      if (d?.k !== "alias") break
      if (aliases.has(d.id)) return { refused: FORM_REFUSALS.aliasRecursion(d.name) }
      chain.push(d.id)
      cur = d.target
    }
    return build(r.ty, new Set([...aliases, ...chain]), deps)
  }

  const declRef = (decl: Extract<TsirTypeDecl, { k: "record" | "union" }>, deps: DeclDep[] | null): FormOutcome => {
    if (!declMemo.has(decl.id)) {
      if (deps !== null) {
        deps.push({ id: decl.id, wrap: (why) => FORM_REFUSALS.noCodec(decl.name, why) })
        return { form: { k: decl.k, decl: decl.id } }
      }
      judge(decl.id)
    }
    const state = declMemo.get(decl.id)!
    return "refused" in state ? { refused: FORM_REFUSALS.noCodec(decl.name, state.refused) } : { form: { k: decl.k, decl: decl.id } }
  }

  /** The reason `decl` has no form of its own, and the declarations it depends on. */
  const scanDecl = (decl: Extract<TsirTypeDecl, { k: "record" | "union" }>): { readonly intrinsic: string | null; readonly deps: DeclDep[] } => {
    const deps: DeclDep[] = []
    if (decl.k === "record") {
      for (const f of decl.fields) {
        let carried = f.type
        if (f.optional && f.type.k === "option") {
          if (f.type.none === "null") return { intrinsic: `field ${f.name} is an option whose none is ${f.type.none}`, deps }
          // With both nils (T-P6-766) the option is the type of what the key holds, `null` among it.
          if (f.type.none === "undef") carried = f.type.some
        }
        const local: DeclDep[] = []
        const out = build(carried, EMPTY_ALIASES, local)
        if ("refused" in out) return { intrinsic: `field ${f.name}: ${out.refused}`, deps }
        for (const dep of local) deps.push({ id: dep.id, wrap: (why) => `field ${f.name}: ${dep.wrap(why)}` })
      }
      return { intrinsic: null, deps }
    }
    for (const v of decl.variants) {
      const record = types.decl(v.record)
      if (record?.k !== "record") return { intrinsic: `variant ${v.tag} of ${decl.name} has no record declaration`, deps }
      const state = declMemo.get(record.id)
      if (state !== undefined) {
        if ("refused" in state) return { intrinsic: `variant ${v.tag} of ${decl.name} has no codec: ${state.refused}`, deps }
      } else deps.push({ id: record.id, wrap: (why) => `variant ${v.tag} of ${decl.name} has no codec: ${why}` })
    }
    return { intrinsic: null, deps }
  }

  /** Settle `id` and every unsettled declaration reachable from it: intrinsic refusals first,
   * then closed over the references (a declaration that mentions a refused one is refused). */
  const judge = (id: string): void => {
    const reach = new Map<string, { readonly intrinsic: string | null; readonly deps: DeclDep[] }>()
    const queue = [id]
    for (let d = queue.pop(); d !== undefined; d = queue.pop()) {
      if (reach.has(d) || declMemo.has(d)) continue
      const decl = types.decl(d)
      if (decl === undefined || (decl.k !== "record" && decl.k !== "union")) {
        reach.set(d, { intrinsic: decl === undefined ? FORM_REFUSALS.noDeclaration(d) : `type ${decl.name} is not a record or union`, deps: [] })
        continue
      }
      const info = scanDecl(decl)
      reach.set(d, info)
      for (const dep of info.deps) queue.push(dep.id)
    }
    const refused = new Map<string, string>()
    for (const [d, info] of reach) if (info.intrinsic !== null) refused.set(d, info.intrinsic)
    settle(reach.keys(), (d, reads) => {
      if (refused.has(d)) return false
      for (const dep of reach.get(d)!.deps) {
        reads(dep.id)
        const known = declMemo.get(dep.id)
        const why = refused.get(dep.id) ?? (known !== undefined && "refused" in known ? known.refused : undefined)
        if (why === undefined) continue
        refused.set(d, dep.wrap(why))
        return true
      }
      return false
    })
    for (const d of reach.keys()) {
      const why = refused.get(d)
      declMemo.set(d, why === undefined ? { ok: true } : { refused: why })
    }
  }

  const form = (ty: TsirType): FormOutcome => {
    const hit = formMemo.get(ty)
    if (hit !== undefined) return hit
    const out = build(ty, EMPTY_ALIASES, null)
    formMemo.set(ty, out)
    return out
  }

  const keyFormOf = (ty: TsirType): KeyForm => {
    const hit = keyMemo.get(ty)
    if (hit !== undefined) return hit
    const r = types.resolve(ty)
    let kf: KeyForm = { k: "any" }
    if (r.k === "type") {
      const t = r.ty
      if (t.k === "num" || t.k === "str" || t.k === "bool") kf = { k: t.k }
      else if (t.k === "lit") {
        kf = typeof t.value === "string" ? { k: "strIn", members: [t.value] }
          : typeof t.value === "number" ? { k: "numIn", members: [t.value] }
          : { k: "boolIn", members: [t.value] }
      }
    } else if (r.k === "decl" && r.decl.k === "enum") kf = { k: "strIn", members: r.decl.members }
    keyMemo.set(ty, kf)
    return kf
  }

  const recordForm: ValueCodec["recordForm"] = (id) => {
    const hit = recordMemo.get(id)
    if (hit !== undefined) return hit
    const decl = types.decl(id)
    let out: ReturnType<ValueCodec["recordForm"]>
    if (decl === undefined) out = { refused: FORM_REFUSALS.noDeclaration(id) }
    else if (decl.k !== "record") out = { refused: `type ${decl.name} is not a record` }
    else {
      judge(id)
      const state = declMemo.get(id)!
      if ("refused" in state) out = { refused: state.refused }
      else {
        out = {
          form: { k: "record", decl: id },
          fields: decl.fields.map((f) => {
            const fo = form(f.type)
            return { name: f.name, optional: f.optional, form: "form" in fo ? fo.form : { k: "raw" } }
          }),
        }
      }
    }
    recordMemo.set(id, out)
    return out
  }

  const unionForm: ValueCodec["unionForm"] = (id) => {
    const hit = unionMemo.get(id)
    if (hit !== undefined) return hit
    const decl = types.decl(id)
    let out: ReturnType<ValueCodec["unionForm"]>
    if (decl === undefined) out = { refused: FORM_REFUSALS.noDeclaration(id) }
    else if (decl.k !== "union") out = { refused: `type ${decl.name} is not a union` }
    else {
      judge(id)
      const state = declMemo.get(id)!
      out = "refused" in state
        ? { refused: state.refused }
        : { form: { k: "union", decl: id }, tagField: decl.tagField, variants: decl.variants.map((v) => ({ tag: v.tag, record: v.record })) }
    }
    unionMemo.set(id, out)
    return out
  }

  /** The record declaration of a union variant (checked well-formed by `unionForm`). */
  const variantRecord = (record: TypeId): Extract<TsirTypeDecl, { k: "record" }> | undefined => {
    const d = types.decl(record)
    return d?.k === "record" ? d : undefined
  }

  /* ---------------- encode ---------------- */

  const fail = (reason: string, path: string): never => {
    throw new TslValueError(reason, path)
  }

  /** The objects that the part now encoded is in, and how many parts are written: of one walk, which starts at {@link fresh}. */
  let above = new Set<object>()
  let written = 0
  const fresh = <T>(walk: Walk<T>): T => {
    above = new Set()
    written = 0
    return walked(walk)
  }
  const count = (path: string): void => {
    written += 1
    if (written > partLimit) fail(TOO_MANY_PARTS, path)
  }
  /** Before the parts of `x` are encoded; `above.delete(x)` after them. */
  const enter = (x: object, path: string): void => {
    if (above.has(x)) fail(CYCLIC, path)
    above.add(x)
    count(path)
  }

  const keyAt = (x: unknown, kf: KeyForm, path: string): TslValue => {
    count(path)
    if (typeof x !== "string" && typeof x !== "boolean" && typeof x !== "number") {
      return fail(`a map/set key must be a primitive (number, string or boolean), got ${describeJs(x)}`, path)
    }
    const key: TslValue = typeof x === "string" ? { k: "str", value: x } : typeof x === "boolean" ? { k: "bool", value: x } : encodeNumber(x)
    if (!keyAdmits(kf, key)) return fail(`key ${JSON.stringify(x)} is outside the key type`, path)
    return key
  }

  const encodeUntypedAt = function* (x: unknown, path: string): Walk<TslValue> {
    if (typeof x !== "object" || x === null) count(path)
    if (x === undefined) return { k: "undef" }
    if (typeof x === "number") return encodeNumber(x)
    if (typeof x === "string") return { k: "str", value: x }
    if (typeof x === "boolean") return { k: "bool", value: x }
    if (x === null) return fail(FORM_REFUSALS.null, path)
    if (typeof x === "bigint") return fail(FORM_REFUSALS.bigint, path)
    if (typeof x === "function") return fail(FORM_REFUSALS.fn, path)
    if (typeof x !== "object") return fail(`a ${typeof x} is outside the model`, path)
    if (isDate(x)) return fail(FORM_REFUSALS.date, path)
    enter(x, path)
    const at = (part: unknown, where: string): Walk<TslValue> => deeper(encodeUntypedAt(part, `${path}${where}`))
    let out: TslValue
    if (Array.isArray(x)) {
      const items: TslValue[] = []
      for (let i = 0; i < x.length; i += 1) items.push(yield* at(x[i], `[${i}]`))
      out = { k: "arr", items }
    } else if (x instanceof Map) {
      const entries: (readonly [TslValue, TslValue])[] = []
      for (const [k, v] of x) entries.push([yield* at(k, `[${entries.length}].key`), yield* at(v, `[${entries.length}].value`)])
      out = { k: "map", entries }
    } else if (x instanceof Set) {
      const values: TslValue[] = []
      for (const e of x) values.push(yield* at(e, `[${values.length}]`))
      out = { k: "set", values }
    } else {
      const fields: (readonly [string, TslValue])[] = []
      for (const [k, v] of Object.entries(x)) fields.push([k, yield* at(v, `.${k}`)])
      out = { k: "rec", fields }
    }
    above.delete(x)
    return out
  }

  /** A value typed `unknown` (T-P6-412), as `TsLean.Unknown` holds it: a primitive, `null`, an array, or a plain object with its own
   * enumerable string keys in [[OwnPropertyKeys]] order. Anything else (a function, a symbol, a bigint, a `Date`, a `Map`, a class
   * instance, an object without a prototype, of which `"toString" in x` is false) is refused by name. An object that is there twice is written twice: the carrier has no identity. */
  const encodeUnknownAt = function* (x: unknown, path: string): Walk<TslValue> {
    if (typeof x !== "object" || x === null) count(path)
    if (x === undefined) return { k: "undef" }
    if (x === null) return { k: "null" }
    if (typeof x === "number") return encodeNumber(x)
    if (typeof x === "string") return { k: "str", value: x }
    if (typeof x === "boolean") return { k: "bool", value: x }
    if (typeof x !== "object") return fail(FORM_REFUSALS.other(`a ${typeof x}`), path)
    enter(x, path)
    let out: TslValue
    if (Array.isArray(x)) {
      const items: TslValue[] = []
      for (let i = 0; i < x.length; i += 1) items.push(yield* deeper(encodeUnknownAt(x[i], `${path}[${i}]`)))
      out = { k: "arr", items }
    } else {
      if (Object.getPrototypeOf(x) !== Object.prototype) return fail(FORM_REFUSALS.other(notPlain(x)), path)
      const entries: (readonly [TslValue, TslValue])[] = []
      for (const k of Object.keys(x)) entries.push([{ k: "str", value: k }, yield* deeper(encodeUnknownAt((x as Record<string, unknown>)[k], `${path}[${entries.length}].value`))])
      out = { k: "map", entries }
    }
    above.delete(x)
    return out
  }

  /** `x` has each of `tags`. The encoding holds none of them, so nothing later can tell that the value had another, or none (T-P6-352). */
  const checkLeftOut = (x: Record<string, unknown>, decl: Extract<TsirTypeDecl, { readonly k: "record" }>, tags: readonly VariantTag[], path: string): void => {
    for (const { field, tag } of tags) {
      const own = x[field]
      if (own !== tag) fail(`expected the constant ${JSON.stringify(tag)} of ${decl.name}, got ${typeof own === "string" || typeof own === "boolean" ? JSON.stringify(own) : describeJs(own)}`, `${path}.${field}`)
    }
  }

  /** What the record of a variant of `union` leaves out beside the tag that told the variant. */
  const tagsBeside = (record: Extract<TsirTypeDecl, { readonly k: "record" }>, union: { readonly tagField: string }): readonly VariantTag[] => tagsLeftOut(record, types).filter((tag) => tag.field !== union.tagField)

  const encodeRecordAt = function* (x: unknown, decl: Extract<TsirTypeDecl, { k: "record" }>, path: string): Walk<TslValue> {
    const info = recordForm(decl.id)
    if ("refused" in info) return fail(FORM_REFUSALS.noCodec(decl.name, info.refused), path)
    if (x === null || typeof x !== "object" || Array.isArray(x) || isDate(x)) return fail(`expected a ${decl.name} record, got ${describeJs(x)}`, path)
    const o = x as Record<string, unknown>
    const pairs: (readonly [string, TslValue])[] = []
    enter(o, path)
    for (const f of decl.fields) {
      if (!(f.name in o)) {
        if (!f.optional) return fail(`record ${decl.name} is missing required field ${f.name}`, path)
        continue // an absent optional field stays absent — undefined ≠ missing (§2)
      }
      const ty = fieldValueType(f)
      const at = `${path}.${f.name}`
      pairs.push([f.name, isLeafType(ty) ? encodeLeaf(o[f.name], ty, at) : yield* deeper(encodeAtPath(o[f.name], ty, at, EMPTY_TYPES))])
    }
    above.delete(o)
    return { k: "rec", fields: pairs }
  }

  /** `x` at a type that holds no other. */
  const encodeLeaf = (x: unknown, ty: LeafType, path: string): TslValue => {
    count(path)
    switch (ty.k) {
      case "num":
        if (typeof x !== "number") return fail(`expected a number, got ${describeJs(x)}`, path)
        return encodeNumber(x)
      case "str":
        if (typeof x !== "string") return fail(`expected a string, got ${describeJs(x)}`, path)
        return { k: "str", value: x }
      case "bool":
        if (typeof x !== "boolean") return fail(`expected a boolean, got ${describeJs(x)}`, path)
        return { k: "bool", value: x }
      case "void":
        if (x !== undefined && dropping === undefined) return fail(`a \`void\` holds ${describeJs(x)}: the model has no value for it`, path)
        if (x !== undefined) dropping!.push(path)
        return { k: "undef" }
      case "undef":
        if (x !== undefined) return fail(`expected undefined, got ${describeJs(x)}`, path)
        return { k: "undef" }
      case "null":
        if (x !== null) return fail(`expected null, got ${describeJs(x)}`, path)
        return { k: "null" }
      case "bigint": return fail(FORM_REFUSALS.bigint, path)
      case "fn": return fail(FORM_REFUSALS.fn, path)
      case "lit":
        if (x !== ty.value) return fail(`expected the literal ${JSON.stringify(ty.value)}, got ${describeJs(x)}`, path)
        return typeof ty.value === "string" ? { k: "str", value: ty.value } : typeof ty.value === "number" ? encodeNumber(x as number) : { k: "bool", value: ty.value }
    }
  }

  const encodeAtPath = function* (x: unknown, ty: TsirType, path: string, opts: ReadonlySet<TsirType>): Walk<TslValue> {
    switch (ty.k) {
      default: return encodeLeaf(x, ty, path)
      case "array": {
        if (!Array.isArray(x)) return fail(`expected an array, got ${describeJs(x)}`, path)
        const items: TslValue[] = []
        enter(x, path)
        for (let i = 0; i < x.length; i += 1) items.push(isLeafType(ty.elem) ? encodeLeaf(x[i], ty.elem, `${path}[${i}]`) : yield* deeper(encodeAtPath(x[i], ty.elem, `${path}[${i}]`, EMPTY_TYPES)))
        above.delete(x)
        return { k: "arr", items }
      }
      case "tuple": {
        if (!Array.isArray(x)) return fail(`expected a tuple, got ${describeJs(x)}`, path)
        if (x.length !== ty.elems.length) return fail(`expected a tuple of ${ty.elems.length}, got ${x.length} elements`, path)
        const items: TslValue[] = []
        enter(x, path)
        for (const t of ty.elems) items.push(isLeafType(t) ? encodeLeaf(x[items.length], t, `${path}[${items.length}]`) : yield* deeper(encodeAtPath(x[items.length], t, `${path}[${items.length}]`, EMPTY_TYPES)))
        above.delete(x)
        return { k: "arr", items }
      }
      case "option": {
        // The nil that the type does not name is no nil here: it meets the payload's own check.
        if (x === undefined && ty.none !== "null") return { k: "undef" }
        if (x === null && ty.none !== "undef") return { k: "null" }
        // `option` consumes no component: meeting the same option again is an alias cycle.
        if (opts.has(ty)) return fail(FORM_REFUSALS.aliasRecursion("<option cycle>"), path)
        return yield* deeper(encodeAtPath(x, ty.some, path, new Set(opts).add(ty)))
      }
      case "map": {
        if (ty.plain === true) {
          // A string-keyed plain object (`Record<string, V>`, T-P2-158): its own enumerable string keys, in
          // [[OwnPropertyKeys]] order (ECMA-262 §10.1.11.1: array-index names ascending, then the rest in creation order),
          // which `Object.keys` gives. An object whose prototype is not `Object.prototype` (or `null`) is no plain object.
          if (!isOrdinaryObjectValue(x)) return fail(`expected a plain object, got ${describeJs(x)}`, path)
          const kf = keyFormOf(ty.key)
          const o = x as Record<string, unknown>
          const entries: (readonly [TslValue, TslValue])[] = []
          enter(o, path)
          for (const k of Object.keys(o)) entries.push([keyAt(k, kf, `${path}[${entries.length}].key`), isLeafType(ty.value) ? encodeLeaf(o[k], ty.value, `${path}[${entries.length}].value`) : yield* deeper(encodeAtPath(o[k], ty.value, `${path}[${entries.length}].value`, EMPTY_TYPES))])
          above.delete(o)
          return { k: "map", entries }
        }
        if (!(x instanceof Map)) return fail(`expected a Map, got ${describeJs(x)}`, path)
        const kf = keyFormOf(ty.key)
        const entries: (readonly [TslValue, TslValue])[] = []
        enter(x, path)
        for (const [k, v] of x) entries.push([keyAt(k, kf, `${path}[${entries.length}].key`), isLeafType(ty.value) ? encodeLeaf(v, ty.value, `${path}[${entries.length}].value`) : yield* deeper(encodeAtPath(v, ty.value, `${path}[${entries.length}].value`, EMPTY_TYPES))])
        above.delete(x)
        const dup = duplicateKey(entries.map(([k]) => k))
        if (dup !== undefined) return fail("duplicate map key (SameValueZero)", `${path}[${dup}].key`)
        return { k: "map", entries }
      }
      case "set": {
        if (!(x instanceof Set)) return fail(`expected a Set, got ${describeJs(x)}`, path)
        const kf = keyFormOf(ty.elem)
        const values = [...x].map((e, i) => keyAt(e, kf, `${path}[${i}]`))
        const dup = duplicateKey(values)
        if (dup !== undefined) return fail("duplicate set key (SameValueZero)", `${path}[${dup}]`)
        return { k: "set", values }
      }
      case "lib": case "opaque":
        if (isDateMember(ty)) return isDate(x) ? encodeDate(x) : fail(`expected a Date, got ${describeJs(x)}`, path)
        return yield* deeper(isUnknownType(ty) ? encodeUnknownAt(x, path) : encodeUntypedAt(x, path))
      case "ref": {
        const r = types.resolve(ty)
        if (r.k === "unresolved") return fail(unresolvedText(r), path)
        if (r.k === "type") return yield* deeper(encodeAtPath(x, r.ty, path, opts))
        const decl = r.decl
        switch (decl.k) {
          case "enum":
            if (typeof x !== "string" || !decl.members.includes(x)) return fail(`expected a member of ${decl.name}, got ${typeof x === "string" ? JSON.stringify(x) : describeJs(x)}`, path)
            return { k: "str", value: x }
          case "record": {
            const value = yield* deeper(encodeRecordAt(x, decl, path))
            checkLeftOut(x as Record<string, unknown>, decl, tagsLeftOut(decl, types), path)
            return value
          }
          case "typeofUnion": {
            const formed = form(ty)
            if ("refused" in formed) return fail(formed.refused, path)
            const member = memberOf(decl, jsKind(x))
            if (member === undefined) return fail(`expected a ${decl.members.map(memberTag).join(" or ")} (${decl.name}), got ${describeJs(x)}`, path)
            return yield* deeper(encodeAtPath(x, member, path, EMPTY_TYPES))
          }
          case "union": {
            const info = unionForm(decl.id)
            if ("refused" in info) return fail(FORM_REFUSALS.noCodec(decl.name, info.refused), path)
            if (x === null || typeof x !== "object" || Array.isArray(x)) return fail(`expected a ${decl.name} value, got ${describeJs(x)}`, path)
            const tag = (x as Record<string, unknown>)[decl.tagField]
            // The tags of one union are all strings or all booleans (EL-COMP-005 §3, T-P6-14).
            const kind = typeof decl.variants[0]?.tag
            if (typeof tag !== kind) return fail(`union ${decl.name} value is missing its ${kind} tag field ${decl.tagField}`, `${path}.${decl.tagField}`)
            const variant = decl.variants.find((v) => v.tag === tag)
            const record = variant === undefined ? undefined : variantRecord(variant.record)
            if (variant === undefined || record === undefined) return fail(`unknown tag ${JSON.stringify(tag)} of union ${decl.name}`, `${path}.${decl.tagField}`)
            const value = yield* deeper(encodeRecordAt(x, record, path))
            checkLeftOut(x as Record<string, unknown>, record, tagsBeside(record, decl), path)
            return { k: "variant", tag: variantName(variant.tag), value }
          }
        }
      }
    }
  }

  /* ---------------- inhabits (the Lean decoders) ---------------- */

  const mm = (path: string, reason: string): Mismatch => ({ path, reason })
  const show = (v: TslValue): string => v.k

  const checkRecord = function* (v: TslValue, decl: Extract<TsirTypeDecl, { k: "record" }>, path: string): Walk<Mismatch | null> {
    const info = recordForm(decl.id)
    if ("refused" in info) return mm(path, FORM_REFUSALS.noCodec(decl.name, info.refused))
    if (v.k !== "rec") return mm(path, `expected a ${decl.name} record, got ${show(v)}`)
    const names = v.fields.map(([n]) => n)
    for (const n of names) {
      if (!decl.fields.some((f) => f.name === n)) return mm(`${path}.${n}`, `no field ${n} is declared`)
      if (names.filter((m) => m === n).length !== 1) return mm(`${path}.${n}`, `field ${n} appears twice`)
    }
    for (const f of decl.fields) {
      const hit = v.fields.find(([n]) => n === f.name)
      if (hit === undefined) {
        if (!f.optional) return mm(`${path}.${f.name}`, `missing required field ${f.name}`)
        continue
      }
      if (f.optional && hit[1].k === "undef") continue
      const bad = isLeafType(f.type) ? checkLeaf(hit[1], f.type, `${path}.${f.name}`) : yield* deeper(check(hit[1], f.type, `${path}.${f.name}`, EMPTY_TYPES))
      if (bad !== null) return bad
    }
    return null
  }

  /** Detect mode (`outside`): stop at the first `.outside` of `checkDistinct`; otherwise it is ignored. */
  let detectOutside = false

  /** `checkDistinct` (Oracle.lean), in its loop order. */
  const checkKeys = (keys: readonly TslValue[], kf: KeyForm, path: string): Mismatch | null => {
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i]!
      if (!keyAdmits(kf, k)) return mm(`${path}[${i}]`, `a key of kind ${kf.k}, got ${show(k)}`)
      for (let j = i + 1; j < keys.length; j += 1) {
        const other = keys[j]!
        if (k.k === "frac" && other.k === "frac") {
          if (detectOutside) return { path: `${path}[${j}]`, reason: "outside: nonIntegral", outside: true }
          continue
        }
        const id = keyIdentity(k)
        if (id !== undefined && id === keyIdentity(other)) return mm(`${path}[${j}]`, "distinct keys (SameValueZero), got a key twice")
      }
    }
    return null
  }

  /** The own keys of a plain object: strings, each once, in [[OwnPropertyKeys]] order. Any other order is not a value a plain object
   * has, and would not survive a decode and encode (T-P2-158). */
  const checkOwnKeys = (entries: readonly (readonly [TslValue, TslValue])[], kf: KeyForm, path: string): Mismatch | null => {
    const badKey = checkKeys(entries.map(([k]) => k), kf, path)
    if (badKey !== null) return badKey
    const keys = entries.map(([k]) => (k.k === "str" ? k.value : ""))
    const ordered = ownKeyOrder(keys)
    const at = keys.findIndex((k, i) => k !== ordered[i])
    return at < 0 ? null : mm(`${path}[${at}]`, `the own keys of a plain object in [[OwnPropertyKeys]] order (array-index names first, ascending), got ${JSON.stringify(keys)}`)
  }

  /** `decUnknown` (Oracle.lean), T-P6-412. */
  const checkUnknown = function* (v: TslValue, path: string): Walk<Mismatch | null> {
    if (v.k === "arr") return yield* firstMismatch(v.items, (x, i) => checkUnknown(x, `${path}[${i}]`))
    if (v.k === "map") return checkOwnKeys(v.entries, { k: "str" }, path) ?? (yield* firstMismatch(v.entries, ([, x], i) => checkUnknown(x, `${path}[${i}].value`)))
    return v.k === "undef" || v.k === "null" || isPrimitiveKey(v) ? null : mm(path, `expected a value typed \`unknown\`, got ${show(v)}`)
  }

  /** {@link check} at a type that holds no other. */
  const checkLeaf = (v: TslValue, ty: LeafType, path: string): Mismatch | null => {
    switch (ty.k) {
      case "num": return isNumberValue(v) ? null : mm(path, `expected a number encoding, got ${show(v)}`)
      case "str": return v.k === "str" ? null : mm(path, `expected a string, got ${show(v)}`)
      case "bool": return v.k === "bool" ? null : mm(path, `expected a boolean, got ${show(v)}`)
      case "undef": case "void": return v.k === "undef" ? null : mm(path, `expected undefined, got ${show(v)}`)
      case "null": return v.k === "null" ? null : mm(path, `expected null, got ${show(v)}`)
      case "bigint": return mm(path, FORM_REFUSALS.bigint)
      case "fn": return mm(path, FORM_REFUSALS.fn)
      case "lit":
        if (typeof ty.value === "string") return v.k === "str" && v.value === ty.value ? null : mm(path, `expected the literal ${JSON.stringify(ty.value)}, got ${show(v)}`)
        if (typeof ty.value === "number") return numberMatches(v, ty.value) ? null : mm(path, `expected the number literal ${ty.value}, got ${show(v)}`)
        return v.k === "bool" && v.value === ty.value ? null : mm(path, `expected the literal ${ty.value}, got ${show(v)}`)
    }
  }

  const check = function* (v: TslValue, ty: TsirType, path: string, opts: ReadonlySet<TsirType>): Walk<Mismatch | null> {
    switch (ty.k) {
      case "lib": case "opaque":
        if (isDateMember(ty)) return v.k === "date" ? null : mm(path, `expected a Date, got ${show(v)}`)
        return isUnknownType(ty) ? yield* deeper(checkUnknown(v, path)) : null // decRaw
      default: return checkLeaf(v, ty, path)
      case "array": {
        if (v.k !== "arr") return mm(path, `expected an array, got ${show(v)}`)
        for (let i = 0; i < v.items.length; i += 1) {
          const bad = isLeafType(ty.elem) ? checkLeaf(v.items[i]!, ty.elem, `${path}[${i}]`) : yield* deeper(check(v.items[i]!, ty.elem, `${path}[${i}]`, EMPTY_TYPES))
          if (bad !== null) return bad
        }
        return null
      }
      case "tuple": {
        if (v.k !== "arr") return mm(path, `expected a tuple of ${ty.elems.length}, got ${show(v)}`)
        if (v.items.length !== ty.elems.length) return mm(path, `expected a tuple of ${ty.elems.length}, got ${v.items.length} elements`)
        for (let i = 0; i < ty.elems.length; i += 1) {
          const elem = ty.elems[i]!
          const bad = isLeafType(elem) ? checkLeaf(v.items[i]!, elem, `${path}[${i}]`) : yield* deeper(check(v.items[i]!, elem, `${path}[${i}]`, EMPTY_TYPES))
          if (bad !== null) return bad
        }
        return null
      }
      case "option":
        if (v.k === "undef" && ty.none !== "null") return null
        if (v.k === "null" && ty.none !== "undef") return null
        if (opts.has(ty)) return mm(path, FORM_REFUSALS.aliasRecursion("<option cycle>"))
        return yield* deeper(check(v, ty.some, path, new Set(opts).add(ty)))
      case "map": {
        if (v.k !== "map") return mm(path, `expected a ${ty.plain === true ? "plain object" : "Map"}, got ${show(v)}`)
        const badKey = ty.plain === true ? checkOwnKeys(v.entries, keyFormOf(ty.key), path) : checkKeys(v.entries.map(([k]) => k), keyFormOf(ty.key), path)
        if (badKey !== null) return badKey
        for (let i = 0; i < v.entries.length; i += 1) {
          const bad = isLeafType(ty.value) ? checkLeaf(v.entries[i]![1], ty.value, `${path}[${i}].value`) : yield* deeper(check(v.entries[i]![1], ty.value, `${path}[${i}].value`, EMPTY_TYPES))
          if (bad !== null) return bad
        }
        return null
      }
      case "set":
        return v.k === "set" ? checkKeys(v.values, keyFormOf(ty.elem), path) : mm(path, `expected a Set, got ${show(v)}`)
      case "ref": {
        const r = types.resolve(ty)
        if (r.k === "unresolved") return mm(path, unresolvedText(r))
        if (r.k === "type") return yield* deeper(check(v, r.ty, path, opts))
        const decl = r.decl
        switch (decl.k) {
          case "enum": return v.k === "str" && decl.members.includes(v.value) ? null : mm(path, `expected a member of ${decl.name}, got ${show(v)}`)
          case "record": return yield* deeper(checkRecord(v, decl, path))
          case "typeofUnion": {
            const formed = form(ty)
            if ("refused" in formed) return mm(path, formed.refused)
            const member = memberOf(decl, valueKind(v))
            return member === undefined ? mm(path, `expected a ${decl.members.map(memberTag).join(" or ")} (${decl.name}), got ${show(v)}`) : yield* deeper(check(v, member, path, EMPTY_TYPES))
          }
          case "union": {
            const info = unionForm(decl.id)
            if ("refused" in info) return mm(path, FORM_REFUSALS.noCodec(decl.name, info.refused))
            if (v.k !== "variant") return mm(path, `expected a variant of ${decl.name}, got ${show(v)}`)
            const variant = decl.variants.find((c) => variantName(c.tag) === v.tag)
            const record = variant === undefined ? undefined : variantRecord(variant.record)
            if (record === undefined) return mm(path, `unknown tag ${JSON.stringify(v.tag)} of union ${decl.name}`)
            return yield* deeper(checkRecord(v.value, record, path))
          }
        }
      }
    }
  }

  /** `{shared}` is checked as its resolved root (the decoders see the substituted tree). */
  const checked = (v: TslValue, ty: TsirType): { readonly root: TslValue } | Mismatch => {
    let root = v
    if (v.k === "shared") {
      try {
        root = resolveShared(v)
      } catch (e) {
        if (e instanceof TslValueError) return mm(e.path, e.reason)
        throw e
      }
    }
    return walked(check(root, ty, "$", EMPTY_TYPES)) ?? { root }
  }

  /* ---------------- decode ---------------- */

  /** What `read` answers for each of `xs`. */
  const each = function* <T>(xs: readonly T[], read: (x: T, i: number) => Walk<unknown>): Walk<unknown[]> {
    const out: unknown[] = []
    for (const x of xs) out.push(yield* deeper(read(x, out.length)))
    return out
  }

  const decodeUntypedValue = function* (v: TslValue): Walk<unknown> {
    switch (v.k) {
      case "int": case "negZero": case "frac": case "nan": case "posInf": case "negInf": return decodeNumber(v)
      case "bool": case "str": return v.value
      case "undef": return undefined
      case "null": return null
      case "date": return decodeDate(v.time)
      case "arr": return yield* each(v.items, decodeUntypedValue)
      case "rec": {
        const parts = yield* each(v.fields, ([, x]) => decodeUntypedValue(x))
        return Object.fromEntries(v.fields.map(([k], i) => [k, parts[i]]))
      }
      case "map": {
        const parts = yield* each(v.entries.flat(), decodeUntypedValue)
        return new Map(v.entries.map((_, i) => [parts[2 * i], parts[2 * i + 1]]))
      }
      case "set": return new Set(yield* each(v.values, decodeUntypedValue))
      case "variant": return { tag: v.tag, value: yield* deeper(decodeUntypedValue(v.value)) }
      case "ref": throw new TslValueError("{ref} outside a {shared} envelope", "$")
      case "shared": return yield* deeper(decodeUntypedValue(resolveShared(v)))
    }
  }

  /** `v` is a value typed `unknown` (`checkUnknown` passed): every object and array is a fresh one, an own key is an own data property
   * (`__proto__` included, never the prototype). */
  const decodeUnknown = function* (v: TslValue): Walk<unknown> {
    if (v.k === "arr") return yield* each(v.items, decodeUnknown)
    if (v.k !== "map") return yield* deeper(decodeUntypedValue(v))
    const parts = yield* each(v.entries, ([, x]) => decodeUnknown(x))
    return Object.fromEntries(v.entries.map(([k], i) => [(k as { value: string }).value, parts[i]]))
  }

  const decodeRecord = function* (v: TslValue, decl: Extract<TsirTypeDecl, { k: "record" }>): Walk<Record<string, unknown>> {
    const out: Record<string, unknown> = {}
    if (v.k !== "rec") return out
    for (const f of decl.fields) {
      const hit = v.fields.find(([n]) => n === f.name)
      if (hit === undefined) continue
      const ty = fieldValueType(f)
      out[f.name] = isLeafType(ty) ? decodeLeaf(hit[1], ty) : yield* deeper(decodeChecked(hit[1], ty))
    }
    return out
  }

  /** Where `decode` lists the objects of declared records. */
  let recordsMade: Map<object, { readonly open: boolean }> | undefined
  const given = (record: object, decl: Extract<TsirTypeDecl, { k: "record" }>): object => {
    recordsMade?.set(record, { open: decl.exact === false })
    return record
  }

  /** {@link decodeChecked} at a type that holds no other. */
  const decodeLeaf = (v: TslValue, ty: LeafType): unknown => {
    switch (ty.k) {
      case "num": case "lit":
        return isNumberValue(v) ? decodeNumber(v) : (v as { value?: unknown }).value
      case "str": case "bool": return (v as { value: unknown }).value
      case "undef": case "void": return undefined
      case "null": return null
      case "bigint": case "fn": throw new TslValueError("unreachable: a refused type cannot be inhabited", "$")
    }
  }

  /** `v` is known to inhabit `ty` (`check` passed). */
  const decodeChecked = function* (v: TslValue, ty: TsirType): Walk<unknown> {
    switch (ty.k) {
      case "array": case "tuple": {
        const items = (v as Extract<TslValue, { k: "arr" }>).items
        return yield* each(items, (x, i) => decodeChecked(x, ty.k === "array" ? ty.elem : ty.elems[i]!))
      }
      case "option": return v.k === "undef" ? undefined : v.k === "null" ? null : yield* deeper(decodeChecked(v, ty.some))
      // A `map` marked `plain` (`Record<string, V>`, T-P2-158) is decoded as a plain object built by `Object.fromEntries`
      // (each key an own data property, `__proto__` included, never the prototype); any other `map` as a JS `Map`.
      case "map": {
        const own = (v as Extract<TslValue, { k: "map" }>).entries
        const parts = yield* each(own, ([, x]) => decodeChecked(x, ty.value))
        const entries = own.map(([k], i) => [decodePrimitive(k), parts[i]] as const)
        return ty.plain === true ? Object.fromEntries(entries) : new Map(entries)
      }
      case "set": return new Set((v as Extract<TslValue, { k: "set" }>).values.map(decodePrimitive))
      case "lib": case "opaque": return yield* deeper(isUnknownType(ty) ? decodeUnknown(v) : decodeUntypedValue(v))
      default: return decodeLeaf(v, ty)
      case "ref": {
        const r = types.resolve(ty)
        if (r.k === "type") return yield* deeper(decodeChecked(v, r.ty))
        if (r.k === "unresolved") throw new TslValueError(unresolvedText(r), "$")
        const decl = r.decl
        switch (decl.k) {
          case "enum": return (v as { value: unknown }).value
          case "record": return given(withTags(yield* deeper(decodeRecord(v, decl)), tagsLeftOut(decl, types)), decl)
          case "typeofUnion": return yield* deeper(decodeChecked(v, memberOf(decl, valueKind(v))!))
          case "union": {
            const variant = v as Extract<TslValue, { k: "variant" }>
            const own = decl.variants.find((c) => variantName(c.tag) === variant.tag)!
            const record = variantRecord(own.record)!
            return given(withTags(yield* deeper(decodeRecord(variant.value, record)), [{ field: decl.tagField, tag: own.tag }, ...tagsBeside(record, decl)]), record)
          }
        }
      }
    }
  }

  /* ---------------- the interface ---------------- */

  /** Where `encodeAt` lists the `void` places that hold a value; `undefined`: such a value has no encoding. */
  let dropping: string[] | undefined
  const encode = (x: unknown, ty: TsirType): TslValue => fresh(encodeAtPath(x, ty, "$", EMPTY_TYPES))

  return {
    types,
    form,
    recordForm,
    unionForm,
    encode,
    encodeAt(x, ty, dropped) {
      dropping = dropped
      try {
        return { ok: true, value: encode(x, ty) }
      } catch (e) {
        if (e instanceof TslValueError) return { ok: false, path: e.path, reason: e.reason }
        return { ok: false, path: "$", reason: e instanceof Error ? e.message : String(e) }
      } finally {
        dropping = undefined
      }
    },
    encodeUntyped: (x) => fresh(encodeUntypedAt(x, "$")),
    decode(v, ty, records) {
      const out = checked(v, ty)
      if ("path" in out) throw new TslValueError(out.reason, out.path)
      recordsMade = records
      return walked(decodeChecked(out.root, ty))
    },
    inhabits(v, ty) {
      const out = checked(v, ty)
      return "path" in out ? `${out.path}: ${out.reason}` : null
    },
    outside(v, ty) {
      detectOutside = true
      try {
        const out = checked(v, ty)
        return "path" in out && out.outside === true ? "outside: nonIntegral" : null
      } finally {
        detectOutside = false
      }
    },
  }
}

const EMPTY_ALIASES: ReadonlySet<string> = new Set()
