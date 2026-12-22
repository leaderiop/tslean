// T-P6-52: `Date` objects under realm.7 (spec 007 §10), judged by `packages/front/test/date-objects.test.ts`.

// Admitted: the constructor of a Number or a Date, the time value, number-hint coercions, UTC getters, setters on a fresh Date.
export function fromTime(t: number): number {
  return new Date(t).getTime()
}
export function copyOf(d: Date): Date {
  return new Date(d)
}
export function timeOf(d: Date): number {
  return d.getTime()
}
export function plus(d: Date): number {
  return +d
}
export function neg(d: Date): number {
  return -d
}
export function diff(a: Date, b: Date): number {
  return a.getTime() - b.getTime()
}
export function less(a: Date, b: Date): boolean {
  return a < b
}
export function utcHours(d: Date): number {
  return d.getUTCHours()
}
export function freshSet(t: number): number {
  return new Date(t).setUTCHours(0, 0, 0, 0)
}
export function copySet(d: Date): number {
  return new Date(d).setUTCDate(1)
}
export function sameDay(a: Date, b: Date): boolean {
  return a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth() && a.getUTCDate() === b.getUTCDate()
}
export function maybeTime(d: Date | undefined): number {
  return d === undefined ? 0 : d.valueOf()
}

// Refused: default- and string-hint coercions, identity, string conversions.
export function concat(d: Date): string {
  return d + "x"
}
export function tmpl(d: Date): string {
  return `${d}`
}
export function eqNum(d: Date): boolean {
  return d == (0 as unknown as Date)
}
export function same(a: Date, b: Date): boolean {
  return a === b
}
export function str(d: Date): string {
  return String(d)
}
export function toStr(d: Date): string {
  return d.toString()
}
export function iso(d: Date): string {
  return d.toISOString()
}

// Local time is a form under realm.8 (T-P6-54), a string the parse form (T-P6-55), `new Date()` a clock read (T-P6-60).
export function localGet(d: Date): number {
  return d.getHours()
}
export function localSetFresh(): number {
  return new Date(0).setDate(5)
}
export function clock(): Date {
  return new Date()
}
export function parsed(): Date {
  return new Date("2020-01-01")
}
export function fields(): Date {
  return new Date(2020, 1, 1)
}

// Refused: a setter on a receiver that is not a fresh `new Date(…)` (spec 007 §4a, until T-P6-53).
export function localSet(d: Date): number {
  return d.setUTCHours(0)
}
export function aliasSet(d: Date): number {
  const a = d
  a.setTime(5)
  return d.getTime()
}

// Refused: a flow into `Date` from a value that is not one (realm.7 covers ES-lib Dates by origin only).
interface Stamp {
  readonly at: number
}
export function recordCast(o: Stamp): number {
  return timeOf(o as object as Date)
}
export function objectCast(o: object): number {
  return timeOf(o as Date)
}
export function emptyLiteral(): number {
  return timeOf({} as Date)
}
interface Extended extends Date {
  readonly extra: number
}
export function extended(d: Extended): number {
  return timeOf(d)
}
class Shifted extends Date {
  override getTime(): number {
    return 7
  }
}
export function subclass(): number {
  return timeOf(new Shifted(0))
}
