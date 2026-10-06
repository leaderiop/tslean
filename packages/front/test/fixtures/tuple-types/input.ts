// Fixture for tuple-types.test.ts (T-CHK-06 / T-P0-67): tuple types as the front end maps them.

export function mutableFirst(p: [number, string]): number {
  return p[0]
}

export function readonlyFirst(p: readonly [number, string]): number {
  return p[0]
}

export function nestedPair(p: readonly [readonly [number, string], boolean]): boolean {
  return p[1]
}

export function emptyTuple(p: []): number {
  return p.length
}

export function withOptional(p: [number, string?]): number {
  return p[0]
}

export function withRest(p: [number, ...string[]]): number {
  return p[0]
}

export function withLeadingRest(p: [...string[], number]): number {
  return p.length
}

export function withVariadic<T extends unknown[]>(p: [...T]): number {
  return p.length
}

export function withInnerVariadic<T extends unknown[]>(p: [number, ...T]): number {
  return p[0]
}

export function withNamedMembers(p: [first: number, second: string]): number {
  return p[0]
}

// Optional after an optional, so the FIRST offending member is index 1.
export function withTwoOptional(p: [number, string?, boolean?]): number {
  return p[0]
}

export function mapEntryElement(m: Map<string, number>): number {
  let total = 0
  for (const entryOfMap of m.entries()) {
    total += entryOfMap[1]
  }
  return total
}

export function recordOfPair(p: { readonly pair: readonly [number, string] }): number {
  return p.pair[0]
}

// A function TYPE with a tuple-typed rest parameter: the call passes the members as separate arguments (TSL-E230).
export function passCb(cb: (...a: [number, string]) => number): number {
  return cb(1, "a")
}

export type RestCb = (...args: [number]) => number
export function passAliasCb(cb: RestCb): number {
  return cb(1)
}

export function passMixedCb(cb: (a: number, ...r: [string, boolean]) => number): number {
  return cb(1, "a", true)
}

// An ARRAY-typed rest parameter is refused too (T-CHK-24, generic message); a plain tuple parameter of a function type is not.
export function passArrayRestCb(cb: (...xs: number[]) => number): number {
  return cb(1, 2)
}

export function passTupleParamCb(cb: (p: [number, string]) => number): number {
  return cb([1, "a"])
}
