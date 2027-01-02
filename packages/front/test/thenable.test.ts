import { Option } from "effect"
import { beforeEach, describe, expect, it } from "vitest"
import * as elsewhere from "./fixtures/thenable/elsewhere.ts"
import * as inside from "./fixtures/thenable/inside.ts"
import * as outside from "./fixtures/thenable/outside.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-844 (EL-COMP-007 §10): Node calls the member `then` of what an async function gives back, and takes what it hands on. TypeScript lets a caller's object
 * have one that no type shows: nothing here is cast, and this file is type-checked. */
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/thenable"

let program!: Extraction["program"]
let outcomes!: Extraction["outcomes"]
beforeEach(async () => {
  ;({ program, outcomes } = await extractCached(`${DIR}/tsconfig.json`, ROOT))
})
const ofDecl = (file: string, name: string) => `v:${DIR}/${file}#${name}`
const codes = (file: string, name: string) => outcomes.find((o) => o.decl === ofDecl(file, name))?.codes
/** What the refusals in the statement of a declaration say. */
const messages = (file: string, name: string): readonly string[] => {
  const at = outcomes.find((o) => o.decl === ofDecl(file, name))?.span
  return program.diagnostics.filter((d) => d.code === "TSL-E407" && at !== undefined && d.span?.file === at.file && d.span.start >= at.start && d.span.start < at.end).map((d) => d.message)
}
const entries = (name: string) => program.modules.flatMap((m) => m.assumptions).filter((a) => a.id.startsWith(`a:then.${name}.`))

const TAKEN = "taken"
type Call = (give: (v: unknown) => void) => void
const call: Call = (give) => { give(TAKEN) }
/** `made` with a member `then` of its own. */
const hiding = <T extends object>(made: T): T => Object.assign(made, { then: call })
const rec = (): outside.Rec => hiding({ id: 1 })
/** An object whose `then` can be called from the second time on that it is asked for. */
const second = (): outside.Rec => {
  let asked = 0
  return Object.defineProperty({ id: 1 }, "then", { get: () => (++asked > 1 ? call : undefined) })
}
/** What `given` comes to, in a list, or nothing within some turns. */
const comesTo = async (given: Promise<unknown>): Promise<readonly unknown[]> => {
  const turns = (async () => { for (let i = 0; i < 50; i++) await null; return ["never ends"] })()
  return Promise.race([given.then((v) => [v]), turns])
}

/** Each function with the entry, and a call of it where Node takes what the hidden `then` hands on. */
const ASSUMED: Readonly<Record<string, () => Promise<unknown>>> = {
  assumedRecord: () => outside.assumedRecord(rec()),
  assumedClass: () => outside.assumedClass(hiding(new outside.Cls(1))),
  assumedTag: () => outside.assumedTag(hiding({ k: "b" })),
  assumedDictionary: () => outside.assumedDictionary(hiding({ a: 1 })),
  assumedCalls: () => outside.assumedCalls({ then: call }),
  assumedList: () => outside.assumedList(hiding([1])),
  assumedTuple: () => { const pair: [number, string] = [1, "a"]; return outside.assumedTuple(hiding(pair)) },
  assumedMap: () => outside.assumedMap(hiding(new Map([["a", 1]]))),
  assumedSet: () => outside.assumedSet(hiding(new Set([1]))),
  assumedDate: () => outside.assumedDate(hiding(new Date(0))),
  assumedFunction: () => outside.assumedFunction(hiding((n: number) => n)),
  assumedOptional: () => outside.assumedOptional(rec()),
  assumedOrNumber: () => outside.assumedOrNumber(rec()),
  assumedUnknown: () => outside.assumedUnknown(rec()),
  assumedVoid: () => outside.assumedVoid(rec),
  assumedVoidHeld: () => outside.assumedVoidHeld(rec),
  assumedOption: () => outside.assumedOption(hiding(Option.some(1))),
  assumedArrow: () => outside.assumedArrow(rec()),
  assumedTry: () => outside.assumedTry(rec()),
  // Node asks once at the inner `return`, and again at the outer one.
  assumedAwait: () => outside.assumedAwait(second()),
  assumedAwaited: () => outside.assumedAwaited(second()),
  assumedCopy: () => outside.assumedCopy(rec()),
  assumedCopyOver: () => outside.assumedCopyOver(rec()),
  assumedFrozen: () => outside.assumedFrozen(rec()),
  // A function with a field `id` is a `Rec` of a caller.
  assumedByKey: () => outside.assumedByKey(["then"], Object.assign((give: (v: unknown) => void) => { give(TAKEN) }, { id: 1 })),
  assumedThenRecord: () => outside.assumedThenRecord(Object.assign((give: (v: unknown) => void) => { give(TAKEN) }, { id: 1 })),
  assumedEither: () => outside.assumedEither(false, rec()),
  assumedAssigned: () => outside.assumedAssigned(true, rec()),
  assumedElement: () => outside.assumedElement([rec()]),
  assumedField: () => outside.assumedField({ of: rec() }),
  assumedGiven: () => outside.assumedGiven(rec),
  assumedThrough: () => outside.assumedThrough(rec()),
  assumedShown: () => outside.assumedShown((o) => void hiding(o)),
  assumedShownAs: () => outside.assumedShownAs((o) => void hiding(o)),
  assumedShownInside: () => outside.assumedShownInside(({ of }) => void hiding(of)),
  assumedShownBack: () => outside.assumedShownBack((given) => void hiding(given())),
  assumedShownList: () => outside.assumedShownList([1], (x, _i, all) => (hiding(all), x)),
  // Whoever imports the constant gets it. The last row: it stays changed.
  assumedConstant: () => { hiding(outside.shared); return outside.assumedConstant() },
}

