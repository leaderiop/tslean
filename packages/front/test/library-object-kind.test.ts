import { isDeepStrictEqual } from "node:util"
import { Effect, Option, Result } from "effect"
import { beforeEach, describe, expect, it } from "vitest"
import * as effect from "./fixtures/library-object-kind/effect.ts"
import * as handed from "./fixtures/library-object-kind/handed.ts"
import * as input from "./fixtures/library-object-kind/input.ts"
import * as noWay from "./fixtures/library-object-kind/no-way.ts"
import * as other from "./fixtures/library-object-kind/other-values.ts"
import { LIBRARY_EFFECTS, LIBRARY_OBJECTS, REALM_ASSUMPTIONS } from "../src/ownership/realm.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-846 (EL-COMP-007 §10, realm assumption 7): the model answers what is asked of a `Map`, a `Set` or a `Date` by its content. Node asks the object, and
 * TypeScript gives the type to an object of a subclass, to one with members of its own and to one that is made by hand. Each function of the fixture is
 * called with such objects, without a cast: this file is type-checked. */
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/library-object-kind"

let program!: Extraction["program"]
let outcomes!: Extraction["outcomes"]
let reliances!: Extraction["realmReliances"]
beforeEach(async () => {
  ;({ program, outcomes, realmReliances: reliances } = await extractCached(`${DIR}/tsconfig.json`, ROOT))
})
const outcome = (name: string, file: string) => {
  const found = outcomes.find((o) => o.decl === `v:${DIR}/${file}#${name}`)
  return [found?.status, ...(found?.codes ?? [])]
}
const notes = (name: string, file = "input.ts"): readonly string[] => reliances.filter((r) => r.decl === `v:${DIR}/${file}#${name}` && r.assumption === "a:realm.7").map((r) => r.note)
const says = (name: string, file?: string): readonly string[] => notes(name, file).map((note) => note.replace(/^.*\): (.*) \(spec 007 §10\)$/, "$1"))
/** The ids of the located assumptions of a declaration, without the number. */
const located = (name: string): readonly string[] => program.modules.flatMap((m) => m.assumptions).map((a) => a.id as string).filter((id) => id.includes(`.${name}.`))

type Asked = "Map" | "Set" | "Date"
/** Which part of the sentence of the assumption a value breaks. */
type Broken = "its prototype" | "an own member with the name of a built-in one" | "an own member with a well-known symbol"
const WELL_KNOWN = new Set<PropertyKey>(Object.getOwnPropertyNames(Symbol).map((name) => (Symbol as unknown as Readonly<Record<string, unknown>>)[name]).filter((held) => typeof held === "symbol"))
const CONSTRUCTORS = { Map, Set, Date } as const
function broken(value: object, kind: Asked): readonly Broken[] {
  const { prototype } = CONSTRUCTORS[kind]
  const own = Reflect.ownKeys(value)
  return [
    ...(Object.getPrototypeOf(value) === prototype ? [] : ["its prototype" as const]),
    ...(own.some((key) => typeof key === "string" && key in prototype) ? ["an own member with the name of a built-in one" as const] : []),
    ...(own.some((key) => WELL_KNOWN.has(key)) ? ["an own member with a well-known symbol" as const] : []),
  ]
}

