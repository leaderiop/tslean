export interface Rec { readonly a: number; readonly b?: string }
export interface Sub extends Rec { readonly c: 1 }
export class Box { readonly held = 1; size(n: number): number { return n } }
export type Pair = readonly [number, string]
export type Named = readonly [width: number]
export type Either = Rec | Box
export type Both = Rec & { readonly z: string }
export type Of<A> = { readonly of: A }
export type Kind<T> = T extends string ? 1 : 2
import type { Rec as Other } from "./input.ts"
export type Open = { readonly [key: string]: number }

const a = 2
export const short = { a }
export const pair: Pair = [1, "x"]
export const word = "w"
export const wrapped: Of<number> = { of: 1 }
export const none = {}
export const other: Other = { a: 1 }
export const list: readonly number[] = [1]

export const either = (e: Either): Either => e
export const both = (x: Both): Both => x
export const loose = (x: any): number => x.missing
export const keyed = (open: Open): number | undefined => open.other
export const chosen = <T>(t: Kind<T>): Kind<T> => t
export const kept = <N>(t: NoInfer<N>): N => t
export const bound = <S extends string, U = S>(t: S, u: U): U => u
export const now = (): number => 1
export const spread = (...xs: readonly number[]): number => xs.length

export const called = either({ a: 1 })
export const taken = bound("t", 1)
export const inferred = [1].map((n) => n)

export function labelled(xs: readonly number[]): number {
  outer: for (const x of xs) {
    if (x > 1) break outer
  }
  return xs.length
}

export function captures(): number {
  let step = 1
  const read = (): number => step
  step = 2
  return read()
}
export const detached = (xs: readonly number[]): ((x: number) => boolean) => xs.includes
export const indexed = (open: Readonly<Record<string, number>>): number => open.first ?? 0

export const isBox = (e: Either): e is Box => "held" in e
export function mustBox(e: Either): asserts e is Box {
  if (!("held" in e)) throw new Error("no box")
}
export const isSmall = (n: number): boolean => n < 3
export const isWord = (v: string | number) => typeof v === "string"
export const oneOf = (test: ((e: Either) => e is Box) | ((e: Either) => boolean), e: Either): boolean => test(e)
