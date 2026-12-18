// T-P6-75: callers that own the result of a user call (spec 007 §1 *Fresh result*, §4a), judged against Node by
// `packages/translate/test/call-result-provenance.test.ts` through the real Lean compiler. `date` / `fromTime` are
// tempo's `date()` (fixtures/generality/tempo@e80e7f2/src/date.ts) over a `Date` input and a time value; `addDayUtc` /
// `monthEndUtc` are tempo's `addDay` / `monthEnd` over the UTC setters.

function fromTime(time: number, offsetSeconds: number): Date {
  const d = new Date(time)
  if (offsetSeconds) d.setTime(d.getTime() - offsetSeconds * 1000)
  return d
}

export function date(input: Date, offsetSeconds: number): Date {
  if (offsetSeconds !== 0) {
    return fromTime(input.getTime(), offsetSeconds)
  }
  return new Date(input)
}

export function addDayUtc(inputDate: Date, count: number): Date {
  const d = date(inputDate, 0)
  d.setUTCDate(d.getUTCDate() + count)
  return d
}

export function monthEndUtc(inputDate: Date): Date {
  const d = date(inputDate, 0)
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + 1)
  d.setUTCDate(0)
  return d
}

export function addDayOffset(t: number, offsetSeconds: number, count: number): number {
  const d = date(new Date(t), offsetSeconds)
  d.setUTCDate(d.getUTCDate() + count)
  return d.getTime()
}

export function stepDays(inputDate: Date, n: number): Date {
  const d = date(inputDate, 0)
  for (let i = 0; i < n; i++) {
    d.setUTCDate(d.getUTCDate() + 1)
  }
  return d
}

/** The input is never written: `date()` copied it. */
export function copyKeepsInput(inputDate: Date, day: number): number[] {
  const d = date(inputDate, 0)
  d.setUTCDate(day)
  return [inputDate.getTime(), d.getTime()]
}

function range(n: number): number[] {
  if (n <= 0) return []
  const xs = range(n - 1)
  xs.push(n)
  return xs
}

function evens(n: number): number[] {
  return n <= 0 ? [] : odds(n - 1)
}

function odds(n: number): number[] {
  if (n <= 0) return [0]
  const xs = evens(n - 1)
  xs.push(n)
  return xs
}

export function rangeAndMore(n: number): number[] {
  const xs = range(n)
  xs.push(99)
  xs.unshift(-1)
  return xs
}

export function mutualRows(n: number): number[] {
  const xs = odds(n)
  xs.push(7)
  return xs
}

function counts(): Map<number, number> {
  return new Map<number, number>()
}

export function tally(keys: number[]): number {
  const m = counts()
  for (const k of keys) m.set(k, k)
  return m.size
}

export function eachDay(ts: number[], n: number): number[] {
  return ts.map((t) => {
    const d = fromTime(t, 0)
    d.setUTCDate(n)
    return d.getTime()
  })
}
