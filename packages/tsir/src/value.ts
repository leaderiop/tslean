import type { TsirType, TsirTypeDecl, TypeId } from "./schema.js"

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
 * encoding depends on float precision. `null` is not a modeled value.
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
  | { readonly k: "str"; readonly value: string }
  | { readonly k: "arr"; readonly items: ReadonlyArray<TslValue> }
  | { readonly k: "rec"; readonly fields: ReadonlyArray<readonly [string, TslValue]> }
  | { readonly k: "map"; readonly entries: ReadonlyArray<readonly [TslValue, TslValue]> }
  | { readonly k: "set"; readonly values: ReadonlyArray<TslValue> }
  | { readonly k: "variant"; readonly tag: string; readonly value: TslValue }
  | { readonly k: "ref"; readonly slot: number }
  | { readonly k: "shared"; readonly slots: ReadonlyArray<TslValue>; readonly root: TslValue }

/** Resolves a `TypeId` to its declaration, for record/union guidance. */
export interface ValueTypeContext {
  resolve(id: TypeId): TsirTypeDecl | undefined
}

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

/** Encode a JS string: always `str` — any UTF-16 unit sequence is one value;
 * the wire form (`{utf16}` or plain) is `toJson`'s decision. */
export function encodeString(s: string): TslValue {
  return { k: "str", value: s }
}

/** Encode map/set keys (primitives only — ADR-EL-012's identity rule). */
export function encodeKey(x: unknown): TslValue {
  if (typeof x === "string") return encodeString(x)
  if (typeof x === "boolean") return { k: "bool", value: x }
  if (typeof x === "number") return encodeNumber(x)
  throw new Error(`tsl-value: map/set key must be a primitive, got ${typeof x}`)
}

const resolveDecl = (ty: TsirType | null, ctx: ValueTypeContext | undefined): TsirTypeDecl | undefined => {
  if (ty === null || ctx === undefined || ty.k !== "ref") return undefined
  return ctx.resolve(ty.decl)
}

const encodeFromArray = (xs: ReadonlyArray<unknown>, ty: TsirType | null, ctx: ValueTypeContext | undefined): TslValue => {
  const elem = ty?.k === "array" ? ty.elem : ty?.k === "set" ? ty.elem : null
  if (ty?.k === "set") {
    return { k: "set", values: xs.map((x) => encodeValue(x, elem, ctx)) }
  }
  return { k: "arr", items: xs.map((x) => encodeValue(x, elem, ctx)) }
}

const encodeFromObject = (x: Record<string, unknown>, ty: TsirType | null, ctx: ValueTypeContext | undefined): TslValue => {
  const decl = resolveDecl(ty, ctx)
  if (decl?.k === "union") {
    const tag = x[decl.tagField]
    if (typeof tag !== "string") throw new Error(`tsl-value: union value missing string tag field ${decl.tagField}`)
    const variant = decl.variants.find((v) => v.tag === tag)
    const emptyRecord: TslValue = { k: "rec", fields: [] }
    const inner = variant === undefined
      ? emptyRecord
      : encodeFromObject(x, { k: "ref", decl: variant.record }, ctx)
    return { k: "variant", tag, value: inner }
  }
  if (decl?.k === "enum") {
    if (typeof x !== "string" || !decl.members.includes(x)) throw new Error("tsl-value: enum value outside its declared members")
    return { k: "str", value: x }
  }
  const fields = decl?.k === "record" ? decl.fields : undefined
  if (fields === undefined) {
    // No declared field order available: encode own enumerable entries.
    return { k: "rec", fields: Object.entries(x).map(([k, v]) => [k, encodeValue(v, null, ctx)]) }
  }
  const pairs: (readonly [string, TslValue])[] = []
  for (const field of fields) {
    if (!(field.name in x)) {
      if (!field.optional) throw new Error(`tsl-value: record missing declared field ${field.name}`)
      continue // absent optional field stays absent — undefined ≠ missing (§2)
    }
    pairs.push([field.name, encodeValue(x[field.name], field.type, ctx)])
  }
  return { k: "rec", fields: pairs }
}

/** Type-guided encoder: `ty` refines records (field order, absent vs
 * undefined optionals), unions (tag dispatch), and enums; `null` encodes
 * structurally. */
export function encodeValue(x: unknown, ty: TsirType | null, ctx?: ValueTypeContext): TslValue {
  if (x === undefined) return { k: "undef" }
  if (ty?.k === "undef") return { k: "undef" }
  if (ty?.k === "num") {
    if (typeof x !== "number") throw new Error("tsl-value: num-typed value is not a number")
    return encodeNumber(x)
  }
  if (ty?.k === "str") {
    if (typeof x !== "string") throw new Error("tsl-value: str-typed value is not a string")
    return encodeString(x)
  }
  if (ty?.k === "bool") {
    if (typeof x !== "boolean") throw new Error("tsl-value: bool-typed value is not a boolean")
    return { k: "bool", value: x }
  }
  if (typeof x === "number") return encodeNumber(x)
  if (typeof x === "string") return encodeString(x)
  if (typeof x === "boolean") return { k: "bool", value: x }
  if (Array.isArray(x)) return encodeFromArray(x, ty, ctx)
  if (typeof x === "object" && x !== null) return encodeFromObject(x as Record<string, unknown>, ty, ctx)
  throw new Error(`tsl-value: value of type ${typeof x} is outside the model`)
}

