// T-P6-742: generators that read a local around them and see what JavaScript sees: the local is not written afterwards, or the effect
// runs to its end where it stands (`yield* Effect.gen(…)`), before the next statement.
import { Effect } from "effect"
type E = Effect.Effect<number>

export const before = (v: number): E => { let n = v; n = n + 1; return Effect.gen(function* () { return n }) }
export const ownLocal = (v: number): E => Effect.gen(function* () { let t = v; t = t + 1; return t })
export const inPlace = (v: number): E => Effect.gen(function* () { let t = v; const a = yield* Effect.gen(function* () { return t }); t = 50; return a + t })
export const inPlaceLoop = (v: number): E => Effect.gen(function* () { let t = v; for (const x of [1, 2]) { const a = yield* Effect.gen(function* () { return t }); t = t + a + x } return t })
export const inPlaceBranch = (v: number): E => Effect.gen(function* () { let t = v; let r = 0; if (v > 1) { r = yield* (Effect.gen(function* () { return t })) } else { t = 3 } t = t + r; return t })
export const inPlaceArg = (v: number): E => Effect.gen(function* () { let t = v; const o = [yield* Effect.gen(function* () { return t }), 1]; t = 50; return o.length + t })
export const inPlaceWhile = (v: number): E => Effect.gen(function* () { let t = v; while (t < 9) { t = t + (yield* Effect.gen(function* () { return t })) } return t })
export const inPlaceTwice = (v: number): E => Effect.gen(function* () { let t = v; const e = Effect.gen(function* () { let u = 1; const a = yield* Effect.gen(function* () { return u }); u = 4; return a + u }); t = 5; const x = yield* e; const y = yield* e; return x * 10 + y + t })
