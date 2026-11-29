// T-CHK-30 (C09.30): a type with more than one call signature (an overload set) is refused by kind, located, naming the
// overload count: TSIR has one signature per function type, so mapping the first signature would hide every later one.
// Controls at the end must still extract (or keep their result on `main`).

export type FixedThenRest = { (a: number): number; (...xs: number[]): number }

export type RestThenFixed = { (...xs: number[]): number; (a: number): number }

export type FixedThenFixed = { (a: number): number; (a: string): string }

export type ThreeOverloads = { (a: number): number; (a: string): string; (a: boolean): boolean }

export type FourOverloads = { (a: number): number; (a: string): string; (a: boolean): boolean; (...xs: number[]): number }

export type GenericOverloads = { <T>(a: T): T; (a: number): number }

export interface OverloadIface { (a: number): number; (a: string): string }

export type AliasOfOverloadIface = OverloadIface

export interface HoldsOverloads { f: FixedThenFixed; n: number }

export function ov(a: number): number
export function ov(a: string): string
export function ov(a: number | string): number | string {
  return a
}

export function oneVisible(a: number): number
export function oneVisible(a: number | string): number | string {
  return a
}

export function takeFixedThenRest(f: FixedThenRest): number {
  return 1
}

export function takeRestThenFixed(f: RestThenFixed): number {
  return 2
}

export function takeFixedThenFixed(f: FixedThenFixed): number {
  return 3
}

export function takeThreeOverloads(f: ThreeOverloads): number {
  return 4
}

export function takeFourOverloads(f: FourOverloads): number {
  return 41
}

export function takeGenericOverloads(f: GenericOverloads): number {
  return 42
}

export function takeInlineOverloads(f: { (a: number): number; (a: string): string }): number {
  return 5
}

export function takeOverloadIface(f: OverloadIface): number {
  return 6
}

export function takeAliasOfOverloadIface(f: AliasOfOverloadIface): number {
  return 7
}

export function takeTypeofOv(f: typeof ov): number {
  return 8
}

export function returnsOv(): typeof ov {
  return ov
}

export function takeHoldsOverloads(h: HoldsOverloads): number {
  return h.n
}

export function takeFieldTypeofOv(h: { f: typeof ov; n: number }): number {
  return h.n
}

export function mapsOv(xs: number[]): number[] {
  return xs.map(ov)
}

export function callsOv(): number {
  return ov(1)
}

export function takeFixed(f: (a: number) => number): number {
  return 10
}

export function takeFixedObject(f: { (a: number): number }): number {
  return 15
}

export function takeOptional(f: (a?: number) => number): number {
  return 11
}

export function takeSingleRest(f: (...xs: number[]) => number): number {
  return 12
}

export function takeGeneric(f: <T>(a: T) => T): number {
  return 13
}

export function takeTypeofOneVisible(f: typeof oneVisible): number {
  return 14
}
