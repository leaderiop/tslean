// T-OUT-14 (C10.11, D-05): a record literal whose lambda field is followed by another field, in every expression
// position. Lean read the `, k := …` after a lambda's `do` block as part of the block in all but a few positions.

// A field function is read into a local before it is applied (a call through a field is TSL-E214).
export type Fn = (x: number) => number
export interface Holder {
  readonly g: Fn
  readonly k: number
}
export interface Triple {
  readonly a: number
  readonly g: Fn
  readonly z: number
}
export interface Last {
  readonly a: number
  readonly z: Fn
}
export interface Two {
  readonly f: Fn
  readonly g: Fn
}
export interface Outer {
  readonly h: Holder
  readonly z: number
}

// module constants: the lambda field first, in the middle, last
export const FIRST: Holder = { g: (x) => x + 1, k: 10 }
export const MIDDLE: Triple = { a: 1, g: (x) => x * 2, z: 3 }
export const LAST: Last = { a: 4, z: (x) => x - 1 }

export function constFirst(n: number): number {
  const g = FIRST.g
  return g(n) + FIRST.k
}
export function constMiddle(n: number): number {
  const g = MIDDLE.g
  return MIDDLE.a + g(n) + MIDDLE.z
}
export function constLast(n: number): number {
  const z = LAST.z
  return LAST.a + z(n)
}

export function use(h: Holder, n: number): number {
  const g = h.g
  return g(n) + h.k
}
export function same(h: Holder): Holder {
  return h
}
export function sumAll(hs: readonly Holder[], n: number): number {
  let s = 0
  for (const h of hs) s = s + use(h, n)
  return s
}
export function useOuter(o: Outer, n: number): number {
  return use(o.h, n) + o.z
}
export function useTwo(t: Two, n: number): number {
  const f = t.f
  const g = t.g
  return f(n) * 10 + g(n)
}

// a call argument
export function callArg(n: number): number {
  return use({ g: (x) => x * 2, k: 1 }, n)
}
// a nested-call argument, and a returned call
export function nestedCallArg(n: number): number {
  return use(same({ g: (x) => x + 3, k: 2 }), n)
}
export function makeReturned(n: number): Holder {
  return same({ g: (x) => x - n, k: n })
}
export function returnedCall(n: number): number {
  return use(makeReturned(n), n)
}
// a method-call argument: concat, and a call inside a map callback
export function concatArg(n: number): number {
  const a: readonly Holder[] = []
  return sumAll(a.concat([{ g: (x) => x * 3, k: n }]), n)
}
export function mapArg(n: number): readonly number[] {
  return [1, 2].map((m) => use({ g: (x) => x + m, k: n }, m))
}
// an array element: an argument and a local
export function arrayArg(n: number): number {
  return sumAll([{ g: (x) => x + 1, k: 5 }], n)
}
export function arrayLocal(n: number): number {
  const a: readonly Holder[] = [{ g: (x) => x - 1, k: 7 }]
  return sumAll(a, n)
}
// a nested record field: an argument and a local
export function nestedArg(n: number): number {
  return useOuter({ h: { g: (x) => x * 4, k: 1 }, z: 2 }, n)
}
export function nestedLocal(n: number): number {
  const o: Outer = { h: { g: (x) => x + 9, k: 3 }, z: 4 }
  return useOuter(o, n)
}
// a conditional arm: a local and an argument
export function condLocal(n: number): number {
  const h: Holder = n > 0 ? { g: (x) => x + 1, k: 1 } : { g: (x) => x - 1, k: 2 }
  return use(h, n)
}
export function condArg(n: number): number {
  return use(n > 0 ? { g: (x) => x * 2, k: 3 } : { g: (x) => x * 5, k: 4 }, n)
}
// an assignment right-hand side
export function assignRhs(n: number): number {
  let h: Holder = { g: (x) => x, k: 0 }
  h = { g: (x) => x * 3, k: n }
  return use(h, n)
}
// two lambda fields
export function twoArg(n: number): number {
  return useTwo({ f: (x) => x + 1, g: (x) => x + 2 }, n)
}
// a spread update with a lambda field followed by another field
export function spreadUpdate(n: number): number {
  const t: Triple = { a: 1, g: (x) => x, z: 0 }
  const u: Triple = { ...t, g: (x) => x + n, z: 4 }
  const g = u.g
  return u.a + g(n) + u.z
}

// controls that parsed before: a local initialiser, a `return` of the literal, a spread source, a tuple element, the
// lambda field last
export function localInit(n: number): number {
  const h: Holder = { g: (x) => x + 2, k: 6 }
  return use(h, n)
}
export function makeLiteral(n: number): Holder {
  return { g: (x) => x * n, k: 1 }
}
export function returnLiteral(n: number): number {
  return use(makeLiteral(n), n)
}
export function spreadSource(n: number): number {
  const h: Holder = { ...{ g: (x) => x + 5, k: 1 }, k: 2 }
  return use(h, n)
}
export function tupleElement(n: number): number {
  const t: [Holder, number] = [{ g: (x) => x - 2, k: 8 }, 1]
  return use(t[0], n) + t[1]
}
export function lambdaLast(n: number): number {
  const l: Last = { a: 2, z: (x) => x * 6 }
  const z = l.z
  return l.a + z(n)
}

// a local initialiser parsed only while its prefix was short: the same literal under a long name failed (the field
// after the lambda sits left of the first field's column)
export function localInitLongName(n: number): number {
  const holderUnderAVeryLongLocalName: Holder = { g: (x) => x + 2, k: 6 }
  return use(holderUnderAVeryLongLocalName, n)
}

// controls with no multi-line field before another field: their text is unchanged
export function makeLambdaLast(n: number): Last {
  return { a: n, z: (x) => x + n }
}
export function returnLambdaLast(n: number): number {
  const l = makeLambdaLast(n)
  const z = l.z
  return l.a + z(n)
}
export function plainRecord(n: number): number {
  const o: Outer = { h: FIRST, z: n }
  return useOuter(o, n)
}