describe("an async function that can give back an object from outside has an entry", () => {
  it.each(Object.keys(ASSUMED))("%s: Node takes what the `then` hands on", async (name) => {
    expect(codes("outside.ts", name)).toEqual([])
    expect(entries(name)).toHaveLength(1)
    expect(await comesTo(ASSUMED[name]!())).toEqual([TAKEN])
  })

  it("has a row for each function of the fixture, and no entry where the program makes the value and keeps it", () => {
    const names = outcomes.flatMap((o) => (o.decl.startsWith(ofDecl("outside.ts", "")) ? [o.decl.slice(ofDecl("outside.ts", "").length)] : []))
    expect(names.filter((name) => name.startsWith("assumed")).sort()).toEqual(Object.keys(ASSUMED).sort())
    const known = names.filter((name) => name.startsWith("known"))
    expect(known.length).toBeGreaterThan(15)
    for (const name of known) expect([name, codes("outside.ts", name), entries(name)]).toEqual([name, [], []])
  })

  it("the words of the entry: a `then` of its own or inherited, and one that hands on nothing", async () => {
    const [entry] = entries("assumedRecord")
    expect(entry?.k).toBe("external")
    expect(entry?.note).toContain("no member `then` that can be called, of its own or inherited: Node would call it, and the result would be what it hands on, or the call would never end")
    class Inherits { readonly id: number = 1; then(give: (v: unknown) => void): void { give(TAKEN) } }
    expect(await comesTo(outside.assumedRecord(new Inherits()))).toEqual([TAKEN])
    expect(await comesTo(outside.assumedRecord(Object.assign({ id: 1 }, { then: () => {} })))).toEqual(["never ends"])
    const plain = Object.assign({ id: 1 }, { then: 5 })
    expect(await comesTo(outside.assumedRecord(plain))).toEqual([plain])
  })

  it("an object that is given back inside another one is not asked", async () => {
    const o = rec()
    expect(await comesTo(outside.knownInField(o))).toEqual([{ of: o }])
    expect(await comesTo(outside.knownInList(o))).toEqual([[o]])
    expect(await comesTo(outside.knownCopiedFields(o))).toEqual([{ id: 1 }])
  })
})

const WRITTEN = "the object has a member `then` whose value can be a function. Node calls it"
const SHOWN = "the type of this value shows an object with a member `then` that can be called. Node calls it"
const KEY = "the dictionary can have the key `then` with a value that can be a function. Node calls it"
const ANY_KEY = "the dictionary can have the key `then`, since its keys are not known here, with a value that can be a function. Node calls it"
const withThen = { id: 1, then: call }

/** Each function that makes an object with a `then`, or has one by its type: what the refusal says, a call in Node, and its result. */
const INSIDE: Readonly<Record<string, readonly [string, () => Promise<unknown>, unknown?]>> = {
  byConstant: [SHOWN, inside.byConstant, { id: 2 }],
  byLocal: [WRITTEN, () => inside.byLocal(1)],
  byShorthand: [WRITTEN, () => inside.byShorthand(call)],
  byQuotes: [WRITTEN, inside.byQuotes],
  bySpread: [WRITTEN, inside.bySpread],
  byMerge: [WRITTEN, () => inside.byMerge(true)],
  byOptional: [WRITTEN, () => inside.byOptional(call)],
  byUnknown: [WRITTEN, () => inside.byUnknown(call)],
  byVoid: [WRITTEN, () => inside.byVoid(() => call)],
  byDictionary: [KEY, inside.byDictionary],
  byConstantKey: [KEY, inside.byConstantKey],
  byKey: [ANY_KEY, () => inside.byKey("then", call)],
  byKeys: [ANY_KEY, () => inside.byKeys(["then"], call)],
  byKeysUnknown: [ANY_KEY, () => inside.byKeysUnknown(["then"], call)],
  byMethod: [SHOWN, () => inside.byMethod(1)],
  byGetter: [SHOWN, () => inside.byGetter(1)],
  byRefusedMethod: [SHOWN, () => inside.byRefusedMethod(1)],
  byType: [SHOWN, () => inside.byType(withThen)],
  byTypeOfClass: [SHOWN, () => inside.byTypeOfClass(withThen)],
  byTypeOptional: [SHOWN, () => inside.byTypeOptional(withThen)],
  byTypeUnknown: [SHOWN, () => inside.byTypeUnknown(withThen)],
  byTypeInList: [SHOWN, () => inside.byTypeInList([withThen])],
  byTypeGiven: [SHOWN, () => inside.byTypeGiven(() => withThen)],
}

