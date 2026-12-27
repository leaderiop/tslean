import { Effect, type Option, type Result } from "effect"

/** T-P6-237: functions that name a type of `effect` by an alias, run in Node and in Lean. */
export type ES = Effect.Effect<string>
export type EE = Effect.Effect<number, string>
export type Generic<A> = Effect.Effect<A, string>
export type OS = Option.Option<string>
export type RS = Result.Result<string, number>
export type Rec = { readonly run: ES }
export type Num = number

export function result(n: string): ES { return Effect.succeed(n) }
export function withError(n: number): EE { return n > 0 ? Effect.succeed(n) : Effect.fail("neg") }
export function parameter(e: ES): ES { return Effect.map(e, (s) => s + "!") }
export function viaLocal(n: string): ES {
  const e: ES = Effect.succeed(n)
  return parameter(e)
}
export function field(n: string): ES {
  const r: Rec = { run: Effect.succeed(n) }
  return r.run
}
export function generic(n: number): Generic<number> { return n > 0 ? Effect.succeed(n + 1) : Effect.fail("low") }

export function orElse(o: OS | undefined, p: OS): OS { return o ?? p }
export function absent(o?: OS): boolean { return o === undefined }
export function notNull(o: OS | null, p: OS): OS {
  if (o === null) return p
  return o
}
export function first(os: readonly OS[]): OS | undefined { return os[0] }
export function nullResult(r: RS | null, p: RS): RS { return r ?? p }

export function shadow<Num>(x: Num): Num { return x }
export function useShadow(s: string): string { return shadow<string>(s) }

// A failure whose record leaves its constant out, where the channel is declared at an interface, which holds it (T-P6-279).
export interface Err { readonly _tag: "Err"; readonly n: number }
const failure = (n: number): { readonly _tag: "Err"; readonly n: number } => ({ _tag: "Err", n })
export function failed(n: number): Effect.Effect<number, Err> { return Effect.fail(failure(n)) }
