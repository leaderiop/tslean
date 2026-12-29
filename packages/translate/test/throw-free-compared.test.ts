import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import type { TsirFunction, TsirModule } from "@ts-lean/tsir"
import { recordings } from "./support/recorded-tsir.ts"
import { type Compared, UNASKED, compareThrowFree, groupOf, judge } from "./support/throw-free.ts"
import { RULES, type Rule, rulesByFunction, unexplained } from "./support/throw-rules.ts"

/** T-P6-573: a function that says it throws nothing, called with values made from the types of its parameters, in Node and in Lean. `!`, a cast or a
 * type predicate that is wrong makes it throw in Node; then Lean has to fail in the model and give no value. All such functions of the recorded
 * programs are compared by `throw-free-programs-<n>.test.ts` beside this file, whole in the daily complete run of main and before the merge of a
 * change of the rules (the check `throw-free` of the gate). Here are a small program for each case, one for each rule by which a function throws
 * nothing, and the check that the comparison finds a false claim. */

beforeAll(() => void vi.stubEnv("TZ", "UTC"))
afterAll(() => void vi.unstubAllEnvs())

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/throw-free-compared"
const SAMPLE = "packages/translate/test/fixtures/throw-free-rules/tsconfig.json"
const OPTIONS = { seed: 573, cases: 8 }

const modules = async (): Promise<readonly TsirModule[]> => (await recorded(`${DIR}/tsconfig.json`)).program.modules
const named = (rows: readonly Compared[]): ReadonlyMap<string, Compared> => new Map(rows.map((row) => [row.id.split("#")[1]!, row]))

/** The program with one function changed. */
const changed = (program: readonly TsirModule[], name: string, change: (fn: TsirFunction, all: readonly TsirFunction[]) => TsirFunction): readonly TsirModule[] => {
  const found = program.flatMap((m) => m.functions).filter((fn) => fn.name === name)
  expect(found).toHaveLength(1)
  return program.map((m) => ({ ...m, functions: m.functions.map((fn) => (fn.name === name ? change(fn, m.functions) : fn)) }))
}

