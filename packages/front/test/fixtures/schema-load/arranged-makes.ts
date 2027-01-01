// T-P6-806: both releases of Effect make each of these, and the type of each text is the text.
import { Array as Arr, Function as Fn, Option as Opt, String as Str } from "effect"
import * as S from "effect/Schema"

const LIMIT = 60 * 60

export const limits = S.String.check(S.isMinLength(0), S.isMaxLength(LIMIT), S.isMinLength(-1), S.isMaxLength(1.5))
export const sizes = S.Any.check(S.isMinSize(1), S.isMaxSize(2), S.isMinProperties(1), S.isMaxProperties(2))
export const between = S.Any.check(S.isLengthBetween(1, 2), S.isSizeBetween(1, LIMIT), S.isPropertiesLengthBetween(0, 1))
export const limitInPipe = S.String.check(Fn.pipe(3, S.isMaxLength))
export const camel = S.Literal(Str.snakeToCamel("first_name"))
export const camelEdges = S.Literals([Str.snakeToCamel(""), Str.snakeToCamel("_a"), Str.snakeToCamel("a__b"), Str.snakeToCamel("___")])
export const camelEach = S.Literals(Arr.map(["first_name", "last_name"], Str.snakeToCamel))
export const snake = S.Literal(Str.camelToSnake("firstName"))
export const capital = S.Literals([Str.capitalize("ab"), Str.capitalize("\u00e9t\u00e9"), Str.capitalize("\u00dfa"), Str.capitalize(""), Str.uncapitalize("AB")])
export const capitalRest = S.Literals([Str.capitalize("a \u2014 b"), Str.uncapitalize("Go \u{1f600}"), Str.capitalize("a\ud801")])
export const titleRest = S.String.annotate({ title: Str.capitalize("go \u{1f600}") })
export const cases = S.Literals([Str.toUpperCase("a\u00df"), Str.toLowerCase("\u00c9T"), Str.trim(" a\n"), Str.trim(Str.capitalize("ab "))])
export const inPipe = S.Literal(Fn.pipe("ab ", Str.trim, Str.capitalize))
export const inFlow = S.Literal(Fn.flow(Str.trim, Str.capitalize)("ab "))
export const title = S.String.annotate({ title: Str.capitalize("name") })
export const joined = S.Literal(Str.concat("a", "b"))
export const key = S.Struct({ [Str.snakeToCamel("a_b")]: S.String })
export const range = S.Number.annotate({ examples: Arr.range(1, 3) })
export const handed = S.String.annotate({ note: Opt.map(Opt.some("aB"), Str.camelToSnake) })
export const spread = S.String.check(S.isMaxLength(...([3] as const)))
export const otherKeys = S.Record(S.Literals([Str.snakeToCamel("a_b"), "a_b", Str.capitalize("ab"), "ab", Str.toUpperCase("ab"), Str.trim(" c "), " c "]), S.String)
