// T-P6-13: generic interfaces and type aliases map by named instantiation at each use.

export interface Box<T> {
  readonly value: T
  readonly label: string
}

export type Pair<A, B = string> = { readonly first: A; readonly second: B }

// A generic alias with no use: it stays out of the output, and it is no refusal.
export type Unused<T> = { readonly only: T }

// Two argument tuples of each generic: two declarations each, no cross-talk.
export function unboxString(b: Box<string>): string {
  return b.value + b.label
}

export function unboxNumber(b: Box<number>): number {
  return b.value + b.label.length
}

// The default type argument is applied: `Pair<number>` is `Pair<number, string>`.
export function pairFirst(p: Pair<number>): number {
  return p.first + p.second.length
}

export function pairDefaultSpelled(p: Pair<number, string>): number {
  return p.first
}

export function pairBoth(p: Pair<boolean, number>): number {
  return p.first ? p.second : 0
}

// An instantiation inside an instantiation.
export function boxedPair(b: Box<Pair<number>>): number {
  return b.value.first
}

// A literal flows into an instantiation.
export function makeBox(n: number): Box<number> {
  return { value: n, label: "n" }
}

export function roundTrip(n: number): number {
  return unboxNumber(makeBox(n))
}

// A generic function instantiated at `string` reaches the same `Box<string>` declaration.
export function valueOf<T>(b: Box<T>): T {
  return b.value
}

export function callValueOf(b: Box<string>): string {
  return valueOf(b)
}

// A recursive generic alias: its re-entry is a ref to its own instantiation (T-P0-31's rule, for aliases).
export type Chain<T> = { readonly head: T; readonly rest: Chain<T> | undefined }

export function chainHead(c: Chain<number>): number {
  return c.head
}
