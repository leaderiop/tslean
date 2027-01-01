// T-P6-802: schema constants, each beside one that Effect refuses to make or whose making runs hidden code. A lost answer of the checker never turns the second into the first.
import { pipe } from "effect"
import * as S from "effect/Schema"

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
