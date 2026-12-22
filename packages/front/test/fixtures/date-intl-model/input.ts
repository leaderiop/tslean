// T-P6-32: the `Date` and `Intl` members @formkit/tempo reaches. `Date.UTC` is the modelled form; locale data stays
// refused, located; the clock (T-P6-60), the host time zone and `Date` objects are forms of later tasks.

// `Date.UTC` with one, three and seven plain-number arguments, and with literal ones: the form `Date.UTC`.
export function utc1(y: number): number {
  return Date.UTC(y)
}

export function utc3(y: number, m: number, d: number): number {
  return Date.UTC(y, m, d)
}

export function utc7(y: number, m: number, d: number, h: number, min: number, s: number, ms: number): number {
  return Date.UTC(y, m, d, h, min, s, ms)
}

export function yearDays(y: number): number {
  return (Date.UTC(y + 1, 0, 0) - Date.UTC(y, 0, 0)) / 86400000
}

// An argument that may be `undefined` is not a plain number (`Date.UTC(2024, undefined)` is NaN, not January): no form,
// the opaque external.
export function utcMaybe(y: number, m: number | undefined): number {
  return Date.UTC(y, m)
}

// The clock: the form `Date.now` (T-P6-60), never an external. `Date.parse(s)` of a string: the form `Date.parse` (T-P6-55).
export function now(): number {
  return Date.now()
}

export function parse(s: string): number {
  return Date.parse(s)
}

// A `Date` object: its constructor, and a `Date`-typed value read in local time, in UTC, or by its time value.
export function fromTime(t: number): Date {
  return new Date(t)
}

export function today(): Date {
  return new Date()
}

export function localDate(d: Date): number {
  return d.getDate()
}

export function utcDate(d: Date): number {
  return d.getUTCDate()
}

export function timeOf(d: Date): number {
  return d.getTime()
}

// `Intl` locale data.
export function format(t: number): string {
  return new Intl.DateTimeFormat("en-US").format(t)
}
