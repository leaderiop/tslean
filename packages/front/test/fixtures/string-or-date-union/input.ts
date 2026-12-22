// T-P6-57: `string | Date` in the front end, judged by `packages/front/test/string-or-date-union.test.ts`. The agreement
// with Node is `packages/translate/test/fixtures/string-or-date-union/input.ts`.

export type DateInput = Date | string

// Admitted.
export function isDate(x: DateInput): boolean {
  return x instanceof Date
}
export function twoTests(a: DateInput, b: DateInput | null): number {
  if (a instanceof Date) return a.getTime()
  return b instanceof Date ? 1 : 0
}
export function byTypeof(x: DateInput): boolean {
  return typeof x === "string"
}
export function plain(d: Date): boolean {
  return d instanceof Date
}
export function parenthesized(x: DateInput): boolean {
  return (x) instanceof Date
}
export function upcast(s: string): boolean {
  return (s as DateInput) instanceof Date
}
export function upcastDate(d: Date): boolean {
  return (d as DateInput) instanceof Date
}
export function upcastUnion(n: string | number): boolean {
  return (n as string | number | Date) instanceof Date
}
export function numberOrDate(x: number | Date): boolean {
  return x instanceof Date
}

// `instanceof` whose constructor is not the ES-lib `Date`, or whose operand holds another object.
export function ofRegExp(x: string | RegExp): boolean {
  return x instanceof RegExp
}
export function ofObject(x: DateInput): boolean {
  return x instanceof Object
}
interface Stamp {
  readonly at: number
}
export function withRecord(x: string | Date | Stamp): boolean {
  return x instanceof Date
}
export function dateOrRecord(x: Date | Stamp): boolean {
  return x instanceof Date
}
export function withArray(x: string | string[] | Date): boolean {
  return x instanceof Date
}
export function recordOnly(x: Stamp): boolean {
  return x instanceof Date
}
export function ofUnknown(x: unknown): boolean {
  return x instanceof Date
}
export function ofObjectType(x: object): boolean {
  return x instanceof Date
}

// Uses that need one kind, or the identity of the `Date`.
export function same(a: DateInput, b: DateInput): boolean {
  return a === b
}
export function shown(x: DateInput): string {
  return `${x}`
}
export function toText(x: DateInput): string {
  return x.toString()
}
export function valueOf(x: DateInput): string | number {
  return x.valueOf()
}
export function member(xs: DateInput[], x: DateInput): boolean {
  return xs.includes(x)
}
export function asKey(x: DateInput): number {
  return new Set<DateInput>([x]).size
}
export function mapKey(x: DateInput): number {
  return new Map<DateInput, number>([[x, 1]]).size
}
export function looseEqual(a: DateInput, b: string): boolean {
  return a == b
}
export function plus(x: number | Date): number {
  return +x
}
export function less(x: number | Date, y: number | Date): boolean {
  return x < y
}

// A `Date` under the union is the caller's object: a write through it is seen by the caller, so it is refused.
export function setNarrowed(x: DateInput): number {
  if (x instanceof Date) x.setTime(5)
  return 0
}
export function setAlias(d: Date): number {
  const x: DateInput = d
  if (x instanceof Date) x.setTime(5)
  return d.getTime()
}
export function setThroughUnion(t: number): number {
  const d = new Date(t)
  const x: DateInput = d
  if (x instanceof Date) x.setTime(5)
  return d.getTime()
}
export function setAfterAlias(t: number): number {
  const d = new Date(t)
  const x: DateInput = d
  d.setTime(5)
  return x instanceof Date ? x.getTime() : 0
}
export function setAfterStore(t: number): number {
  const d = new Date(t)
  const xs: DateInput[] = [d]
  d.setTime(5)
  const x = xs[0]
  return x instanceof Date ? x.getTime() : 0
}
function same2(x: DateInput): DateInput {
  return x
}
export function setAfterCall(t: number): number {
  const d = new Date(t)
  const x = same2(d)
  d.setTime(5)
  return x instanceof Date ? x.getTime() : 0
}
export function setLocalUnion(t: number): number {
  const x: DateInput = new Date(t)
  if (x instanceof Date) x.setTime(5)
  return x instanceof Date ? x.getTime() : 0
}
export function setLetUnion(t: number, s: string): number {
  let x: DateInput = s
  x = new Date(t)
  x.setTime(5)
  return x.getTime()
}

// A flow into the union from a value that is no `Date`.
export function castObject(o: object): boolean {
  return isDate(o as DateInput)
}
export function castUnknown(o: unknown): boolean {
  return isDate(o as DateInput)
}
export function castRecord(o: Stamp): boolean {
  return isDate(o as object as DateInput)
}
export function castArrayUnion(o: string | string[]): boolean {
  return isDate(o as DateInput)
}
export function castNarrow(x: DateInput): number {
  return (x as Date).getTime()
}
export function castDown(x: DateInput): number {
  return (x as string).length
}

/** The checker lists the `Date` before the match array: the `Date` is still not the one object member. */
export function dateBeforeArray(x: DateInput | RegExpMatchArray): boolean {
  return typeof x === "string"
}
