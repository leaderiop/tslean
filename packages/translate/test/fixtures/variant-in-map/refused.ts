// T-P6-176: what stays refused beside a map of one variant at a map of the union.
import type { Apart, Holder, U } from "./input.ts"

interface Src {
  readonly a: number
}
interface Dst {
  readonly a: number
  readonly note?: string
}
interface Strict {
  readonly t: readonly number[]
}

// The conversion would fill `note` with `none`, and nothing looks for an excess key in a map's values (TSL-E512).
export const gainsField = (m: ReadonlyMap<string, Src>): ReadonlyMap<string, Dst> => m
export const gainsFieldInList = (m: ReadonlyMap<string, readonly Src[]>): ReadonlyMap<string, readonly Dst[]> => m
export const plainGainsField = (r: Readonly<Record<string, Src>>): Readonly<Record<string, Dst>> => r
// A value with no conversion (TSL-E512).
export const tupleAsList = (m: ReadonlyMap<string, { readonly t: readonly [number, number] }>): ReadonlyMap<string, Strict> => m

// One JavaScript map under two names of two types, written through either (TSL-E313): the model holds two values.
export function writtenSource(n: number): number {
  const s = new Map<string, Apart>()
  const w: ReadonlyMap<string, U> = s
  s.set("k", { _tag: "A", a: n })
  return w.size
}
export function writtenWide(n: number): number {
  const s = new Map<string, Apart>()
  const w: Map<string, U> = s
  w.set("k", { _tag: "B", b: "bee" })
  return s.size + n
}
export function writtenInField(n: number): number {
  const s = new Map<string, Apart>()
  const h: Holder = { m: s }
  s.set("k", { _tag: "A", a: n })
  return h.m.size
}
export function writtenParameter(s: Map<string, Apart>, n: number): number {
  const w: ReadonlyMap<string, U> = s
  s.set("k", { _tag: "A", a: n })
  return w.size
}
