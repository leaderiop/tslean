/** Node values as `TsLean.Unknown` terms (T-P0-45), shared by the DRT carrier test (`unknown-carrier.test.ts`) and the
 * translator's fixture probe (`packages/translate/test/unknown-inspection.test.ts`).
 *
 * The carrier's constructors are chosen exactly as `lean/TsLean/Value.lean` documents them: `null` and `undefined` apart,
 * a number by its `JsNum` class (an integer, -0, a fraction by its value, NaN, the infinities), a string
 * by its UTF-16 code units (a lone surrogate is exact), an Array exotic object as `arr`, an object whose prototype is
 * `Object.prototype` as `obj` with its own enumerable string keys in Node's [[OwnPropertyKeys]] order, and every other
 * value as `other` of its `typeof` tag (a `Date`, a `Map`, a class instance: `object`). */
import { fractionParts } from "@ts-lean/tsir"

export function leanNum(v: number): string {
  // Else `null` and `undefined` were a fraction.
  if (typeof v !== "number") throw new Error(`${String(v)} is no number`)
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  if (v === Number.POSITIVE_INFINITY) return "TsLean.JsNum.posInf"
  if (v === Number.NEGATIVE_INFINITY) return "TsLean.JsNum.negInf"
  if (!Number.isInteger(v)) {
    const { negative, half, scale } = fractionParts(v)
    return `(TsLean.JsNum.frac ⟨${negative}, ${half}, ${scale}⟩)`
  }
  if (Object.is(v, -0)) return "TsLean.JsNum.negZero"
  const digits = BigInt(v).toString()
  return `(TsLean.JsNum.int ${digits.startsWith("-") ? `(${digits})` : digits})`
}

/** A string by its UTF-16 code units. */
export const leanStr = (v: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, k) => v.charCodeAt(k)).join(", ")}])`

/** Is `v` an ordinary object the carrier models as `obj` (a literal, a `JSON.parse` result)? */
export const isPlainRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype

/** The `TsLean.Unknown` term of a Node value. */
export function leanUnknown(v: unknown): string {
  if (v === null) return "TsLean.Unknown.null"
  if (v === undefined) return "TsLean.Unknown.undef"
  switch (typeof v) {
    case "boolean":
      return `(TsLean.Unknown.bool ${String(v)})`
    case "number":
      return `(TsLean.Unknown.num ${leanNum(v)})`
    case "string":
      return `(TsLean.Unknown.str ${leanStr(v)})`
    case "function":
    case "symbol":
    case "bigint":
      return `(TsLean.Unknown.other TsLean.UnknownTag.${typeof v})`
    default:
      break
  }
  if (Array.isArray(v)) return `(TsLean.Unknown.arr [${v.map(leanUnknown).join(", ")}])`
  if (isPlainRecord(v)) return `(TsLean.Unknown.obj [${Object.keys(v).map((k) => `(${leanStr(k)}, ${leanUnknown(v[k])})`).join(", ")}])`
  return "(TsLean.Unknown.other TsLean.UnknownTag.object)"
}

/** One line of a value, for the comment above its guards (`undefined`, NaN, the infinities, bigints and the `other` values
 * spelled as JavaScript would print them). */
export function shownUnknown(v: unknown): string {
  if (v === undefined) return "undefined"
  if (typeof v === "number") return Object.is(v, -0) ? "-0" : String(v)
  if (typeof v === "bigint") return `${v}n`
  if (typeof v === "string") return JSON.stringify(v)
  if (typeof v === "boolean") return String(v)
  if (typeof v === "function") return "function"
  if (typeof v === "symbol") return "symbol"
  if (Array.isArray(v)) return `[${v.map(shownUnknown).join(", ")}]`
  if (isPlainRecord(v)) return `{${Object.keys(v).map((k) => `${JSON.stringify(k)}: ${shownUnknown(v[k])}`).join(", ")}}`
  return v === null ? "null" : `object ${Object.prototype.toString.call(v)}`
}
