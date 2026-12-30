// T-P6-742: every way to write a function or a delayed computation that reads a local which is written later. At 1, Node gives
// 50 or 51 where the note of the row says no other value: what the local holds when the closure RUNS.
import { Effect, Fiber } from "effect"
type E = Effect.Effect<number>
declare function keep(f: () => number): number

// The generator of `Effect.gen`.
export const readLate = (v: number): E => { let n = v; const e = Effect.gen(function* () { return n }); n = 50; return e }
export const parameter = (v: number): E => { const e = Effect.gen(function* () { return v }); v = v + 50; return e }
export const loopVariable = (v: number): E => { let e: E = Effect.succeed(0); for (let i = 0; i < 3; i++) { if (i === 0) e = Effect.gen(function* () { return i }); i = i + v } return e }
export const outsideLoop = (v: number): E => { let n = 0; let e: E = Effect.succeed(0); for (const x of [v, 7]) { n = n + x; if (x === v) e = Effect.gen(function* () { return n }) } return e }
export const object = (v: number): E => { let o = { a: v }; const e = Effect.gen(function* () { return o.a }); o = { a: 50 }; return e }
export const inBranch = (v: number): E => { let n = v; const e = Effect.gen(function* () { if (v > 0) { return n } return 0 }); if (v > 1) n = 50; return e }
export const nestedLater = (v: number): E => Effect.gen(function* () { let t = v; const e = Effect.gen(function* () { return t }); t = 50; const r = yield* e; return r })
export const deep = (v: number): E => Effect.gen(function* () { let t = v; const e = yield* Effect.gen(function* () { return Effect.gen(function* () { return t }) }); t = 50; const r = yield* e; return r })
export const forked = (v: number): E => Effect.gen(function* () { let t = v; const f = yield* Effect.forkChild(Effect.gen(function* () { return t })); t = 50; const r = yield* Fiber.join(f); return r })
export const piped = (v: number): E => Effect.gen(function* () { let t = v; const e = Effect.gen(function* () { return t }).pipe(Effect.map((k) => k + 1)); t = 50; const r = yield* e; return r })
export const writes = (v: number): E => { let n = v; return Effect.gen(function* () { n = n + 1; return n }) }
export const writesInPlace = (v: number): E => Effect.gen(function* () { let t = v; const a = yield* Effect.gen(function* () { t = 9; return 1 }); return a + t })
export const inPlaceMap = (v: number): E => Effect.gen(function* () { let t = v; const a = yield* Effect.map(Effect.gen(function* () { return t }), (k) => k + 1); t = 50; return a + t })

// The other forms.
export const eSync = (v: number): E => { let n = v; const e = Effect.sync(() => n); n = 50; return e }
export const eSuspend = (v: number): E => { let n = v; const e = Effect.suspend(() => Effect.succeed(n)); n = 50; return e }
export const ePromise = (v: number): E => { let n = v; const e = Effect.promise(() => Promise.resolve(n)); n = 50; return e }
export const eTry = (v: number): Effect.Effect<number, string> => { let n = v; const e = Effect.try({ try: () => n, catch: () => "x" }); n = 50; return e }
export const eMap = (v: number): E => { let n = v; const e = Effect.map(Effect.succeed(1), () => n); n = 50; return e }
export const eFlat = (v: number): E => { let n = v; const e = Effect.flatMap(Effect.succeed(1), () => Effect.succeed(n)); n = 50; return e }
export const eGenThis = (v: number): E => { let n = v; const e = Effect.gen({ self: { a: 1 } }, function* () { return n }); n = 50; return e }
export const eFn = (v: number): E => { let n = v; const f = Effect.fn(function* (k: number) { return n + k }); n = 50; return f(0) }
export const eFnName = (v: number): E => { let n = v; const f = Effect.fn("x")(function* (k: number) { return n + k }); n = 50; return f(0) }
export const generator = (v: number): number => { let n = v; const g = function* () { yield n }; n = 50; for (const x of g()) return x; return 0 }
export const asyncArrow = async (v: number): Promise<number> => { let n = v; const f = async (): Promise<number> => n; n = 50; return await f() }
export const asyncIife = async (v: number): Promise<number> => { let n = v; const p = (async (): Promise<number> => { await Promise.resolve(0); return n })(); n = 50; return await p }
export const promiseThen = async (v: number): Promise<number> => { let n = v; const p = Promise.resolve(1).then(() => n); n = 50; return await p }
export const method = (v: number): number => { let n = v; const o = { get(): number { return n } }; n = 50; return o.get() }
export const getter = (v: number): number => { let n = v; const o = { get a(): number { return n } }; n = 50; return o.a }
export const arrowField = (v: number): number => { let n = v; const o = { get: (): number => n }; n = 50; const g = o.get; return g() }
export const shorthand = (v: number): number => { let n = v; const f = () => ({ n }); n = 50; return f().n }
export const classExpr = (v: number): number => { let n = v; const C = class { get(): number { return n } }; n = 50; return new C().get() }
export const classField = (v: number): number => { let n = v; class C { readonly a: number = n }; n = 50; return new C().a }
export const hoisted = (v: number): number => { let n = v; function g(): number { return n } n = 50; return g() }
export const fnExpr = (v: number): number => { let n = v; const g = function (): number { return n }; n = 50; return g() }
export const fnExprNamed = (v: number): number => { let n = v; const g = function h(k: number): number { return k > 0 ? h(k - 1) : n }; n = 50; return g(1) }
export const defaulted = (v: number): number => { let n = v; const g = (k: number = n): number => k; n = 50; return g() }
export const patternDefault = (v: number): number => { let n = v; const g = ({ k = n }: { k?: number }): number => k; n = 50; return g({}) }
export const nestedLambda = (v: number): number => { let n = v; const f = () => () => n; n = 50; const g = f(); return g() }
export const curriedInPlace = (v: number): number => { let n = v; const f = [1].map(() => () => n); n = 50; const g = f[0]; return g === undefined ? 0 : g() }
export const mapEach = (v: number): number => { let n = v; new Map([[1, 2]]).forEach(() => { n = 50 }); return n }
export const spreadCall = (v: number): number => { let n = v; const f = (...xs: readonly number[]): number => n; const r = f(1); n = 50; return f(2) + r }
export const caughtLocal = (v: number): number => { let f = (): number => 0; try { throw v } catch (e) { f = (): number => (e === v ? 1 : 2) } return f() }
export const swapped = (v: number): number => { let a = v; let b = 9; const f = (): number => a; [a, b] = [b, a]; return f() + b }
export const nullish = (v: number): number => { let a: number | undefined = undefined; const f = (): number => a ?? 0; a ??= v; return f() }
export const forOfHead = (v: number): number => { let a = 0; const f = (): number => a; for (a of [v, 3]) { } return f() }
export const withoutValue = (v: number): number => { let a: number; const f = (): number => a; a = v; return f() }
export const external = (v: number): number => { let n = v; const r = keep(() => n); n = 50; return r }