/** Shared-reference envelope (acyclic; slots may reference earlier slots
 * only — the decoder rejects forward and out-of-range refs). */
export function encodeShared(slots: ReadonlyArray<unknown>, root: unknown, ty: TsirType | null, ctx?: ValueTypeContext): TslValue {
  const encodedSlots: TslValue[] = []
  const slotIndex = new Map<unknown, number>()
  for (const slot of slots) {
    slotIndex.set(slot, encodedSlots.length)
    encodedSlots.push(encodeValue(slot, ty, ctx))
  }
  const substitute = (v: TslValue): TslValue => {
    if (v.k === "arr") return { k: "arr", items: v.items.map(substitute) }
    if (v.k === "rec") return { k: "rec", fields: v.fields.map(([k, x]) => [k, substitute(x)] as const) }
    return v
  }
  const rootRef = slotIndex.get(root)
  const rootValue = rootRef === undefined ? substitute(encodeValue(root, ty, ctx)) : ({ k: "ref", slot: rootRef } as TslValue)
  return { k: "shared", slots: encodedSlots.map(substitute), root: rootValue }
}

/** Malformed wire (spec 009 §6): carries the JSON path of the offending node. */
export class TslValueError extends Error {
  readonly path: string
  constructor(message: string, path: string) {
    super(`tsl-value: ${message} (at ${path})`)
    this.name = "TslValueError"
    this.path = path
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
 * `resolveShared`. A `{ref}` outside an envelope decodes as a `ref` value. */
export function fromJson(raw: unknown): TslValue {
  return decode(raw, "$", undefined)
}

/** `scope`: the number of slots a `{ref}` here may name; `undefined` outside any envelope. */
function decode(raw: unknown, path: string, scope: number | undefined): TslValue {
  if (raw === "NaN") return { k: "nan" }
  if (raw === "+Inf") return { k: "posInf" }
  if (raw === "-Inf") return { k: "negInf" }
  if (typeof raw === "string") return { k: "str", value: raw }
  if (typeof raw === "boolean") return { k: "bool", value: raw }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new TslValueError("bare JSON number/array/null is not a tsl-value", path)
  }
  const obj = raw as Record<string, unknown>
  const keys = Object.keys(obj)
  const tag = keys.length === 1 ? keys[0] : undefined
  if (tag === undefined) throw new TslValueError("a tagged encoding must have exactly one key", path)
  const payload = obj[tag]
  const at = `${path}.${tag}`
  const sub = (x: unknown, i: number | string, s: number | undefined = scope): TslValue => decode(x, `${at}[${i}]`, s)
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
      return { k: "frac", decimal: payload }
    }
    case "undef":
      if (payload !== true) throw new TslValueError("{undef} payload must be true", at)
      return { k: "undef" }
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
      const items = payload.map((x, i) => sub(x, i))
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
        return { k: "rec", fields: entries.map(([k, v], i) => {
          if (typeof k !== "string") throw new TslValueError("{rec} keys must be strings", `${at}[${i}]`)
          return [k, sub(v, i)] as const
        }) }
      }
      return { k: "map", entries: entries.map(([k, v], i) => [sub(k, i), sub(v, i)] as const) }
    }
    case "variant": {
      if (!Array.isArray(payload) || payload.length !== 2 || typeof payload[0] !== "string") {
        throw new TslValueError("{variant} payload must be [tag, value]", at)
      }
      return { k: "variant", tag: payload[0], value: sub(payload[1], 1) }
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
      const slots = env.slots.map((x, i) => decode(x, `${at}.slots[${i}]`, i))
      const root = decode(env.root, `${at}.root`, slots.length)
      return { k: "shared", slots, root }
    }
    default:
      throw new TslValueError(`unknown tag ${tag}`, path)
  }
}

/** Substitute every `{ref}` of a `{shared}` envelope (spec 009 §5) in every
 * container kind and return the resolved root, flattened: the one ref
 * substitution (the comparator and the Lean decoder both compare the resolved
 * root). A `{ref}` outside an envelope, or a forward one, throws. */
export function resolveShared(v: TslValue): TslValue {
  const walk = (x: TslValue, slots: readonly TslValue[] | null): TslValue => {
    switch (x.k) {
      case "ref": {
        const hit = slots?.[x.slot]
        if (hit === undefined) throw new TslValueError(`{ref ${x.slot}} is unresolved (outside an envelope or forward)`, "$")
        return hit
      }
      case "shared": {
        const resolved: TslValue[] = []
        for (const slot of x.slots) resolved.push(walk(slot, resolved))
        return walk(x.root, resolved)
      }
      case "arr": return { k: "arr", items: x.items.map((i) => walk(i, slots)) }
      case "set": return { k: "set", values: x.values.map((i) => walk(i, slots)) }
      case "rec": return { k: "rec", fields: x.fields.map(([n, f]) => [n, walk(f, slots)] as const) }
      case "map": return { k: "map", entries: x.entries.map(([a, b]) => [walk(a, slots), walk(b, slots)] as const) }
      case "variant": return { k: "variant", tag: x.tag, value: walk(x.value, slots) }
      default: return x
    }
  }
  return walk(v, null)
}

