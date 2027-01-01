import { readFileSync } from "node:fs"
import { Effect } from "effect"
import { beforeEach, describe, expect, it } from "vitest"
import { PROTOTYPE_PREFIX } from "../src/no-prototype.ts"
import { EFFECT_ROWS } from "../src/registry/effect.ts"
import * as effect from "./fixtures/dictionary-prototype/effect.ts"
import * as input from "./fixtures/dictionary-prototype/input.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-432 (EL-COMP-007 §10): `d["x"]` of a dictionary that has no own key `x` is proven `undefined`, and Node reads it from the prototype
 * of `Object.create({ x: 1 })`. Each value from outside that can get to such a read has an entry; no other declaration has one. The parameters of a function
 * that nobody outside reaches count too: a theorem can be about it, and speaks of every value of them (T-P6-839). The entry also says that no own key is hidden:
 * `Object.keys` does not give such a key, so the model does not hold it. */
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/dictionary-prototype"
const FILE = `${DIR}/input.ts`
const START = "prototype of a value from outside (EL-COMP-007 §10, ASSUMED): "
/** What a hidden key breaks (T-P6-839): the model does not hold it. */
const hiddenKey = (by: string): string => `it is also assumed that no own key of it is hidden (not enumerable): \`Object.defineProperty({}, "k", { value: 2 })\` has the key \`k\`, which the model does not hold, and breaks every claim that rests ${by}`
type D = Readonly<Record<string, number>>

let program!: Extraction["program"]
let outcomes!: Extraction["outcomes"]
beforeEach(async () => {
  ;({ program, outcomes } = await extractCached(`${DIR}/tsconfig.json`, ROOT))
})
/** The entries, by declaration: what each names, and the lines of the reads after the `=` of the declaration. */
const entries = (name?: string, file = FILE) =>
  program.modules
    .filter((m) => m.path === file)
    .flatMap((m) => m.assumptions)
    .filter((a) => a.id.startsWith(name === undefined ? PROTOTYPE_PREFIX : `${PROTOTYPE_PREFIX}${name}.`))

