// T-P6-23: element access on a `const` object literal with a key whose type is a union of its own keys.

export type Op = ">" | ">=" | "=" | "<=" | "<" | "!="

// The union is spelled (and so ordered by the checker) before the literal that spells its keys in the other order.
export type AB = "a" | "b"

const opMap = {
  ">": [1],
  ">=": [0, 1],
  "=": [0],
  "<=": [-1, 0],
  "<": [-1],
  "!=": [-1, 1],
}

export function holds(op: Op, res: number): boolean {
  return opMap[op].includes(res)
}

const weights = { low: 1, mid: 5, high: 10 }

export function weightOf(level: keyof typeof weights): number {
  return weights[level]
}

export function weightOfSubset(level: "low" | "high"): number {
  return weights[level]
}

const mixed = { a: 1, b: "two" }

export function mixedOf(key: "a" | "b"): number | string {
  return mixed[key]
}

export function localTable(flag: "yes" | "no"): number {
  const table = { yes: 1, no: 0 }
  return table[flag]
}

// A key the constants fix stays the plain field read.
export function constantKey(): number {
  const key = "mid"
  return weights[key]
}

// A local table of literal arrays (compare-versions' `operatorResMap[operator].includes(res)`).
export function localOps(op: Op, res: number): boolean {
  const table = { ">": [1], ">=": [0, 1], "=": [0], "<=": [-1, 0], "<": [-1], "!=": [-1, 1] }
  return table[op].includes(res)
}

// One literal: a match with one arm.
export function single(key: "mid"): number {
  return weights[key]
}

// The arms follow the literal's key order (b, a), not the key type's (a, b).
const reversed = { b: "bee", a: "ay" }

export function reversedOf(key: AB): string {
  return reversed[key]
}

// A string-enum key: its members' values are the literal's keys.
export enum Mode {
  On = "on",
  Off = "off",
}

export function byStringEnum(mode: Mode): number {
  const table = { on: 1, off: 0 }
  return table[mode]
}

// A key with a lone surrogate: the checker's text of it is lossy (U+FFFD); the source literal fixes its code units.
const surrogate = { "\uD800": 1, plain: 2 }

export function surrogateOf(key: "\uD800" | "plain"): number {
  return surrogate[key]
}

// An optional-chain read on a receiver that is never absent: `?.` reads as `.`.
export function optionalChainOf(level: "low" | "high"): number {
  return weights?.[level]
}

// An optional-chain read on an optional receiver: every arm is the optional read.
const maybeWeights: { low: number; high: number } | undefined = { low: 1, high: 10 }

export function optionalReceiverOf(level: "low" | "high"): number | undefined {
  return maybeWeights?.[level]
}

// A type predicate that lies: the checker narrows a `string` to the union, the model does not check it, so a key outside
// the members must reach the failing fallback (Node reads `undefined`), never the last arm's field.
const abc = { a: 1, b: 2, c: 3 }

export function isAB(s: string): s is "a" | "b" {
  return s.length > 0
}

export function viaPredicate(s: string): number {
  return isAB(s) ? abc[s] : 0
}

export function isA(s: string): s is "a" {
  return s.length > 0
}

export function viaPredicate1(s: string): number {
  return isA(s) ? abc[s] : 0
}

// The numeric-keyed read last: it is the one declaration whose members `literalValue` reads, so a contained panic there
// refuses it alone, and no later declaration's assumption ids (numbered per module) shift (lower-panic.test.ts).
const numeric = { 1: "one", 2: "two", 3: "three" }

export function nameOf(n: 1 | 2 | 3): string {
  return numeric[n]
}