describe("T-P6-573: a function that says it throws nothing", () => {
  it("has the value of Node in Lean, or fails there in the model", async () => {
    const rows = named(await compareThrowFree(await modules(), OPTIONS))
    const how = Object.fromEntries([...rows].map(([name, row]) => [name, row.how.k === "value" ? "value" : `${row.how.k}: ${row.how.why}`]))
    expect(how).toEqual({
      twice: "value",
      longer: "value",
      boxed: "throw alone: its result has no term that Lean compares",
      first: "value",
      castTag: "value",
      claimedTag: "value",
      caught: "value",
      firstOf: "value",
      claimedTexts: "value",
      point: "throw alone: it reaches a library function without a body",
      slow: "throw alone: it reaches a library function without a body",
      applied: "not compared: no value of its parameters: tsl-value: a function value cannot cross the oracle boundary",
    })
    expect([...rows.values()].flatMap((row) => [...row.faults, ...row.unasked])).toEqual([])
    // A wrong claim is met, and so is a right one: a comparison in which every call stops says nothing.
    for (const name of ["first", "castTag", "claimedTag", "caught", "firstOf"]) {
      expect(rows.get(name), name).toMatchObject({ same: expect.toSatisfy((n: number) => n > 0), stopped: expect.toSatisfy((n: number) => n > 0) })
    }
    for (const name of ["longer", "claimedTexts"]) expect(rows.get(name), name).toMatchObject({ same: OPTIONS.cases, stopped: 0, quiet: 0 })
    expect(rows.get("boxed")).toMatchObject({ same: 0, stopped: 0, quiet: OPTIONS.cases })
  })

  it("gets a longer limit once when it runs out of time at every call, if that is asked for", async () => {
    const of = async (patient: boolean) => named(await compareThrowFree(await modules(), { ...OPTIONS, cases: 2, patient: (id) => patient && id.endsWith("#slow"), limits: [30, 20_000] })).get("slow")
    expect(await of(false)).toMatchObject({ how: { k: "not compared", why: "Node: does not end" }, ran: 0 })
    expect(await of(true)).toMatchObject({ how: { k: "throw alone" }, ran: 2 })
  })

  it("is found when it throws", async () => {
    const program = changed(await modules(), "checked", (fn) => ({ ...fn, throws: null, effects: { ...fn.effects, throws: false } }))
    const { faults } = named(await compareThrowFree(program, OPTIONS)).get("checked")!
    expect(faults.join("\n")).toMatch(/#checked\(.*Node throws .*large/)
  })

  it("is found when Lean cannot be asked and Node throws", async () => {
    const program = changed(await modules(), "checked", (_, all) => ({ ...all.find((fn) => fn.name === "point")!, id: all.find((fn) => fn.name === "checked")!.id, name: "checked" }))
    const row = named(await compareThrowFree(program, OPTIONS)).get("checked")!
    expect(row.unasked.join("\n")).toMatch(/#checked\(.*throws in Node, and Lean cannot be asked/)
    expect(judge(row, undefined).wrong).toHaveLength(1)
    expect(judge(row, UNASKED).wrong).toEqual([])
  })

  it("is found when Lean gives another value, or one where Node throws", async () => {
    const one = (fn: TsirFunction): TsirFunction => ({ ...fn, body: [{ k: "return", value: { k: "lit", value: 1, type: { k: "lit", value: 1 }, span: fn.span } }] as unknown as TsirFunction["body"] })
    const rows = named(await compareThrowFree(changed(changed(await modules(), "twice", one), "first", one), OPTIONS))
    const other = changed(await modules(), "claimedTexts", (fn) => ({ ...fn, body: [{ k: "return", value: { k: "array", items: [], type: fn.result, span: fn.span } }] as unknown as TsirFunction["body"] }))
    expect(named(await compareThrowFree(other, OPTIONS)).get("claimedTexts")!.faults.join("\n")).toMatch(/#claimedTexts\(.*another value/)
    expect(rows.get("twice")!.faults.join("\n")).toMatch(/#twice\(.*another value/)
    expect(rows.get("first")!.faults.join("\n")).toMatch(/#first\(\[\]\): Node throws .*another value/)
  })
})

describe("T-P6-573: each rule by which a function throws nothing", () => {
  const sample = async (): Promise<readonly TsirModule[]> => (await recorded(SAMPLE)).program.modules

  it("is met by the function of the sample that is named for it", async () => {
    const met = new Map([...rulesByFunction(await sample())].map(([id, rules]) => [id.split("#")[1]!, rules.met]))
    const missing = (Object.entries(RULES) as [Rule, { readonly by: string }][]).filter(([rule, { by }]) => met.get(by)?.has(rule) !== true)
    expect(missing.map(([rule, { by }]) => `${rule}: ${by} meets ${[...(met.get(by) ?? ["nothing"])].join(", ")}`)).toEqual([])
    expect(unexplained(await sample())).toEqual([])
  })

  it("is right for that function: Node throws nothing, or the model fails", async () => {
    const rows = named(await compareThrowFree(await sample(), OPTIONS))
    expect([...rows.values()].flatMap((row) => judge(row, undefined).wrong)).toEqual([])
    const seen = Object.values(RULES).map(({ by }) => [by, rows.has(by) ? groupOf(rows.get(by)!) : "no row"] as const)
    expect(seen.filter(([, group]) => group !== "value" && group !== "throw alone")).toEqual([])
  })

  it("is asked for when a call throws nothing by none of them", async () => {
    // The call of a function that is none of the program.
    const program = changed(await sample(), "twiceTwice", (fn) => JSON.parse(JSON.stringify(fn).replaceAll("#twice\"", "#gone\"")) as TsirFunction)
    expect(unexplained(program).join("\n")).toMatch(/#twiceTwice: gone/)
  })
})

describe("T-P6-573: the list of the functions that are not compared", () => {
  const row = (over: Partial<Compared>): Compared => ({ id: "v:a.ts#f", how: { k: "value" }, same: 1, stopped: 0, quiet: 0, ran: 0, tooLarge: 0, unanswered: {}, faults: [], unasked: [], ...over })
  const [ENDLESS, NO_COPY] = ["Node: does not end", "Node: uncloneable"]
  const unanswered = (why: string): Compared => row({ how: { k: "not compared", why }, same: 0, unanswered: { [why]: 5 } })

  it("excuses its one reason, and no other", () => {
    expect(judge(unanswered(ENDLESS), ENDLESS)).toEqual({ wrong: [], gone: false })
    expect(judge(unanswered(ENDLESS), undefined).wrong).toEqual([`v:a.ts#f: ${ENDLESS}; the list does not have it`])
    expect(judge(unanswered(ENDLESS), NO_COPY).wrong).toEqual([`v:a.ts#f: ${ENDLESS}; the list says: ${NO_COPY}`])
    expect(judge(row({ how: { k: "throw alone", why: "w" }, unasked: ["f(1)"] }), NO_COPY).wrong).toEqual([`v:a.ts#f: ${UNASKED}; the list says: ${NO_COPY}. The first call: f(1)`])
  })

  it("never excuses another value, also beside the reason that it has", () => {
    for (const listed of [undefined, ENDLESS, UNASKED]) expect(judge(row({ faults: ["f(1): another value"] }), listed).wrong, listed).toEqual(["f(1): another value"])
    expect(judge(row({ how: { k: "throw alone", why: "w" }, unasked: ["f(1)"], faults: ["f(2): another value"] }), UNASKED).wrong).toEqual(["f(2): another value"])
  })

  it("loses a function that is compared by now, and needs none whose type has no value", () => {
    expect(judge(row({}), ENDLESS)).toEqual({ wrong: [], gone: true })
    expect(judge(row({}), undefined)).toEqual({ wrong: [], gone: false })
    expect(judge(row({ how: { k: "not compared", why: "no value of its parameters: a function" }, same: 0 }), undefined)).toEqual({ wrong: [], gone: false })
  })

  it("is not needed for a function of which one call is compared, and a function without a value is a group of its own", () => {
    expect(judge(row({ unanswered: { [ENDLESS]: 4 } }), undefined)).toEqual({ wrong: [], gone: false })
    expect(groupOf(row({}))).toBe("value")
    expect(groupOf(row({ same: 0, stopped: 5 }))).toBe("never a value")
    const alone = { how: { k: "throw alone", why: "w" }, same: 0 } as const
    expect(groupOf(row({ ...alone, ran: 5 }))).toBe("throw alone")
    expect(groupOf(row({ ...alone, quiet: 1, stopped: 4 }))).toBe("throw alone")
    expect(groupOf(row({ ...alone, stopped: 5 }))).toBe("never a value")
    expect(groupOf(row({ how: { k: "not compared", why: "each call ends at the greatest size of a list or a text" }, same: 0, tooLarge: 5 }))).toBe("not compared")
    expect(groupOf(row({ ...alone, unasked: ["f(1)"] }))).toBe("throw alone")
  })
})