class OddMap extends Map<string, number> {
  override get(k: string): number { return super.get(k) ?? 5 }
  override has(_k: string): boolean { return true }
  override get size(): number { return 9 }
  override [Symbol.iterator](): MapIterator<[string, number]> { return new Map([["a", 6], ["b", 7]]).entries() }
}
/** The class of gate 0: a map with a default value. */
class Counts extends Map<string, number> { override get(k: string): number { return super.get(k) ?? 0 } }
class OddSet extends Set<string> {
  override has(_k: string): boolean { return true }
  override get size(): number { return 9 }
  override [Symbol.iterator](): SetIterator<string> { return new Set(["x", "y"]).values() }
}
class OddDate extends Date {
  override getTime(): number { return 77 }
  override valueOf(): number { return 77 }
  override getUTCFullYear(): number { return 77 }
  override getFullYear(): number { return 77 }
  override toString(): string { return "odd" }
  override [Symbol.toPrimitive](_hint: string): number & string { return 77 as never }
}
const ofMap = (): Map<string, number> => new Map([["a", 6], ["b", 7]])
const ofSet = (): Set<string> => new Set(["x", "y"])
/** An object that has each member of the type and was made by no constructor of it. `Object.create` gives `any`, so nothing is cast. */
const byHand = (members: object) => Object.create(Object.prototype, Object.getOwnPropertyDescriptors(members))
const mapByHand = (): Map<string, number> => byHand({ get: () => 5, has: () => true, size: 9, set: ofMap, delete: () => true, clear: () => {}, forEach: () => {}, keys: () => ofMap().keys(), values: () => ofMap().values(), entries: () => ofMap().entries(), [Symbol.iterator]: () => ofMap().entries() })
const dateByHand = (): Date => byHand(Object.fromEntries([...Object.getOwnPropertyNames(Date.prototype).filter((name) => name !== "constructor"), Symbol.toPrimitive].map((name) => [name, () => 77])))
const define = <T extends object>(made: T, members: object): T => Object.defineProperties(made, Object.getOwnPropertyDescriptors(members))

interface Given<T> { readonly plain: () => T; readonly odd: readonly (readonly [Broken, () => T])[] }
const MAPS: Given<Map<string, number>> = {
  plain: () => new Map(),
  odd: [
    ["its prototype", () => new OddMap()],
    ["its prototype", () => new Counts()],
    ["its prototype", mapByHand],
    ["an own member with the name of a built-in one", () => define(new Map<string, number>(), { get: () => 5, has: () => true, size: 9 })],
    ["an own member with the name of a built-in one", () => define(new Map<string, number>(), { get: () => 5 })],
    ["an own member with a well-known symbol", () => define(new Map<string, number>(), { [Symbol.iterator]: () => ofMap().entries() })],
    ["an own member with a well-known symbol", () => define(new Map<string, number>(), { [Symbol.isConcatSpreadable]: true, length: 4 })],
  ],
}
const SETS: Given<Set<string>> = {
  plain: () => new Set(),
  odd: [
    ["its prototype", () => new OddSet()],
    ["an own member with the name of a built-in one", () => define(new Set<string>(), { has: () => true, size: 9 })],
    ["an own member with a well-known symbol", () => define(new Set<string>(), { [Symbol.iterator]: () => ofSet().values() })],
  ],
}
const DATES: Given<Date> = {
  plain: () => new Date(0),
  odd: [
    ["its prototype", () => new OddDate(0)],
    ["its prototype", dateByHand],
    ["an own member with the name of a built-in one", () => define(new Date(0), { getTime: () => 77, getUTCFullYear: () => 77, getFullYear: () => 77, toString: () => "own" })],
    ["an own member with a well-known symbol", () => define(new Date(0), { [Symbol.toPrimitive]: () => 77 })],
  ],
}
/** The function that asks, where it is not the one that is called. */
const ASKS: Readonly<Record<string, string>> = {
  mapOfField: "sizeOfField", mapOfElement: "sizeOfFirst", mapOfLoop: "sizes", mapLoopWritten: "lastSize", dateOfMap: "timeInMap", dateOfDictionary: "timeInDictionary", dateOfCallback: "timeOfAnswer", dateOfClass: "timeHeld",
}
const GIVEN = { map: MAPS, set: SETS, date: DATES } as const
const kindOf = (name: string): keyof typeof GIVEN => (name.startsWith("map") ? "map" : name.startsWith("set") ? "set" : "date")
const call = (name: string, ...given: readonly unknown[]): unknown => (input as Readonly<Record<string, unknown>> as Readonly<Record<string, (...given: readonly unknown[]) => unknown>>)[name]!(...given)
const [PROTOTYPE, NAME, SYMBOL] = ["its prototype", "an own member with the name of a built-in one", "an own member with a well-known symbol"] as const

