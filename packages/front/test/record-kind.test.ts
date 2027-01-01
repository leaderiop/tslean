import { walkStmts, type DeclTable, type TsirExpr, type TsirStmt, type TsirType } from "@ts-lean/tsir"
import { beforeEach, describe, expect, it } from "vitest"
import { Effect, Option } from "effect"
import * as effect from "./fixtures/record-kind/effect.ts"
import * as input from "./fixtures/record-kind/input.ts"
import * as noWay from "./fixtures/record-kind/no-way.ts"
import { describeType } from "../src/ownership/exact.ts"
import { kindsGivenUp } from "../src/ownership/value-kind.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-843 (EL-COMP-007 §6, *The kind of a value*): `typeof`, `Array.isArray`, a truth test and `flat` are answered by the type of the value, and
 * TypeScript gives that type to a function, a list or a text too. Each row calls the function with such a value. None has a cast: this file is type-checked. */
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/record-kind"

let program!: Extraction["program"]
let outcomes!: Extraction["outcomes"]
beforeEach(async () => {
  ;({ program, outcomes } = await extractCached(`${DIR}/tsconfig.json`, ROOT))
})
const outcome = (name: string, file = "input.ts") => {
  const found = outcomes.find((o) => o.decl === `v:${DIR}/${file}#${name}`)
  return [found?.status, found?.codes]
}
const entries = (name: string): readonly string[] => program.modules.flatMap((m) => m.assumptions).filter((a) => a.id.startsWith(`a:realm.6.${name}.`)).map((a) => a.note)

const fn = Object.assign(() => 0, { id: 1 })
const list = Object.assign([1], { id: 1 })
const variant = { _tag: "A" as const, n: 1 }
class Listed extends Array<number> {
  readonly x = 1
  twice(): number { return 2 }
}
const called = Object.assign(() => 0, { x: 1, twice: () => 2 })
const dictionary: input.Dict = { a: 1 }
const keyed = Object.assign(() => 0, dictionary)
/** TypeScript takes `[1]` itself for no dictionary, and this for one. */
const keyedList = Object.assign([1], dictionary)
/** A function that has every member of `like`: TypeScript asks for the members only. */
const asFunction = <T extends object>(like: T): (() => number) & T => new Proxy(Object.assign(Object.defineProperty(() => 0, "length", { writable: true }), like), { get: (_, name) => Reflect.get(like, name) })
/** Every primitive is a `{}`, and a `{}` is a record whose fields are all optional. */
const anything = (value: {}): {} => value
const pair: readonly [number, number] = [1, 2]
const numbers: readonly number[] = []
const someNumbers: readonly number[] = [1, 2]
/** A `{}` has the type of a dictionary, and zero is a `{}`. */
const zero: {} = 0
const zeroKeyed: input.Dict = zero
const text: {} = "a"
const textKeyed: input.Dict = text

const functionDate = Object.assign(() => 0, new Date(0))
const listDate = Object.assign([1, 2], new Date(0))

