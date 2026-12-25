// T-P6-178: `"f" in x` where `x` is records with no tag (tempo's `FormatStyleObj`), and the read each branch narrows. Each
// function runs in Node and is `#guard`ed on the emitted Lean.
export type Style = "full" | "long" | "medium" | "short"
export type StyleObj = { date: Style; time: Style } | { date: Style } | { time: Style }
export type Format = Style | StyleObj | (string & {})
export type Bound = { value: string; min: number } | { value: string; max: number; note?: string }

export function hasDate(x: StyleObj): boolean {
  return "date" in x
}
export function lacksDate(x: StyleObj): boolean {
  return !("date" in x)
}
/** tempo's `getOffsetFormat`. */
export function offsetFormat(format: Format): string {
  if (typeof format === "string") {
    return format.includes("ZZ") ? "ZZ" : "Z"
  }
  return "time" in format && format.time === "full" ? "Z" : "ZZ"
}
/** The two tests of tempo's `styleParts`. */
export function styles(format: Style | StyleObj): readonly string[] {
  if (typeof format === "string") return [format]
  let date = "none"
  let time = "none"
  if ("date" in format) date = format.date
  if ("time" in format) time = format.time
  return [date, time]
}
/** The `else` branch: the member that does not require the field. */
export function either(x: StyleObj): string {
  if ("date" in x) return x.date
  else return x.time
}
export function numbers(b: Bound): number {
  return "min" in b ? b.min + 1 : b.max * 2
}
/** A field every member declares, read in each branch. */
export function common(b: Bound): string {
  return "min" in b ? `min ${b.value}` : `max ${b.value}`
}
/** Both fields: the second test is of a value the first one narrowed. */
export function both(x: StyleObj): string {
  return "date" in x && "time" in x ? `${x.date} ${x.time}` : "one"
}
export function inElse(x: StyleObj): string {
  return "date" in x ? "time" in x ? "both" : x.date : "time" in x ? x.time : "none"
}
export function absent(x?: StyleObj): string {
  return x !== undefined && "date" in x ? x.date : "none"
}
export function held(h: { readonly f: StyleObj }): string {
  return "date" in h.f ? h.f.date : h.f.time
}
export function chained(h: { readonly f?: StyleObj }): string {
  return h?.f !== undefined && "date" in h?.f ? h?.f?.date : "none"
}
export function chainedElse(h: { readonly f?: StyleObj }): string {
  return h.f !== undefined && "date" in h.f ? (h?.f?.date ?? "nil") : "none"
}
export type Nil = { n: Style | undefined; a: Style } | { n: Style | undefined; b: Style }
export function nilRead(x: Nil): string {
  return "a" in x ? `a ${x.n === undefined}` : `b ${x.n === undefined}`
}
export function byKey(x: StyleObj): string {
  return "date" in x ? x["date"] : x["time"]
}
const KEY = "date"
export function byConstantKey(x: StyleObj): boolean {
  return KEY in x
}
export function each(xs: readonly StyleObj[]): readonly string[] {
  return xs.map((x) => ("date" in x ? x.date : x.time))
}
export function looped(xs: readonly StyleObj[]): string {
  let out = ""
  for (const x of xs) {
    if (!("time" in x)) continue
    out = out + x.time
  }
  return out
}
function make(n: number): StyleObj {
  return n === 0 ? { date: "full", time: "long" } : n === 1 ? { date: "short" } : { time: "medium" }
}
export function ofCall(n: number): boolean {
  return "time" in make(n)
}
/** An assignment narrows as a test does. */
export function assigned(): string {
  const x: StyleObj = { date: "full" }
  return x.date
}
export function reassigned(c: boolean): string {
  let x: StyleObj = { date: "full" }
  if (c) x = { date: "short", time: "long" }
  else x = { time: "medium" }
  return "date" in x ? x.date : x.time
}
/** The whole value where the union itself is asked for. */
export function passed(): string {
  const x: StyleObj = { date: "full" }
  return either(x)
}
export function passedOn(x: StyleObj): string {
  return "date" in x ? either(x) : `not ${either(x)}`
}
export function passedField(h: { readonly f: StyleObj }): string {
  return "date" in h.f ? either(h.f) : "none"
}
export function returned(): StyleObj {
  const x: StyleObj = { time: "long" }
  return x
}
export function passedFormat(x: StyleObj): string {
  return "time" in x ? offsetFormat(x) : "none"
}
const DEFAULT: StyleObj = { time: "short" }
export function constant(): string {
  return "date" in DEFAULT ? "date" : "time"
}
export function constantPassed(): string {
  return either(DEFAULT)
}
export type Nested = { on: { readonly n: number } } | { off: { readonly n: number } }
export function record(x: Nested): number {
  return "on" in x ? x.on.n : x.off.n
}
/** A spread of the value not narrowed, or typed as the union by a cast, keeps every key; one of a narrowed value is refused
 * (`packages/front/test/untagged-presence-test.test.ts`). */
export function spreadWhole(x: StyleObj): StyleObj {
  return { ...x }
}
export function spreadPassed(x: StyleObj): boolean {
  return hasDate({ ...x })
}
const saysDate = (x: StyleObj): x is { date: Style } => true
export function spreadCast(x: StyleObj): string {
  return saysDate(x) ? both({ ...(x as StyleObj) }) : "no"
}
