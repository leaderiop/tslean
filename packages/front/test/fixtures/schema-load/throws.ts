// T-P6-802: what Effect refuses to make. Node does not load this file: it ends at the first constant. The test runs each of them alone.
import * as S from "effect/Schema"
import * as Getter from "effect/SchemaGetter"
import * as Transformation from "effect/SchemaTransformation"
import { Brand, Effect, Struct, Tuple, pipe } from "effect"
import { Bad } from "./enums.ts"

const both = { decode: Getter.passthrough(), encode: Getter.passthrough() } as never
const key = Effect.succeed("x") as never
const held = S.suspend(() => S.String)
const optional = S.optionalKey(S.String)
/** In a value it is a required string, encoded it may be absent. */
const maybe = S.String.pipe(S.encodeTo(S.optionalKey(S.String), both))
const A = S.TaggedStruct("A", {})
const B = S.TaggedStruct("B", { a: S.String })
class One extends S.TaggedClass<One>()("One", { a: S.String }) {}
class Same extends S.TaggedClass<Same>("Same")("One", { b: S.String }) {}
class Encoded extends S.Class<Encoded>("Encoded")({ a: S.Tuple([maybe, S.Number]) }) {}
const BIG = 1e999
const pair = <X extends S.Top, Y extends S.Top>(x: X, y: Y) => S.Tuple([x, y])

export const tuple = S.Tuple([S.optionalKey(S.String), S.Number])
export const tupleByName = S.Tuple([optional, S.Number])
export const tupleNotKnown = S.Tuple([S.optional(S.String), S.Number])
export const tupleSpread = S.Tuple([...S.Tuple([optional]).elements, S.Number])
export const tupleWithRest = S.TupleWithRest(S.Tuple([optional]), [S.String, S.Number])
export const restOptional = S.TupleWithRest(S.Tuple([]), [S.String, optional])
export const restEncoded = S.TupleWithRest(S.flip(S.Tuple([S.String]).pipe(S.decodeTo(S.Tuple([S.String]), both))) as never, [S.String])
export const recordKey = S.Record(held as never, S.String)
export const recordKeyObject = S.Record(S.Boolean as never, S.String)
export const recordOptionalKey = S.Record(S.String, optional)
export const structWithRestTwice = S.StructWithRest(S.Struct({ a: S.String }), [S.Record(S.Literal("a"), S.String)])
export const structWithRestEncoded = S.StructWithRest(S.Struct({ a: S.String }).pipe(S.encodeTo(S.Struct({}), both)), [S.Record(S.String, S.Unknown)])
export const structWithRestSuspend = S.StructWithRest(held as never, [S.Record(S.String, S.Unknown)])
export const mutable = S.mutable(held as never)
export const mutableEncoded = S.mutable(S.Array(S.String).pipe(S.encodeTo(S.String, both)))
export const literal = S.Literal(1e999)
export const literalByName = S.Literal(BIG)
export const literals = S.Literals([1, 1e999])
export const tag = S.tag(BIG)
export const tagDefaultOmit = S.tagDefaultOmit(BIG)
export const taggedStruct = S.TaggedStruct(BIG, {})
export const enumOf = S.Enum(Bad)
export const template = S.TemplateLiteral(["a", A as never])
export const templateEncoded = S.TemplateLiteral(["a", S.NumberFromString])
export const templateNumber = S.TemplateLiteral(["a", BIG])
export const templateSuspend = S.TemplateLiteral([held as never])
export const checked = held.check(S.makeFilter(() => true))
export const checkedInPipe = held.pipe(S.check(S.makeFilter(() => true)))
export const refined = held.pipe(S.refine((s): s is "a" => s === "a"))
export const fromBrand = held.pipe(S.fromBrand("N", Brand.check<string & Brand.Brand<"N">>(S.isMinLength(1))))
export const encodeKeys = S.Struct({ a: S.String, b: S.String }).pipe(S.encodeKeys({ a: "b" }))
export const sameTag = S.Union([A, S.TaggedStruct("A", { a: S.String })]).pipe(S.toTaggedUnion("_tag"))
export const noTag = S.Union([A, S.Struct({ _tag: S.String })]).pipe(S.toTaggedUnion("_tag") as never) as unknown as S.String
export const optionalTag = S.Union([A, S.Struct({ _tag: S.optionalKey(S.Literal("B")) })]).pipe(S.toTaggedUnion("_tag") as never) as unknown as S.String
export const otherTag = S.Union([A, B]).pipe(S.toTaggedUnion("kind" as "_tag"))
export const toEncoded = S.toEncoded(S.Tuple([maybe, S.Number]))
export const flip = S.flip(S.Struct({ a: S.Tuple([maybe, S.Number]) }))
export const encode = S.Tuple([maybe, S.Number]).pipe(S.encode(both))
export const decodingDefaultKey = S.Tuple([maybe, S.Number]).pipe(S.withDecodingDefaultKey(key))
export const decodingDefault = S.Tuple([maybe, S.Number]).pipe(S.withDecodingDefault(key))
export const toEncodedRecord = S.toEncoded(S.Record(S.String, maybe))
export const greaterThan = S.Number.check(S.isGreaterThan(BIG))
export const greaterThanOrEqual = S.Number.check(S.isGreaterThanOrEqualTo(1e999))
export const lessThan = S.Number.check(S.isLessThan(BIG))
export const lessThanOrEqual = S.Number.check(S.isLessThanOrEqualTo(BIG))
export const between = S.Number.check(S.isBetween({ minimum: 0, maximum: BIG }))
export const multipleOf = S.Number.check(S.isMultipleOf(0))
export const mapElements = S.Tuple([optional]).mapElements((e) => [...e, S.Number])
export const mapElementsByName = S.Tuple([optional]).mapElements(Tuple.appendElement(S.Number))
export const mapElementsOptional = S.Tuple([S.String, S.Number]).mapElements(Tuple.evolve([S.optionalKey]))
export const pick = S.Literals([1, 2]).pick([1e999 as 1])
export const transform = S.Literal("a").transform(1e999)
export const transformAll = S.Literals(["a", "b"]).transform([1, 1e999])
export const inFunction = pair(optional, S.Number)
export const inField = S.Struct({ a: S.Array(S.Tuple([optional, S.Number])) })
export const inPipe = pipe(optional, (s) => S.Tuple([s, S.Number]))
export const inArm = S.Union([S.String, 1 < 2 ? S.Tuple([optional, S.Number]) : S.Null])
export const inFields = S.Struct({ ...S.Struct({ a: S.Literal(1e999) }).fields, b: S.Number })
export const inElements = S.Tuple([...S.Tuple([S.Literal(1e999)]).elements, S.Number])
export const sameTagOfClasses = S.Union([One, Same]).pipe(S.toTaggedUnion("_tag"))
export const encodedClass = S.toEncoded(Encoded)
export const keysOfKeys = (S.Struct({ a: S.String }).pipe(S.encodeKeys({ a: "b" })) as never as S.Struct<{ a: S.String }>).pipe(S.encodeKeys({ a: "b" }))
export const keysWithRest = (S.StructWithRest(S.Struct({ a: S.String }), [S.Record(S.String, S.String)]) as never as S.Struct<{ a: S.String }>).pipe(S.encodeKeys({ a: "b" }))
export const fieldsOfABrand = (S.Struct({ a: S.String }).pipe(S.brand("B")) as never as S.Struct<{ a: S.String }>).pipe(S.fieldsAssign({ b: S.String }))