describe("an object with a `then` that the program makes is refused where there is an async function", () => {
  it.each(Object.keys(INSIDE))("%s", async (name) => {
    const [says, run, result = TAKEN] = INSIDE[name]!
    expect(codes("inside.ts", name)).toContain("TSL-E407")
    expect(messages("inside.ts", name).join("\n")).toContain(says)
    expect(await comesTo(run())).toEqual([result])
  })

  it("so are a constant, a function that is not async, and each class with a method or an accessor of the name", () => {
    for (const name of ["wide", "plain", "readOnly", "WithMethod.constructor", "WithGetter.constructor", "WithRefused.constructor"]) expect([name, codes("inside.ts", name)]).toEqual([name, ["TSL-E407"]])
    expect(messages("inside.ts", "WithRefused.constructor").join("\n")).toContain("the class `WithRefused` has a method or an accessor `then`, and an accessor is refused whatever it gives. Node calls it")
  })

  it("the refusal names an async function, which can stand in another file", () => {
    expect(messages("inside.ts", "wide").join("\n")).toMatch(/Node calls it when an async function gives the object back, such as `\w+` \(packages\/front\/test\/fixtures\/thenable\/\w+\.ts, line \d+\), and takes what it hands on for the result: give the member another name/)
  })

  it("a dictionary with other keys is accepted, and a `then` of each type that can never be called", () => {
    const names = ["otherKeys", "thenNumber", "thenText", "thenBoolean", "thenBigint", "thenNull", "thenOnlyNull", "thenUndefined", "thenOnlyUndefined", "thenLiteral", "thenLiterals", "thenList", "thenTuple", "thenNumberOrText"]
    for (const name of names) expect([name, codes("inside.ts", name), entries(name)]).toEqual([name, [], []])
  })

  it("nor where each async function gives back a primitive, a list, or an object that is made for it", async () => {
    const { program: small, outcomes: all } = await extractCached(`${DIR}/no-object/tsconfig.json`, ROOT)
    expect(all.filter((o) => o.codes.length > 0)).toEqual([])
    expect(small.modules.flatMap((m) => m.functions.filter((fn) => fn.effects.async)).map((fn) => fn.name).sort()).toEqual(["counts", "list", "made", "nothing", "pair", "size", "text"])
  })

  it("without an async function nothing is refused", async () => {
    const { outcomes: alone } = await extractCached(`${DIR}/no-async/tsconfig.json`, ROOT)
    expect(alone.flatMap((o) => (o.decl.startsWith("v:") ? [[o.decl.replace(/^.*#/, ""), o.codes]] : []))).toEqual([["build", []], ["Step.then", []], ["Step.constructor", []], ["run", []]])
  })
})

/** Other ways to such an object. Who makes the front end accept one has to ask about its `then`: until then the row is red. */
const ELSEWHERE: Readonly<Record<string, readonly [string, () => Promise<unknown>]>> = {
  byAssign: ["TSL-E214", () => elsewhere.byAssign(rec())],
  byWrite: ["TSL-E314", () => elsewhere.byWrite(["then"], call)],
  byComputedKey: ["TSL-E214", () => elsewhere.byComputedKey("then", call)],
  bySpreadDictionary: ["TSL-E101", () => elsewhere.bySpreadDictionary({ then: call })],
  byAccessor: ["TSL-E214", () => elsewhere.byAccessor(1)],
  byObjectMethod: ["TSL-E214", () => elsewhere.byObjectMethod(1)],
  byInherited: ["TSL-E205", () => elsewhere.byInherited(1)],
  byClassField: ["TSL-E205", () => elsewhere.byClassField(1)],
  byClassItself: ["TSL-E213", elsewhere.byClassItself],
  byFunction: ["TSL-E230", elsewhere.byFunction],
}

describe("other ways to an object with a `then` are refused for a reason of their own", () => {
  it.each(Object.keys(ELSEWHERE))("%s", async (name) => {
    const [code, run] = ELSEWHERE[name]!
    expect(codes("elsewhere.ts", name)).toContain(code)
    expect(await comesTo(run())).toEqual([TAKEN])
  })

  it("a function of the program has no record type, so a record under the key `then` cannot be called", () => {
    expect(codes("elsewhere.ts", "asRecord")).toEqual(["TSL-E305"])
    expect(codes("elsewhere.ts", "hold")).toEqual([])
  })
})
