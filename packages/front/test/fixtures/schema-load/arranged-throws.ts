// T-P6-806: Effect 4.0.0-rc.117 throws for each of these: after the last underscore stands no letter, the list is too long, or a text that it gives is a key twice.
import { Array as Arr, Function as Fn, Option as Opt, String as Str } from "effect"
import * as S from "effect/Schema"

const shape = { a: S.String } as const

export const camel = S.Literal(Str.snakeToCamel("a_"))
export const camelTwo = S.Literal(Str.snakeToCamel("__"))
export const camelTitle = S.String.annotate({ title: Str.snakeToCamel("a_") })
export const camelInPipe = S.Literal(Fn.pipe("a_", Str.snakeToCamel))
export const camelInFlow = S.Literal(Fn.flow(Str.trim, Str.snakeToCamel)("a_ "))
export const camelEach = S.Literals(Arr.map(["a", "b_"], Str.snakeToCamel))
export const camelKey = S.Struct({ [Str.snakeToCamel("a_")]: S.String })
export const camelMember = S.Struct({ a: shape[Str.snakeToCamel("a_") as "a"] })
export const camelSpread = S.Literal(Str.snakeToCamel(...(["a_"] as const)))
export const range = S.Number.annotate({ examples: Arr.range(1, Infinity) })
export const rangeLong = S.Number.annotate({ examples: Arr.range(1, 1_099_511_627_776) })
export const rangeSpread = S.Number.annotate({ examples: Arr.range(...([1, Infinity] as const)) })
export const camelHanded = S.String.annotate({ note: Opt.map(Opt.some("a_"), Str.snakeToCamel) })
export const sameCamel = S.Record(S.Literals([Str.snakeToCamel("a_b"), "aB"]), S.String)
export const sameCapital = S.Record(S.Literals([Str.capitalize("ab"), "Ab"]), S.String)
export const sameUncapital = S.Record(S.Literals([Str.uncapitalize("AB"), "aB"]), S.String)
export const sameUpper = S.Record(S.Literals([Str.toUpperCase("a\u00df"), "ASS"]), S.String)
export const sameLower = S.Record(S.Literals([Str.toLowerCase("AB"), "ab"]), S.String)
export const sameTrim = S.Record(S.Literals([Str.trim(" a\n"), "a"]), S.String)
