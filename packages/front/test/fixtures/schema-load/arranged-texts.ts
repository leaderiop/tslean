// T-P6-806: Effect makes each of these, and the schema takes another text than its type says: in one release, in both, or as the tables of letters of Node are.
import { Array as Arr, Function as Fn, String as Str } from "effect"
import * as S from "effect/Schema"

export const capitalPair = S.Literal(Str.capitalize("\u{10428}x"))
export const uncapitalPair = S.Literal(Str.uncapitalize("\u{10400}X"))
export const capitalNew = S.Literal(Str.capitalize("\u0264b"))
export const upperNew = S.Literal(Str.toUpperCase("\u019b"))
export const lowerNew = S.Literal(Str.toLowerCase("\ua7dc"))
export const trimNoBreak = S.Literal(Str.trim("\u00a0a"))
export const trimMark = S.Literal(Str.trim("a\ufeff"))
export const trimFeed = S.Literal(Str.trim("\fa"))
export const inPipe = S.Literal(Fn.pipe("\u00a0a", Str.trim))
export const inFlow = S.Literal(Fn.flow(Str.toUpperCase, Str.trim)("\u00a0a"))
export const each = S.Literals(Arr.map(["\u00a0a"], Str.trim))
export const key = S.Struct({ [Str.trim("\u00a0a")]: S.String })
