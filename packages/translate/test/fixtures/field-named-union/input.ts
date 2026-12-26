/** T-P6-226: unions written in place in fields that have the name of another declaration, or of each other. */
export type R = { readonly k: "x"; readonly n: number } | { readonly k: "y" }
export type S = { readonly R: { readonly k: "p"; readonly n: string } | { readonly k: "q" } }
export const ofAlias = (x: R): number => (x.k === "y" ? 0 : x.n)
export const ofField = (x: S): string => (x.R.k === "q" ? "none" : x.R.n)
export const both = (x: S): number => ofAlias(x.R.k === "p" ? { k: "x", n: 1 } : { k: "y" })

export type First = { readonly late: { readonly k: "p" } | { readonly k: "q" } }
export type late = { readonly k: "x"; readonly n: number } | { readonly k: "y" }
export const ofLate = (x: late): number => (x.k === "y" ? 0 : x.n)
export const ofFirst = (x: First): string => x.late.k

export type Tree = { readonly k: "node"; readonly in: Held } | { readonly k: "leaf"; readonly v: number }
export type Held = { readonly Tree: { readonly k: "p"; readonly up: Tree } | { readonly k: "q" } }
export function depth(t: Tree): number {
  if (t.k === "leaf") return t.v
  const held = t.in.Tree
  return held.k === "q" ? 1 : held.up.k === "leaf" ? held.up.v + 1 : 2
}

export type A = { readonly body: { readonly k: "p"; readonly n: number } | { readonly k: "q" } }
export type B = { readonly body: { readonly k: "p"; readonly t: string } | { readonly k: "q" } }
export type C = { readonly other: { readonly k: "p"; readonly n: number } | { readonly k: "q" } }
export const numberIn = (x: A): number => (x.body.k === "q" ? 0 : x.body.n)
export const textIn = (x: B): string => (x.body.k === "q" ? "" : x.body.t)
export const passed = (x: C): number => numberIn({ body: x.other })

export interface Face { readonly z: number }
export enum Kind { One = "one", Two = "two" }
export type Named = { readonly Face: { readonly k: "p" } | { readonly k: "q" }; readonly Kind: { readonly k: "p"; readonly m: number } | { readonly k: "q" } }
export const ofFace = (x: Face): number => x.z
export const ofKind = (x: Kind): string => x
export const ofNamed = (x: Named): number => (x.Face.k === "p" && x.Kind.k === "p" ? x.Kind.m : -1)

export type Optional = { readonly R?: { readonly k: "p" } | { readonly k: "q" }; readonly nil: { readonly k: "p" } | { readonly k: "q" } | null }
export const ofOptional = (x: Optional): string => (x.R === undefined ? "absent" : x.R.k)
export const ofNil = (x: Optional): string => (x.nil === null ? "null" : x.nil.k)
export const inPlace = (x: { readonly R?: { readonly k: "p" } | { readonly k: "q" }; readonly nil: { readonly k: "p" } | { readonly k: "q" } | null }): string => ofOptional(x)

export type Nested = { readonly in: { readonly R: { readonly k: "p" } | { readonly k: "q"; readonly f: R } } }
export const ofNested = (x: Nested): number => (x.in.R.k === "p" ? 0 : ofAlias(x.in.R.f))
