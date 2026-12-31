/** Every shape that `uses.mjs` counts, once. Nothing runs it. */
declare namespace Effect {
  interface Effect<A, E = never> { readonly a: A; readonly e: E }
  const map: <A, B, E>(self: Effect<A, E>, f: (a: A) => B) => Effect<B, E>
  const succeed: <A>(a: A) => Effect<A>
}
type V = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly n: number }
interface Wide { readonly n: number; readonly z?: number }
const Schema = { make: (n: number): number => n }
export const t288 = Schema.make(3)
export const t230 = (s: string): number => { let n = 0; for (const c of s) n += c.length; return n }
export const t231 = (s: string): string[] => [...s]
export const t236 = "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
export const t249 = (op: (...ns: readonly number[]) => Effect.Effect<number>, ns: readonly number[]): Effect.Effect<number> => op(...ns)
export const t261 = (ns: readonly number[]): readonly number[] => ns.map(() => 1)
export const t290 = (xs: readonly string[]): string => xs["join"](",")
export const t338 = (k: "a" | "b"): V => ({ k, n: 1 })
export const t339 = (x: "a" | "b"): string => JSON.stringify(x)
export const t342 = (o: { readonly n: number; readonly q: string }): Effect.Effect<Wide> => Effect.succeed<Wide>(o)
const half = (n: number): number => n / 2
export const t343name = (e: Effect.Effect<number>): Effect.Effect<number> => Effect.map(e, half)
export const t343block = (e: Effect.Effect<number>): Effect.Effect<number> => Effect.map(e, (n) => { return n + 1 })
export const t346 = (n: number, x: boolean): V => ({ n, ...(x ? { k: "a" } : { k: "b" }) })
export const t347both = (o: { readonly n: number }, x: boolean) => ({ ...o, ...(x ? { ok: x } : { ok: false }) })
export const t347later = (o: { readonly n: number }, p: { readonly m: number }) => ({ ...o, ...p })
export const t355 = (n: number): number[] => { const o = { length: n }; return Array.from(o, () => 0) }
export const t356 = (s: string): number => s.match(/a/g)?.length ?? 0
export const t695 = (k: number): void => { (globalThis as any)[k] = 1 }
const same = <U>(v: U): U => v
export const e122 = <T>(v: T): T => same(v)
export const e103 = <T>(o: { readonly f?: T }, d: T): T => { if (o.f === undefined) return d; const f = o.f; return f }
export const e103or = <T>(t: T, d: string): T | string => t ?? d
