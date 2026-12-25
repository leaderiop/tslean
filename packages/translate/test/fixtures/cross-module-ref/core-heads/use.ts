// T-P2-55 review: the translator writes Lean core's `Option.map`, `Option.bind`,
// `List.map`, `List.filterMap` and `Int.repr` for optional chaining, a set built
// from an array, iteration over a set and a bigint in a template string, and
// `Option.bind` and `Option.getDM` for an element of an optional list or text and
// for `k in v` of an `unknown` value (T-P6-211). This
// module imports option.ts, list.ts and int.ts, whose namespaces are
// `<Parent>.Option`, `<Parent>.List` and `<Parent>.Int`.
import { K } from "./option.ts"
import { L } from "./list.ts"
import { I } from "./int.ts"

export interface P {
  readonly x: number
  readonly y?: number
}

export function getX(p: P | undefined): number {
  return (p?.x ?? 0) + K
}

export function getY(p: P | undefined): number {
  return (p?.y ?? 0) + K
}

export function setSum(xs: readonly number[]): number {
  const s = new Set(xs)
  let t = L
  for (const v of s) {
    t = t + v
  }
  return t
}

export function big(n: bigint): string {
  return `${n}${I}`
}

export function firstOf(xs: readonly number[] | undefined): number {
  return (xs?.[0] ?? 0) + K
}

export function unitOf(s: string | undefined, i: number): string {
  return s?.[i] ?? I
}

export function hasKey(v: unknown, k: string): boolean {
  return typeof v === "object" && v !== null && k in v
}

// A local spelled `_root_` would capture every `_root_.…` name written in its scope.
export function rootLocal(p: P | undefined): number {
  const _root_ = p
  return (_root_?.x ?? 0) + K
}
