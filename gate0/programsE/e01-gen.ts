import { Effect } from "effect"
type Err = "Neg" | "Big" | "Odd"
const pos = (n: number): Effect.Effect<number, "Neg"> => (n < 0 ? Effect.fail("Neg") : Effect.succeed(n))
const big: "Big" = "Big"
const odd: "Odd" = "Odd"
const small = (n: number): Effect.Effect<number, "Big"> => Effect.gen(function* () { if (n > 100) return yield* Effect.fail(big); return n })
export const both = (a: number, b: number): Effect.Effect<number, Err> => Effect.gen(function* () { const x = yield* pos(a); const y = yield* small(b); return x + y })
/** the first failure wins */
export const order = (a: number): Effect.Effect<number, Err> => Effect.gen(function* () { const y = yield* small(a); const x = yield* pos(a); return x - y })
export const loop = (xs: readonly number[]): Effect.Effect<number, "Neg"> => Effect.gen(function* () { let s = 0; for (const x of xs) { s += yield* pos(x) } return s })
export const early = (xs: readonly number[]): Effect.Effect<number, "Neg"> => Effect.gen(function* () { for (const x of xs) { if (x === 0) return 0; yield* pos(x) } return 1 })
/** the left operand is read before the effect runs */
export const leftFirst = (n: number): Effect.Effect<number> => Effect.gen(function* () { let s = n; s += yield* Effect.gen(function* () { return 1 }); return s * 10 + n })
export const letAcross = (n: number): Effect.Effect<readonly number[]> => Effect.gen(function* () { const out: number[] = []; out.push(n); const k = yield* Effect.succeed(out.length); out.push(k); return out })
export const whileE = (n: number): Effect.Effect<number, "Big"> => Effect.gen(function* () { let i = 0; while (i < n && i < 20) { i = (yield* small(i)) + 1 } return i })
export const nested = (n: number): Effect.Effect<number, Err> => Effect.gen(function* () { const r = yield* Effect.gen(function* () { const a = yield* pos(n); return a + 1 }); return yield* small(r) })
export const unused = (n: number): Effect.Effect<number, Err> => Effect.gen(function* () { const e = pos(n); return n })
export const twice = (n: number): Effect.Effect<number, Err> => Effect.gen(function* () { const e = pos(n); const a = yield* e; const b = yield* e; return a + b })
export const cond = (b: boolean, n: number): Effect.Effect<number, Err> => Effect.gen(function* () { const v = b ? yield* pos(n) : yield* small(n); return v })
export const andE = (b: boolean, n: number): Effect.Effect<boolean, Err> => Effect.gen(function* () { return b && (yield* pos(n)) > 3 })
export const failIn = (n: number): Effect.Effect<string, Err> => Effect.gen(function* () { if (n % 2 === 1) { yield* Effect.fail(odd) } return "even" })
export const undef = (n: number): Effect.Effect<number | undefined> => Effect.gen(function* () { return n > 0 ? n : undefined })
export const vd = (n: number): Effect.Effect<void, "Neg"> => Effect.gen(function* () { yield* pos(n) })
