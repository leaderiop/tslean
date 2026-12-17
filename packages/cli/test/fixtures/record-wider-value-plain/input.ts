// T-P6-69: a value of a wider record type at an interface, alias or object record type. TypeScript does not excess-check
// a value that is not a fresh literal; the translation converts it to the declared record (D-02), Node keeps the extra
// own property, and DRT compares a plain object at a declared plain record type by its declared fields.
export interface IPt {
  readonly x: number
  readonly y: number
}
export type APt = { readonly x: number; readonly y: number }
export interface Holder {
  readonly p: IPt
}
export function idI(p: IPt): IPt {
  return p
}
export function takeI(p: IPt): number {
  return p.x
}
export function wideIface(n: number): IPt {
  const o = { x: n, y: 2, z: 3 }
  return o
}
export function wideAlias(n: number): APt {
  const o = { x: n, y: 2, z: 3 }
  return o
}
export function wideField(n: number): Holder {
  const o = { x: n, y: 2, z: 3 }
  return { p: o }
}
export function wideElement(n: number): readonly IPt[] {
  const o = { x: n, y: 2, z: 3 }
  return [o]
}
export function wideArgument(n: number): IPt {
  const o = { x: n, y: 2, z: 3 }
  return idI(o)
}
export function wideReadArgument(n: number): number {
  const o = { x: n, y: 2, z: 3 }
  return takeI(o)
}
export function wideOption(n: number): IPt | undefined {
  const o = { x: n, y: 2, z: 3 }
  return n > 0 ? o : undefined
}
export function wideThrow(n: number): number {
  const o = { x: n, y: 2, z: 3 }
  const e: IPt = o
  if (n > 0) throw e
  return n
}
export function exactLocal(n: number): IPt {
  const o = { x: n, y: 2 }
  return o
}
export function exactParam(p: IPt): IPt {
  return p
}
export function exactArgument(p: IPt): IPt {
  return idI(p)
}
export function exactField(p: IPt): Holder {
  return { p }
}
export function exactElements(p: IPt): readonly IPt[] {
  return [p, { x: 1, y: 2 }]
}
