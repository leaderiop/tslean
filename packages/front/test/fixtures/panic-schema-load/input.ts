// T-P6-802: schema constants, each beside one that Effect refuses to make or whose making runs hidden code. A lost answer of the checker never turns the second into the first.
import { pipe } from "effect"
import * as S from "effect/Schema"
import { away } from "./away.ts"
import * as Parts from "./away.ts"

enum Size { Small = "s", Large = "l" }
enum Odd { A = 1 / 0 }
const key = S.optionalKey(S.Number)
const held = S.suspend(() => S.String)
const shape = { a: S.String, key }
const word = (text: string) => S.Literal(text)
const pair = (first: S.Top) => S.Tuple([first, S.Number])
class Box extends S.Class<Box>("Box")({ a: S.String }) {}

export const named = S.Tuple([S.Number, key])
export const namedThrows = S.Tuple([key, S.Number])
export const short = S.Struct({ key })
export const ofShape = S.Struct(shape)
export const ofEnum = S.Enum(Size)
export const ofEnumThrows = S.Enum(Odd)
export const called = pair(S.String)
export const calledThrows = pair(key)
export const ofText = word("a")
export const checked = S.String.check(S.isMinLength(1))
export const checkedThrows = held.check(S.makeFilter(() => true))
export const ofClass = S.Struct({ box: Box })
export const piped = pipe(S.String, S.NullOr)
export const pipedThrows = pipe(held, S.check(S.makeFilter(() => true)))
export const infinite = S.Literal(Infinity)

const hidden: { readonly a: S.String } = { get a(): S.String { throw new Error("made while the module loads") } }
export const fromGetter = S.Struct({ a: hidden.a })
const written: S.Top[] = [S.String]
written.unshift(key)
export const fromWritten = S.Tuple(written)
export const ofSome = <K extends string>(text: K) => S.Literal(text)

// What the file writes, beside a local of the same name; a table that is only read, and the constants that a schema waits for.
const wide = { a: S.String }
;(wide as { a: unknown }).a = undefined
export const fromWide = S.Struct(wide)
const narrow = { a: S.String }
export const setLocal = (narrow: { a: number }): void => { narrow.a = 1 }
export const fromNarrow = S.Struct(narrow)
const entry = (status: number, schema: S.Top) => ({ status: status + 1, schema })
const table = { box: entry(1, S.TaggedStruct("Box", {})) }
export const statusOf = (): number => Math.max(table.box.status, 0)
export const fromTable = table.box.schema
const block = (status: number, schema: S.Top) => { const code = status + 1; return { code, schema } }
const refused = { box: block(1, S.TaggedStruct("Box", {})) }
export const fromRefused = refused.box.schema
enum Twice { A = "a" }
enum Twice { B = 1 / 0 }
export const ofTwice = S.Enum(Twice)
const day = 24 * 60
export const below = S.Number.check(S.isLessThan(day))
export const fromAway = S.Number.check(S.isLessThan(away))

// What a function is given, what it holds before its `return`, and a name of a namespace (T-P6-810).
const titled = <Q extends S.Top & { readonly Type: string }>(schema: Q) => { const title = "a"; const own = schema.annotate({ title }); return { title, schema: own } }
export const fromBody = titled(S.String).schema
export const fromBodyThrows = titled(null as never).schema
export const fromNamespace = S.Number.check(S.isLessThan(Parts.away))
const keyed = (key: "a" | "key") => S.Tuple([S.String, shape[key]])
export const byKey = keyed("key")
const opened = <Q extends S.Top & { readonly Type: string }>(schema: Q) => pipe(schema, S.NullOr)
export const fromPiped = opened(S.String)
export const fromPipedThrows = opened(null as never)
