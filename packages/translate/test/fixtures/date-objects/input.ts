// T-P6-52: `Date` objects under realm.7 (spec 007 §10), translated over the time-value cell of
// `lean/TsLean/Lib/Date.lean` and run against Node by `packages/translate/test/date-objects.test.ts`.

export function fromTime(t: number): number {
  return new Date(t).getTime()
}
export function copied(d: Date): number {
  return new Date(d).getTime()
}
export function timeOf(d: Date): number {
  return d.getTime()
}
export function valueOfDate(d: Date): number {
  return d.valueOf()
}
export function plus(d: Date): number {
  return +d
}
export function minus(d: Date): number {
  return -d
}
export function before(a: Date, b: Date): boolean {
  return a < b
}
export function notAfter(a: Date, b: Date): boolean {
  return a <= b
}
export function utcFields(d: Date): number[] {
  return [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCDay(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()]
}
export function setTimeOf(t: number, u: number): number {
  return new Date(t).setTime(u)
}
export function setMs(t: number, ms: number): number {
  return new Date(t).setUTCMilliseconds(ms)
}
export function setSec1(t: number, s: number): number {
  return new Date(t).setUTCSeconds(s)
}
export function setSec2(t: number, s: number, ms: number): number {
  return new Date(t).setUTCSeconds(s, ms)
}
export function setMin1(t: number, m: number): number {
  return new Date(t).setUTCMinutes(m)
}
export function setMin3(t: number, m: number, s: number, ms: number): number {
  return new Date(t).setUTCMinutes(m, s, ms)
}
export function setHours1(t: number, h: number): number {
  return new Date(t).setUTCHours(h)
}
export function setHours2(t: number, h: number, m: number): number {
  return new Date(t).setUTCHours(h, m)
}
export function setHours4(t: number, h: number, m: number, s: number, ms: number): number {
  return new Date(t).setUTCHours(h, m, s, ms)
}
export function setDate(t: number, dt: number): number {
  return new Date(t).setUTCDate(dt)
}
export function setMonth1(t: number, m: number): number {
  return new Date(t).setUTCMonth(m)
}
export function setMonth2(t: number, m: number, dt: number): number {
  return new Date(t).setUTCMonth(m, dt)
}
export function setYear1(t: number, y: number): number {
  return new Date(t).setUTCFullYear(y)
}
export function setYear3(t: number, y: number, m: number, dt: number): number {
  return new Date(t).setUTCFullYear(y, m, dt)
}
export function startOfDay(d: Date): number {
  return new Date(d).setUTCHours(0, 0, 0, 0)
}
export function sameUtcDay(a: Date, b: Date): boolean {
  return a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth() && a.getUTCDate() === b.getUTCDate()
}
