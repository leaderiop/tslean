import { Option, Result, Schema, pipe } from "effect"
export const some = (n: number): Option.Option<number> => (n > 0 ? Option.some(n) : Option.none())
export const isS = (o: Option.Option<number>): boolean => o._tag === "Some"
export const isN = (o: Option.Option<number>): string => { switch (o._tag) { case "Some": return "s"; case "None": return "n" } }
export const val = (o: Option.Option<number>): number => (o._tag === "Some" ? o.value : 0)
export const getOr = (o: Option.Option<number>): number => Option.getOrElse(o, () => 7)
export const mapO = (o: Option.Option<number>): Option.Option<number> => Option.map(o, (x) => x + 1)
export const isSome = (o: Option.Option<number>): boolean => Option.isSome(o)
export const sameO = (a: Option.Option<number>, b: Option.Option<number>): boolean => a === b
export const okR = (n: number): Result.Result<number, string> => (n > 0 ? Result.succeed(n) : Result.fail("neg"))
export const tagR = (r: Result.Result<number, string>): string => r._tag
export const piped = (n: number): number => pipe(n, (x) => x + 1, (x) => x * 2)
export const Id = Schema.String.pipe(Schema.brand("Id"))
export type Id = typeof Id.Type
export const idLen = (i: Id): number => i.length
export const User = Schema.Struct({ id: Schema.String, age: Schema.Number, nick: Schema.optionalKey(Schema.String), tags: Schema.Array(Schema.String) })
export type User = typeof User.Type
export const label = (u: User): string => `${u.id}:${u.nick ?? "-"}:${u.tags.length}`
export const older = (u: User): User => ({ ...u, age: u.age + 1 })
export const hasNick = (u: User): boolean => "nick" in u
const Even = Schema.String.check(Schema.isPattern(/^[a-z]+$/))
export type Even = typeof Even.Type
export const evenLen = (e: Even): boolean => e.length > 0
