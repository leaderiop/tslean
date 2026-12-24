// T-P6-108: unions of primitive members, with or without a `Date`, and one record (`tsir/0.18`), run against Node by
// `packages/translate/test/primitive-or-record-union.test.ts`. Every function here is extracted and translated.

export interface Options {
  readonly text: string
  readonly size?: number
}
export type TextOrOptions = string | Options
export type DateInput = string | Date
/** tempo's `DateInput | FormatOptions`. */
export interface FormatOptions {
  readonly date: DateInput
  readonly locale?: string
  readonly genitive?: boolean
}
export type FormatInput = DateInput | FormatOptions

// Each member under each test, and its negation.
export function isText(x: TextOrOptions): boolean {
  return typeof x === "string"
}
export function isObject(x: TextOrOptions): boolean {
  return typeof x === "object"
}
export function isNoObject(x: TextOrOptions): boolean {
  return typeof x !== "object"
}
export function isFunction(x: TextOrOptions): boolean {
  return typeof x === "function"
}
export function kindOf(x: TextOrOptions): string {
  return typeof x
}
export function isList(x: TextOrOptions): boolean {
  return Array.isArray(x)
}
/** A record is truthy, whatever it holds; an empty string is not. */
export function truthy(x: TextOrOptions): boolean {
  return x ? true : false
}
export function formatIsText(x: FormatInput): boolean {
  return typeof x === "string"
}
export function formatIsObject(x: FormatInput): boolean {
  return typeof x === "object"
}
export function formatIsDate(x: FormatInput): boolean {
  return x instanceof Date
}
export function formatKind(x: FormatInput): string {
  return typeof x
}
export function formatIsList(x: FormatInput): boolean {
  return Array.isArray(x)
}
export function dateOrOptions(x: Date | FormatOptions): boolean {
  return x instanceof Date
}
export function dateOrOptionsKind(x: Date | FormatOptions): string {
  return typeof x
}

// Narrowing in both branches.
export function textOf(x: TextOrOptions): string {
  return typeof x === "string" ? x : x.text
}
export function sizeOf(x: TextOrOptions): number {
  if (typeof x === "object") return x.size ?? -1
  return x.length
}
export function dateNumber(d: DateInput): number {
  return d instanceof Date ? d.getTime() : d.length
}
export function threeWays(x: FormatInput): number {
  if (typeof x === "string") return x.length
  if (x instanceof Date) return x.getTime()
  return dateNumber(x.date) + 1
}
/** The sub-union a test leaves: the record goes, or stays with the `Date`. */
export function notText(x: FormatInput): boolean {
  if (typeof x === "string") return false
  return dateOrOptions(x)
}
export function whole(x: Date | FormatOptions): FormatInput {
  return x
}

/** The shape of tempo's `format`: `typeof` and `instanceof` leave the record, whose fields are read back into the
 * parameters, the tested one included. (tempo writes one destructuring assignment, which is `TSL-E215` for any type.) */
export function tempoFormat(input: FormatInput, locale: string = "device", genitive: boolean = false): string {
  if (typeof input === "object" && !(input instanceof Date)) {
    const options = input
    input = options.date
    locale = options.locale ?? "none"
    genitive = options.genitive ?? true
  }
  const shown = input instanceof Date ? "date" : typeof input === "string" ? input : "options"
  return shown + "|" + locale + "|" + (genitive ? "g" : "n")
}
/** The parameter assigned from its own narrowed field. */
export function reassigned(input: FormatInput): number {
  if (typeof input === "object" && !(input instanceof Date)) {
    input = input.date
  }
  return typeof input === "string" ? input.length : input instanceof Date ? -1 : -2
}
/** tempo's `parse`. */
export function tempoParse(x: TextOrOptions, size: number = 7): string {
  let text = ""
  if (typeof x === "object") {
    text = x.text
    size = x.size ?? 3
  } else {
    text = x
  }
  return text + (size === 3 ? "three" : "other")
}

// The flows into the union.
export function fromText(s: string): string {
  return textOf(s)
}
export function fromLiteral(s: string, n: number): string {
  return textOf({ text: s, size: n })
}
export function fromOptions(o: Options): string {
  return textOf(o)
}
export function chosen(b: boolean, s: string): TextOrOptions {
  return b ? s : { text: s }
}
export function countRecords(xs: FormatInput[]): number {
  return xs.filter((x) => typeof x === "object" && !(x instanceof Date)).length
}
export interface Holder {
  readonly of: TextOrOptions
}
export function held(h: Holder): string {
  return typeof h.of === "string" ? h.of : h.of.text
}

// Absent operands.
export function optionalText(x?: TextOrOptions): string {
  if (x === undefined) return "none"
  return textOf(x)
}
export function optionalIsObject(x?: TextOrOptions): boolean {
  return typeof x === "object"
}
export function nullableIsObject(x: TextOrOptions | null): boolean {
  return typeof x === "object"
}
export function nullableIsDate(x: FormatInput | null): boolean {
  return x instanceof Date
}
export function maybeDate(x?: FormatInput | null): boolean {
  return x instanceof Date
}

// Other primitives, an inline record, optional fields only.
export interface Duration {
  readonly days?: number
  readonly hours?: number
}
/** tempo's `formatDuration`. */
export function duration(d: number | Duration): number {
  return typeof d === "number" ? d : (d.days ?? 0) * 24 + (d.hours ?? 0)
}
export function emptyDuration(): number {
  return duration({})
}
export function flagOr(x: boolean | { readonly on: boolean }): boolean {
  return typeof x === "boolean" ? x : x.on
}
export function fourKinds(x: string | number | boolean | Options): string {
  if (typeof x === "object") return x.text
  return typeof x === "string" ? "s" : typeof x === "number" ? "n" : "b"
}

// A record that holds the union: a recursive family.
export interface Tree {
  readonly left: string | Tree
  readonly right?: number | Leaf
}
export interface Leaf {
  readonly up: readonly (number | Leaf)[]
}
export function leftmost(t: Tree): string {
  return typeof t.left === "string" ? t.left : "deeper"
}
export function leafSize(l: number | Leaf): number {
  return typeof l === "number" ? l : l.up.length
}

// Constants evaluated when the module loads.
export const LOADED: FormatInput = { date: "2020" }
export const LOADED_KIND: string = formatIsObject(LOADED) ? "object" : "other"
export function loaded(): string {
  return LOADED_KIND + (formatIsDate(LOADED) ? "date" : "record")
}
