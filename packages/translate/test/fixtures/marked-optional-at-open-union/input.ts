// T-P6-298: records with no tag whose optional field may hold `undefined`, or not, and the exact optional field that flows into one.
type U = { readonly a: number } | { readonly b: string }
type R = { readonly n: number }
type UR = { readonly a: number } | { readonly r: R }
type Exact = { readonly a: number; readonly b?: string }
type V = { readonly a: number; readonly c?: string | undefined } | { readonly b: string }
type W = { readonly a: number; readonly d?: string } | { readonly b: string }
type ThreeC = { readonly a: number } | { readonly b: string } | { readonly c: string }
type ThreeD = { readonly a: number } | { readonly b: string } | { readonly d: string }

function hasB(u: U): boolean {
  return "b" in u
}
function made(n: number): Exact {
  return n > 1 ? { a: n, b: "x" } : { a: n }
}
function numberOf(u: UR): number {
  return "r" in u ? u.r.n : -1
}
function lengthOf(v: V): number {
  return "b" in v ? v.b.length : -1
}

export function exact(n: number): boolean {
  return hasB(made(n))
}
export function copied(n: number): boolean {
  return hasB({ ...made(n), a: 1 })
}
export function inField(n: number): boolean {
  const h: { readonly o: Exact } = { o: made(n) }
  const k: { readonly o: U } = h
  return hasB(k.o)
}
export function ofRecord(n: number): number {
  const w: { readonly a: number; readonly r?: R } = n > 1 ? { a: n, r: { n } } : { a: n }
  return numberOf(w)
}
export function between(n: number): boolean {
  const v: W = n > 1 ? { a: n, d: "x" } : n > 0 ? { a: n } : { b: "s" }
  const t: ThreeD = v
  return "d" in t
}
export function marked(n: number): boolean {
  const c = n > 1 ? "x" : undefined
  const v: V = n > 0 ? { a: n, c } : { b: "s" }
  return "b" in v
}
export function markedByName(n: number): number {
  const w = { a: n, c: n > 1 ? "x" : undefined }
  return lengthOf(w)
}

// The key would be lost: refused.
type LL = { readonly a?: number; readonly e?: string | undefined }
type UE = { readonly a: number } | { readonly e: string }
function isUE(x: LL): x is UE {
  return x.a !== 5
}
function hasE(u: UE): boolean {
  return "e" in u
}
function hasC(v: V): boolean {
  const t: ThreeC = v
  return "c" in t
}
export function lostBetween(n: number): boolean {
  return hasC({ a: n, c: undefined })
}
export function lostPredicate(n: number): boolean {
  const x: LL = { a: n, e: undefined }
  return isUE(x) ? hasE(x) : false
}
export function lostFiltered(n: number): boolean {
  const xs: readonly LL[] = [{ a: n, e: undefined }]
  const ys = xs.filter(isUE)
  const y = ys[0]
  return y !== undefined && hasE(y)
}
type E1 = { readonly a: number; readonly g?: string }
type UG = { readonly a: number } | { readonly g: string }
function hasG(u: UG): boolean {
  return "g" in u
}
function writesG<T extends { readonly a: number }>(x: T): T {
  return { ...x, g: undefined }
}
export function lostLiteral(n: number): boolean {
  return hasG(writesG<E1>({ a: n }))
}

// One absence taken for the other: refused.
type E2 = { readonly a: number; readonly h?: string }
function writesH<T extends { readonly a: number }>(x: T): T {
  return { ...x, h: null }
}
export function lostNull(n: number): boolean {
  return writesH<E2>({ a: n }).h !== undefined
}
function textOf(n: number): string | undefined {
  return n > 0 ? "s" : undefined
}
export function lostUndefined(n: number): boolean {
  const y = textOf(n) as string | null
  return y !== null
}
