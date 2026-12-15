// T-P6-32: `Date.UTC(year, month?, date?, hours?, minutes?, seconds?, ms?)` is the call form `Date.UTC` (ECMA-262
// §21.4.3.4), emitted as `TsLean.JsDate.utc` over the time-value model of `lean/TsLean/Lib/Date.lean`. It reads no host
// state. `yearDays` and `dayOfYear` are @formkit/tempo's own arithmetic (`src/yearDays.ts`, `src/dayOfYear.ts`) with the
// year, month and date passed in: tempo reads them from a `Date` in local time, which stays refused (owner gate H-17).
export function utc1(y: number): number {
  return Date.UTC(y)
}

export function utc3(y: number, m: number, d: number): number {
  return Date.UTC(y, m, d)
}

export function utc7(y: number, m: number, d: number, h: number, min: number, s: number, ms: number): number {
  return Date.UTC(y, m, d, h, min, s, ms)
}

// Literal arguments: the epoch and the last instant of 1999.
export function epoch(): number {
  return Date.UTC(1970, 0, 1)
}

export function lastOf1999(): number {
  return Date.UTC(1999, 11, 31, 23, 59, 59, 999)
}

export function yearDays(y: number): number {
  return (Date.UTC(y + 1, 0, 0) - Date.UTC(y, 0, 0)) / 86400000
}

export function dayOfYear(y: number, m: number, d: number): number {
  return (Date.UTC(y, m, d) - Date.UTC(y, 0, 0)) / 86400000
}
