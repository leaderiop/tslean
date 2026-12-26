// S5, the form of T-P6-212: the constant has a tag and another field type, the interface has no tag
import { Schema } from "effect"
export interface A { readonly n: number }
export const A = Schema.Struct({ _tag: Schema.Literal("a"), n: Schema.String })
export interface B { readonly _tag: "b"; readonly s: string }
export type U = A | B
export function hasN(u: U): string { return "n" in u ? typeof u.n : "b" }
export function hasND(): string { const a: A = { n: 1 }; return hasN(a) }
export function hasTag(u: U): boolean { return "_tag" in u }
export function hasTagD(): boolean { const a: A = { n: 1 }; return hasTag(a) }
export function castN(u: U): string { return typeof (u as A).n }
export function castND(): string { return castN({ n: 1 }) }
export function sentN(): number { const u: U = { n: 1 }; const us: readonly U[] = [u]; return us.length }
export function givenA(a: A): string { return typeof a.n }
export function givenAD(): string { return givenA({ n: 1 }) }
