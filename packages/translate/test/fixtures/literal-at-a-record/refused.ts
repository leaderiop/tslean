// T-P6-185: what stays refused beside an object literal at a string-keyed plain object.
import type { Dst, Holder } from "./input.ts"

// A record value that is not a literal: its own keys, and their order, are not in its type (TSL-E512).
export const value = (n: number): Record<string, number> => {
  const o = { k: n }
  return o
}
type Point = { readonly x: number }
export const parameter = (p: Point): Record<string, number> => p
// The checker types the call by the literal's own type (TSL-E512).
export const mapped = (ns: readonly number[]): readonly Record<string, number>[] => ns.map((x) => ({ k: x }))
export const asConst = (n: number): Record<string, number> => ({ k: n }) as const
export const asConstAngle = (n: number): Record<string, number> => <const>{ k: n }
// `__proto__: v` sets the prototype, it is no entry; a computed key and a spread are not modelled (TSL-E214, TSL-E216).
export const proto = (): Record<string, object> => ({ __proto__: {} })
export const computed = (k: string, n: number): Record<string, number> => ({ [k]: n })
export const spread = (r: Record<string, number>, n: number): Record<string, number> => ({ ...r, k: n })
export const method = (): Record<string, () => number> => ({ k() { return 1 } })
// A value that may hold, unseen, the optional key its declared type adds (TSL-E305).
export const excess = (e: { readonly a: number }): Record<string, Dst> => ({ k: e })
export const excessInHolder = (e: { readonly a: number }): { readonly m: Record<string, Dst> } => ({ m: { k: e } })
// The spread gives the literal a key its position does not name: the record leaves it out, so its keys are not all read (TSL-E305).
export const spreadOther = (h: { readonly id: number; readonly m: Record<string, number>; readonly z: number }, n: number): number => {
  const holder: Holder = { ...h, m: { k: n } }
  return Object.keys(holder).length
}
// A function with literals of different keys: each value it returns is still judged by itself.
export const functionExcess = (e: { readonly a: number }): ((n: number) => Record<string, Dst>) => (n) => (n > 0 ? { k: e } : { l: e })
export const functionValue = (o: { readonly z: number }): ((n: number) => Record<string, number>) => (n) => {
  if (n > 0) return { k: n }
  if (n === 0) return { l: n }
  return o
}
