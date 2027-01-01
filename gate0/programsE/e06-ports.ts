import { Context, Effect } from "effect"
export interface StoreService { get(k: string): Effect.Effect<number, "Missing">; put(k: string, v: number): Effect.Effect<boolean> }
export const Store = Context.Service<StoreService>("Store")
export const move = (a: string, b: string): Effect.Effect<number, "Missing", StoreService> => Effect.gen(function* () { const s = yield* Store; const v = yield* s.get(a); yield* s.put(b, v); return v })
export const readTwice = (a: string): Effect.Effect<boolean, "Missing", StoreService> => Effect.gen(function* () { const s = yield* Store; const v = yield* s.get(a); const w = yield* s.get(a); return v === w })
export const noPut = (a: string): Effect.Effect<number, never, StoreService> => Effect.gen(function* () { const s = yield* Store; return yield* Effect.catch(s.get(a), () => Effect.succeed(0)) })
export const putOnly = (a: string): Effect.Effect<boolean, never, StoreService> => Effect.gen(function* () { const s = yield* Store; return yield* s.put(a, 1) })