/** For each function, the parts of the sentence that exclude a value for which Node and the model differ, and what its entries say. */
const ROWS: readonly (readonly [string, readonly Broken[], readonly string[]])[] = [
  ["mapGet", [PROTOTYPE, NAME], ["`Map#get` asks a `Map`"]],
  ["mapHas", [PROTOTYPE, NAME], ["`Map#has` asks a `Map`"]],
  ["mapSize", [PROTOTYPE, NAME], ["`size` asks a `Map`"]],
  ["mapSpread", [PROTOTYPE, SYMBOL], ["a spread asks a `Map`"]],
  ["mapCopied", [PROTOTYPE, SYMBOL], ["`new Map` asks a `Map`"]],
  ["mapListed", [PROTOTYPE, SYMBOL], ["`Array.from` asks a `Map`"]],
  ["mapToRecord", [PROTOTYPE, SYMBOL], ["`Object.fromEntries` asks a `Map`"]],
  ["mapWritable", [PROTOTYPE, NAME], ["`Map#has` asks a `Map`", "`Map#get` asks a `Map`"]],
  ["mapConcatenated", [SYMBOL], ["`Array#concat` asks a `Map`"]],
  ["setHas", [PROTOTYPE, NAME], ["`Set#has` asks a `Set`"]],
  ["setSize", [PROTOTYPE, NAME], ["`size` asks a `Set`"]],
  ["setLoop", [PROTOTYPE, SYMBOL], ["`for…of` asks a `Set`"]],
  ["setSpread", [PROTOTYPE, SYMBOL], ["a spread asks a `Set`"]],
  ["setCopied", [PROTOTYPE, SYMBOL], ["`new Set` asks a `Set`"]],
  ["setListed", [PROTOTYPE, SYMBOL], ["`Array.from` asks a `Set`"]],
  ["setMapped", [PROTOTYPE, SYMBOL], ["`Array.from` asks a `Set`"]],
  ["dateTime", [PROTOTYPE, NAME], ["`Date#getTime` asks a `Date`"]],
  ["datePlus", [PROTOTYPE, SYMBOL], ["`Date#valueOf` asks a `Date`"]],
  ["dateMinus", [PROTOTYPE, SYMBOL], ["`Date#valueOf` asks a `Date`"]],
  ["dateLess", [PROTOTYPE, SYMBOL], ["`Date#valueOf` asks a `Date`"]],
  ["dateYear", [PROTOTYPE, NAME], ["`Date#getUTCFullYear` asks a `Date`"]],
  ["dateLocal", [PROTOTYPE, NAME], ["`Date#getFullYear` asks a `Date`"]],
  ["dateCopied", [PROTOTYPE], ["`new Date` asks a `Date`"]],
  ["dateIs", [PROTOTYPE], ["`instanceof` asks a `Date`"]],
  ["dateJoined", [PROTOTYPE, NAME, SYMBOL], ["`Array#join` asks a `Date`"]],
  ["dateSorted", [PROTOTYPE, NAME], ["`Date#getTime` asks a `Date`", "`Array#sort` asks a `Date`"]],
  ["mapOfField", [PROTOTYPE, NAME], ["`size` asks a `Map`"]],
  ["mapOfElement", [PROTOTYPE, NAME], ["`size` asks a `Map`"]],
  ["mapOfLoop", [PROTOTYPE, NAME], ["`size` asks a `Map`"]],
  ["mapCalled", [PROTOTYPE, NAME], ["`size` asks a `Map`"]],
  ["mapLoopWritten", [PROTOTYPE, NAME], ["`size` asks a `Map`"]],
  ["mapWritten", [PROTOTYPE, NAME], ["`size` asks a `Map`", "`Map#get` asks a `Map`"]],
  ["mapParameterWritten", [PROTOTYPE, NAME], ["`Map#get` asks a `Map`"]],
  ["dateOfMap", [PROTOTYPE, NAME], ["`Date#getTime` asks a `Date`", "`Map#get` asks a `Map`"]],
  ["dateOfDictionary", [PROTOTYPE, NAME], ["`Date#getTime` asks a `Date`"]],
  ["dateOfCallback", [PROTOTYPE, NAME], ["`Date#getTime` asks a `Date`"]],
  ["dateOfParameter", [PROTOTYPE, NAME], ["`Date#getTime` asks a `Date`"]],
  ["dateOfClass", [PROTOTYPE, NAME], ["`Date#getTime` asks a `Date`"]],
  ["dateOfUnion", [PROTOTYPE, NAME], ["`Date#getTime` asks a `Date`"]],
  ["dateOrElse", [PROTOTYPE, NAME], ["`Date#getTime` asks a `Date`"]],
  ["dateOneWay", [PROTOTYPE, NAME], ["`Date#getTime` asks a `Date`"]],
  ["dateDefault", [PROTOTYPE, NAME], ["`Date#getTime` asks a `Date`"]],
  ["dateAwaited", [PROTOTYPE, NAME], ["`Date#getTime` asks a `Date`"]],
]

