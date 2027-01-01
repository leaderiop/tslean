// T-P6-810: a function of Effect that is given another value than the one it needs, behind a type assertion. Node does not make one of them.
import { Array as Arr, Effect, Option as Opt, Struct } from "effect"
import * as S from "effect/Schema"
import * as Parts from "./parts.ts"
const both = S.Struct({ a: S.String })
const isOn = true
const either = (isOn ? { a: 1 } : { b: 2 }) as unknown as string
const givesEither = () => (isOn ? { a: 1 } : { b: 2 }) as unknown as string
const again = givesEither() as string
const third = (again) as unknown as string
const inAList = [isOn ? { a: 1 } : { b: 2 }] as unknown as readonly [string]
const holdsEither = { p: isOn ? { a: 1 } : { b: 2 } } as unknown as { readonly p: string }
const asText = S.String as unknown as { readonly p: string }
const empty = {} as { readonly p: bigint; readonly toString: bigint }
const other = { a: 1 } as unknown as { readonly p: bigint }
const bigs = [1n] as unknown as readonly [bigint, bigint]
const none: { readonly check?: ReturnType<typeof S.isInt> } = {}
const give = (schema: S.String) => S.Number
export const fieldIsACheck = S.Struct({ a: S.isMinLength(1) as never })
export const fieldIsAnEffect = S.Struct({ a: Effect.void as never })
export const checkIsNull = S.String.check(null as never).annotate({ title: "a" })
export const checkIsANumber = S.String.check(5 as never).annotate({ title: "a" })
export const caseIsNull = S.TaggedUnion({ A: { a: null } } as never)
export const caseIsACheck = S.TaggedUnion({ A: { a: S.isMinLength(1) } } as never)
export const optionOfNull = S.Option(null as never)
export const resultOfAnObject = S.Result(S.String, {} as never)
export const mapOfOne = S.ReadonlyMap(S.String, {} as never)
export const parameterIsNull = S.declareConstructor<string, string>()([null as never], () => () => Opt.none() as never, {})
export const requiredOfAText = S.required(S.String as never)
export const requiredOfAKey = S.required(S.optionalKey(S.String) as never)
export const keyOfAText = S.Struct({ a: S.requiredKey(S.String as never) })
export const readonlyOfAText = S.Struct({ a: S.readonlyKey(S.String as never) })
export const keyOfAnAnnotated = S.Struct({ a: S.requiredKey(S.String.annotate({ title: "a" }) as never) })
export const keyOfABrand = S.Struct({ a: S.requiredKey(S.optionalKey(S.String).pipe(S.encodeTo(S.String)) as never) })
export const brandOfNull = S.String.pipe(S.fromBrand("N", null as never))
export const patternIsNull = S.String.check(S.isPattern(null as never))
export const startIsNull = S.String.check(S.isStartsWith((isOn ? null : "a") as never))
export const endIsANumber = S.String.check(S.isEndsWith(5 as never))
export const textIsABoolean = S.String.check(S.isIncludes(isOn as never))
export const boundIsNull = S.BigInt.check(S.isGreaterThanBigInt(null as never))
export const boundIsMissing = S.BigInt.check(S.isBetweenBigInt({ minimum: 0n } as never))
export const numberIsNoNumber = S.Literal(isOn ? Infinity : 1)
export const mapsByAText = S.Union(Arr.map([] as readonly S.String[], "a" as never) as never)
const later = async (schema: S.String) => schema
export const mapsToAPromise = S.Union(Arr.map([S.String], async (schema) => schema) as never)
export const mapsLaterByName = S.Union(Arr.map([S.String], later) as never)
export const pipedLater = S.Struct({ a: S.String.pipe(later) as never })
export const fieldsOfFields = S.Struct({ a: both.fields as never })
export const evolvedByANumber = S.Struct(Struct.evolve({ a: S.String }, { a: 5 } as never) as never)
export const spreadOfANumber = S.Literals([...(5 as never as readonly "a"[])])
export const handsOutANumber = S.Number.check(S.isInt(), ...(5 as never as readonly ReturnType<typeof S.isInt>[]))
export const handsOutToAFunction = give(...(5 as never as readonly [S.String]))
export const pipedIntoANumber = S.String.pipe(5 as never) as S.String
export const pipeOfNull = (null as never as S.String).pipe()
export const keysAreChosen = S.Struct(Struct.pick({ a: S.String, b: S.String }, [isOn ? "a" : "b", isOn ? "b" : "a"])).pipe(S.encodeKeys({ a: "b" } as never))
export const checkIsMissing = S.Number.check(none.check!.annotate({ title: "a" }))
export const keyIsNotThere = S.BigInt.check(S.isLessThanBigInt(empty.p))
export const keyIsAnother = S.BigInt.check(S.isLessThanBigInt(other.p))
export const keyIsNotPicked = S.BigInt.check(S.isLessThanBigInt(Struct.pick(empty, ["p"]).p))
export const indexIsPastTheEnd = S.BigInt.check(S.isLessThanBigInt(bigs[1]))
export const keyIsNotThereAway = S.BigInt.check(S.isLessThanBigInt(Parts.nothing.p))
export const keyIsNullAway = S.BigInt.check(S.isLessThanBigInt(Parts.nothing.q))
export const nameIsNoText = S.String.check(S.isStartsWith(either))
export const memberIsNoText = S.String.check(S.isStartsWith(holdsEither.p))
export const resultIsNoText = S.String.check(S.isStartsWith(givesEither()))
export const armIsNoText = S.String.check(S.isStartsWith(isOn ? givesEither() : "a"))
export const memberOfASchema = S.String.check(S.isStartsWith(asText.p))
export const nameOfAResult = S.String.check(S.isStartsWith(again))
export const itemIsNoText = S.String.check(S.isStartsWith(inAList[0]))
export const nameOfAName = S.String.check(S.isStartsWith(third))
