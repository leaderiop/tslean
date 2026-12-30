import { leanNumLiteral } from "../../src/print.ts"

/** The Lean terms of numbers, strings and the like, for a test that needs no TSIR type (T-P6-745). `value-printer.ts` writes the values of a type with them.
 * This file imports the translator's one writer of a number and nothing else: most tests that compare Lean with Node read it, and a change of anything it reads
 * ends the records of them all. */

/** A value of Node that its TSIR type does not hold: the recorded type is wrong, or a claim of the program is. */
export class NotOfItsType extends Error {
  constructor(value: unknown, type: string, at: string) {
    super(`${inWords(value)} at ${at} is not of its type ${type}`)
    this.name = "NotOfItsType"
  }
}

/** A value in words, for a comment and a message: every value that `JSON.stringify` merges with another has its own. */
export function inWords(value: unknown): string {
  if (typeof value === "string") return JSON.stringify(value)
  if (typeof value === "bigint") return `${value}n`
  if (Object.is(value, -0)) return "-0"
  if (typeof value === "function") return "a function"
  if (typeof value !== "object" || value === null) return String(value)
  if (value instanceof Date) return `Date(${value.getTime()})`
  if (value instanceof Map) return `Map(${[...(value as Map<unknown, unknown>)].map(([k, x]) => `${inWords(k)} => ${inWords(x)}`).join(", ")})`
  if (value instanceof Set) return `Set(${[...(value as Set<unknown>)].map(inWords).join(", ")})`
  if (Array.isArray(value)) return `[${Array.from(value as unknown[], inWords).join(", ")}]`
  return `{${Object.entries(value).map(([k, x]) => `${JSON.stringify(k)}: ${inWords(x)}`).join(", ")}}`
}

/** The Lean term of a number (EL-COMP-006): an integer, a fraction, NaN and each infinity have a word of their own. */
export function numberTerm(v: unknown): string {
  if (typeof v !== "number") throw new NotOfItsType(v, "number", "the value")
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  if (v === Infinity) return "TsLean.JsNum.posInf"
  if (v === -Infinity) return "TsLean.JsNum.negInf"
  return Number.isInteger(v) && !Object.is(v, -0) ? `(TsLean.JsNum.int (${BigInt(v)}))` : leanNumLiteral(v)
}

/** The Lean term of a string: a literal where Lean reads it as JSON does, else its code units. */
export function stringTerm(v: unknown): string {
  if (typeof v !== "string") throw new NotOfItsType(v, "string", "the value")
  return /^[\x20-\x7e]*$/.test(v) ? `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})` : `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, i) => v.charCodeAt(i)).join(", ")}])`
}

/** The Lean term of a string, a number or a boolean, for a test that writes its calls without a TSIR type. */
export function scalarTerm(v: unknown): string {
  if (typeof v === "string") return stringTerm(v)
  return typeof v === "boolean" ? String(v) : numberTerm(v)
}

/** The same of an optional one: `none` is `undefined`, never `null`. */
export const optionTerm = (v: unknown): string => (v === undefined ? "none" : `(some ${scalarTerm(v)})`)

/** The Lean term of a pair, whose members `first` and `second` write: a list of another length is no pair. */
export function pairTerm(v: unknown, first: (member: unknown) => string = scalarTerm, second: (member: unknown) => string = first): string {
  if (!Array.isArray(v) || v.length !== 2) throw new NotOfItsType(v, "a pair", "the value")
  return `(${first(v[0])}, ${second(v[1])})`
}

/** The Lean term of a value typed `unknown` (`TsLean.Unknown`): it holds the value's own kind, so nothing can be of a wrong one. */
export function unknownTerm(v: unknown): string {
  const as = (word: string): string => `TsLean.Unknown.${word}`
  if (v === null) return as("null")
  if (v === undefined) return as("undef")
  if (typeof v === "string") return `(${as("str")} ${stringTerm(v)})`
  if (typeof v === "number") return `(${as("num")} ${numberTerm(v)})`
  if (typeof v === "boolean") return `(${as("bool")} ${v})`
  if (Array.isArray(v)) return `(${as("arr")} [${Array.from(v as unknown[], unknownTerm).join(", ")}])`
  if (typeof v === "object" && [Object.prototype, null].includes(Object.getPrototypeOf(v) as object | null)) return `(${as("obj")} [${Object.entries(v).map(([k, x]) => `(${stringTerm(k)}, ${unknownTerm(x)})`).join(", ")}])`
  return `(${as("other")} .${typeof v as "object" | "function" | "symbol" | "bigint"})`
}
