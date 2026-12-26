import { Effect, type Option, type Result } from "effect"
import type { Far } from "./other.ts"

/** T-P6-237: an alias of a type of `effect` is that type. Each function names it by an alias; the test gives the type in full. */
export type ES = Effect.Effect<string>
export type EF = Effect.Effect<string, never, never>
export type EE = Effect.Effect<number, string>
export type RS = Result.Result<string, number>
export type OS = Option.Option<string>
export type Again = ES
export type Generic<A> = Effect.Effect<A, string>
export type GenericOption<A> = Option.Option<A>
export type Num = number
export type OfNum = Effect.Effect<Num>
export type Nested = Effect.Effect<OS, RS>
export type OU = OS | undefined
export type RN = RS | null
export type Present = NonNullable<OU>
export type Members = Option.None<string> | Option.Some<string>
export type Rec = { readonly run: ES; readonly opt: OS; readonly may?: OS }

export function result(n: string): ES { return Effect.succeed(n) }
export function full(n: string): EF { return Effect.succeed(n) }
export function withError(n: number): EE { return n > 0 ? Effect.succeed(n) : Effect.fail("neg") }
export function parameter(e: ES): ES { return Effect.map(e, (s) => s + "!") }
export function local(n: string): Effect.Effect<string> {
  const e: ES = Effect.succeed(n)
  return e
}
export function again(n: string): Again { return Effect.succeed(n) }
export function generic(n: number): Generic<number> { return Effect.succeed(n) }
export function ofNum(n: number): OfNum { return Effect.succeed(n) }
export function far(n: string): Far { return Effect.succeed(n) }
export function field(r: Rec): ES { return r.run }
export function optionField(r: Rec): OS { return r.opt }
export function mayField(r: Rec): OS | undefined { return r.may }
export function nested(e: Nested): Nested { return e }
export function resultValue(r: RS): RS { return r }
export function optionValue(o: OS): OS { return o }
export function genericOption(o: GenericOption<number>): GenericOption<number> { return o }
export function members(o: Members): Members { return o }
export function present(o: Present): Present { return o }
export function list(os: readonly OS[]): readonly OS[] { return os }
export function callback(f: (e: ES) => ES, e: ES): ES { return f(e) }
export function ofOption(e: ES): Effect.Effect<OS> { return Effect.option(e) }

// Beside a nil: the option of the program is another one than the library's.
export function optional(o?: OS): boolean { return o === undefined }
export function nilable(o: OS | undefined): boolean { return o === undefined }
export function nilAlias(o: OU): boolean { return o === undefined }
export function nullAlias(r: RN): boolean { return r === null }
export function inPlace(o: Option.Option<string> | undefined): boolean { return o === undefined }

// A Promise is unwrapped at the same node.
export type P = Promise<string>
export async function promised(n: string): P { return n }

// The name of a type parameter is not the alias that shares it.
export function shadow<Num>(x: Num): Num { return x }
export function useShadow(): string { return shadow<string>("a") }

// An alias that is also a variant of a union: where the alias is named, the record is the alias's, not the variant's.
export type A = { readonly _tag: "A"; readonly v: number }
export type UA = A | { readonly _tag: "B"; readonly v: number }
export interface S { readonly _tag: string; readonly v: number }
export const isA = (s: S): s is A => s.v === 1
export function cast(s: S): A { return s as A }
