// T-P6-23, the refused side: a literal-union-keyed read that is not total, or not a read of a `const` object literal.
// (Its own project: a refused reader of a module table refuses the table, TSL-E244, and would hide the accepted cases.)

import * as T from "./tables.ts"

export type Op = ">" | ">=" | "=" | "<=" | "<" | "!="

// Refused: the key type admits a value that is not a key.
export function byString(key: string): number {
  const table = { yes: 1, no: 0 }
  // @ts-expect-error -- a `string` key on a literal without an index signature (TS7053)
  return table[key]
}

export function notOwnKey(key: "a" | "c"): number | undefined {
  const sparse: { a: number; b: number; c?: number } = { a: 1, b: 2 }
  return sparse[key]
}

// Refused: a field the annotation makes optional (its read type is not the field's).
export function optionalField(key: "a" | "b"): number | undefined {
  const sparse: { a?: number; b?: number } = { a: 1, b: 2 }
  return sparse[key]
}

// Refused: a prototype key in the literal.
export function ctorKey(key: "constructor" | "plain"): number {
  const withCtor = { constructor: 1, plain: 2 }
  return withCtor[key]
}

// Refused: a key expression that is not a plain read.
function pick(): "yes" | "no" {
  return "yes"
}

export function keyedByCall(): number {
  const table = { yes: 1, no: 0 }
  return table[pick()]
}

// Refused: the receiver is a `let`.
export function letTable(flag: "yes" | "no"): number {
  let table = { yes: 1, no: 0 }
  return table[flag]
}

// Refused: a write through the key.
export function writeThrough(flag: "yes" | "no"): number {
  const table = { yes: 1, no: 0 }
  table[flag] = 2
  return table.yes
}

// Refused: the receiver is a member of a `const`, not a `const` binding.
const nested = { inner: { x: 1, y: 2 } } as const

export function nestedOf(key: "x" | "y"): number {
  return nested.inner[key]
}

// Refused: a key type that mixes a string and a number literal.
export function mixedKey(key: "a" | 1): number {
  const table = { a: 1, 1: 2 }
  return table[key]
}

// Refused: the literal holds a spread (its keys are not its static names).
export function withSpread(key: "a" | "b"): number {
  const base = { a: 1 }
  const table = { ...base, b: 2 }
  return table[key]
}

// Refused: the literal holds a computed name.
export function withComputed(key: "a" | "b"): number {
  const table = { ["a"]: 1, b: 2 }
  return table[key]
}

// Refused: a `const` whose initializer is not an object literal.
function makeTable(): { yes: number; no: number } {
  return { yes: 1, no: 0 }
}

export function fromCall(flag: "yes" | "no"): number {
  const table = makeTable()
  return table[flag]
}

// Refused: a constant key whose type an assertion changes (the constant path refuses it; it is never a match).
export function assertedKey(): number {
  const table = { low: 1, mid: 5 }
  return table[("low" as string) as "mid"]
}

// Refused: a key expression the lowering refuses (its own refusal, not the match's).
export function refusedKey(n: number): string {
  const table = { 1: "one", 2: "two" }
  return table[(n | 0) as 1 | 2]
}

// Refused: a lone-surrogate member that is not an own key (its exact code units decide, not the lossy U+FFFD the checker
// reports for both).
export function loneSurrogates(key: "\uD800" | "\uDC00"): number {
  const table = { "\uD800": 1, plain: 2 }
  return table[key]
}

// Refused: a member no source literal spells (a template literal type), whose lossy checker text hides its code units.
type Built = `a${"\uD800"}`

export function builtKey(key: Built | "plain"): number {
  const table = { "a\uD800": 1, plain: 2 }
  return table[key]
}

// A `const` annotated with a tagged union: the checker narrows the binding to the initializer's variant.
type Shape = { kind: "circle"; size: number } | { kind: "square"; size: number }

export function unionHolder(key: "kind" | "size"): string | number {
  const shape: Shape = { kind: "circle", size: 2 }
  return shape[key]
}

// A `const` whose literal is asserted to the union: its holder is the union, not a record (the constant-key path).
export function asUnion(key: "kind" | "size"): string | number {
  const shape = { kind: "circle", size: 2 } as Shape
  return shape[key]
}

// Refused: a namespace import's member as the receiver (a member, not a `const` binding of this module).
export function viaNamespace(flag: "yes" | "no"): number {
  return T.table[flag]
}
