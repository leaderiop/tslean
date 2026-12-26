import * as Schema from "effect/Schema"

// T-P6-212: a constant that shares its name with a type says nothing about the type. The text of `A` gave the member `A` of `U`
// the tag "a", which no value of it has, and `n: string`.
export interface A { readonly n: number }
export const A = Schema.Struct({ _tag: Schema.Literal("a"), n: Schema.String })
export interface B { readonly _tag: "b"; readonly s: string }
export type U = A | B
export const either = (u: U): number => ("n" in u ? u.n : 0)
export const made = (): U => ({ n: 3 })

export interface C { readonly p: number }
export const C = Schema.TaggedStruct("c", { p: Schema.String })
export interface D { readonly q: number }
export const D = Schema.TaggedStruct("d", { q: Schema.String })
export type V = C | D
export const both = (v: V): number => ("p" in v ? v.p : v.q)

// A second tag that every member has is the tag, not the one the text spells.
export interface E { readonly kind: "e"; readonly x: number }
export const E = Schema.TaggedStruct("E", { x: Schema.String })
export interface F { readonly kind: "f"; readonly _tag: "F" }
export type W = E | F
export const kinds = (w: W): number => (w.kind === "e" ? w.x : 0)
