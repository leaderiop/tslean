import { named, part, type Named, type Part } from "./members.ts"

// The unions, in a module that has not the members.
export type Either = Part | Named
export type Partly = Part | { readonly k: "rest"; readonly s: string }
export function either(n: number): Either { return n > 1 ? part(n) : named(n) }
export function partly(n: number): Partly { return n > 1 ? part(n) : { k: "rest", s: "four" } }
export function ofPartly(x: Partly): number { return x.k === "part" ? x.n : x.s.length }
