// T-P6-53: `Date` setters on an owned local receiver (spec 007 §4a, CCR-EL-313), translated as the rebinding of the
// local to the cell of the new time value, and run against Node by `packages/translate/test/date-setters-local.test.ts`.
// The local-time setters (`setDate`, `setMonth`) are realm.8 (T-P6-54); these are their UTC twins, the same shapes as
// tempo's `addDay` and `monthEnd`.

/** tempo's `addDay` over a copy: `const d = date(x); d.setDate(d.getDate() + n); return d`. */
export function addDayUtc(input: Date, count: number): Date {
  const d = new Date(input)
  d.setUTCDate(d.getUTCDate() + count)
  return d
}

/** tempo's `monthEnd` over a copy: the first of the month, one month on, day 0 of it. */
export function monthEndUtc(input: Date): Date {
  const d = new Date(input)
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + 1)
  d.setUTCDate(0)
  return d
}

/** The copy is a copy: the argument keeps its time value. */
export function copyKeepsInput(input: Date, day: number): number[] {
  const d = new Date(input)
  d.setUTCDate(day)
  return [input.getTime(), d.getTime()]
}

/** A setter in a loop: the loop carries the local. */
export function stepDays(t: number, n: number): number {
  const d = new Date(t)
  for (let i = 0; i < n; i++) {
    d.setUTCDate(d.getUTCDate() + 1)
  }
  return d.getTime()
}

/** A setter in each branch, with optional arguments present and absent. */
export function branchSet(t: number, h: number, m: number): number {
  const d = new Date(t)
  if (h >= 0) {
    d.setUTCHours(h, m)
  } else {
    d.setTime(m)
  }
  return d.getUTCHours() * 100 + d.getUTCMinutes()
}

/** Every setter in sequence, each optional form. */
export function everySetter(t: number, v: number): number {
  const d = new Date(t)
  d.setUTCMilliseconds(v)
  d.setUTCSeconds(v, v)
  d.setUTCMinutes(v, v, v)
  d.setUTCHours(v, v, v, v)
  d.setUTCDate(v)
  d.setUTCMonth(v, v)
  d.setUTCFullYear(2000 + v, v, v)
  return d.getTime()
}

/** A `let` local, set and then read through a getter. */
export function setTimeLet(t: number, u: number): number {
  let d = new Date(t)
  d.setTime(u)
  return d.getUTCFullYear()
}

/** A lambda's own builder (T-P2-140): each call of the lambda owns a fresh `Date`. */
export function startsOfDays(ts: number[]): number[] {
  return ts.map((t) => {
    const d = new Date(t)
    d.setUTCHours(0, 0, 0, 0)
    return d.getTime()
  })
}

/** Two local copies of one argument: each is its own cell, and the argument keeps its time value. */
export function twoCells(input: Date): number[] {
  const a = new Date(input)
  const b = new Date(input)
  b.setUTCDate(5)
  a.setUTCHours(1)
  return [a.getTime(), b.getTime(), input.getTime()]
}