const NONE = (): D => Object.create(null) as D
const FROM = (): D => Object.create({ x: 5 }) as D
/** Its own key `x` is not enumerable. */
const HIDDEN = (): D => Object.defineProperty({}, "x", { value: 5 })
/** The prototype and the own keys of `d`, hidden ones too, with further own keys. */
const withOwn = <T>(d: D, own: Readonly<Record<string, T>>) => Object.assign(Object.create(Object.getPrototypeOf(d) as object | null, Object.getOwnPropertyDescriptors(d)) as Record<string, T>, own)
type Row = readonly [name: string, what: readonly string[], call: (d: D) => unknown]
const rows: readonly Row[] = [
  ["byLiteral", ["the parameter `d`"], input.byLiteral],
  ["byName", ["the parameter `d`"], input.byName],
  ["byValue", ["the parameter `d`"], (d) => input.byValue(d, "x")],
  ["orDefault", ["the parameter `d`"], input.orDefault],
  ["absent", ["the parameter `d`"], input.absent],
  ["kept", ["the parameter `d`"], input.kept],
  ["optional", ["the parameter `d`"], input.optional],
  ["ofPartial", ["the parameter `d`"], input.ofPartial],
  ["inRecord", ["the parameter `b`"], (d) => input.inRecord({ tags: d, n: 1 })],
  ["inList", ["the parameter `ds`"], (d) => input.inList([d])],
  ["ofCall", ["what a function that the program does not show answers"], (d) => input.ofCall(() => d)],
  ["throughHelper", ["the parameter `d`"], input.throughHelper],
  ["twice", ["the parameter `d`"], input.twice],
  ["nested", ["the parameter `d`"], (d) => input.nested({ a: d })],
  ["either", ["the parameter `d`", "the parameter `e`"], (d) => input.either({}, d, false)],
  ["keyOfOther", ["the parameter `d`"], (d) => input.keyOfOther(d, { x: 0 })],
  ["otherAfter", ["the parameter `d`", "the parameter `e`"], (d) => input.otherAfter({ x: 0 }, d)],
  ["keyOfFirst", ["the parameter `d`"], (d) => input.keyOfFirst(d, { x: 0 })],
  ["changedKey", ["the parameter `d`"], (d) => input.changedKey(withOwn(d, { "": 1 }))],
  ["changedEntry", ["the parameter `d`"], (d) => input.changedEntry(withOwn(d, { a: 1 }))],
  ["folded", ["the parameter `d`"], (d) => input.folded(withOwn(d, { a: 1, b: 1 }))],
  ["deepOwn", ["the parameter `d`"], (d) => input.deepOwn({ a: d })],
  ["valueAsKey", ["the parameter `d`"], (d) => input.valueAsKey(withOwn(d, { a: "x" }))[0]],
  ["keysOfOther", ["the parameter `d`"], (d) => input.keysOfOther(d, { x: 0 })],
  ["keysThenOther", ["the parameter `d`", "the parameter `e`"], (d) => input.keysThenOther({ x: 0 }, d)],
  ["keysOfOtherCallback", ["the parameter `d`"], (d) => input.keysOfOtherCallback(d, { x: 0 })],
  ["keyGivenAnother", ["the parameter `d`"], (d) => input.keyGivenAnother(withOwn(d, { a: 1 }))],
  ["keyLonger", ["the parameter `d`"], (d) => input.keyLonger(withOwn(d, { "": 1 }))],
  ["keyTrimmed", ["the parameter `d`"], (d) => input.keyTrimmed(withOwn(d, { " x": 1 }))],
  ["keysMapped", ["the parameter `d`"], (d) => input.keysMapped(withOwn(d, { "": 1 }))],
  ["keysJoined", ["the parameter `d`"], input.keysJoined],
  ["keysSpread", ["the parameter `d`"], input.keysSpread],
  ["keyOfDeeper", ["the parameter `d`"], (d) => input.keyOfDeeper({ a: d, x: {} })],
  ["valueOfValues", ["the parameter `d`"], (d) => input.valueOfValues(withOwn(d, { a: "x" }))[0]],
  ["keyOutside", ["the parameter `d`"], input.keyOutside],
]
/** A read by an own key all the same, which the rule does not follow to `Object.keys(d)`, or by a text that is no key: the entry stays. */
const notFollowed = ["keyWithText", "keyRenamed", "keysInVariable", "keysSorted", "keysFiltered", "keysFolded"] as const
/** Not exported, and each asks its own parameter: `read(Object.create({ x: 5 }))` is 5, and `hasText(Object.create(null))` is false. */
const helpers = ["read", "hasText"] as const

