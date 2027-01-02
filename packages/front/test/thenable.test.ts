import type { ExternalId, LocalId, Place, SourceSpan, TsirExpr, TsirFunction, TsirStmt } from "@ts-lean/tsir"
import { Effect, Option } from "effect"
import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it } from "vitest"
import * as elsewhere from "./fixtures/thenable/elsewhere.ts"
import * as inside from "./fixtures/thenable/inside.ts"
import * as outside from "./fixtures/thenable/outside.ts"
import { otherAsyncFunctions } from "../src/adapters/async.ts"
import { extractProgram } from "../src/extract.ts"
import { thenRefusals } from "../src/hidden-then.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { WrittenFiles } from "./support/written-files.ts"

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
/** The entries of a function, or of the one instance of a generic one. */
const entries = (name: string) => program.modules.flatMap((m) => m.assumptions).filter((a) => a.id.startsWith(`a:then.${name}.`) || a.id.startsWith(`a:then.${name}__`))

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
  assumedMerge: () => outside.assumedMerge(rec(), true),
  assumedCopyOver: () => outside.assumedCopyOver(rec()),
  assumedFrozen: () => outside.assumedFrozen(rec()),
  // A function with a field `id` is a `Rec` of a caller.
  assumedByKey: () => outside.assumedByKey(["then"], Object.assign((give: (v: unknown) => void) => { give(TAKEN) }, { id: 1 })),
  assumedThenRecord: () => outside.assumedThenRecord(Object.assign((give: (v: unknown) => void) => { give(TAKEN) }, { id: 1 })),
  assumedEither: () => outside.assumedEither(false, rec()),
  assumedAssigned: () => outside.assumedAssigned(true, rec()),
  assumedGeneric: () => outside.assumedGeneric(rec()),
  assumedSecond: () => outside.assumedSecond(1, rec()),
  assumedByKeyOf: () => outside.assumedByKeyOf({ a: rec() }, "a"),
  assumedAt: () => outside.assumedAt([rec()]),
  assumedElement: () => outside.assumedElement([rec()]),
  assumedField: () => outside.assumedField({ of: rec() }),
  assumedShownWalked: () => outside.assumedShownWalked(1, (all) => (hiding(all), 1)),
  assumedShownInList: () => outside.assumedShownInList(([o]) => void (o === undefined ? o : hiding(o))),
  assumedShownTwice: () => outside.assumedShownTwice((o) => void hiding(o)),
  assumedShownAssigned: () => outside.assumedShownAssigned((o) => void hiding(o)),
  assumedFound: () => outside.assumedFound([rec()]),
  assumedThenEither: () => outside.assumedThenEither(false, Object.assign((give: (v: unknown) => void) => { give(TAKEN) }, { id: 1 })),
  assumedNewThen: () => outside.assumedNewThen(Object.assign((give: (v: unknown) => void) => { give(TAKEN) }, { id: 1 })),
  assumedGiven: () => outside.assumedGiven(rec),
  assumedThrough: () => outside.assumedThrough(rec()),
  assumedShown: () => outside.assumedShown((o) => void hiding(o)),
  assumedShownAs: () => outside.assumedShownAs((o) => void hiding(o)),
  assumedShownInside: () => outside.assumedShownInside(({ of }) => void hiding(of)),
  assumedShownBack: () => outside.assumedShownBack((given) => void hiding(given())),
  assumedShownList: () => outside.assumedShownList([1], (x, _i, all) => (hiding(all), x)),
  assumedShownUnsaid: () => outside.assumedShownUnsaid(1, (x: number, _i?: number, all?: readonly number[]) => (hiding(all ?? []), x)),
  // Whoever imports the constant gets it. The last row: it stays changed.
  assumedConstant: () => { hiding(outside.shared); return outside.assumedConstant() },
}

