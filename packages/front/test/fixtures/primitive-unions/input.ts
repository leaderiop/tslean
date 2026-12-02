// T-P6-08: unions of primitive members, discriminated by `typeof`.

// The compare-versions `forceType` shape (`src/utils.ts`).
export const forceType = (a: string | number, b: string | number) =>
  typeof a !== typeof b ? [String(a), String(b)] : [a, b]

// The zod issue shape (`src/ZodError.ts`): every issue carries `path: (string | number)[]`.
export type IssueBase = {
  path: (string | number)[]
  message?: string
}

export interface InvalidDateIssue extends IssueBase {
  code: "invalid_date"
}

export function issuePathLength(issue: InvalidDateIssue): number {
  return issue.path.length
}

export function joinPath(path: (string | number)[]): string {
  let out = ""
  for (const segment of path) {
    if (typeof segment === "number") out = out + "[" + segment + "]"
    else out = out + "." + segment
  }
  return out
}

export function describe(x: string | number): string {
  if (typeof x === "string") return "s:" + x
  return "n:" + (x + 1)
}

export function kindOf(x: string | boolean): string {
  switch (typeof x) {
    case "string":
      return x
    case "boolean":
      return x ? "yes" : "no"
  }
}

export function widen(s: string): string | number {
  return s
}

export function lengthOrValue(x: string | number | boolean): number {
  if (typeof x === "string") return x.length
  if (typeof x === "number") return x
  return x ? 1 : 0
}

// The `forceType` shape without its `String(a)` calls (the ES global `String` is T-P6-18): `typeof a !== typeof b`.
export const orderByKind = (a: string | number, b: string | number) =>
  typeof a !== typeof b ? [b, a] : [a, b]

export function truthy(x: string | number): boolean {
  return x ? true : false
}

export function castToString(x: string | number): string {
  return x as string
}

export interface Labelled {
  readonly label: string | number
  readonly note?: string | boolean
}

export function labelText(l: Labelled): string {
  return typeof l.label === "string" ? l.label : "#" + l.label
}

export function noteFlag(l: Labelled): boolean {
  if (typeof l.note === "boolean") return l.note
  return l.note !== undefined
}

export function pick(flag: boolean): string | number | boolean {
  const n: number | boolean = flag ? 1 : false
  return n
}

export function optionalKind(x?: string | number): string {
  return typeof x
}

// An optional union narrowed by `typeof`: the option is unwrapped, then the member extracted.
export function optionalNumber(x?: string | number): number {
  if (typeof x === "number") return x
  return -1
}

// An optional union against a present value: absent is unequal.
export function optionalIsOne(x?: string | number): boolean {
  return x === 1
}

export function optionalIsNotOne(x?: string | number): boolean {
  return x !== 1
}

// Two optional unions: absent equals absent of the same nil only (`undefined === undefined`, `null !== undefined`).
export function bothOptional(x?: string | number, y?: string | number): boolean {
  return x === y
}

export function nullOrOptional(x: string | number | null, y?: string | number): boolean {
  return x !== y
}

export function nullBoth(x: string | number | null, y: string | number | null): boolean {
  return x === y
}

export function literalMembers(x: "a" | "b" | number): string {
  return typeof x === "string" ? x : "n"
}

// Strict equality compares the kinds, then the values of one kind (ECMA-262 IsStrictlyEqual).
export function isA(x: string | number): boolean {
  return x === "a"
}

export function sameValue(x: string | number, y: string | number): boolean {
  return x === y
}

export function code(x: string | number): number {
  switch (x) {
    case "a":
      return 1
    case 2:
      return 2
    default:
      return 0
  }
}

export type Id = string | number

export function firstId(ids: Id[]): Id | undefined {
  return ids[0]
}

export function isBig(x: number | bigint): boolean {
  return typeof x === "bigint"
}

// Refused: each use needs the kind the static type does not fix.
export function prefixed(x: string | number): string {
  return "#" + x
}

export function templated(x: string | number): string {
  return `${x}`
}

export function less(x: string | number, y: string | number): boolean {
  return x < y
}

export function negated(x: number | bigint): number | bigint {
  return -x
}

export function nullable(x: string | number | undefined | null): boolean {
  return x === undefined
}

// A union of string literals stays a string enum (one kind, no `typeof` sum).
export function onlyLiterals(x: "a" | "b"): string {
  return x
}
