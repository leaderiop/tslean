// T-P6-805: effect 4.0.0-rc.117 and 4.1.2 make each of these, and 4.2.3 throws: two literals of the key name one property.
import * as S from "effect/Schema"

const ONE = 1

export const numberAndText = S.Record(S.Literals([1, "1"]), S.String)
export const textAndNumber = S.Record(S.Literals(["1", 1]), S.String)
export const byName = S.Record(S.Literals([ONE, "1"]), S.String)
export const zero = S.Record(S.Literals([0, "0"]), S.String)
export const negativeZero = S.Record(S.Literals([-0, "0"]), S.String)
export const large = S.Record(S.Literals([1e21, "1e+21"]), S.String)
export const fraction = S.Record(S.Literals([0.1, "0.1"]), S.String)
export const ofAUnion = S.Record(S.Union([S.Literal(1), S.Literal("1")]), S.String)
export const ofUnionsBelow = S.Record(S.Union([S.Literals([2, 1]), S.Union([S.Literal("1")])]), S.String)
export const annotated = S.Record(S.Literals([1, "1"]).annotate({ title: "x" }), S.String)
export const branded = S.Record(S.Literals([1, "1"]).pipe(S.brand("K")), S.String)
export const spread = S.Record(S.Literals([...([1] as const), "1"]), S.String)
export const restWithNumber = S.StructWithRest(S.Struct({ 1: S.String }), [S.Record(S.Literal(1), S.String)])
export const restTwice = S.StructWithRest(S.Struct({}), [S.Record(S.Literal(1), S.String), S.Record(S.Literal("1"), S.String)])
export const besideTemplate = S.Record(S.Union([S.Literal(1), S.Literal("1"), S.TemplateLiteral(["k", S.String])]), S.String)
export const inAListBesideTemplate = S.Record(S.Union([S.Literals([1, "1"]), S.TemplateLiteral(["k", S.String])]), S.String)
export const besideText = S.Record(S.Union([S.String, S.Literals([1, "1"])]), S.String)
export const besideSymbol = S.Record(S.Union([S.Symbol, S.Literals([1, "1"])]), S.String)
export const besideNumber = S.Record(S.Union([S.Number, S.Literals([0, "0"])]), S.String)
export const templateBelow = S.Record(S.Union([S.Union([S.Literal(1), S.TemplateLiteral(["k", S.String])]), S.Literal("1")]), S.String)
