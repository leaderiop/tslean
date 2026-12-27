import type { RingB } from "./ring-b.ts"
export interface RingA { readonly n: number; readonly b: readonly RingB[] }
export type RingUnion = { readonly k: "a"; readonly b: RingB | null } | { readonly k: "b"; readonly u: RingUnion }
export interface RingOdd { readonly s: symbol; readonly b: RingB | null }