/** A string whose units spell exactly one of the IEEE sentinels shares its
 * bare JSON form with that sentinel (spec 009 §1): canonically `{utf16}`,
 * never the plain string, so no decoder reads it as a number (T-BUG-03,
 * T-P4-12). */
const SENTINEL_SPELLINGS: ReadonlySet<string> = new Set(["NaN", "+Inf", "-Inf"])

/** Serialize a `TslValue` to the canonical JSON shape (§1–§5). The wire laws
 * (see the header): `fromJson(toJson(v)) ≡ v`, and `toJson(fromJson(j))` is
 * byte-equal to `j` for every canonical `j`. A string carrying a lone
 * surrogate, or spelled exactly like a number sentinel ("NaN", "+Inf",
 * "-Inf"), serializes to the `{utf16}` unit-array form (§3); every other
 * string is the plain JSON string. */
export function toJson(v: TslValue): unknown {
  switch (v.k) {
    case "int": return { int: v.digits }
    case "negZero": return { negZero: true }
    case "frac": return { frac: v.decimal }
    case "nan": return "NaN"
    case "posInf": return "+Inf"
    case "negInf": return "-Inf"
    case "bool": return v.value
    case "undef": return { undef: true }
    case "str":
      return hasLoneSurrogate(v.value) || SENTINEL_SPELLINGS.has(v.value)
        ? { utf16: utf16Units(v.value) }
        : v.value
    case "arr": return { arr: v.items.map(toJson) }
    case "rec": return { rec: v.fields.map(([k, x]) => [k, toJson(x)]) }
    case "map": return { map: v.entries.map(([k, x]) => [toJson(k), toJson(x)]) }
    case "set": return { set: v.values.map(toJson) }
    case "variant": return { variant: [v.tag, toJson(v.value)] }
    case "ref": return { ref: v.slot }
    case "shared": return { shared: { slots: v.slots.map(toJson), root: toJson(v.root) } }
  }
}

/** Whether `raw` is a canonical tsl-value: it decodes strictly and
 * re-encodes to the same JSON (so a `{utf16}` spelling of a plain string is
 * not canonical, and neither is a plain string with a lone surrogate). */
export function isCanonical(raw: unknown): boolean {
  try {
    return JSON.stringify(toJson(fromJson(raw))) === JSON.stringify(raw)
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

/** Decode `TslValue` back to a plain JS value. With a record type, absent
 * optional fields stay absent; unions rebuild the tag field; maps/sets
 * rebuild as `Map`/`Set`. */
export function decodeValue(v: TslValue, ty: TsirType | null, ctx?: ValueTypeContext): unknown {
  switch (v.k) {
    case "int": case "negZero": case "frac": case "nan": case "posInf": case "negInf":
      return decodeNumber(v)
    case "bool": return v.value
    case "undef": return undefined
    case "str": return v.value
    case "arr": {
      const elem = ty?.k === "array" ? ty.elem : null
      return v.items.map((x) => decodeValue(x, elem, ctx))
    }
    case "rec": {
      const decl = resolveDecl(ty, ctx)
      const out: Record<string, unknown> = {}
      for (const [k, x] of v.fields) {
        const field = decl?.k === "record" ? decl.fields.find((f) => f.name === k) : undefined
        out[k] = decodeValue(x, field?.type ?? null, ctx)
      }
      return out
    }
    case "map": {
      const keyTy = ty?.k === "map" ? ty.key : null
      const valueTy = ty?.k === "map" ? ty.value : null
      return new Map(v.entries.map(([k, x]) => [decodeValue(k, keyTy, ctx), decodeValue(x, valueTy, ctx)]))
    }
    case "set": {
      const elem = ty?.k === "set" ? ty.elem : null
      return new Set(v.values.map((x) => decodeValue(x, elem, ctx)))
    }
    case "variant": {
      const decl = resolveDecl(ty, ctx)
      if (decl?.k === "union") {
        const variant = decl.variants.find((c) => c.tag === v.tag)
        const record = decodeValue(v.value, { k: "ref", decl: variant?.record ?? (`t:unknown#${v.tag}` as TypeId) }, ctx) as Record<string, unknown>
        return { ...record, [decl.tagField]: v.tag }
      }
      return { tag: v.tag, value: decodeValue(v.value, null, ctx) }
    }
    case "ref":
      throw new Error("tsl-value: {ref} outside a {shared} envelope")
    case "shared":
      return decodeValue(resolveShared(v), ty, ctx)
  }
}
