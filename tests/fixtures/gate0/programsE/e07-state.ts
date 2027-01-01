import { Effect } from "effect"
const no: "no" = "no"
const ea: "a" = "a"
const eb: "b" = "b"
/** an Effect is run twice: what its body changes outside itself is seen by the second run */
const counter = (): Effect.Effect<number> => { const out: number[] = []; return Effect.gen(function* () { out.push(1); return out.length }) }
export const ranTwice = (): Effect.Effect<number> => Effect.gen(function* () { const e = counter(); const a = yield* e; const b = yield* e; return a * 10 + b })
const countLet = (): Effect.Effect<number> => { let n = 0; return Effect.sync(() => { n += 1; return n }) }
export const ranTwiceLet = (): Effect.Effect<number> => Effect.gen(function* () { const e = countLet(); const a = yield* e; const b = yield* e; return a * 10 + b })
export const inside = (): Effect.Effect<number> => Effect.gen(function* () { const e = Effect.gen(function* () { const out: number[] = []; out.push(1); return out.length }); const a = yield* e; const b = yield* e; return a * 10 + b })
/** the arguments are read when the Effect is made, the body when it runs */
export const made = (n: number): Effect.Effect<number> => Effect.gen(function* () { let k = n; const e = Effect.succeed(k); k = k + 1; const a = yield* e; return a * 10 + k })
export const madeGen = (n: number): Effect.Effect<number> => Effect.gen(function* () { let k = n; const e = Effect.gen(function* () { return k }); k = k + 1; const a = yield* e; return a * 10 + k })
export const madeSync = (n: number): Effect.Effect<number> => Effect.gen(function* () { const xs = [n]; const e = Effect.sync(() => xs.length); xs.push(1); return yield* e })
export const listInGen = (n: number): Effect.Effect<number> => Effect.gen(function* () { const xs = [n]; const e = Effect.gen(function* () { xs.push(0); return xs.length }); yield* e; yield* e; return xs.length })
const boom = (n: number): number => { if (n > 1) throw new Error("boom"); return n }
/** thrown while the Effect is made, or while it runs */
export const atMaking = (n: number): Effect.Effect<number> => Effect.succeed(boom(n))
export const atRunning = (n: number): Effect.Effect<number> => Effect.sync(() => boom(n))
export const inGen = (n: number): Effect.Effect<number> => Effect.gen(function* () { return boom(n) })
/** a defect is not a failure */
export const notCaught = (n: number): Effect.Effect<number> => Effect.catch(Effect.gen(function* () { const b = boom(n); if (b < 0) return yield* Effect.fail("neg"); return b }), () => Effect.succeed(-9))
export const tried = (n: number): Effect.Effect<number> => Effect.gen(function* () { try { return boom(n) } catch { return -1 } })
export const triedYield = (n: number): Effect.Effect<number, "no"> => Effect.gen(function* () { try { if (n > 0) return yield* Effect.fail(no); return n } finally { void 0 } })
export const triedFail = (n: number): Effect.Effect<number> => Effect.gen(function* () { try { return yield* Effect.flatMap(Effect.succeed(n), (x) => Effect.succeed(boom(x))) } catch { return -1 } })
export const all2 = (n: number): Effect.Effect<readonly [number, number], "a" | "b"> => Effect.all([n > 0 ? Effect.fail(ea) : Effect.succeed(1), n > 1 ? Effect.fail(eb) : Effect.succeed(2)])
