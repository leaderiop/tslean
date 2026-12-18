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
export function diff(a: Date, b: Date): number {
  return a.getTime() - b.getTime()
}
export function concat(d: Date): string {
  return d + "x"
}
export function tmpl(d: Date): string {
  return `${d}`
}
export function less(a: Date, b: Date): boolean {
  return a < b
}
export function eqNum(d: Date): boolean {
  return d == (0 as unknown as Date)
}
export function neg(d: Date): number {
  return -d
}
export function same(a: Date, b: Date): boolean {
  return a === b
}
export function utcHours(d: Date): number {
  return d.getUTCHours()
}
export function freshSet(t: number): number {
  return new Date(t).setUTCHours(0, 0, 0, 0)
}
export function localSet(d: Date): number {
  return d.setUTCHours(0)
}
export function aliasSet(d: Date): number {
  const a = d
  a.setTime(5)
  return d.getTime()
}
export function localGet(d: Date): number {
  return d.getHours()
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
export function literalDate(): Date {
  return { getTime: () => 1 } as unknown as Date
}
class MyDate { getTime(): number { return 1 } }
export function viaClass(): number {
  const m = new MyDate()
  return timeOf(m as unknown as Date)
}
export function clock(): Date {
  return new Date()
}
export function parsed(): Date {
  return new Date("2020-01-01")
}
export function sameDay(a: Date, b: Date): boolean {
  return a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth() && a.getUTCDate() === b.getUTCDate()
}