describe("a read by key of a dictionary from outside (T-P6-432)", () => {
  it.each(rows)("%s: Node breaks what the model says for a prototype with keys and for a hidden key; its entries say so", (name, what, call) => {
    const model = call({})
    expect(call(NONE())).toEqual(model)
    expect(call(FROM())).not.toEqual(model)
    expect(call(HIDDEN())).not.toEqual(model)
    const found = entries(name)
    expect(found.map((a) => a.note.slice(START.length).split(" can get to ")[0])).toEqual(what)
    for (const { k, note } of found) {
      expect(k).toBe("external")
      expect(note.startsWith(START)).toBe(true)
    }
  })
  it("no other declaration has an entry", () => {
    expect([...new Set(entries().map((a) => a.id.split(".")[1]))].sort()).toEqual([...rows.map(([name]) => name), "both", "ownOfSecond", ...notFollowed, "deletedByGiven", ...helpers].sort())
  })
  it("in a comparator of the entries, the key of the first parameter has none; that of the second has one, which nothing breaks", () => {
    for (const call of [input.ownInSort, input.ownOfSecond]) for (const d of [NONE(), FROM()]) expect(call(withOwn(d, { b: 2, a: 1 }))).toEqual([1, 2])
    expect([entries("ownInSort").length, entries("ownOfSecond").length]).toEqual([0, 1])
  })
  it.each(notFollowed)("%s: the key is not followed to `Object.keys(d)`, so its entry stays (T-P6-786)", (name) => {
    expect(entries(name)).toHaveLength(1)
  })
  it("a given function that deletes the key breaks another entry: that nothing writes `d` (T-P6-786)", () => {
    const own = Object.assign(FROM(), { x: 1 }) as Record<string, number>
    expect([input.deletedByGiven({ x: 1 }, () => {}), input.deletedByGiven(own, (d, k) => { delete d[k] })]).toEqual([1, 5])
    expect(program.modules.flatMap((m) => m.assumptions).map((a) => a.id)).toContain("a:unwritten.deletedByGiven.1")
  })
  it("the whole text, with each read by key", () => {
    const [note] = entries("twice").map((a) => a.note)
    const line = program.modules.flatMap((m) => m.functions).find((f) => f.name === "twice")!.span.line
    expect(note).toBe(
      `${START}the parameter \`d\` can get to the read by key at ${FILE}:${line + 1}, ${FILE}:${line + 2}; every plain object in it, however deep, is assumed to get no key from its prototype: \`Object.create({ x: 1 })\`, whose prototype has the key \`x\`, breaks every claim that rests on that read, and so does a key added to \`Object.prototype\`; an object with no prototype at all, \`Object.create(null)\`, does not break that read; ${hiddenKey("on that read")}`,
    )
  })

  it("an `in` and a read by key of one value: one entry with both, each with what breaks it", () => {
    expect([input.both({}), input.both(NONE()), input.both(FROM()), input.both(HIDDEN())]).toEqual([true, false, false, false])
    expect(entries("both")).toHaveLength(1)
    const [note] = entries("both").map((a) => a.note)
    const line = program.modules.flatMap((m) => m.functions).find((f) => f.name === "both")!.span.line
    expect(note).toContain(`can get to the \`in\` at ${FILE}:${line - 1} and to the read by key at ${FILE}:${line}; `)
    expect(note).toContain("`Object.create(null)` and `Object.create({ x: 1 })` break every claim that rests on that `in`; every plain object in it, however deep, is assumed to get no key from its prototype: ")
    expect(note?.endsWith(`; ${hiddenKey("on that `in` or on that read")}`)).toBe(true)
  })

  it.each(["inheritedText", "inheritedMaker", "inheritedLink"] as const)("%s: extracted without an entry, as the model stops where Node inherits", (name) => {
    expect(outcomes.find((o) => o.decl === `v:${FILE}#${name}`)?.status).toBe("extracted")
    expect([0, true]).not.toContain(input[name]({}))
  })
  it("the prototype cannot matter: Node answers the same for each", () => {
    const both = (d: D): number => input.ownInTwo(d, d)
    for (const d of [NONE(), FROM()]) {
      for (const call of [input.copied, input.entriesOnly, input.ownInLoop, input.ownInCallback, input.ownKeys, input.ownKeysCallback, both]) expect(call(d)).toEqual(call({}))
    }
    const own = Object.assign(FROM(), { x: 1, y: 2 }) as D
    for (const call of [input.copied, input.entriesOnly, input.ownInLoop, input.ownInCallback, input.ownKeys, input.ownKeysCallback, both]) expect(call(own)).toEqual(call({ x: 1, y: 2 }))
    expect([input.madeHere(), input.grouped([1]), input.ofMap(new Map())]).toEqual([0, 0, 0])
    expect([input.sizeOf(new Map([["a", FROM()]])), input.firstOf([FROM()]), input.besideOne({ tags: FROM(), n: 2 })]).toEqual([1, 1, 2])
  })
  it.each([
    ["taken", "TSL-E230"],
    ["spread", "TSL-E305"],
    ["everyKey", "TSL-E233"],
    ["inheritedName", "TSL-E214"],
    ["asked", "TSL-E201"],
  ])("%s: another way to read one is refused, %s", (name, code) => {
    const found = outcomes.find((o) => o.decl === `v:${FILE}#${name}`)
    expect([found?.status, found?.codes]).toEqual(["refused", [code]])
  })
})