type Name = keyof typeof input
/** The function, the call, what Node answers and what the model answers. */
const assumed: readonly (readonly [name: Name, node: () => unknown, answer: unknown, model: unknown])[] = [
  ["assumedKindOfRecord", () => input.assumedKindOfRecord(fn), "function", "object"],
  ["assumedListOfRecord", () => input.assumedListOfRecord(list), true, false],
  ["assumedKindOfShape", () => input.assumedKindOfShape(Object.assign(() => 0, variant)), "function", "object"],
  ["assumedListOfShape", () => input.assumedListOfShape(Object.assign([1], variant)), true, false],
  ["assumedKindOfClass", () => input.assumedKindOfClass(called), "function", "object"],
  ["assumedListOfClass", () => input.assumedListOfClass(new Listed()), true, false],
  ["assumedKindOfDict", () => input.assumedKindOfDict(keyed), "function", "object"],
  ["assumedListOfDict", () => input.assumedListOfDict(keyedList), true, false],
  ["assumedKindOfTuple", () => input.assumedKindOfTuple(asFunction(pair)), "function", "object"],
  ["assumedListOfTuple", () => input.assumedListOfTuple(asFunction(pair)), false, true],
  ["assumedKindOfList", () => input.assumedKindOfList(asFunction(numbers)), "function", "object"],
  ["assumedListOfList", () => input.assumedListOfList(asFunction(numbers)), false, true],
  ["assumedKindOfUnknowns", () => input.assumedKindOfUnknowns(asFunction<readonly unknown[]>([])), "function", "object"],
  ["assumedKindOfMap", () => input.assumedKindOfMap(asFunction(new Map<string, number>())), "function", "object"],
  ["assumedKindOfSet", () => input.assumedKindOfSet(asFunction(new Set<number>())), "function", "object"],
  ["assumedFlat", () => input.assumedFlat(Object.assign([1, 2], { id: 1 })), 2, 1],
  ["assumedFlatOfSpread", () => input.assumedFlatOfSpread([Object.assign([1, 2], { id: 1 })]), 2, 1],
  ["assumedFlatOfDict", () => input.assumedFlatOfDict(Object.assign([1, 2], dictionary)), 2, 1],
  ["assumedAbsent", () => input.assumedAbsent(fn), "function", "object"],
  ["assumedNull", () => input.assumedNull(list), true, false],
  ["assumedSwitch", () => input.assumedSwitch(fn), 2, 1],
  ["assumedNarrowed", () => input.assumedNarrowed(list), 1, 2],
  ["assumedCompared", () => input.assumedCompared(fn), true, false],
  ["assumedCallback", () => input.assumedCallback([fn]), true, false],
  ["assumedClosure", () => input.assumedClosure(list)(), true, false],
  ["assumedField", () => input.assumedField({ of: list }), true, false],
  ["assumedElement", () => input.assumedElement([fn]), "function", "object"],
  ["assumedAt", () => input.assumedAt([fn]), "function", "object"],
  ["assumedTextOrRecord", () => input.assumedTextOrRecord(list), true, false],
  ["assumedGeneric", () => input.assumedGeneric(fn), "function", "object"],
  ["assumedGivenDict", () => input.assumedGivenDict(keyedList), true, false],
  ["assumedGivenList", () => input.assumedGivenList(asFunction(numbers)), "function", "object"],
  ["assumedGivenAbsent", () => input.assumedGivenAbsent(keyedList), true, false],
  ["assumedGivenDictOfDicts", () => input.assumedGivenDictOfDicts(keyedList), true, false],
  ["assumedGivenInside", () => input.assumedGivenInside(keyedList), true, false],
  ["assumedGivenItem", () => input.assumedGivenItem([keyedList]), true, false],
  ["assumedGivenBack", () => Array.isArray(input.assumedGivenBack(keyedList)), true, false],
  ["assumedGivenDeep", () => input.assumedGivenDeep([keyedList]), true, false],
  ["assumedOneWay", () => input.assumedOneWay(false, fn), "function", "object"],
  ["assumedWritten", () => input.assumedWritten([fn]), "function", "object"],
  ["assumedSelf", () => input.assumedSelf(fn, 1), "function", "object"],
  ["assumedKindOfLine", () => input.assumedKindOfLine(Object.assign((_a: 1, _b: 2, _c: 3) => 0, { twice: () => 6 })), "function", "object"],
  ["assumedFlatOfTuple", () => input.assumedFlatOfTuple([fn, list]), 2, 3],
  ["assumedKindOfThree", () => input.assumedKindOfThree(asFunction({ length: 3 } as const)), "function", "object"],
  ["assumedKindOfLength", () => input.assumedKindOfLength(asFunction({ length: "a" })), "function", "object"],
  ["assumedGivenAbsentList", () => input.assumedGivenAbsentList([keyedList]), true, false],
  ["assumedIsObject", () => input.assumedIsObject(fn), false, true],
  ["assumedIsNoObject", () => input.assumedIsNoObject(keyed), true, false],
  ["assumedIsTextOfMaybe", () => input.assumedIsTextOfMaybe(anything("a")), true, false],
  ["assumedIsTextOrMaybe", () => input.assumedIsTextOrMaybe(anything("a")), true, false],
  ["assumedListIsFunction", () => input.assumedListIsFunction(asFunction(numbers)), true, false],
  ["assumedKindOfDescription", () => input.assumedKindOfDescription(Object.assign(() => 0, { description: "a" })), "function", "object"],
  ["assumedKindOfMaybeDescribed", () => input.assumedKindOfMaybeDescribed(Object.assign(() => 0, { description: "a" })), "function", "object"],
  ["assumedCast", () => input.assumedCast(Object.assign(() => 0, variant)), "function", "object"],
  ["assumedGivenListOrText", () => input.assumedGivenListOrText(asFunction<readonly string[]>([])), "function", "object"],
  ["assumedKindOfDate", () => input.assumedKindOfDate(functionDate), "function", "object"],
  ["assumedObjectOfDate", () => input.assumedObjectOfDate(functionDate), false, true],
  ["assumedListOfDate", () => input.assumedListOfDate(listDate), true, false],
  ["assumedListOfDateAlone", () => input.assumedListOfDateAlone(listDate), true, false],
  ["assumedFlatOfDates", () => input.assumedFlatOfDates([listDate]), 2, 1],
  ["assumedFlatOfDatesOrTexts", () => input.assumedFlatOfDatesOrTexts([listDate]), 2, 1],
  ["assumedOfSame", () => input.assumedOfSame(fn), "function", "object"],
  ["assumedOfSameAgain", () => input.assumedOfSameAgain(fn), "function", "object"],
  ["assumedAwaited", () => input.assumedAwaited(fn), "function", "object"],
  ["assumedAwaitedHere", () => input.assumedAwaitedHere(fn), "function", "object"],
  ["assumedPopped", () => input.assumedPopped([fn]), "function", "object"],
  ["assumedParameterWritten", () => input.assumedParameterWritten(list, false), true, false],
  ["assumedLoopWritten", () => input.assumedLoopWritten([list]), 1, 0],
  ["assumedLetLater", () => input.assumedLetLater(list, false), true, false],
  ["assumedForInit", () => input.assumedForInit(list), 1, 0],
  ["assumedForUpdate", () => input.assumedForUpdate(list), 1, 0],
  ["assumedCatch", () => input.assumedCatch(list), true, false],
  ["assumedFinally", () => input.assumedFinally(list), true, false],
  ["assumedCase", () => input.assumedCase(list, "a"), true, false],
  ["assumedChain", () => input.assumedChain(list), true, false],
  ["assumedAbsentAssigned", () => input.assumedAbsentAssigned(list), true, false],
  ["assumedAndAssigned", () => input.assumedAndAssigned(list), true, false],
  ["assumedDefault", () => input.assumedDefault(list), true, false],
  ["assumedFieldDefault", () => input.assumedFieldDefault({ of: list }), true, false],
  ["assumedItemDefault", () => input.assumedItemDefault([list]), true, false],
  ["assumedCall", () => input.assumedCall(list), true, false],
  ["assumedCallOfGiven", () => input.assumedCallOfGiven(() => list), true, false],
  ["assumedFilled", () => input.assumedFilled(Object.assign([1, 2], { id: 1 })), 2, 1],
  ["assumedSortedOf", () => input.assumedSortedOf([asFunction(someNumbers)]), 1, 2],
  ["assumedConcatOf", () => input.assumedConcatOf(asFunction(someNumbers)), 3, 4],
  ["assumedConcatWith", () => input.assumedConcatWith(asFunction(someNumbers)), 3, 4],
  ["assumedTruthOfDict", () => input.assumedTruthOfDict(zeroKeyed), 2, 1],
  ["assumedNotDict", () => input.assumedNotDict(zeroKeyed), true, false],
  ["assumedTruthOfMaybeDict", () => input.assumedTruthOfMaybeDict(zeroKeyed), 2, 1],
  ["assumedDictIsText", () => input.assumedDictIsText(textKeyed), true, false],
  ["assumedGivenPrimitive", () => input.assumedGivenPrimitive(zeroKeyed), "number", "object"],
]

