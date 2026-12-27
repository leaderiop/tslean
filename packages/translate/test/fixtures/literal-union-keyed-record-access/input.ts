// T-P6-23: a literal-union-keyed read of a `const` object literal, run in Node and in the Lean model.

export type Op = ">" | ">=" | "=" | "<=" | "<" | "!="

const operatorResMap = {
  ">": [1],
  ">=": [0, 1],
  "=": [0],
  "<=": [-1, 0],
  "<": [-1],
  "!=": [-1, 1],
}

/** compare-versions' `compare` after its validation: `operatorResMap[operator].includes(res)`. */
export function holds(operator: Op, res: number): boolean {
  return operatorResMap[operator].includes(res)
}

const weights = { low: 1, mid: 5, high: 10 }

export function weightOf(level: keyof typeof weights): number {
  return weights[level]
}

export function weightOfSubset(level: "low" | "high"): number {
  return weights[level] * 2
}

const names = { 1: "one", 2: "two", 3: "three" }

export function nameOf(n: 1 | 2 | 3): string {
  return names[n]
}

export function localTable(flag: "yes" | "no"): number {
  const table = { yes: 1, no: 0 }
  return table[flag] + 1
}

const mixed = { count: 7, label: "seven" }

/** Arms of different types: the match has the access's type, `number | string`. */
export function describe(key: "count" | "label"): string {
  const value = mixed[key]
  return typeof value === "number" ? `n:${value}` : `s:${value}`
}

export enum Mode {
  On = "on",
  Off = "off",
}

/** A string-enum key: the members' values are the table's keys. */
export function byMode(mode: Mode): number {
  const table = { on: 1, off: 0 }
  return table[mode] * 3
}

/** An optional-chain read `rec?.[k]` on a receiver that is never absent (`?.` reads as `.`), and on an optional one. */
export function chained(level: "low" | "high"): number {
  return weights?.[level]
}

const maybeWeights: { low: number; high: number } | undefined = { low: 1, high: 10 }

export function chainedOptional(level: "low" | "high"): number {
  return maybeWeights?.[level] ?? -1
}

const abc = { a: 1, b: 2, c: 3 }

/** A type predicate that lies: any non-empty string is narrowed to "a" | "b". */
export function isAB(s: string): s is "a" | "b" {
  return s.length > 0
}

/** Node: a key outside the members reads `undefined`; the model must fail, never read another arm's field. */
export function viaPredicate(s: string): number {
  if (isAB(s)) return abc[s]
  return 0
}

/** The same with a one-literal predicate. */
export function isA(s: string): s is "a" {
  return s.length > 0
}

export function viaPredicate1(s: string): number {
  if (isA(s)) return abc[s]
  return 0
}

// A `const` annotated with a tagged union: the checker narrows the binding to the initializer's variant, whose tag is one of its keys.
type Shape = { kind: "circle"; size: number } | { kind: "square"; size: number }

export function unionHolder(key: "kind" | "size"): string {
  const shape: Shape = { kind: "circle", size: 2 }
  const value = shape[key]
  return typeof value === "number" ? "n:" + value : "s:" + value
}
