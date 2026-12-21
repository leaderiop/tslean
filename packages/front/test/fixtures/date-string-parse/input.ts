// T-P6-55: `new Date(s)` and `Date.parse(s)` of a string read the Date Time String Format (ECMA-262 §21.4.1.32) of
// `lean/TsLean/Lib/DateParse.lean`: the forms `Date.new:parse` / `Date.parse`, each a located `a:realm.8.<name>.<n>` (a
// date-time string without an offset is local time). Read by `packages/front/test/date-string-parse.test.ts`.

export function parsed(s: string): Date {
  return new Date(s)
}
export function parsedTime(s: string): number {
  return new Date(s).getTime()
}
export function literal(): number {
  return new Date("2020-01-01T10:00:00.000Z").getTime()
}
export function staticParse(s: string): number {
  return Date.parse(s)
}
export function twoParses(a: string, b: string): number {
  return Date.parse(a) - new Date(b).getTime()
}
/** tempo's `fromISO` shape (fixtures/generality/tempo@e80e7f2/src/date.ts): the canonical string rebuilt, parsed, and an
 * offset with seconds applied by `setTime` on the owned local. */
export function fromIso(y: string, m: string, d: string, offsetSeconds: number): Date {
  const str = `${y}-${m}-${d}T00:00:00`
  const date = new Date(str)
  if (offsetSeconds) date.setTime(date.getTime() - offsetSeconds * 1000)
  return date
}
/** A string literal union is no `string` type of the model's forms: refused, never an opaque external. */
export function parseChoice(s: "2020-01-01" | "2021-01-01"): number {
  return Date.parse(s)
}
export function newChoice(s: "2020-01-01" | "2021-01-01"): Date {
  return new Date(s)
}
/** A string or a number: no form is selected (`ToPrimitive` decides at run time). */
export function either(v: string | number): Date {
  return new Date(v)
}
