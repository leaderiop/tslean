// T-P6-57: unions of a string and a `Date` (`tsir/0.17`, realm.7), run against Node by
// `packages/translate/test/string-or-date-union.test.ts`. Every function here is extracted and translated.

/** tempo's `DateInput`. */
export type DateInput = Date | string

// The two tests, their negations, and `typeof`.
export function isDate(x: DateInput): boolean {
  return x instanceof Date
}
export function isNoDate(x: DateInput): boolean {
  return !(x instanceof Date)
}
export function isText(x: DateInput): boolean {
  return typeof x === "string"
}
export function isObject(x: DateInput): boolean {
  return typeof x === "object"
}
export function kindOf(x: DateInput): string {
  return typeof x
}
/** A `Date` is no array. */
export function isList(x: DateInput): boolean {
  return Array.isArray(x)
}
/** An empty string is falsy; a `Date` is an object, so truthy, an invalid one too. */
export function truthy(x: DateInput): boolean {
  return x ? true : false
}

// Narrowing in both branches, by either test.
export function timeOrLength(x: DateInput): number {
  if (x instanceof Date) {
    return x.getTime()
  }
  return x.length
}
export function lengthOrTime(x: DateInput): number {
  return typeof x === "string" ? x.length : x.getTime()
}
export function objectTime(x: DateInput): number {
  if (typeof x === "object") return x.getUTCFullYear()
  return x.length - 10
}
export function epochDate(x: DateInput): boolean {
  return x instanceof Date && x.getTime() === 0
}

/** tempo's `date()` without its clock read (T-P6-60): a copy of a `Date`, or a parsed string. */
export function date(input: DateInput): Date {
  if (input instanceof Date) {
    return new Date(input)
  }
  return new Date(input.length)
}
/** The copy is a copy: a setter on it leaves the argument as it is. */
export function copyKeepsInput(input: DateInput, day: number): number[] {
  if (input instanceof Date) {
    const d = new Date(input)
    d.setUTCDate(day)
    return [input.getTime(), d.getTime()]
  }
  return []
}

/** The shape of tempo's `date()`: the parameter is reassigned at each kind, and read narrowed after each assignment. */
export function tempoShape(input?: DateInput | null): number {
  if (!input) {
    input = new Date(0)
  }
  if (input instanceof Date) {
    return new Date(input).getTime()
  }
  input = input + "!"
  return input.length
}
/** `if (x)` after a reassignment, over the option. */
export function reassigned(x: DateInput | undefined, y: DateInput): number {
  let q = x
  q = q === undefined ? y : q
  if (q instanceof Date) return 1
  return 0
}

// The flows into the union.
export function fromText(s: string): number {
  return timeOrLength(s)
}
export function fromDate(d: Date): number {
  return timeOrLength(d)
}
export function fromEither(t: number, s: string): number {
  const x: DateInput = t >= 0 ? new Date(t) : s
  return timeOrLength(x)
}
export function countDates(xs: DateInput[]): number {
  return xs.filter((x) => x instanceof Date).length
}
export interface Options {
  readonly date: DateInput
}
export function optionTime(o: Options): number {
  return o.date instanceof Date ? o.date.getTime() : o.date.length
}

// Absent operands: `undefined` and `null` are no instance of anything.
export function optionalIsDate(x?: DateInput): boolean {
  return x instanceof Date
}
export function nullableIsDate(x: DateInput | null): boolean {
  return x instanceof Date
}
export function maybeIsDate(x: DateInput | null | undefined): boolean {
  return x instanceof Date
}
export function maybeTime(x: DateInput | null | undefined): number {
  if (!x) return -1
  if (x instanceof Date) return x.getTime()
  return x.length
}
export function maybeTimeDirect(x?: DateInput | null): number {
  return x instanceof Date ? x.getTime() : -1
}

// A value typed `Date` alone, absent or not.
export function plainIsDate(d: Date): boolean {
  return d instanceof Date
}
export function optionalDateIsDate(d: Date | undefined): boolean {
  return d instanceof Date
}
export function maybeDateIsDate(d: Date | null | undefined): boolean {
  return d instanceof Date
}

// Other members beside the `Date`.
export function numberOrDate(x: number | Date): number {
  return x instanceof Date ? x.getTime() : x
}
export function threeKinds(x: string | number | Date): string {
  if (x instanceof Date) return "date"
  return typeof x === "number" ? "number" : "string"
}
/** A narrowing to a sub-union: what is left once the string is gone. */
export function dropText(x: string | number | Date): number {
  if (typeof x === "string") return 0
  return numberOrDate(x)
}

// Constants evaluated when the module loads: a string is no `Date`.
export const LOADED: DateInput = "2020"
export const LOADED_IS_DATE: boolean = isDate(LOADED)
export function loaded(): boolean {
  return LOADED_IS_DATE
}

/** Beside a union with an array member: the same `typeof` tag, another carrier. */
export function arrayOrDate(x: DateInput, y: string | string[]): number {
  return timeOrLength(x) + (typeof y === "string" ? 1 : y.length)
}
/** Evaluated at load through the test's `else` branch. */
export const LOADED_LENGTH: number = timeOrLength(LOADED)
export function loadedLength(): number {
  return LOADED_LENGTH
}
