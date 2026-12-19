// T-P6-54: local time under realm.8 (spec 007 §10), translated over the parametric zone of
// `lean/TsLean/Lib/DateZone.lean` and run against Node in every zone of D-17's TZ matrix by
// `packages/translate/test/date-local-time.test.ts`.

export function hourOf(t: number): number {
  return new Date(t).getHours()
}
export function localFields(d: Date): number[] {
  return [d.getFullYear(), d.getMonth(), d.getDate(), d.getDay(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()]
}
export function offsetOf(d: Date): number {
  return d.getTimezoneOffset()
}
export function setMs(t: number, ms: number): number {
  return new Date(t).setMilliseconds(ms)
}
export function setSec2(t: number, s: number, ms: number): number {
  return new Date(t).setSeconds(s, ms)
}
export function setMin1(t: number, m: number): number {
  return new Date(t).setMinutes(m)
}
export function setHours1(t: number, h: number): number {
  return new Date(t).setHours(h)
}
export function setHours4(t: number, h: number, m: number, s: number, ms: number): number {
  return new Date(t).setHours(h, m, s, ms)
}
export function setDay(t: number, dt: number): number {
  return new Date(t).setDate(dt)
}
export function setMonth2(t: number, m: number, dt: number): number {
  return new Date(t).setMonth(m, dt)
}
export function setYear1(t: number, y: number): number {
  return new Date(t).setFullYear(y)
}
export function setYear3(t: number, y: number, m: number, dt: number): number {
  return new Date(t).setFullYear(y, m, dt)
}
/** tempo's `addDay` over a copy, read back as a time value: a local setter on an owned local (its rebinding). */
export function addDay(d: Date, count: number): number {
  const c = new Date(d)
  c.setDate(c.getDate() + count)
  return c.getTime()
}
/** tempo's `monthEnd`: three local setters on one owned local. */
export function monthEnd(d: Date): number {
  const c = new Date(d)
  c.setDate(1)
  c.setMonth(c.getMonth() + 1)
  c.setDate(0)
  return c.getTime()
}
/** A helper that reads local time, called from a function that does not: the caller is parametric in the zone too. */
export function viaHelper(t: number): number {
  return hourOf(t) + 1
}
