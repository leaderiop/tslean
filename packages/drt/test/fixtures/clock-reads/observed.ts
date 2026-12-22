// What a module sees of `Date` while the runner observes its clock reads (T-P6-60): nothing it can tell apart.
const Captured = Date
const LOADED = Date.now()

export function none(t: number): number {
  return new Date(t).getTime() + Date.UTC(1970, 0, 1) + Date.parse("1970-01-01") + (LOADED > 0 ? 0 : 1)
}
export function construct(): boolean {
  return new Date().getTime() > 0
}
export function now(): boolean {
  return Date.now() > 0
}
export function asString(): boolean {
  return Date().length > 0
}
export function captured(): boolean {
  return new Captured().getTime() > 0
}
class Stamp extends Date {}
export function subclass(): boolean {
  const s = new Stamp()
  return s instanceof Stamp && s instanceof Date && s.constructor === Stamp
}
export function subclassOf(t: number): boolean {
  return new Stamp(t).getTime() === t
}
export function identity(t: number): readonly boolean[] {
  const d = new Date(t)
  return [d instanceof Date, d.constructor === Date, Object.getPrototypeOf(d) === Date.prototype, Date === Captured, Date.name === "Date", Date.length === 7, Object.keys(globalThis).includes("Date"), Object.keys(Date).length === 0]
}
export async function awaited(): Promise<boolean> {
  await null
  return Date.now() > 0
}
export function fails(): number {
  throw new Error(`at ${Date.now() > 0}`)
}
export function deep(): number {
  Date.now()
  return deep() + 1
}
