// T-P6-54: local time under realm.8 (spec 007 §10), the forms `Date.getLocal` / `Date.setLocal` over the parametric zone
// of `lean/TsLean/Lib/DateZone.lean`, with a located `a:realm.8.<name>.<n>` per local-time read.

export function hourOf(t: number): number {
  return new Date(t).getHours()
}
export function localFields(d: Date): number[] {
  return [d.getFullYear(), d.getMonth(), d.getDate(), d.getDay(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()]
}
export function offsetOf(d: Date): number {
  return d.getTimezoneOffset()
}
export function setLocalHours(t: number, h: number, m: number): number {
  return new Date(t).setHours(h, m)
}
/** tempo's `addDay` over a copy: a local setter on an owned local is its rebinding (spec 007 §4a, T-P6-53's rule). */
export function addDay(d: Date, count: number): Date {
  const c = new Date(d)
  c.setDate(c.getDate() + count)
  return c
}
/** tempo's `monthEnd`: three local setters on one owned local. */
export function monthEnd(d: Date): Date {
  const c = new Date(d)
  c.setDate(1)
  c.setMonth(c.getMonth() + 1)
  c.setDate(0)
  return c
}
/** UTC-only code relies on no zone. */
export function utcHour(t: number): number {
  return new Date(t).getUTCHours()
}

// Refused: a local setter on a parameter (TSL-E313), the field constructor.
export function setOnParam(d: Date): number {
  return d.setDate(1)
}
export function fieldsCtor(): Date {
  return new Date(2020, 1, 1)
}
// Refused: a local setter argument that is not a plain number (`setHours(1, undefined)` gives NaN in JS; the model
// takes a JsNum per field), TSL-E214 by `Date.setLocal`'s argument check.
export function optMin(t: number, m: number | undefined): number {
  return new Date(t).setHours(1, m)
}
