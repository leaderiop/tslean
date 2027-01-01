// T-P6-288: schemas whose making runs code of the program while the module loads. Only a function that gives one quiet expression is read.
// Node loads this file: one throw at the top would refuse every constant (T-P6-847), and nothing here would be asked. What throws is in `throws.ts`, `early.ts` and `endless.ts`.
import * as Root from "effect"
import * as HttpBody from "effect/unstable/http/HttpBody"
import { Array as Arr, Brand, Config, ConfigProvider, Duration, Effect as Eff, Function as Fn, Layer, ManagedRuntime, Option as Opt, Record as Rec, Struct as Fields } from "effect"
import * as S from "effect/Schema"
import * as Getter from "effect/SchemaGetter"
import * as Transformation from "effect/SchemaTransformation"

const log: number[] = []
let count = 0
function pick(n: number) {
  if (log.length > 100 * n) throw new Error("big")
  return S.String
}
function bad(): string {
  if (log.length > 100) throw new Error("bad")
  return "good"
}
class Holder {
  get schema() { log.push(1); return S.String }
  static get shared() { log.push(1); return S.String }
}
const holder = { get schema() { log.push(1); return S.String } }
const label = (tag: string) => S.String.check(S.isPattern(/^[a-z]+$/)).pipe(S.brand(tag))

const withDefault = (title: string = bad()) => S.String.annotate({ title })
let swapped = () => S.String
const parts = (function* () { log.push(2); yield S.String })()

const noisy = S.String.check(S.makeFilter((s: string) => { log.push(1); return s.length > 2 }))
const members = [S.String, S.Null] as const
const lazy = S.suspend(() => { log.push(2); return S.String })

/** Refused: what the initializer does is not known. */
export const throwing = pick(3)
export const comma = (log.push(4), S.String)
export const called = ((): typeof S.String => { count += 10; return S.String })()
export const inAnnotation = S.String.annotate({ title: bad() })
export const inField = S.Struct({ a: pick(3) })
export const inPipe = S.String.pipe((s) => { log.push(5); return s })
export const inPipeByName = S.String.pipe(() => pick(3))
export const inMap = S.Struct({ a: S.String }).mapFields((fields) => { log.push(6); return fields })
export const ofGetter = Holder.shared
export const ofOwnGetter = holder.schema
export const ofSpread = S.Struct({ ...{ get a() { log.push(7); return S.String } } })
export const ofNew = S.Struct({ a: new Holder().schema })
export const assigned = S.Literal((count = 3))
export const counted = S.Literal(count++)
export const inText = S.Literal(`${bad()}`)
export const decodedNow = S.String.annotate({ title: S.decodeUnknownSync(S.String)("abc") })
export const madeNow = S.String.annotate({ title: S.NonEmptyString.make("abc") })
export const inChain = pick(3).annotate({ title: "x" })
export const ofKey = holder["schema"]
export const byDefault = withDefault()
export const bySwapped = swapped()
export const ofIterator = S.Union([...parts])
export const inEvolve = S.Struct({ a: S.String }).mapFields(Fields.evolve({ a: (a) => { log.push(3); return a } }))
export const isNow = S.Literal(S.is(noisy)("abc"))
export const optionNow = S.String.annotate({ meta: S.decodeUnknownOption(noisy)("abc") })
export const promiseNow = S.String.annotate({ meta: S.decodeUnknownPromise(noisy)("abc") })
export const makeOptionNow = S.String.annotate({ meta: noisy.makeOption("abc") })
export const makeEffectNow = S.String.annotate({ meta: noisy.makeEffect("abc") })
export const documentNow = S.String.annotate({ meta: S.toJsonSchemaDocument(lazy) })
export const representedNow = S.String.annotate({ meta: S.toRepresentation(lazy) })
export const comparedNow = S.String.annotate({ meta: S.toEquivalence(S.String.annotate({ toEquivalence: () => { log.push(7); return () => true } })) })
export const ofPipe = S.Literal(noisy.pipe(S.is)("abc"))
export const isByFlow = S.Literal(Fn.flow(S.is(noisy))("abc"))
export const isByFilter = S.Literals(Arr.filter(["abc"] as const, S.is(noisy)))
export const isByMap = S.Literal(Opt.isSome(Opt.map(Opt.some("abc"), S.is(noisy))))
export const isByApply = S.Literal(Fn.apply("abc")(S.is(noisy)))
export const isInPipe = Fn.pipe("abc", S.is(noisy), (b) => S.Literal(b))
export const optionInPipe = Fn.pipe("abc", S.decodeUnknownOption(noisy), Opt.isSome, (b) => S.Literal(b))
export const documentInPipe = lazy.pipe(S.toJsonSchemaDocument, () => S.String)
export const comparedInPipe = S.String.annotate({ toEquivalence: () => { log.push(7); return () => true } }).pipe(S.toEquivalence, () => S.String)
export const makeInPipe = Fn.pipe("abc", noisy.make, () => S.String)
const program = Eff.sync(() => { log.push(8); return "abc" })
const held = { program }
export const effectNow = S.Literal(program.pipe(Eff.runSync))
export const effectInPipe = program.pipe(Eff.runSync, (b) => S.Literal(b))
export const mappedEffect = program.pipe(Eff.map((a) => a), Eff.runSync, (b) => S.Literal(b))
export const heldEffect = held.program["pipe"](Eff.runSync, (b) => S.Literal(b))
const named = (_: number) => S.String
export const inArgument = named(log.push(9))
const isNoisy = S.is(noisy)
const logging: Iterable<string> = { *[Symbol.iterator]() { log.push(10); yield "q" } }
const isSchema = (v: unknown): v is S.String => { log.push(11); return true }
export const getterInPipe = Fn.pipe(holder.schema, S.brand("x"))
const toProgram = () => program
export const givenByCall = S.Literal(Eff.runSync(toProgram()))
export const givenEffect = S.Literal(Eff.runSync(Eff.suspend(() => program)))
export const givenInMap = S.Literal(Eff.runSync(Eff.flatMap(Eff.succeed(1), () => program)))
export const givenInPipe = S.Literal(Eff.succeed(1).pipe(Eff.flatMap(() => program), Eff.runSync))
export const givenMember = Fn.pipe("x", () => held, (h) => h.program, Eff.runSync, (b) => S.Literal(b))
export const givenCheck = Fn.pipe("x", () => isNoisy, Fn.apply("abc"), (b) => S.Literal(b))
export const givenIterator = Fn.pipe("x", () => logging, Arr.fromIterable, (b) => S.Literals(b))
export const decodedSchema = S.decodeUnknownSync(S.declare(isSchema))(S.String)
export const inBody = S.Literal(Eff.runSync(Eff.as(HttpBody.jsonSchema(noisy)("abc"), "abc")))
export const inConfig = S.Literal(Eff.runSync(Config.schema(noisy).parse(ConfigProvider.fromUnknown("abc"))))
export const inBodyPipe = noisy.pipe(HttpBody.jsonSchema, Fn.apply("abc"), () => S.String)
const runtime = ManagedRuntime.make(Layer.effectDiscard(Eff.sync(() => { log.push(12) })))
export const runtimeNow = S.Literal(runtime.runSync(Eff.succeed("abc")))
export const runtimeByKey = S.Literal(runtime["runSync"](Eff.succeed("abc")))
const carrier = Object.assign((v: string) => { log.push(13); return S.Literal(v) }, S.String)
export const carriedInPipe = Fn.pipe("a", carrier)
export const carriedInMap = S.Union(Arr.map(["a"], carrier))