const refused: readonly (readonly [name: Name, node: () => unknown, answer: unknown, kind: string])[] = [
  ["refusedKindOfObject", () => input.refusedKindOfObject(() => 0), "function", "a function"],
  ["refusedListOfObject", () => input.refusedListOfObject([1]), true, "a list"],
  ["refusedKindOfSized", () => input.refusedKindOfSized(""), "string", "a text"],
  ["refusedListOfSized", () => input.refusedListOfSized([1]), true, "a list"],
  ["refusedKindOfNamed", () => input.refusedKindOfNamed(() => 0), "function", "a function"],
  ["refusedKindOfFixed", () => input.refusedKindOfFixed(0), "number", "a number"],
  ["refusedIsText", () => input.refusedIsText(""), true, "a text"],
  ["refusedSizedIsObject", () => input.refusedSizedIsObject(""), false, "a text"],
  ["refusedIsFunction", () => input.refusedIsFunction(() => 0), true, "a function"],
  ["refusedKindOfDescribed", () => input.refusedKindOfDescribed(Symbol()), "symbol", "a symbol"],
  ["refusedKindOfMaybeDescribed", () => input.refusedKindOfMaybeDescribed(Symbol()), "symbol", "a symbol"],
  ["refusedTruth", () => input.refusedTruth(""), 2, "a text"],
  ["refusedTruthOfFixed", () => input.refusedTruthOfFixed(0), 2, "a number"],
  ["refusedNot", () => input.refusedNot(""), true, "a text"],
  ["refusedIf", () => input.refusedIf(""), 2, "a text"],
  ["refusedAnd", () => input.refusedAnd("", true), 2, "a text"],
  ["refusedRight", () => input.refusedRight(true, ""), 2, "a text"],
  ["refusedOr", () => input.refusedOr("", "ab"), 2, "a text"],
  ["refusedWhile", () => input.refusedWhile(""), 0, "a text"],
  ["refusedFor", () => input.refusedFor(""), 0, "a text"],
  ["refusedSpread", () => input.refusedSpread("", { id: 7 }), { id: 7 }, "a text"],
  ["refusedMaybeSized", () => input.refusedMaybeSized(""), "string", "a text"],
  ["refusedSizedOrText", () => input.refusedSizedOrText(""), "string", "a text"],
  ["refusedSizedAndMore", () => input.refusedSizedAndMore(""), "string", "a text"],
  ["refusedListOfThree", () => input.refusedListOfThree([1, 2, 3] as const), true, "a list"],
  ["refusedSpreadThen", () => input.refusedSpreadThen("", true, { id: 7 }), { id: 7 }, "a text"],
  ["refusedSpreadElse", () => input.refusedSpreadElse("", false, { id: 7 }), { id: 7 }, "a text"],
  ["refusedTextOrSized", () => input.refusedTextOrSized(""), "string", "a text"],
]