describe("a library object of a caller (T-P6-846)", () => {
  it("each value breaks exactly the part of the sentence that is written beside it, and an ordinary one none", () => {
    for (const [name, kind] of [["map", "Map"], ["set", "Set"], ["date", "Date"]] as const) {
      const { plain, odd } = GIVEN[name]
      expect(broken(plain(), kind)).toEqual([])
      for (const [part, make] of odd) expect(broken(make(), kind), `${name}: ${part}`).toContain(part)
    }
  })
  it.each(ROWS)("%s: Node and the model differ for a value that breaks the sentence here, and each place has its entry", async (name, parts, asking) => {
    const { plain, odd } = GIVEN[kindOf(name)]
    const usual = await call(name, plain())
    const answers = await Promise.all(odd.map(async ([part, make]) => [part, await call(name, make())] as const))
    expect([...new Set(answers.filter(([, answer]) => !isDeepStrictEqual(answer, usual)).map(([part]) => part))]).toEqual(parts)
    expect(outcome(name, "input.ts")).toEqual(["extracted"])
    expect(says(ASKS[name] ?? name)).toEqual(asking.map((what) => `${what} that may come from code that is not verified`))
  })
  it("every function of the fixture that takes an object stands in a row", () => {
    expect(ROWS.map(([name]) => name).sort()).toEqual(Object.keys(input).filter((name) => /^(?:map|set|date)/.test(name) && name !== "dateInMapJoined").sort())
  })
  it("no entry where the program makes the object, or nothing is asked of it", async () => {
    const own = Object.keys(input).filter((name) => name.startsWith("own") && name !== "ownDateSorted")
    expect(await Promise.all(own.map((name) => call(name)))).toEqual([1, 1, 1, 1, 3, 3, 3, String(new Date(3)), 1, false, 0, 2, 2, 1])
    for (const name of own) expect([name, ...outcome(name, "input.ts"), says(name)]).toEqual([name, "extracted", []])
  })
  it("the value of a constant asks as a body does, and no condition of a specification can ask", () => {
    expect(says("SIZE_OF_HELD")).toEqual(["`size` asks a `Map` that may come from code that is not verified"])
    expect(program.diagnostics.filter(({ code }) => code === "TSL-E262").map(({ message }) => message)).toEqual([expect.stringContaining("`specified` does not type-check: `given.size > 0`")])
  })
  it("a sort of dates of the program asks them in its function alone; a date of the caller in a `Map` of the program counts for a built-in without a model", () => {
    expect(says("ownDateSorted")).toEqual(["`Date#getTime` asks a `Date` that may come from code that is not verified", "`Date#getTime` asks a `Date` that may come from code that is not verified"])
    expect(says("dateInMapJoined")).toEqual(["`Array#join` asks a `Date` or a `Map` that may come from code that is not verified"])
  })
  it("an object of the program that somebody else gets has the entry about a write, and none about where it comes from", () => {
    expect([handed.toCallback((m) => { m.get = () => 7; return 0 }), handed.inRecord(({ d }) => { d.getTime = () => 7; return 0 }), handed.inList(([d]) => { d!.getTime = () => 7; return 0 })]).toEqual([7, 7, 7])
    const { m, read } = handed.withReader()
    m.get = () => 7
    expect([read(), handed.ofConstant()]).toEqual([7, 1])
    for (const name of ["toCallback", "inRecord", "inList", "withReader", "ofConstant"]) expect([name, ...outcome(name, "handed.ts"), says(name, "handed.ts")]).toEqual([name, "extracted", []])
    for (const name of ["toCallback", "inRecord", "inList"]) expect(located(name)).toContain(`a:function-input.${name}.1`)
    for (const name of ["withReader", "LIST"]) expect(located(name)).toContain(`a:unwritten.${name}.1`)
  })
  it("the entry says what is assumed, at the place that asks", () => {
    expect(notes("mapGet")).toEqual([`v:${DIR}/input.ts#mapGet relies on realm assumption 7 (${LIBRARY_OBJECTS}): \`Map#get\` asks a \`Map\` that may come from code that is not verified (spec 007 §10)`])
    expect(LIBRARY_OBJECTS).toContain("not by a class that extends it and not by hand: its prototype is the one of that constructor, and it has no own member with the name of a built-in one, or with a well-known symbol as its key")
    const [has, get] = reliances.filter((r) => r.decl === `v:${DIR}/input.ts#mapWritable`)
    expect([has!.id, get!.id]).toEqual(["a:realm.7.mapWritable.1", "a:realm.7.mapWritable.2"])
    expect(has!.span.start).toBeLessThan(get!.span.start)
  })
  it("an `Effect` with a member of its own answers by the way it is run, so each place that runs one has the entry", () => {
    const withMember = (key: PropertyKey, value: unknown): Effect.Effect<number> => Object.defineProperty(Effect.succeed(1), key, { value })
    const iterator = withMember(Symbol.iterator, () => Effect.succeed(7)[Symbol.iterator]())
    const ways = {
      asked: effect.asked, askedOfField: effect.askedOfField, askedOfCall: effect.askedOfCall, mapped: effect.mapped, chained: effect.chained, given: effect.given,
      givenByFunction: (e: Effect.Effect<number>) => effect.givenByFunction(() => e), caught: effect.caught, both: (e: Effect.Effect<number>) => Effect.map(effect.both(e), ([, n]) => n),
      eitherWay: (e: Effect.Effect<number>) => effect.eitherWay(true, e), yieldsMapped: effect.yieldsMapped, keeps: effect.keeps,
      givenSometimes: effect.givenSometimes, ofList: (e: Effect.Effect<number>) => effect.ofList([e]), givenByAlias: (e: Effect.Effect<number>) => effect.givenByAlias(() => e),
    }
    const answers = (e: Effect.Effect<number>) => Object.fromEntries(Object.entries(ways).map(([name, way]) => [name, Effect.runSync(way(e))]))
    const one = Object.fromEntries(Object.keys(ways).map((name) => [name, 1]))
    expect(answers(Effect.succeed(1))).toEqual(one)
    expect(answers(iterator)).toEqual({ ...one, asked: 7, askedOfField: 7, askedOfCall: 7 })
    expect(answers(withMember("value", 7))).toEqual({ ...one, asked: 7, askedOfField: 7, askedOfCall: 7, given: 7, givenByFunction: 7, caught: 7, keeps: 7, givenSometimes: 7, givenByAlias: 7 })
    expect(answers(withMember("pipe", () => 7))).toEqual(one)
    const entry = (by: string): readonly string[] => [`${by} runs an \`Effect\` that may come from code that is not verified`]
    expect(Object.fromEntries(program.modules.find((m) => m.path.endsWith("/effect.ts"))!.functions.map(({ name }) => [name, says(name, "effect.ts")]))).toEqual({
      asked: entry("`yield*`"), askedHeld: entry("`yield*`"), askedOfCall: entry("`yield*`"), mapped: entry("`Effect.map`"), chained: entry("`Effect.flatMap`"), given: entry("`Effect.flatMap`"),
      givenByFunction: entry("`Effect.flatMap`"), caught: entry("`Effect.catch`"), both: entry("`Effect.all`"), eitherWay: entry("`Effect.map`"), yieldsMapped: entry("`Effect.map`"),
      givenSometimes: entry("`Effect.flatMap`"), ofList: entry("`Effect.map`"), givenByAlias: entry("`Effect.flatMap`"), ownOfOption: [], ofOperation: entry("`Effect.flatMap`"),
      askedOfField: [], back: [], keeps: [], holds: [], ownMapped: [], ownChained: [], ownEffect: [], made: [], askedService: [],
    })
    expect(notes("asked", "effect.ts")[0]).toContain(`relies on realm assumption 7 (${LIBRARY_EFFECTS}): `)
  })
  it("of an `Option` and a `Result` only fields are read, which another assumption is about; any other value of `effect` is refused", () => {
    const refused = ["isSomeOf", "mapOf", "pipeOf", "pipeOfResult", "pipeOfEffect", "tagOfExit", "yieldOfExit", "reasons"]
    expect(refused.map((name) => outcome(name, "other-values.ts"))).toEqual(refused.map(() => ["refused", "TSL-E401"]))
    expect(["sizeOf", "loopOf"].map((name) => outcome(name, "other-values.ts"))).toEqual([["refused", "TSL-E116"], ["refused", "TSL-E116"]])
    for (const name of ["isSome", "valueOr", "isSuccess", "successOr", "sameTag"]) expect([name, ...outcome(name, "other-values.ts"), says(name, "other-values.ts")]).toEqual([name, "extracted", []])
    const answers = (o: Option.Option<number>, r: Result.Result<number, string>) => [other.isSome(o), other.valueOr(o), other.isSuccess(r), other.successOr(r), other.sameTag(o)]
    const own = <T extends object>(value: T): T => Object.defineProperties(value, { [Symbol.iterator]: { value: () => [7][Symbol.iterator]() }, pipe: { value: () => 7 } })
    const byHand = <T extends object>(value: object): T => value as T
    expect(answers(Option.some(1), Result.succeed(1))).toEqual([true, 1, true, 1, true])
    expect(answers(own(Option.some(1)), own(Result.succeed(1)))).toEqual([true, 1, true, 1, true])
    expect(answers(byHand({ _tag: "Some", value: 1 }), byHand({ _tag: "Success", success: 1 }))).toEqual([true, 1, true, 1, true])
    // The third part of the realm assumptions excludes this one.
    let reads = 0
    expect(other.sameTag(Object.defineProperty(Option.some(1), "_tag", { get: () => (reads++ === 0 ? "Some" : "None") }))).toBe(false)
    expect(REALM_ASSUMPTIONS[2]).toBe("no accessors/`valueOf` on data types")
  })
  it("code of the program that is refused can hand over such an object too, so the entry does not speak of the code outside the program", () => {
    expect([noWay.neverThere(new Map()), noWay.neverThere(new Map([["a", 1]])), noWay.ofRefusedCode()]).toEqual([true, true, false])
    expect([outcome("neverThere", "no-way.ts"), outcome("ofRefusedCode", "no-way.ts")[0]]).toEqual([["extracted"], "refused"])
    expect(says("neverThere", "no-way.ts")).toEqual(["`Map#has` asks a `Map` that may come from code that is not verified", "`Map#get` asks a `Map` that may come from code that is not verified"])
  })
  it("each way in which the program could make such an object is refused, and so is each type of a library without a model", () => {
    const refused = (file: string) => Object.fromEntries(outcomes.filter((o) => o.status === "refused" && o.decl.startsWith(`v:${DIR}/${file}#`)).map((o) => [o.decl.slice(o.decl.indexOf("#") + 1), o.codes[0]]))
    expect(refused("no-way.ts")).toEqual({
      ofSubclass: "TSL-E213", ofRefusedCode: "TSL-E205", Expressed: "TSL-E214", ofClassExpression: "TSL-E205", ofPrototype: "TSL-E310", ofConstruct: "TSL-E213", ofAssign: "TSL-E214", ofWrite: "TSL-E314", ofDefine: "TSL-E310", ofLiteral: "TSL-E118",
      method: "TSL-E213", getter: "TSL-E310",
      weakMap: "TSL-E118", errorText: "TSL-E101", regExp: "TSL-E313", promise: "TSL-E100", promiseLike: "TSL-E103", iterable: "TSL-E102", iterator: "TSL-E115", arrayLike: "TSL-E104", typedArray: "TSL-E104", buffer: "TSL-E118", url: "TSL-E118",
    })
    expect(refused("rings.ts")).toEqual({
      fieldLater: "TSL-E314", fieldOfTwo: "TSL-E314", fieldOfParameter: "TSL-E314", listInItself: "TSL-E313", ownList: "TSL-E313", elementLater: "TSL-E314", getter: "TSL-E214", closure: "TSL-E213", assigned: "TSL-E214", mapInItself: "TSL-E313",
      "Held.constructor": "TSL-E121", atTop: "TSL-E244", isSame: "TSL-E303", isOther: "TSL-E303", isAmong: "TSL-E304", "top-level@24": "TSL-E242",
    })
    expect([outcome("last", "rings.ts"), outcome("twice", "rings.ts")]).toEqual([["extracted"], ["extracted"]])
  })
})
