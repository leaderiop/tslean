import { Data, Effect } from "effect"
export class NotFound extends Data.TaggedError("NotFound")<{ readonly id: string }> {}
export class Denied extends Data.TaggedError("Denied")<{ readonly who: string; readonly level: number }> {}
const find = (id: string): Effect.Effect<number, NotFound> => id === "" ? Effect.fail(new NotFound({ id })) : Effect.succeed(id.length)
const allow = (n: number, who: string): Effect.Effect<number, Denied> => n > 3 ? Effect.fail(new Denied({ who, level: n })) : Effect.succeed(n)
export const run = (id: string, who: string): Effect.Effect<number, NotFound | Denied> => Effect.gen(function* () { const n = yield* find(id); return yield* allow(n, who) })
export const safe = (id: string, who: string): Effect.Effect<number, Denied> => Effect.catchTag(run(id, who), "NotFound", (e) => Effect.succeed(e.id.length - 1))
export const other = (id: string, who: string): Effect.Effect<number, NotFound> => Effect.catchTag(run(id, who), "Denied", (e: Denied) => Effect.succeed(e.level * 10))
export const inHandler = (id: string, who: string): Effect.Effect<number, Denied | NotFound> => Effect.catchTag(run(id, who), "NotFound", () => Effect.fail(new Denied({ who, level: 0 })))
/** the second catch sees what the first one fails with */
export const chain = (id: string, who: string): Effect.Effect<number, NotFound> => Effect.catchTag(inHandler(id, who), "Denied", (e) => Effect.succeed(e.level))
export const reverse = (id: string, who: string): Effect.Effect<number, NotFound> => Effect.catchTag(run(id, who), "Denied", () => find(""))
const runS = (id: string, who: string): Effect.Effect<string, NotFound | Denied> => Effect.map(run(id, who), (n) => `${n}`)
export const whoOf = (id: string, who: string): Effect.Effect<string, NotFound> => Effect.catchTag(runS(id, who), "Denied", (e) => Effect.succeed(e.who))
export const tagOf = (id: string): Effect.Effect<string> => Effect.catch(Effect.map(find(id), (n) => `${n}`), (e) => Effect.succeed(e._tag))