/** What each expression of the TSIR gives, and a function of the fixture for it: a value from outside (`assumed…`) or one of the program (`known…`). A
 * text says why no value of a record type comes from it. The table is total, so a new kind of expression has to be looked at. */
const PRIMITIVE = "it gives a primitive"
const GIVES: Readonly<Record<TsirExpr["k"], readonly Name[] | string>> = {
  lit: PRIMITIVE,
  num: PRIMITIVE,
  strConcat: PRIMITIVE,
  eq: PRIMITIVE,
  rel: PRIMITIVE,
  not: PRIMITIVE,
  typeTest: PRIMITIVE,
  lambda: "it gives a function, which has no record type of the program without a cast",
  libConst: ["knownAbsentFirst"],
  var: ["assumedListOfRecord", "assumedParameterWritten", "assumedLoopWritten", "knownLiteral", "knownConstant"],
  field: ["assumedField", "assumedHeld"],
  index: ["assumedElement"],
  call: ["assumedCall", "assumedAwaited", "assumedAwaitedHere", "assumedCallOfGiven", "knownResult", "knownAwaited", "knownAgain", "knownNew"],
  libCall: ["assumedAt", "assumedFilled", "assumedSortedOf", "knownSorted", "knownGivenSplit", "knownFlat"],
  extCall: ["assumedPopped"],
  logic: ["assumedAbsentAssigned", "assumedAndAssigned"],
  cond: ["assumedOneWay", "knownBothWays"],
  object: ["knownLiteral"],
  spreadUpdate: ["knownCopy"],
  spreadMerge: ["knownMerge"],
  array: ["knownGivenLiteral"],
  assumeCast: ["assumedCast", "knownCast"],
  yieldStar: "`assumedKindOfYielded` of the other file",
}
/** What each statement gives a name. */
const NO_VALUE = "it gives no name a value"
const BINDS: Readonly<Record<TsirStmt["k"], readonly Name[] | string>> = {
  let: ["assumedOneWay", "assumedLetLater", "assumedFieldDefault", "assumedItemDefault", "knownLiteral", "knownLetLater"],
  assign: ["assumedParameterWritten", "assumedWritten", "assumedChain", "assumedAbsentAssigned", "assumedAndAssigned"],
  forOf: ["assumedLoopWritten"],
  loop: ["assumedForInit", "assumedForUpdate"],
  switch: ["assumedCase"],
  if: ["assumedLetLater", "knownLetLater"],
  // What a `catch` binds is an `unknown`, which holds its kind.
  try: ["assumedCatch", "assumedFinally"],
  genBlock: "`assumedKindOfYielded` of the other file",
  expr: NO_VALUE,
  break: NO_VALUE,
  continue: NO_VALUE,
  return: NO_VALUE,
  throw: NO_VALUE,
}

