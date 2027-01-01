// T-P6-54: a Date program that reads local time, run by the DRT once per zone of D-17's TZ matrix
// (`packages/drt/test/date-zones.test.ts`). Every function takes and returns plain numbers (a `Date`
// has no tsl-value/0 codec): the generator draws time values and fields, the model answers in the
// zone the oracle instantiates from the run's offset table.

export function hourOf(t: number): number {
  return new Date(t).getHours()
}
export function dayOf(t: number): number {
  return new Date(t).getDay()
}
export function fieldsOf(t: number): number[] {
  const d = new Date(t)
  return [d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()]
}
export function offsetOf(t: number): number {
  return new Date(t).getTimezoneOffset()
}
/** True when whole minutes of offset leave the seconds alone: false where the offset has seconds, in Node (G0-3). */
export function secondsStay(t: number): boolean {
  const d = new Date(t)
  return !Number.isInteger(d.getTimezoneOffset()) || d.getSeconds() === d.getUTCSeconds()
}
export function atLocalHour(t: number, h: number): number {
  return new Date(t).setHours(h)
}
export function atLocalTime(t: number, h: number, m: number, s: number, ms: number): number {
  return new Date(t).setHours(h, m, s, ms)
}
export function atLocalDate(y: number, mo: number, dt: number): number {
  return new Date(0).setFullYear(y, mo, dt)
}
export function addDay(t: number, count: number): number {
  const c = new Date(t)
  c.setDate(c.getDate() + count)
  return c.getTime()
}
export function monthEnd(t: number): number {
  const c = new Date(t)
  c.setDate(1)
  c.setMonth(c.getMonth() + 1)
  c.setDate(0)
  return c.getTime()
}
export function sameLocalDay(a: number, b: number): boolean {
  const x = new Date(a)
  const y = new Date(b)
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate()
}
