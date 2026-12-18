// T-P6-75: tempo's `addDay` and `monthEnd` (fixtures/generality/tempo@e80e7f2/src/addDay.ts, monthEnd.ts) over a
// `date()` that extracts: tempo's own `date()` (src/date.ts) with its `Date` branch (`return new Date(date)`) and its
// ISO branch's `fromISO` shape (a local `Date` built, set, and returned), the parsing replaced by a time value (parsing
// is T-P6-55, the clock T-P6-60, `string | Date` T-P6-57). Every return of `date()` is a fresh `Date` it keeps no
// reference to, so `const d = date(x)` is an owned local of the caller (spec 007 §1 *Fresh result*). `addDayUtc` /
// `monthEndUtc` are tempo's bodies over the UTC setters; `addDay` / `monthEnd` keep tempo's local-time setters, which
// stay `TSL-E214` (realm.8, T-P6-54).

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

export function addDayUtc(inputDate: Date, count = 1): Date {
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

export function addDay(inputDate: Date, count = 1): Date {
  const d = date(inputDate, 0)
  d.setDate(d.getDate() + count)
  return d
}

export function monthEnd(inputDate: Date): Date {
  const d = date(inputDate, 0)
  d.setDate(1)
  d.setMonth(d.getMonth() + 1)
  d.setDate(0)
  return d
}