describe("the kind of a value that a caller gives (T-P6-843)", () => {
  it.each(assumed)("%s: Node and the model differ, and the theorem has the entry that excludes the value", async (name, node, answer, model) => {
    expect(await node()).toEqual(answer)
    expect(answer).not.toEqual(model)
    expect(outcome(name)).toEqual(["extracted", []])
    expect(entries(name).length).toBeGreaterThan(0)
  })
  it.each(refused)("%s: an ordinary value has the type, so it is refused", (name, node, answer, kind) => {
    expect(node()).toEqual(answer)
    expect(outcome(name)).toEqual(["refused", ["TSL-E305"]])
    const line = outcomes.find((o) => o.decl === `v:${DIR}/input.ts#${name}`)!.span!.line
    const [message] = program.diagnostics.filter((d) => d.span?.line === line).map((d) => d.message)
    expect(message).toContain(`: ${kind} has the type \`${name.endsWith("OfObject") ? "{}" : ""}`)
    expect(message).toContain("as it is, and the model answers as for an object. A parameter of the type `unknown` holds which kind of value it is (spec 007 §6)")
  })
  it("every function of the fixture that is assumed or refused stands in a row", () => {
    const rows = new Set<string>([...assumed, ...refused].map(([name]) => name))
    // A primitive gets to a type with optional fields alone only through a `{}`, and no function asks what is in the rows.
    const others = ["assumedHeld", "assumedTruth", "assumedGivenRows", "assumedOrOfRecords", "assumedOfConstant", "assumedListOfLetter"]
    expect(Object.keys(input).filter((name) => /^(?:assumed|refused)/.test(name) && !rows.has(name)).sort()).toEqual([...others].sort())
    for (const name of others) expect(entries(name).length, name).toBeGreaterThan(0)
  })
  it("each way in which the TSIR gives a value has a function that uses it, and each other form of TypeScript is refused", () => {
    const named = [...Object.values(GIVES), ...Object.values(BINDS)].flatMap((of) => (typeof of === "string" ? [] : of))
    for (const name of named) expect([name, entries(name).length > 0]).toEqual([name, name.startsWith("assumed") || name === "knownCopy"])
    const inside = (name: string): ReadonlySet<string> => {
      const kinds = new Set<string>()
      const note = ({ k }: { readonly k: string }): void => void kinds.add(k)
      walkStmts(program.modules.flatMap((m) => m.functions).find((f) => f.id === `v:${DIR}/input.ts#${name}`)!.body, { expr: note, stmt: note })
      return kinds
    }
    const without = [...Object.entries(GIVES), ...Object.entries(BINDS)].flatMap(([k, of]) => (typeof of === "string" ? [] : of.filter((name) => !inside(name).has(k)).map((name) => `${name} has no ${k}`)))
    expect(without).toEqual([])
    expect(Object.fromEntries(Object.keys(noWay).map((name) => [name, outcome(name, "no-way.ts")]))).toEqual({
      loopOfName: ["refused", ["TSL-E230"]],
      lambdaParameter: ["refused", ["TSL-E230"]],
      fieldPattern: ["refused", ["TSL-E215"]],
      listPattern: ["refused", ["TSL-E215"]],
      restOfFields: ["refused", ["TSL-E230"]],
      defaultInParameter: ["refused", ["TSL-E230"]],
      writtenByClosure: ["refused", ["TSL-E302"]],
      setCurrent: ["refused", ["TSL-E215"]],
      moduleVariable: ["refused", ["TSL-E217"]],
      calledAtOnce: ["refused", ["TSL-E213"]],
      frozen: ["refused", ["TSL-E313"]],
      assignedInto: ["refused", ["TSL-E214"]],
      castThroughUnknown: ["refused", ["TSL-E101"]],
    })
  })
  it("a value that the program has handed out keeps its kind, whatever the code of a caller does to it", () => {
    const changed = (o: input.HasId): number => {
      Object.setPrototypeOf(o, Array.prototype)
      return Object.defineProperty(o, "length", { value: 0 }).id
    }
    expect([input.knownHandedOut(changed), entries("knownHandedOut")]).toEqual([false, []])
  })
  it("no entry and no refusal where the program makes the value, or nothing rests on its kind", () => {
    const known = Object.keys(input).filter((name) => name.startsWith("known"))
    expect(known.length).toBeGreaterThan(20)
    // The copy of a record rests on its fields, which is an entry of its own.
    for (const name of known.filter((n) => n !== "knownCopy")) expect([name, ...outcome(name), entries(name)]).toEqual([name, "extracted", [], []])
    expect(entries("knownCopy")).toEqual([expect.stringContaining("the first-position spread of")])
  })
  it("a type of Effect: a function that was given the members has it, and what the program makes needs no entry", () => {
    const some = Object.assign(() => 0, Option.some(1))
    expect([effect.assumedKindOfOption(some), effect.assumedKindOfMapped(some), effect.assumedKindOfEffect(Object.assign(() => 0, Effect.succeed(1))), effect.assumedListOfOption(Object.assign([1], Option.some(1)))]).toEqual(["function", "function", "function", true])
    for (const name of Object.keys(effect)) expect([name, ...outcome(name, "effect.ts"), entries(name).length]).toEqual([name, "extracted", [], name.startsWith("assumed") ? 1 : 0])
    expect(entries("assumedKindOfOption")[0]).toContain("is an object, never an array or a function that was given its members")
  })
  it("one entry for a question, also where the value is an operand of `||`", () => {
    expect(entries("assumedOrOfRecords")).toHaveLength(1)
  })
  it("the entry says what the value is, for each kind of type", () => {
    const says = (name: string) => entries(name).map((note) => note.replace(/^.*?\): /, ""))
    const by = "is decided by the static type, so a value typed"
    expect(says("assumedKindOfRecord")).toEqual([`\`typeof\` ${by} \`HasId\` is an object record, never an array, a function, a \`Date\` or a primitive that holds its fields (spec 007 §6)`])
    expect(says("assumedListOfDict")).toEqual([`\`Array.isArray\` ${by} \`{ [key: string]: number }\` is a plain object, never an array, a function or a primitive that has its keys (spec 007 §6)`])
    expect(says("assumedKindOfTuple")).toEqual([`\`typeof\` ${by} \`[number, number]\` is an array, never a function or another object that has the members of one (spec 007 §6)`])
    expect(says("assumedKindOfUnknowns")).toEqual([`\`typeof\` ${by} \`unknown[]\` is an array, never a function or another object that has the members of one (spec 007 §6)`])
    expect(says("assumedKindOfMap")).toEqual([`\`typeof\` ${by} \`Map<string, number>\` is an object, never an array or a function that has its members (spec 007 §6)`])
    expect(says("assumedKindOfOption")).toEqual([`\`typeof\` ${by} \`Option<number>\` is an object, never an array or a function that was given its members (spec 007 §6)`])
    expect(says("assumedKindOfDate")).toEqual([`\`typeof\` ${by} \`Date\` is an object, never an array or a function that was given its members (spec 007 §6)`])
    expect(says("assumedTruth")).toEqual([`a truth test ${by} \`Maybe\` is an object record, never an array, a function, a \`Date\` or a primitive that holds its fields (spec 007 §6)`])
    expect(says("assumedGivenDict")).toEqual([`what an \`unknown\` holds ${by} \`{ [key: string]: number }\` is a plain object, never an array, a function or a primitive that has its keys (spec 007 §6)`])
    // The list stays a list; each of its elements becomes an `unknown`.
    expect(says("assumedGivenDeep")).toEqual(says("assumedGivenDict"))
    expect(says("assumedGivenRows").map((note) => note.replace(/^.*value typed (`.*?`).*$/, "$1")).sort()).toEqual(["`{ [key: string]: number }[][]`", "`{ [key: string]: number }[]`", "`{ [key: string]: number }`"].sort())
  })
})

