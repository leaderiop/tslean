// T-P6-288: schemas of Effect, under each name that a program can give the module or its members.
import { Schema } from "effect"
import { Schema as Sx } from "effect"
import * as Effects from "effect"
import * as S from "effect/Schema"
import { Struct, Number as Num, brand } from "effect/Schema"
import { Handed, Shape, Text, Whole } from "./through.ts"

export const named = Schema.Struct({ a: Schema.Number })
export const renamed = Sx.Struct({ a: Sx.Number })
export const ofAll = Effects.Schema.Struct({ a: Effects.Schema.Number })
export const ofModule = S.Struct({ a: S.Number })
export const ofMember = Struct({ a: Num })
export const handed = Handed.Struct({ a: Handed.Number })
export const whole = Whole.Struct({ a: Whole.Number })
export const shape = Shape({ a: Text })
export const byKey = Schema["Struct"]({ a: Schema.Number })

export const noCall = Schema.String
export const noCallRenamed = S.String
export const chain = Schema.Struct({ a: Schema.Number }).annotate({ title: "chain" })
export const chainRenamed = S.Struct({ a: S.Number }).annotate({ title: "chain" })
export const checked = S.String.check(S.isPattern(/^[a-z]+$/))
export const piped = S.String.pipe(brand("Piped"))
export const ofConstant = named.annotate({ title: "a constant" })
export const same = named
export const declared: S.Schema<string> = S.String
export const inBrackets = (S.Struct({ a: S.Number }))
export const satisfied = S.Struct({ a: S.Number }) satisfies S.Top
export const callOfCall = S.declareConstructor<number, number>()([], () => (input) => undefined as never)

/** No schema: the value is one that the program uses, so each is refused with a code at its own declaration. */
export const isNamed = Schema.is(Schema.String)
export const isRenamed = S.is(S.String)
export const decoded = Schema.decodeUnknownSync(Schema.Number)(3)
export const truth = Schema.isSchema(3)
export const ofTags = S.Union([S.TaggedStruct("A", { a: S.Number }), S.TaggedStruct("B", {})]).pipe(S.toTaggedUnion("_tag"))
export const withMore = Object.assign(S.Struct({ a: S.Number }), { more: 3 })
export const spread = { ...S.String, more: 3 }

export type Named = typeof named.Type
export type Renamed = typeof renamed.Type
export type OfMember = typeof ofMember.Type
export type Chain = typeof chainRenamed.Type
export const readNamed = (x: Named): number => x.a
export const readRenamed = (x: Renamed): number => x.a
export const readOfMember = (x: OfMember): number => x.a
export const readChain = (x: Chain): number => x.a
