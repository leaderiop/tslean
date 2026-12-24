// T-P6-109: string and number literals, with or without `string & {}`, beside one record, run against Node by
// `packages/translate/test/literal-or-record-union.test.ts`. Every function here is extracted and translated.

export interface Style {
  readonly date: string
  readonly time?: string
}
export type Named = "full" | "long" | "short"
/** Literals alone: the string member is their enum, and an exhaustive `switch` of it needs no default. */
export type NamedOrStyle = Named | Style
/** tempo's `Format`, with one record: any string. */
export type Format = Named | (string & {}) | Style
export type Level = 1 | 2 | 3 | Style
export type Mixed = "auto" | "none" | 0 | 1 | false | Style

export function namedIsText(x: NamedOrStyle): boolean {
  return typeof x === "string"
}
export function namedKind(x: NamedOrStyle): string {
  return typeof x
}
export function rank(x: NamedOrStyle): number {
  if (typeof x === "object") return x.date.length
  switch (x) {
    case "full":
      return 100
    case "long":
      return 200
    case "short":
      return 300
  }
}
export function named(x: NamedOrStyle): Named {
  return typeof x === "string" ? x : "short"
}
export function oneLiteral(x: "auto" | Style): string {
  return typeof x === "string" ? x : x.date
}

export function formatIsText(x: Format): boolean {
  return typeof x === "string"
}
export function formatTruthy(x: Format): boolean {
  return x ? true : false
}
export function formatText(x: Format): string {
  return typeof x === "string" ? x : x.date
}
/** The literal tests of a string narrow it to a literal, then to `string & {}`. */
export function formatStyle(x: Format): string {
  if (typeof x !== "string") return x.time ?? "none"
  if (x === "full") return x
  if (x === "long" || x === "short") return `named ${x}`
  return `other ${x}`
}
export function formatSwitch(x: Format): string {
  if (typeof x === "object") return x.date
  switch (x) {
    case "full":
      return "f"
    case "long":
      return "l"
    default:
      return x
  }
}
export function openAlone(s: string & {}): number {
  return s.length
}
export function openUnion(s: Named | (string & {})): string {
  return s === "full" ? "F" : s
}
export function openAbsent(s?: "full" | (string & {}) | null): string {
  return s ?? "absent"
}
export function formatAbsent(x?: Format): string {
  return x === undefined ? "absent" : formatText(x)
}

export function level(x: Level): number {
  return typeof x === "number" ? x + 1 : x.date.length
}
export function levelIsTwo(x: Level): boolean {
  return typeof x === "number" && x === 2
}
export function mixed(x: Mixed): string {
  if (typeof x === "string") return x === "auto" ? "a" : x
  if (typeof x === "number") return x === 0 ? "zero" : "one"
  if (typeof x === "boolean") return x ? "true" : "false"
  return x.date
}

// Values into the union: a literal, an enum, a string, a record.
export function fromNamed(n: Named): string {
  return formatText(n)
}
export function fromText(s: string): string {
  return formatStyle(s)
}
export function fromLiterals(): string {
  return `${formatText("full")} ${formatText({ date: "d" })} ${level(3)} ${rank("long")}`
}
export function fromUnion(x: NamedOrStyle): string {
  return formatText(x)
}
export function defaulted(x: Format = "long"): string {
  return formatText(x)
}