it("the name of a type in an entry (T-P6-843)", () => {
  const NUM: TsirType = { k: "num" }
  const absent: TsirType = { k: "option", some: NUM, none: "undef" }
  const named = (type: TsirType): string => describeType(type, new Map())
  const list = (elem: TsirType): string => named({ k: "array", elem, readonly: true })
  expect([list(NUM), list(absent), list({ k: "fn", params: [NUM], result: NUM, throws: null }), named({ k: "lib", model: "lib:ts/never#type", args: [] } as unknown as TsirType)]).toEqual(["number[]", "(number | undefined)[]", "((number) => number)[]", "never"])
  const from = (origin: Extract<TsirType, { k: "opaque" }>["origin"]): string => named({ k: "opaque", origin })
  expect([from({ k: "lib", name: "es/Date" }), from({ k: "lib", name: "unknown" }), from({ k: "package", pkg: "p", module: "m", export: "Handle" })]).toEqual(["Date", "unknown", "Handle"])
})

describe("what of a value becomes an `unknown` where a type is taken for another (T-P6-843)", () => {
  const NUM: TsirType = { k: "num" }
  const UNKNOWN: TsirType = { k: "opaque", origin: { k: "lib", name: "unknown" } }
  const DICT: TsirType = { k: "map", key: { k: "str" }, value: NUM, plain: true }
  const list = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true })
  const maybe = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
  const pairOf = (a: TsirType, b: TsirType): TsirType => ({ k: "tuple", elems: [a, b], readonly: true })
  const mapOf = (key: TsirType, value: TsirType): TsirType => ({ k: "map", key, value })
  const fnOf = (param: TsirType, result: TsirType): TsirType => ({ k: "fn", params: [param], result, throws: null })
  const ref = (decl: string): TsirType => ({ k: "ref", decl }) as TsirType
  const record = (a: TsirType, b: TsirType) => ({ k: "record", fields: [{ name: "a", type: a, optional: false }, { name: "b", type: b, optional: false }] })
  const decls = new Map<string, unknown>([
    ["from", record(DICT, NUM)],
    ["a", record(UNKNOWN, NUM)],
    ["b", record(DICT, UNKNOWN)],
    ["textOrDict", { k: "typeofUnion", members: [{ k: "str" }, DICT] }],
    ["textOrDicts", { k: "typeofUnion", members: [{ k: "str" }, list(DICT)] }],
    ["textOrList", { k: "typeofUnion", members: [{ k: "str" }, list(UNKNOWN)] }],
  ]) as unknown as DeclTable
  const option = (arg: TsirType): TsirType => ({ k: "lib", name: "Option", args: [arg] }) as unknown as TsirType
  it.each<readonly [what: string, from: TsirType, to: TsirType, given: readonly TsirType[]]>([
    ["itself", DICT, UNKNOWN, [DICT]],
    ["a list and what it holds", list(DICT), UNKNOWN, [list(DICT), DICT]],
    ["the elements of a list", list(DICT), list(UNKNOWN), [DICT]],
    ["a value that may be absent", maybe(list(DICT)), maybe(list(UNKNOWN)), [DICT]],
    ["a value that the other type lets be absent", list(DICT), maybe(list(UNKNOWN)), [DICT]],
    ["a member of a union", list(ref("textOrDict")), list(UNKNOWN), [DICT]],
    ["a value taken for a union", list(DICT), ref("textOrList"), [DICT]],
    ["a union taken for another type", ref("textOrDict"), { k: "map", key: { k: "str" }, value: UNKNOWN, plain: true }, []],
    ["a union with a list in it", ref("textOrDicts"), list(UNKNOWN), [DICT]],
    ["what a function gives back", fnOf(NUM, DICT), fnOf(NUM, UNKNOWN), [DICT]],
    ["what a function is given", fnOf(UNKNOWN, NUM), fnOf(DICT, NUM), [DICT]],
    ["not what a function may be given", fnOf(DICT, NUM), fnOf(UNKNOWN, NUM), []],
    ["the values of a `Map`", mapOf(NUM, DICT), mapOf(NUM, UNKNOWN), [DICT]],
    ["the keys of a `Map`", mapOf(DICT, NUM), mapOf(UNKNOWN, NUM), [DICT]],
    ["what an `Option` holds", option(DICT), option(UNKNOWN), [DICT]],
    ["a place of a tuple", pairOf(NUM, DICT), pairOf(NUM, UNKNOWN), [DICT]],
    ["not the other place of a tuple", pairOf(NUM, DICT), pairOf(UNKNOWN, DICT), []],
    ["a field", ref("from"), ref("a"), [DICT]],
    ["not another field", ref("from"), ref("b"), []],
  ])("%s", (_, from, to, given) => {
    const found = kindsGivenUp(from, to, decls).map(({ type }) => JSON.stringify(type))
    expect([...found].sort()).toEqual(given.map((type) => JSON.stringify(type)).sort())
  })
})
