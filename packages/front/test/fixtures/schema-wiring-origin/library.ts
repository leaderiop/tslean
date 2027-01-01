// T-P6-801: what functions of Effect do with a schema that they are given. `seen` notes after each constant whether code of the program ran while it was made.
import { Array as Arr, Config, ConfigProvider, Effect as Eff, Function as Fn, Option as Opt, Record as Rec, Struct as St, Tuple as Tup } from "effect"
import * as S from "effect/Schema"

const log: string[] = []
export const ran: Record<string, boolean> = {}
function seen(row: string): void {
  ran[row] = log.length > 0
  log.length = 0
}
const odd = S.String.check(S.makeFilter((s: string): boolean => { log.push(s); return true }))
const isText = (v: unknown): v is typeof S.String => { log.push("is"); return true }
const ofText = S.declare(isText)

export const inPipe = Fn.pipe(odd, St.get("make"), Fn.apply("abc"), (s) => S.Literal(s))
seen("inPipe")
export const ofPipe = S.Literal(Fn.pipe(odd, St.get("make"), Fn.apply("abc")))
seen("ofPipe")
export const atOnce = S.Literal(St.get(odd, "make")("abc"))
seen("atOnce")
export const byApply = S.Literal(Fn.apply("abc")(St.get(odd, "make")))
seen("byApply")
export const inField = S.Struct({ a: S.Literal(Fn.pipe(odd, St.get("make"), Fn.apply("abc"))) })
seen("inField")
export const inPlace = S.Literal(St.get(S.String.check(S.makeFilter((s: string): boolean => { log.push("ran"); return true })), "make")("abc"))
seen("inPlace")
export const byFlow = S.Literal(Fn.flow(St.get("make" as never) as (o: unknown) => unknown, Fn.apply("abc") as (f: unknown) => string)(odd))
seen("byFlow")
export const throughAnother = S.Literal(Fn.pipe({ a: odd }, St.get("a"), St.get("make"), Fn.apply("abc")))
seen("throughAnother")
export const inArray = S.Literals(Arr.map(Arr.map([odd], St.get("make")), Fn.apply("abc") as (f: unknown) => string))
seen("inArray")
export const inOption = S.Literal(Opt.getOrThrow(Opt.map(Opt.map(Opt.some(odd), St.get("make")), Fn.apply("abc") as (f: unknown) => string)))
seen("inOption")
export const handedOn = S.Literals(Arr.map(["abc"], St.get(odd, "make") as (s: string) => string))
seen("handedOn")
export const evolved = Fn.pipe(odd, St.pick(["make"]), St.evolve({ make: Fn.apply("abc") as (f: unknown) => string }), (o) => S.Literal(o.make))
seen("evolved")
export const ownMake = Fn.pipe(S.String, ofText.make)
seen("ownMake")
export const inConfig = S.Literal(Eff.runSync(Config.schema(S.String.check(S.makeFilter((s: string): boolean => { log.push("ran"); return true }))).parse(ConfigProvider.fromUnknown("abc"))))
seen("inConfig")
export const ofRecord = S.Literal(Opt.isSome(Opt.map(Rec.get(odd as unknown as Record<string, (s: string) => string>, "make"), Fn.apply("abc"))))
seen("ofRecord")
export const inFields = S.Struct({ a: odd }).mapFields(Fn.flow(St.get("a" as never) as (o: unknown) => typeof odd, St.get("make"), Fn.apply("abc"), (s) => ({ b: S.Literal(s) })))
seen("inFields")
export const omitted = S.Struct({ ...St.omit({ a: odd, b: S.Number }, ["b"]) })
seen("omitted")
export const assigned = S.Struct({ a: odd }).mapFields(St.assign({ e: S.Array(S.Unknown) }))
seen("assigned")
export const mapped = S.Struct({ a: odd }).mapFields(St.map(S.NullOr))
seen("mapped")
export const literals = S.Union(Arr.map(["a", "b"], (x) => S.Literal(x)))
seen("literals")
export const picked = S.Struct({ ...St.pick({ a: odd, b: S.Number }, ["b"]) })
seen("picked")
export const appended = S.Tuple([odd]).mapElements(Tup.appendElement(S.Number))
seen("appended")
export const ofValues = S.Union(Rec.values({ a: odd, b: S.Number }))
seen("ofValues")
export const tagged = S.Union([S.TaggedStruct("A", {}), S.TaggedStruct("B", {})]).pipe(S.toTaggedUnion("_tag"))
seen("tagged")
