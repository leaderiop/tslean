import { beforeEach, describe, expect, it } from "vitest"
import { PROTOTYPE_PREFIX } from "../src/no-prototype.ts"
import * as input from "./fixtures/dictionary-prototype/input.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-432 (EL-COMP-007 §10): `d["x"]` of a dictionary that has no own key `x` is proven `undefined`, and Node reads it from the prototype
 * of `Object.create({ x: 1 })`. Each value from outside that can get to such a read has an entry; no other declaration has one. */
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/dictionary-prototype"
const FILE = `${DIR}/input.ts`
const START = "prototype of a value from outside (EL-COMP-007 §10, ASSUMED): "
type D = Readonly<Record<string, number>>

let program!: Extraction["program"]
let outcomes!: Extraction["outcomes"]
beforeEach(async () => {
  ;({ program, outcomes } = await extractCached(`${DIR}/tsconfig.json`, ROOT))
})
/** The entries, by declaration: what each names, and the lines of the reads after the `=` of the declaration. */
const entries = (name?: string) =>
  program.modules
    .flatMap((m) => m.assumptions)
    .filter((a) => a.id.startsWith(name === undefined ? PROTOTYPE_PREFIX : `${PROTOTYPE_PREFIX}${name}.`))

const NONE = (): D => Object.create(null) as D
const FROM = (): D => Object.create({ x: 5 }) as D
/** The prototype of `d`, with own keys. */
const withOwn = <T>(d: D, own: Readonly<Record<string, T>>) => Object.assign(Object.create(Object.getPrototypeOf(d) as object | null) as Record<string, T>, own)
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
]

describe("a read by key of a dictionary from outside (T-P6-432)", () => {
  it.each(rows)("%s: Node breaks what the model says for a prototype with keys, for no other; its entries say so", (name, what, call) => {
    const model = call({})
    expect(call(NONE())).toEqual(model)
    expect(call(FROM())).not.toEqual(model)
    const found = entries(name)
    expect(found.map((a) => a.note.slice(START.length).split(" can get to ")[0])).toEqual(what)
    for (const { k, note } of found) {
      expect(k).toBe("external")
      expect(note.startsWith(START)).toBe(true)
    }
  })
  it("no other declaration has an entry", () => {
    expect([...new Set(entries().map((a) => a.id.split(".")[1]))].sort()).toEqual([...rows.map(([name]) => name), "both"].sort())
  })
  it("the whole text, with each read by key", () => {
    const [note] = entries("twice").map((a) => a.note)
    const line = program.modules.flatMap((m) => m.functions).find((f) => f.name === "twice")!.span.line
    expect(note).toBe(
      `${START}the parameter \`d\` can get to the read by key at ${FILE}:${line + 1}, ${FILE}:${line + 2}; every plain object in it, however deep, is assumed to get no key from its prototype: \`Object.create({ x: 1 })\`, whose prototype has the key \`x\`, breaks every claim that rests on that read, and so does a key added to \`Object.prototype\`; an object with no prototype at all, \`Object.create(null)\`, does not break that read`,
    )
  })

  it("an `in` and a read by key of one value: one entry with both, each with what breaks it", () => {
    expect([input.both({}), input.both(NONE()), input.both(FROM())]).toEqual([true, false, false])
    expect(entries("both")).toHaveLength(1)
    const [note] = entries("both").map((a) => a.note)
    const line = program.modules.flatMap((m) => m.functions).find((f) => f.name === "both")!.span.line
    expect(note).toContain(`can get to the \`in\` at ${FILE}:${line - 1} and to the read by key at ${FILE}:${line}; `)
    expect(note).toContain("`Object.create(null)` and `Object.create({ x: 1 })` break every claim that rests on that `in`; every plain object in it, however deep, is assumed to get no key from its prototype: ")
  })

  it.each(["inheritedText", "inheritedMaker", "inheritedLink"] as const)("%s: extracted without an entry, as the model stops where Node inherits", (name) => {
    expect(outcomes.find((o) => o.decl === `v:${FILE}#${name}`)?.status).toBe("extracted")
    expect([0, true]).not.toContain(input[name]({}))
  })
  it("the prototype cannot matter: Node answers the same for each", () => {
    const both = (d: D): number => input.ownInTwo(d, d)
    for (const d of [NONE(), FROM()]) {
      for (const call of [input.copied, input.entriesOnly, input.ownInLoop, input.ownInCallback, both]) expect(call(d)).toEqual(call({}))
    }
    const own = Object.assign(FROM(), { x: 1, y: 2 }) as D
    for (const call of [input.copied, input.entriesOnly, input.ownInLoop, input.ownInCallback, both]) expect(call(own)).toEqual(call({ x: 1, y: 2 }))
    expect([input.madeHere(), input.grouped([1]), input.ofMap(new Map())]).toEqual([0, 0, 0])
    expect([input.sizeOf(new Map([["a", FROM()]])), input.firstOf([FROM()]), input.besideOne({ tags: FROM(), n: 2 })]).toEqual([1, 1, 2])
  })
  it.each([
    ["taken", "TSL-E230"],
    ["spread", "TSL-E305"],
    ["everyKey", "TSL-E233"],
    ["ownKeys", "TSL-E305"],
    ["inheritedName", "TSL-E214"],
    ["asked", "TSL-E201"],
  ])("%s: another way to read one is refused, %s", (name, code) => {
    const found = outcomes.find((o) => o.decl === `v:${FILE}#${name}`)
    expect([found?.status, found?.codes]).toEqual(["refused", [code]])
  })
})
