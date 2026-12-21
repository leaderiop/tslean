// T-P6-55: `new Date(s)` and `Date.parse(s)` of a string (the Date Time String Format, ECMA-262 §21.4.1.32), translated
// to `lean/TsLean/Lib/DateParse.lean` over the parametric zone and run against Node in every zone of D-17's TZ matrix by
// `packages/translate/test/date-string-parse.test.ts`.

export function parseTime(s: string): number {
  return new Date(s).getTime()
}
export function staticParse(s: string): number {
  return Date.parse(s)
}
export function localHour(s: string): number {
  return new Date(s).getHours()
}
/** tempo's `fromISO` (fixtures/generality/tempo@e80e7f2/src/date.ts) after its match: the canonical string rebuilt from
 * the fields, parsed, and an offset with seconds applied by `setTime`. */
export function fromIso(y: string, m: string, d: string, h: string, offsetSeconds: number): number {
  const str = `${y}-${m}-${d}T${h}:00:00`
  const date = new Date(str)
  if (offsetSeconds) date.setTime(date.getTime() - offsetSeconds * 1000)
  return date.getTime()
}