/** The calls of Effect that have a model hand on what they are given, and nothing else. An entry must not be lost there: each row takes a
 * value from outside through one of them to a question, by its callback, its result or its failure. */
describe("through the modelled calls of Effect (T-P6-432)", () => {
  // Alone: beside `input.ts` its two services are refused, below.
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached(`${DIR}/tsconfig.effect.json`, ROOT))
  })
  const EFFECT_FILE = `${DIR}/effect.ts`
  const run = <A>(e: Effect.Effect<A, unknown>): A => Effect.runSync(e as Effect.Effect<A>)
  const withPort = (d: D) => Effect.provideService(effect.Port, { tags: () => Effect.succeed(d) })
  const parameter = "the parameter `d`"
  const passed: readonly Row[] = [
    ["bySucceed", [parameter], (d) => run(effect.bySucceed(d))],
    ["bySync", [parameter], (d) => run(effect.bySync(d))],
    ["byMap", [parameter], (d) => run(effect.byMap(d))],
    ["byFlatMap", [parameter], (d) => run(effect.byFlatMap(d))],
    ["byFail", [parameter], (d) => run(effect.byFail(d))],
    ["byCatch", [parameter], (d) => run(effect.byCatch(d))],
    ["byCatchTag", [parameter], (d) => run(effect.byCatchTag(d))],
    ["byAll", [parameter], (d) => run(effect.byAll(d))],
    ["byGen", [parameter], (d) => run(effect.byGen(d))],
    ["byGenResult", [parameter], (d) => run(effect.byGenResult(d))],
    ["byGenFailure", [parameter], (d) => run(effect.byGenFailure(d))],
    ["byMapFailure", [parameter], (d) => run(effect.byMapFailure(d))],
    ["byParameter", ["the parameter `e`"], (d) => run(effect.byParameter(Effect.succeed(d)))],
    ["byParameterFailure", ["the parameter `e`"], (d) => run(effect.byParameterFailure(Effect.fail(d)))],
    ["byYield", ["the parameter `e`"], (d) => run(effect.byYield(Effect.succeed(d)))],
    ["byNamed", [parameter], (d) => run(effect.byNamed(d))],
    ["byHeld", ["what a library function answers"], (d) => run(effect.byHeld(() => d))],
    ["byOption", [parameter], (d) => run(effect.byOption(d))],
    ["byResult", [parameter], (d) => run(effect.byResult(d))],
    ["byPort", ["what a library function answers"], (d) => run(withPort(d)(effect.byPort(1)))],
    ["byPortYield", ["what a library function answers"], (d) => run(withPort(d)(effect.byPortYield(1)))],
    ["byPortValue", ["what a library function answers"], (d) => run(Effect.provideService(effect.Table, { tags: d })(effect.byPortValue(0)))],
  ]
  it("every call that has a model is in a row", () => {
    const text = readFileSync(`${ROOT}/${EFFECT_FILE}`, "utf8")
    for (const row of ["gen", ...Object.keys(EFFECT_ROWS)]) expect([row, new RegExp(`^export const by.*Effect\\.${row}\\(`, "m").test(text)]).toEqual([row, true])
  })
  it.each(passed)("%s: one entry, and Node breaks it", (name, what, call) => {
    expect([call({}), call(NONE()), call(FROM()), call(HIDDEN())]).toEqual([0, 0, 5, 5])
    expect(entries(name, EFFECT_FILE).map((a) => a.note.slice(START.length).split(" can get to the read by key at ")[0])).toEqual(what)
  })
  it("askedText: an `in` behind one", () => {
    const answers = [{}, NONE(), FROM()].map((d) => run(effect.askedText(d)))
    expect(answers).toEqual([true, false, true])
    expect(entries("askedText", EFFECT_FILE).map((a) => a.note.slice(START.length).split(" at ")[0])).toEqual([`${parameter} can get to the \`in\``])
  })
  it("no other declaration has an entry: what the program made, a number, a value that is handed on", () => {
    for (const name of ["madeSucceed", "madeSync", "madeFail", "madeGen", "numbers", "handedOn"]) expect(outcomes.find((o) => o.decl === `v:${EFFECT_FILE}#${name}`)?.status).toBe("extracted")
    // Four are not exported. `hasText` and `read` ask their own parameter. `failed` and `lost` ask nothing: they only hand it on in their failure, which others read, so a
    // theorem about one of them alone does not need the entry. There are too many entries, never too few.
    expect(entries(undefined, EFFECT_FILE).map((a) => a.id.slice(PROTOTYPE_PREFIX.length)).sort()).toEqual([...passed.map(([name]) => name), "askedText", "hasText", "read", "failed", "lost"].map((name) => `${name}.1`).sort())
  })
  it.each([
    ["groupsGiven", "TSL-E214"],
    ["groupsYielded", "TSL-E214"],
    ["groupsFailed", "TSL-E214"],
    ["byTap", "TSL-E401"],
    ["byZip", "TSL-E401"],
    ["byForEach", "TSL-E401"],
  ])("%s: refused, %s", (name, code) => {
    const found = outcomes.find((o) => o.decl === `v:${EFFECT_FILE}#${name}`)
    expect([found?.status, found?.codes]).toEqual(["refused", [code]])
  })
  // Some functions of `input.ts` that are not extracted read `d[k]` under a name that nobody knows, and add or subtract it (`(d[k] ?? 0) - n`,
  // `n += d[k] ?? 0`): a number comes out, whatever was read, so no service is written (T-P6-489).
  it("a service beside code that counts with what it reads by a key nobody knows stays extracted", async () => {
    const both = await extractCached(`${DIR}/tsconfig.json`, ROOT)
    const lost = both.outcomes.filter((o) => o.status === "refused" && outcomes.find((alone) => alone.decl === o.decl)?.status !== "refused" && o.decl.startsWith(`v:${EFFECT_FILE}`))
    expect(lost).toEqual([])
    const kept = both.outcomes.filter((o) => ["byPort", "byPortYield", "byPortValue"].some((name) => o.decl === `v:${EFFECT_FILE}#${name}`))
    expect(kept.map((o) => o.status)).toEqual(["extracted", "extracted", "extracted"])
  })
  // Before the calls of Effect were followed, each of the 25 computations of this module that is made by one had an entry that named the two
  // reads of `keyedEffect` and `keyedLacked`. 24 never get there. `keyedLacked` does read a record from outside by key, and the translator
  // refuses it, as every record that becomes a dictionary (`container-of-a-claimed-record.test.ts`, `no-prototype-record.test.ts`).
  it("computations of records and numbers have no entry", async () => {
    const found = await extractCached("packages/translate/test/fixtures/container-of-a-claimed-record/tsconfig.json", ROOT)
    const module = found.program.modules.find((m) => m.path.endsWith("/refused.ts"))!
    expect(module.functions.map((f) => f.name)).toEqual(expect.arrayContaining(["keyedEffect", "keyedLacked", "takesEffect", "takesFailure", "takesFlatEffect", "tupleEffect"]))
    expect(found.program.modules.flatMap((m) => m.assumptions).filter((a) => a.id.startsWith(PROTOTYPE_PREFIX))).toEqual([])
  })
})
