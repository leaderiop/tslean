// S5: an Effect Schema constant with the name of an interface: a member of the union gets the fields of the constant
import { Schema } from "effect"
export interface A { readonly _tag: "a"; readonly n: number }
export const A = Schema.Struct({ _tag: Schema.Literal("a"), n: Schema.String })
export interface B { readonly _tag: "b"; readonly s: string }
export type U = A | B
export function typeOfN(u: U): string { return u._tag === "a" ? typeof u.n : "b" }
export function typeOfND(): string { const a: A = { _tag: "a", n: 1 }; return typeOfN(a) }
export function typeOfNinPlace(): string { const u: U = { _tag: "a", n: 1 }; return u._tag === "a" ? typeof u.n : "b" }
export function readN(u: U): number { return u._tag === "a" ? u.n : -1 }
export function readND(): number { return readN({ _tag: "a", n: 1 }) }
export function otherMember(): string { return typeOfN({ _tag: "b", s: "x" }) }