describe("an async function that can give back an object from outside has an entry", () => {
  it.each(Object.keys(ASSUMED))("%s: Node takes what the `then` hands on", async (name) => {
    expect(codes("outside.ts", name) ?? []).toEqual([])
    expect(entries(name)).toHaveLength(1)
    expect(await comesTo(ASSUMED[name]!())).toEqual([TAKEN])
  })

  it("has a row for each function of the fixture, and no entry where the program makes the value and keeps it", () => {
    const names = outcomes.flatMap((o) => (o.decl.startsWith(ofDecl("outside.ts", "")) ? [o.decl.slice(ofDecl("outside.ts", "").length)] : []))
    expect(names.filter((name) => name.startsWith("assumed")).map((name) => name.replace(/__.*$/, "")).sort()).toEqual(Object.keys(ASSUMED).sort())
    const known = names.filter((name) => name.startsWith("known"))
    expect(known.length).toBeGreaterThan(15)
    for (const name of known) expect([name, codes("outside.ts", name), entries(name)]).toEqual([name, [], []])
  })

  it("has an entry too where the program makes the object in a form that the list does not name", async () => {
    for (const name of ["widerByCall", "widerByAwait", "widerOwnCopy", "widerTested"] as const) {
      expect([name, codes("outside.ts", name), entries(name).length]).toEqual([name, [], 1])
      expect(await comesTo(outside[name](4))).toEqual([{ id: 4 }])
    }
    expect([codes("outside.ts", "widerReduced"), entries("widerReduced").length, await comesTo(outside.widerReduced(4))]).toEqual([[], 1, [[4]]])
    expect([codes("outside.ts", "widerEffect"), entries("widerEffect").length, (await comesTo(outside.widerEffect(4))).map(Effect.isEffect)]).toEqual([[], 1, [true]])
    expect([codes("outside.ts", "widerNoop"), entries("widerNoop").length, await comesTo(outside.widerNoop(4))]).toEqual([[], 1, [undefined]])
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
  bySpreadElse: [WRITTEN, () => inside.bySpreadElse(false)],
  byKeysSpread: [ANY_KEY, () => inside.byKeysSpread(["then"], call)],
  byPair: [ANY_KEY, () => inside.byPair(["then", call])],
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

  it("the refusal names an async function and the `return` that matter, which can stand in another file", () => {
    expect(messages("inside.ts", "wide").join("\n")).toMatch(/Node calls it when an async function gives the object back, such as `\w+` \(packages\/front\/test\/fixtures\/thenable\/\w+\.ts, line (\d+)\) by its `return` in line \1, and takes what it hands on for the result: give the member another name/)
  })

  it("a dictionary with other keys is accepted, and a `then` of each type that can never be called", () => {
    const names = ["otherKeys", "otherName", "thenNumber", "thenText", "thenBoolean", "thenBigint", "thenNull", "thenOnlyNull", "thenUndefined", "thenOnlyUndefined", "thenLiteral", "thenLiterals", "thenList", "thenTuple", "thenNumberOrText"]
    for (const name of names) expect([name, codes("inside.ts", name), entries(name)]).toEqual([name, [], []])
  })

  it("a `then` of a type that only a caller's function can have is accepted, and the result has the entry", async () => {
    for (const name of ["thenRecordOrNone", "thenRecordOrNumber", "thenKind", "thenMap", "thenSet", "thenObject"]) expect([name, codes("inside.ts", name), entries(name).length]).toEqual([name, [], 1])
    expect(await comesTo(inside.thenRecordOrNumber(Object.assign((give: (v: unknown) => void) => { give(TAKEN) }, { id: 1 })))).toEqual([TAKEN])
    expect(await comesTo(inside.thenObject(call))).toEqual([TAKEN])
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

/** T-P6-382: written out, 30 levels of a tuple that has the next one twice are 2^30 types, and the search for a shown `then` begins only where a type shows one. */
it("a shown `then` beside 30 levels of nested tuples: only what has it is refused", { timeout: 60_000 }, async () => {
  const files = new WrittenFiles("tsl-thenable-deep-")
  files.write("tsconfig.json", programConfig({ compilerOptions: { strict: true, exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: true, noEmit: true, target: "esnext", module: "nodenext", types: [] }, files: ["input.ts"] }))
  const refusedAt = async (levels: number) => {
    const levelsOf = (name: string, last: string): readonly string[] => [`type ${name}0 = ${last}`, ...Array.from({ length: levels }, (_, i) => `type ${name}${i + 1} = readonly [${name}${i}, ${name}${i}]`)]
    files.write("input.ts", `interface Rec { readonly id: number }
interface Later { readonly id: number; readonly then: (give: (text: string) => void) => void }
${[...levelsOf("Plain", "Rec"), ...levelsOf("Holding", "Later")].join("\n")}
export async function give(r: Rec): Promise<Rec> { return r }
export function plain(t: Plain${levels}): Plain${levels} { const [a, b] = t; return [b, a] }
export function holding(t: Holding${levels}): Holding${levels} { const [a, b] = t; return [b, a] }
`)
    const { outcomes: all } = await extractProgram(`${files.root}/tsconfig.json`, { repoRoot: files.root })
    return Object.fromEntries(all.filter((o) => o.decl.startsWith("v:")).map((o) => [o.decl.replace(/^.*#/, ""), o.codes]))
  }
  const refused = { give: [], plain: [], holding: ["TSL-E407"] }
  expect(await refusedAt(10)).toEqual(refused)
  expect(await refusedAt(30)).toEqual(refused)
})

/** Each function beside no other async function of its file: what another one gives back must not be the only reason for a refusal. */
describe("the same with one async function in the program", () => {
  const files = new WrittenFiles("tsl-thenable-")
  const isAsync = (line: string): boolean => line.startsWith("export async function ")
  /** What becomes of the async function `name` in a program with the other lines of its file. */
  const alone = async (file: string, name: string) => {
    const lines = readFileSync(`${ROOT}/${DIR}/${file}`, "utf8").split("\n")
    const kept = lines.filter((line) => !isAsync(line) || line.startsWith(`export async function ${name}(`) || (name === "byConstant" && line.startsWith("export async function give(")))
    expect(kept.filter(isAsync)).toHaveLength(name === "byConstant" ? 2 : 1)
    files.write("input.ts", kept.join("\n"))
    files.write("tsconfig.json", programConfig({ compilerOptions: { strict: true, exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: true, noEmit: true, target: "esnext", module: "nodenext", types: [] }, files: ["input.ts"] }))
    const { program: small, outcomes: all } = await extractProgram(`${files.root}/tsconfig.json`, { repoRoot: files.root })
    return { codes: Object.fromEntries(all.map((o) => [o.decl.replace(/^.*#/, ""), o.codes])), entries: small.modules.flatMap((m) => m.assumptions).filter(({ id }) => id.startsWith("a:then.")).map(({ id }) => id) }
  }

  it.each(Object.keys(INSIDE))("%s is refused", async (name) => {
    expect((await alone("inside.ts", name)).codes[name]).toContain("TSL-E407")
  })
  it("so are the classes of each `new` with a `then`, and their constructors", async () => {
    for (const [name, of] of [["byMethod", "WithMethod"], ["byGetter", "WithGetter"], ["byRefusedMethod", "WithRefused"]] as const) {
      const { codes: of1 } = await alone("inside.ts", name)
      expect([name, of1[`${of}.constructor`], of1[`${of}.then`]?.includes("TSL-E407")]).toEqual([name, ["TSL-E407"], true])
    }
  })
  it("a `then` that can never be called leaves the others accepted, and one of a caller has the entry", async () => {
    const number = await alone("inside.ts", "thenNumber")
    expect([number.codes["thenNumber"], number.codes["WithMethod.constructor"], number.codes["wide"], number.entries]).toEqual([[], [], [], []])
    const record = await alone("inside.ts", "thenRecordOrNone")
    expect([record.codes["thenRecordOrNone"], record.codes["WithMethod.constructor"], record.entries]).toEqual([[], ["TSL-E407"], ["a:then.thenRecordOrNone.1"]])
  })
  it("the other ways are refused", async () => {
    for (const [name, [code]] of Object.entries(ELSEWHERE)) expect([name, (await alone("elsewhere.ts", name)).codes[name]]).toEqual([name, expect.arrayContaining([code])])
  })
})

/** What is refused of `build`, which makes an object with a `then` in a program of its own, beside these async functions and no other. */
const buildBeside = async (functionsOf: (fns: readonly TsirFunction[]) => readonly TsirFunction[]): Promise<readonly string[]> => {
  const { program: building } = await extractCached(`${DIR}/no-async/tsconfig.json`, ROOT)
  const modules = program.modules.map((m) => ({ ...m, constants: [], functions: [...m.functions.filter((fn) => !fn.effects.async), ...functionsOf(m.functions.filter((fn) => fn.effects.async))] }))
  return thenRefusals({ ...program, modules: [...building.modules, ...modules] }, [], () => []).filter(({ decl }) => decl.endsWith("no-async/input.ts#build")).map(({ message }) => message)
}
const beside = (names: readonly string[]) => buildBeside((fns) => fns.filter((fn) => names.includes(fn.name.replace(/__.*$/, ""))))

describe("which async functions make an object with a `then` matter: each but those that give back what is in sight", () => {
  const namesOf = (start: string) => program.modules.flatMap((m) => m.functions).filter((fn) => fn.effects.async && fn.name.startsWith(start)).map((fn) => fn.name.replace(/__.*$/, ""))
  it("the forms of the list, all in one program", async () => {
    expect(namesOf("known").length).toBeGreaterThan(15)
    expect(await beside(namesOf("known"))).toEqual([])
  })
  it("any other form, each beside all of the list, with the function and its `return`", async () => {
    const others = [...namesOf("assumed"), ...namesOf("wider")]
    expect(others.length).toBeGreaterThan(40)
    for (const name of others) {
      const [message = ""] = await beside([...namesOf("known"), name])
      const fn = program.modules.flatMap((m) => m.functions).find((f) => f.name.replace(/__.*$/, "") === name)!
      const line = fn.span.line + (name === "assumedTry" ? 2 : 0)
      expect([name, message.includes(`such as \`${fn.name}\` (${DIR}/outside.ts, line ${fn.span.line}) by its \`return\` in line ${line}, and takes`)], message).toEqual([name, true])
    }
  })
  it("a local that is written to, stored or thrown, and a value from a package: none of the list, and no accepted program has one today", async () => {
    const knownLocal = program.modules.flatMap((m) => m.functions).find((fn) => fn.name === "knownLocal")!
    const [first, ...rest] = knownLocal.body
    if (first?.k !== "let" || first.init === null) throw new Error("the first statement is `const r`")
    const { init, id } = first
    const r: TsirExpr = { k: "var", ref: id, type: init.type, span: init.span }
    const then = (local: LocalId): Place => ({ k: "field", base: { k: "local", local }, name: "then" })
    const bodies: Readonly<Record<string, readonly TsirStmt[]>> = {
      "as it is": knownLocal.body,
      written: [first, { k: "assign", target: then(id), value: init }, ...rest],
      stored: [first, { k: "assign", target: then("l:other" as LocalId), value: r }, ...rest],
      thrown: [first, { k: "throw", value: r }, ...rest],
      "from a package": [{ k: "return", value: { k: "extCall", ext: "x:pkg#make" as ExternalId, args: [], type: init.type, span: init.span } }],
    }
    for (const [what, body] of Object.entries(bodies)) {
      const said = await buildBeside((fns) => fns.filter((fn) => fn.name === "knownLocal").map((fn) => ({ ...fn, body })))
      expect([what, said.length > 0, said.join().includes("such as `knownLocal`")]).toEqual(what === "as it is" ? [what, false, false] : [what, true, true])
    }
  })
  it.each([
    ["method", "`load`"], ["inner", "`inner`"], ["partly", "`partly`"], ["generic", "`never`"],
  ])("an async function that is not in the accepted program counts, whatever it gives back: %s", async (name, says) => {
    const { program: small, outcomes: all } = await extractCached(`${DIR}/refused-async/tsconfig.${name}.json`, ROOT)
    expect(all.find((o) => o.decl.endsWith("#build"))?.codes).toEqual(["TSL-E407"])
    expect(small.diagnostics.map((d) => d.message).join("\n")).toContain(`such as ${says} (${DIR}/refused-async/${name}.ts, line 1), of which nobody knows what it gives back since it is not in the accepted program, and takes`)
  })
  it("which they are: each that stands at no place of an accepted one, and each inside another function wherever it stands", async () => {
    const found: string[][] = []
    const at = (file: string, start: number, end: number): SourceSpan => ({ file: `${DIR}/refused-async/${file}.ts` as SourceSpan["file"], start, end, line: 1, column: 1 })
    await extractProgram(`${DIR}/refused-async/tsconfig.places.json`, {
      repoRoot: ROOT,
      onLoaded: ({ sourceFiles }) => {
        const names = (accepted: readonly SourceSpan[]) => otherAsyncFunctions(sourceFiles, accepted, ROOT).map(({ name, span }) => `${name} ${span.line}`)
        const [outer, arrow] = otherAsyncFunctions(sourceFiles, [], ROOT).filter(({ name }) => name === "`outer`" || name === "`arrow`").map(({ span }) => span)
        if (outer === undefined || arrow === undefined) throw new Error("both are there")
        found.push(names([]), names([outer, arrow]), names([at("places", 0, 9999)]), names([at("method", 0, 9999)]), names([at("places", outer.start + 1, 9999)]), names([at("places", 0, arrow.end - 1)]))
      },
    })
    const all = ["`load` 1", "`outer` 1", "`inner` 1", "`arrow` 2", "`member` 3"]
    const without = (...names: readonly string[]) => all.filter((one) => !names.includes(one))
    expect(found).toEqual([all, without("`outer` 1", "`arrow` 2"), without("`outer` 1", "`arrow` 2", "`member` 3"), without("`load` 1"), without("`arrow` 2", "`member` 3"), without("`outer` 1")])
  })
  it("and one that is there counts by what it gives back", async () => {
    const { outcomes: all } = await extractCached(`${DIR}/refused-async/tsconfig.accepted.json`, ROOT)
    expect(all.filter((o) => o.codes.length > 0)).toEqual([])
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
  byLaterWrite: ["TSL-E314", () => elsewhere.byLaterWrite(1)],
}

describe("other ways to an object with a `then` are refused for a reason of their own", () => {
  it.each(Object.keys(ELSEWHERE))("%s", async (name) => {
    const [code, run] = ELSEWHERE[name]!
    expect(codes("elsewhere.ts", name)).toContain(code)
    expect(await comesTo(run())).toEqual([TAKEN])
  })

  it("an object that is written to before the `return` is refused, whatever field it is", async () => {
    expect(codes("elsewhere.ts", "byWriteOfField")).toEqual(["TSL-E314"])
    expect(await comesTo(elsewhere.byWriteOfField(1))).toEqual([{ id: 2 }])
  })

  it("a function of the program has no record type, so a record under the key `then` cannot be called", () => {
    expect(codes("elsewhere.ts", "asRecord")).toEqual(["TSL-E305"])
    expect(codes("elsewhere.ts", "asObject")).toEqual(["TSL-E305"])
    expect(codes("elsewhere.ts", "hold")).toEqual([])
  })
})