/** Schema wiring: a function of the program that gives one expression, and functions that Effect keeps for the decoding. */
export const labelled = label("x")
export const labelledField = S.Struct({ a: label("x") })
export const filtered = S.String.check(S.makeFilter((s: string) => { log.push(8); return s.length > 2 }))
export const suspended = S.suspend(() => { log.push(9); return S.String })
export const mapped = S.Struct({ a: S.String }).mapFields((fields) => ({ ...fields, b: S.Number }))
export const mappedByEffect = S.Struct({ a: S.String }).mapFields(Fields.pick(["a"]))
export const pipedByName = S.String.pipe(S.NullOr)
export const evolved = S.Struct({ a: S.String }).mapFields(Fields.evolve({ a: (a) => S.NullOr(a) }))
export const ofParts = S.Union([...members])
export const decodedTo = S.String.pipe(S.decodeTo(S.Number, { decode: Getter.transform((s: string) => { log.push(1); return s.length }), encode: Getter.transform((n: number) => `${n}`) }))
export const transformed = S.String.pipe(S.decodeTo(S.Number, Transformation.transform({ decode: (s: string) => s.length, encode: (n: number) => `${n}` })))
export const encodedKeys = S.Struct({ a: S.String }).pipe(S.encodeKeys({ a: "b" }))
export const grouped = S.String.check(S.makeFilterGroup([S.isMinLength(1), S.isPattern(/a/)]))
export const pipedTwice = S.String.pipe(S.check(S.isMinLength(1)), S.brand("x"))
export const annotatedInPipe = S.String.pipe(S.annotate({ title: "x" }), S.optional)
export const pipedByFunction = Fn.pipe(S.String, S.brand("x"), S.optionalKey)
export const checkedInPipe = S.String.check(Fn.pipe(1, S.isMinLength))
const pickable = S.String.pipe(S.brand("x"))
export const keysInPipe = S.Literals(Fn.pipe({ a: 1 }, Rec.keys))
export const valueInPipe = Eff.succeed("abc").pipe(Eff.runSync, (b) => S.Literal(b))
export const byRoot = Root.Schema.String
export const ofArgument = named(1)
export const fieldsAssigned = S.Struct({ a: S.String }).mapFields(Fields.assign({ b: pickable }))
export const ofBrand = S.String.pipe(S.fromBrand("Name", Brand.nominal<string & Brand.Brand<"Name">>()))
export const ofDefault = S.Struct({ a: S.Number.pipe(S.withConstructorDefault(Eff.succeed(0))) })
export const ofDuration = S.Duration.annotate({ default: Duration.seconds(1) })
export const givenSchema = Fn.pipe("x", () => pickable)
export const decides = S.Union([S.String, S.Null])
export const negative = S.Literal(-1)
export const plain = (): number => 7

export const base = S.String
const withBase = () => S.Struct({ a: base })
export const inOrder = withBase()
