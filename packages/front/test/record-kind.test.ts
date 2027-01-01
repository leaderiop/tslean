import { beforeEach, describe, expect, it } from "vitest"
import * as input from "./fixtures/record-kind/input.ts"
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
const outcome = (name: string) => {
  const found = outcomes.find((o) => o.decl === `v:${DIR}/input.ts#${name}`)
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
const asFunction = <T extends object>(like: T): (() => number) & T => new Proxy(Object.assign(() => 0, like), { get: (_, name) => Reflect.get(like, name) })
const pair: readonly [number, number] = [1, 2]
const numbers: readonly number[] = []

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
  ["assumedKindOfMap", () => input.assumedKindOfMap(asFunction(new Map<string, number>())), "function", "object"],
  ["assumedKindOfSet", () => input.assumedKindOfSet(asFunction(new Set<number>())), "function", "object"],
  ["assumedFlat", () => input.assumedFlat(Object.assign([1, 2], { id: 1 })), 2, 1],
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
  ["assumedTextOrRecord", () => input.assumedTextOrRecord(list), true, false],
  ["assumedGeneric", () => input.assumedGeneric(fn), "function", "object"],
  ["assumedGivenDict", () => input.assumedGivenDict(keyedList), true, false],
  ["assumedGivenList", () => input.assumedGivenList(asFunction(numbers)), "function", "object"],
  ["assumedGivenAbsent", () => input.assumedGivenAbsent(keyedList), true, false],
  ["assumedGivenInside", () => input.assumedGivenInside(keyedList), true, false],
  ["assumedGivenItem", () => input.assumedGivenItem([keyedList]), true, false],
  ["assumedGivenBack", () => Array.isArray(input.assumedGivenBack(keyedList)), true, false],
  ["assumedGivenDeep", () => input.assumedGivenDeep([keyedList]), true, false],
  ["assumedOneWay", () => input.assumedOneWay(false, fn), "function", "object"],
  ["assumedWritten", () => input.assumedWritten([fn]), "function", "object"],
  ["assumedSelf", () => input.assumedSelf(fn, 1), "function", "object"],
]

const refused: readonly (readonly [name: Name, node: () => unknown, answer: unknown, kind: string])[] = [
  ["refusedKindOfObject", () => input.refusedKindOfObject(() => 0), "function", "a function"],
  ["refusedListOfObject", () => input.refusedListOfObject([1]), true, "a list"],
  ["refusedKindOfSized", () => input.refusedKindOfSized(""), "string", "a text"],
  ["refusedListOfSized", () => input.refusedListOfSized([1]), true, "a list"],
  ["refusedKindOfNamed", () => input.refusedKindOfNamed(() => 0), "function", "a function"],
  ["refusedKindOfFixed", () => input.refusedKindOfFixed(0), "number", "a number"],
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
  ["refusedTextOrSized", () => input.refusedTextOrSized(""), "string", "a text"],
]

describe("the kind of a value that a caller gives (T-P6-843)", () => {
  it.each(assumed)("%s: Node and the model differ, and the theorem has the entry that excludes the value", (name, node, answer, model) => {
    expect(node()).toEqual(answer)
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
    const others = ["assumedTruth", "assumedGivenRows"]
    expect(Object.keys(input).filter((name) => /^(?:assumed|refused)/.test(name) && !rows.has(name)).sort()).toEqual([...others].sort())
    for (const name of others) expect(entries(name).length, name).toBeGreaterThan(0)
  })
  it("no entry and no refusal where the program makes the value, or nothing rests on its kind", () => {
    const known = Object.keys(input).filter((name) => name.startsWith("known"))
    expect(known.length).toBeGreaterThan(20)
    // The copy of a record rests on its fields, which is an entry of its own.
    for (const name of known.filter((n) => n !== "knownCopy")) expect([name, ...outcome(name), entries(name)]).toEqual([name, "extracted", [], []])
    expect(entries("knownCopy")).toEqual([expect.stringContaining("the first-position spread of")])
  })
  it("the entry says what the value is, for each kind of type", () => {
    const says = (name: string) => entries(name).map((note) => note.replace(/^.*?\): /, ""))
    const by = "is decided by the static type, so a value typed"
    expect(says("assumedKindOfRecord")).toEqual([`\`typeof\` ${by} \`HasId\` is an object record, never an array, a function, a \`Date\` or a primitive that holds its fields (spec 007 §6)`])
    expect(says("assumedListOfDict")).toEqual([`\`Array.isArray\` ${by} \`{ [key: string]: number }\` is a plain object, never an array or a function that has its keys (spec 007 §6)`])
    expect(says("assumedKindOfTuple")).toEqual([`\`typeof\` ${by} \`[number, number]\` is an array, never a function or another object that has the members of one (spec 007 §6)`])
    expect(says("assumedKindOfMap")).toEqual([`\`typeof\` ${by} \`Map<string, number>\` is an object, never an array or a function that has its members (spec 007 §6)`])
    expect(says("assumedTruth")).toEqual([`a truth test ${by} \`Maybe\` is an object record, never an array, a function, a \`Date\` or a primitive that holds its fields (spec 007 §6)`])
    expect(says("assumedGivenDict")).toEqual([`what an \`unknown\` holds ${by} \`{ [key: string]: number }\` is a plain object, never an array or a function that has its keys (spec 007 §6)`])
    // The list stays a list; each of its elements becomes an `unknown`.
    expect(says("assumedGivenDeep")).toEqual(says("assumedGivenDict"))
    expect(says("assumedGivenRows").map((note) => note.replace(/^.*value typed (`.*?`).*$/, "$1")).sort()).toEqual(["`{ [key: string]: number }[][]`", "`{ [key: string]: number }[]`", "`{ [key: string]: number }`"].sort())
  })
})
