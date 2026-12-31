import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import type { TsirFunction, TsirModule, TsirType } from "@ts-lean/tsir"
import { HEADER, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { type Compared, LIST_LIMIT, NO_OBJECT, TEXT_LIMIT, UNASKED, compareThrowFree, dependsOnTheLoad, groupOf, judge, twoAnswers } from "./support/throw-free.ts"
import { MOST, givenOf } from "./support/throw-free-given.ts"
import { NO_VALUE, resultsOf } from "./support/throw-free-results.ts"
import { moduleOf } from "./support/translate-one.ts"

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
/** One with which the first list is empty, so that the model fails. */
const EMPTY_FIRST = 2

const modules = async (file = "input.ts"): Promise<readonly TsirModule[]> => (await recorded(`${DIR}/tsconfig.json`)).program.modules.filter((m) => m.path.endsWith(`/${file}`))
/** The function without its `if`, so that Lean gives a value where Node throws. */
const unsaid = (fn: TsirFunction): TsirFunction => ({ ...fn, throws: null, effects: { ...fn.effects, throws: false }, body: fn.body.slice(1) })
const named = (rows: readonly Compared[]): ReadonlyMap<string, Compared> => new Map(rows.map((row) => [row.id.split("#")[1]!, row]))

/** The program with one function changed. */
const changed = (program: readonly TsirModule[], name: string, change: (fn: TsirFunction, all: readonly TsirFunction[]) => TsirFunction): readonly TsirModule[] => {
  const found = program.flatMap((m) => m.functions).filter((fn) => fn.name === name)
  expect(found).toHaveLength(1)
  return program.map((m) => ({ ...m, functions: m.functions.map((fn) => (fn.name === name ? change(fn, m.functions) : fn)) }))
}

/** The program with these functions alone to be called; the others stay in it, since these may use them (T-P6-710). */
const only = (program: readonly TsirModule[], ...names: string[]): readonly TsirModule[] => program.map((m) => ({ ...m, functions: m.functions.map((fn) => (names.includes(fn.name) ? fn : { ...fn, exported: false })) }))

describe("T-P6-573: a function that says it throws nothing", { timeout: 180000 }, () => {
  it("has the value of Node in Lean, or fails there in the model", async () => {
    const rows = named(await compareThrowFree(await modules(), OPTIONS))
    const how = Object.fromEntries([...rows].map(([name, row]) => [name, row.how.k === "value" ? "value" : `${row.how.k}: ${row.how.why}`]))
    expect(how).toEqual({
      twice: "value",
      longer: "value",
      boxed: "value",
      first: "value",
      castTag: "value",
      claimedTag: "value",
      caught: "value",
      firstOf: "value",
      claimedTexts: "value",
      point: "value",
      clocked: "throw alone: it reads the clock",
      slow: "throw alone: it reads the clock",
      adder: "throw alone: its result has no copy",
      grown: `not compared: ${TEXT_LIMIT}`,
      "Range.constructor": "value",
      "Range.inOrder": "value",
      "Range.counts": "value",
      "Above.next": "value",
      "Wider.inOrder": "value",
      "Wider.counts": "value",
      "Wider.above": "value",
      "Ordered.constructor": "value",
      "Ordered.isAfter": "value",
      "LateOrdered.isAfter": "value",
      "Stamped.constructor": "throw alone: it reads the clock",
      "Stamped.isFinite": "throw alone: it reads the clock",
      "Coded.next": "value",
      "Tupled.hasIt": `not compared: ${NO_OBJECT}`,
      "Named.constructor": "value",
      "Named.next": "value",
      "Wider.constructor": "value",
      "Spread.constructor": "value",
      "Spread.inOrder": "value",
      "Spread.counts": "value",
      "Spread.isWide": "value",
      "Bare.gap": "value",
      "BareToo.gap": "value",
      "BareToo.size": "value",
      "Merged.next": `not compared: ${NO_OBJECT}`,
      "Called.kind": `not compared: ${NO_OBJECT}`,
      applied: "value",
    })
    expect([...rows.values()].flatMap((row) => [...row.faults, ...row.unasked])).toEqual([])
    // Its constructor throws at some calls, after a call of the library.
    expect(rows.get("LateOrdered.isAfter")!.stopped).toBeGreaterThan(0)
    // A wrong claim is met, and so is a right one: a comparison in which every call stops says nothing.
    for (const name of ["first", "castTag", "claimedTag", "caught", "firstOf", "Range.inOrder", "Range.counts", "Above.next", "Coded.next"]) {
      expect(rows.get(name), name).toMatchObject({ same: expect.toSatisfy((n: number) => n > 0), stopped: expect.toSatisfy((n: number) => n > 0) })
    }
    for (const name of ["longer", "claimedTexts"]) expect(rows.get(name), name).toMatchObject({ same: OPTIONS.cases, stopped: 0, quiet: 0 })
    expect(rows.get("adder")).toMatchObject({ same: 0, stopped: 0, quiet: OPTIONS.cases, unanswered: {} })
    // The objects of these are filled, and of no other.
    expect([...rows].filter(([, row]) => row.filled === true).map(([name]) => name).sort()).toEqual(["Bare.gap", "BareToo.gap", "BareToo.size"])
    for (const name of ["Bare.gap", "BareToo.gap", "BareToo.size"]) expect(groupOf(rows.get(name)!), name).toBe("fields filled")
    expect(rows.get("grown")).toMatchObject({ same: 0, stopped: 0, tooLarge: OPTIONS.cases })
  })

  it("is compared at an argument of more different numbers and texts than one definition of Lean can hold (T-P6-680)", async () => {
    const cycle = (await recorded("packages/translate/test/fixtures/shared-types/cycle/tsconfig.json")).program.modules
    // With this seed one argument is a text of 200 kB, and one answer is 6e-323.
    expect(named(await compareThrowFree(only(cycle, "tailAt"), { seed: 573, cases: 5 })).get("tailAt")).toMatchObject({ same: 5, stopped: 0, faults: [] })
  })

  it("gets a longer limit once when it runs out of time at every call, if that is asked for", async () => {
    const of = async (patient: boolean) => named(await compareThrowFree(only(await modules(), "slow"), { ...OPTIONS, cases: 2, patient: (id) => patient && id.endsWith("#slow"), limits: [30, 20_000] })).get("slow")
    expect(await of(false)).toMatchObject({ how: { k: "not compared", why: "Node: does not end" }, ran: 0 })
    expect(await of(true)).toMatchObject({ how: { k: "throw alone" }, ran: 2 })
  })

  it("is found when it is a member, or the constructor of its object, and Lean gives another value", async () => {
    const never = changed(await modules(), "Range.inOrder", (fn) => ({ ...fn, body: [{ k: "return", value: { k: "lit", value: false, type: fn.result, span: fn.span } }] as unknown as TsirFunction["body"] }))
    const no = named(await compareThrowFree(only(never, "Range.inOrder"), OPTIONS)).get("Range.inOrder")!
    expect(no.same).toBe(0)
    expect(no.faults.join("\n")).toMatch(/#Range\.inOrder\(.*\): Node true, Lean another value/)
    // The constructor without its test: Node still throws, and Lean has an object.
    const row = named(await compareThrowFree(only(changed(await modules(), "Above.constructor", unsaid), "Above.next"), OPTIONS)).get("Above.next")!
    expect(row.same).toBeGreaterThan(0)
    expect(row.faults).not.toEqual([])
    for (const fault of row.faults) expect(fault).toMatch(/#Above\.next\(.*Node throws .*low.*Lean another value/)
    // And with one that throws at every call.
    const always = changed(await modules(), "Above.constructor", (fn) => ({ ...fn, body: (fn.body[0] as unknown as { readonly then: TsirFunction["body"] }).then }))
    expect(named(await compareThrowFree(only(always, "Above.next"), OPTIONS)).get("Above.next")!.faults.join("\n")).toMatch(/#Above\.next\(.*Lean no object/)
  })

  it("is found in a class that writes no constructor: in a member, in its initialiser, in the constructor of its base, and in a member of a filled object", async () => {
    const number = (fn: TsirFunction, value = 0) => ({ k: "lit", value, type: { k: "num" }, span: fn.span })
    // Most drawn numbers are outside of what the model computes with, so 8 calls leave two or three values to compare. Only these functions are asked.
    const asked = ["Spread.isWide", "Wider.above", "Bare.gap"]
    const faulty = async (name: string, change: (fn: TsirFunction) => unknown): Promise<ReadonlyMap<string, Compared>> => {
      const program = changed(await modules(), name, (fn) => ({ ...fn, body: change(fn) as TsirFunction["body"] }))
      return named(await compareThrowFree(only(program, ...asked), { ...OPTIONS, cases: 40 }))
    }
    const faultsOf = (rows: ReadonlyMap<string, Compared>, name: string): string => rows.get(name)!.faults.join("\n")
    const without = (fn: TsirFunction): unknown => [{ k: "return", value: { ...number(fn), value: false, type: fn.result }, span: fn.span }]
    expect(faultsOf(await faulty("Spread.isWide", without), "Spread.isWide")).toMatch(/#Spread\.isWide\(.*Node true, Lean another value/)
    const initialised = await faulty("Spread.constructor", (fn) => fn.body.map((s) => (s.k === "let" && s.name === "by" ? { ...s, init: number(fn, -1e9) } : s)))
    expect(faultsOf(initialised, "Spread.isWide")).toMatch(/#Spread\.isWide\(.*another value/)
    const base = await faulty("Range.constructor", (fn) => fn.body.map((s) => (s.k === "let" && s.name === "high" ? { ...s, init: number(fn) } : s)))
    expect(faultsOf(base, "Wider.above")).toMatch(/#Wider\.above\(.*another value/)
    expect(faultsOf(await faulty("Bare.gap", (fn) => [{ k: "return", value: number(fn), span: fn.span }]), "Bare.gap")).toMatch(/#Bare\.gap\(.*another value/)
  })

  it("is found when it throws", async () => {
    const program = changed(await modules(), "checked", (fn) => ({ ...fn, throws: null, effects: { ...fn.effects, throws: false } }))
    const { faults } = named(await compareThrowFree(only(program, "checked"), OPTIONS)).get("checked")!
    expect(faults.join("\n")).toMatch(/#checked\(.*Node throws .*large.*Lean gives no answer/)
    const row = named(await compareThrowFree(only(changed(await modules(), "checked", unsaid), "checked"), OPTIONS)).get("checked")!
    expect(row).toMatchObject({ same: expect.toSatisfy((n: number) => n > 0), tooLarge: 0, unanswered: {} })
    expect(row.faults).toHaveLength(OPTIONS.cases - row.same)
    for (const fault of row.faults) expect(fault).toMatch(/#checked\(.*Node throws .*large.*Lean another value/)
  })

  it("is found when it throws what a list that grew too long throws: only the list of the functions excuses that", async () => {
    const row = named(await compareThrowFree(only(changed(await modules(), "tooMany", unsaid), "tooMany"), OPTIONS)).get("tooMany")!
    expect(row).toMatchObject({ how: { k: "value" }, same: expect.toSatisfy((n: number) => n > 0), unanswered: { [LIST_LIMIT]: expect.any(Number) } })
    expect(judge(row, undefined).wrong).toEqual([`${row.id}: ${LIST_LIMIT}; the list does not have it`])
    expect(judge(row, LIST_LIMIT)).toEqual({ wrong: [], gone: false })
  })

  it("is called with more values when the model fails at each of the first", async () => {
    const row = named(await compareThrowFree(only(await modules(), "first"), { seed: EMPTY_FIRST, cases: 1 })).get("first")!
    expect(row).toMatchObject({ same: expect.toSatisfy((n: number) => n > 0), stopped: expect.toSatisfy((n: number) => n > 0) })
    expect(row.same + row.stopped).toBe(41)
  })

  it("is then called with texts that its module names, and with dates: a claim that is true of one text is met", async () => {
    const program = (await recorded("packages/translate/test/fixtures/text-cast-to-a-tag/tsconfig.json")).program.modules
    const rows = named(await compareThrowFree(program.filter((m) => m.path.endsWith("/no-union.ts")), { seed: 573, cases: 5 }))
    for (const name of ["inPlace", "spread"]) expect(rows.get(name), name).toMatchObject({ same: expect.toSatisfy((n: number) => n > 0), stopped: expect.toSatisfy((n: number) => n > 5), faults: [] })
    const dates = named(await compareThrowFree((await recorded("packages/translate/test/fixtures/date-string-parse/tsconfig.json")).program.modules, { seed: 573, cases: 5 }))
    for (const name of ["parseTime", "staticParse", "localHour"]) expect(dates.get(name), name).toMatchObject({ same: expect.toSatisfy((n: number) => n > 0), faults: [] })
  })

  it("is asked for its value when it is one of two that call each other, or of a function that does", async () => {
    // The emission writes both in one indented block: before T-P6-704 such a function counted as one that reaches a library function.
    const program = (await recorded("packages/translate/test/fixtures/recursive-function-given-to-another/tsconfig.json")).program.modules
    const rows = named(await compareThrowFree(program.filter((m) => m.path.endsWith("/takers.ts")), { seed: 573, cases: 3 }))
    for (const name of ["viaEven", "viaOdd", "viaSibling"]) expect(rows.get(name), name).toMatchObject({ how: { k: "value" }, faults: [] })
  })

  it("finds the packages of the repository when Node gets a copy of its program, wherever the temporary directory is (T-P6-705)", async () => {
    const program = (await recorded("packages/translate/test/fixtures/field-added-by-predicate/tsconfig.json")).program.modules.filter((m) => m.path.endsWith("/refused.ts"))
    const before = process.env.TMPDIR
    vi.stubEnv("TMPDIR", "/tmp")
    try {
      expect(named(await compareThrowFree(only(program, "kept"), OPTIONS)).get("kept")).toMatchObject({ how: { k: "value" }, faults: [] })
    } finally {
      vi.stubEnv("TMPDIR", before)
    }
  })

  it("is found when Lean cannot be asked and Node throws", async () => {
    const program = changed(await modules(), "checked", (_, all) => ({ ...all.find((fn) => fn.name === "clocked")!, id: all.find((fn) => fn.name === "checked")!.id, name: "checked" }))
    const row = named(await compareThrowFree(only(program, "checked"), OPTIONS)).get("checked")!
    expect(row.unasked.join("\n")).toMatch(/#checked\(.*throws in Node, and Lean cannot be asked/)
    expect(judge(row, undefined).wrong).toHaveLength(1)
    expect(judge(row, UNASKED).wrong).toEqual([])
  })

  it("is found when Lean gives another value, or one where Node throws", async () => {
    const one = (fn: TsirFunction): TsirFunction => ({ ...fn, body: [{ k: "return", value: { k: "lit", value: 1, type: { k: "lit", value: 1 }, span: fn.span } }] as unknown as TsirFunction["body"] })
    const rows = named(await compareThrowFree(only(changed(changed(await modules(), "twice", one), "first", one), "twice", "first"), OPTIONS))
    const other = changed(await modules(), "claimedTexts", (fn) => ({ ...fn, body: [{ k: "return", value: { k: "array", items: [], type: fn.result, span: fn.span } }] as unknown as TsirFunction["body"] }))
    expect(named(await compareThrowFree(only(other, "claimedTexts"), OPTIONS)).get("claimedTexts")!.faults.join("\n")).toMatch(/#claimedTexts\(.*another value/)
    expect(rows.get("twice")!.faults.join("\n")).toMatch(/#twice\(.*another value/)
    expect(rows.get("first")!.faults.join("\n")).toMatch(/#first\(\[\]\): Node throws .*another value/)
  })
})

describe("T-P6-597: a result that is more than a number, a text or a list of them", { timeout: 180000 }, () => {
  /** The functions of `results.ts` alone. `other`: each 7 in them is an 8 for Lean, while Node runs the source. */
  const results = async (other = false): Promise<ReadonlyMap<string, Compared>> => {
    const program = await modules("results.ts")
    return named(await compareThrowFree(other ? (JSON.parse(JSON.stringify(program).replaceAll('"value":7', '"value":8')) as typeof program) : program, OPTIONS))
  }
  const ALONE = { held: `throw alone: ${NO_VALUE.fn}`, nothing: `throw alone: ${NO_VALUE.void}` }

  it("is compared by its value, unless it holds a function or is void", async () => {
    const rows = await results()
    const how = Object.fromEntries([...rows].map(([name, row]) => [name, row.how.k === "value" ? "value" : `${row.how.k}: ${row.how.why}`]))
    const byValue = ["inRecord", "inUnion", "inField", "inTree", "inSum", "inNest", "inPing", "inAgain", "inTuple", "inMap", "inDictionary", "inSet", "inMixed", "inUnknown", "inDate", "claimedField"]
    expect(how).toEqual({ ...Object.fromEntries(byValue.map((name) => [name, "value"])), ...ALONE })
    expect([...rows.values()].flatMap((row) => row.faults)).toEqual([])
    for (const name of byValue) expect(rows.get(name)!.same, name).toBeGreaterThan(0)
  })

  it("is found when one number inside it is another", async () => {
    const rows = await results(true)
    for (const [name, row] of rows) {
      if (name in ALONE) continue
      expect(row.same, name).toBe(0)
      expect(row.faults.join("\n"), name).toMatch(/Lean another value/)
    }
  })

  it("is compared by an equality that Lean takes, also for a union of one member", async () => {
    const [own, one] = [{ k: "ref", decl: "t:a.ts#One" }, { k: "ref", decl: "t:a.ts#Only" }] as unknown as readonly [TsirType, TsirType]
    const field = { name: "next", type: { k: "option", some: own, none: "null" }, optional: false }
    const types = [{ id: "t:a.ts#Only", k: "record", name: "Only", exact: true, fields: [field] }, { id: "t:a.ts#One", k: "union", name: "One", tagField: "k", variants: [{ tag: "only", record: "t:a.ts#Only" }] }]
    const mod = moduleOf("a.ts", { types: types as unknown as TsirModule["types"] })
    const { output } = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\n${resultsOf([mod]).equalities([own, one])}\nexample (a : TsLeanCorpus.A.Union_One) : Bool := a == a\n`, { name: "OneMember" })
    expect(output).toBe("")
  })
})

describe("T-P6-704: a function that takes functions", { timeout: 180000 }, () => {
  /** `other`: each 7 is an 8 for Lean, so it calls them in another way, while Node runs the source. */
  const given = async (other = false): Promise<ReadonlyMap<string, Compared>> => {
    const program = await modules("given.ts")
    return named(await compareThrowFree(other ? (JSON.parse(JSON.stringify(program).replaceAll('"value":7', '"value":8')) as typeof program) : program, OPTIONS))
  }

  it("is compared by its value, its throw and the calls that it makes of them", async () => {
    const rows = await given()
    expect([...rows.values()].flatMap((row) => row.faults)).toEqual([])
    for (const [name, row] of rows) {
      if (name === "Kept.constructor") continue // Its result holds the function.
      if (name === "notOfItsType") {
        expect(row).toMatchObject({ how: { k: "throw alone", why: "a function that it is given gets a value that is not of its type" }, unasked: [] })
        expect(row.calls).toBeUndefined()
        continue
      }
      expect(row.calls, name).toBeGreaterThan(0)
      if (name === "toldAlone") continue // It has no value.
      expect(row.how.k, name).toBe("value")
      expect(row.same, name).toBeGreaterThan(0)
    }
    expect(rows.size).toBe(22)
    // Its calls are compared after a call that returns too, not only after one that throws: two each time.
    const alone = rows.get("toldAlone")!
    expect(alone.quiet).toBeGreaterThan(0)
    expect(alone.calls).toBeGreaterThanOrEqual(alone.same + 2 * alone.quiet)
  })

  it("is found when it hands over another argument, calls in another order, once more or once less, or catches what was thrown", async () => {
    const rows = await given(true)
    const faults = (name: string): string => rows.get(name)!.faults.join("\n")
    // Its value is the same: the calls alone say it.
    for (const name of ["inOrder", "ofTwo"]) expect(faults(name), name).toMatch(/call 1: function 0 of 1: Lean does not make this call next, and ends with model/)
    expect(faults("oneMore")).toMatch(/call 1: function 0 of 3: Lean does not make this call next/)
    for (const name of ["argument", "oneFewer", "given", "rest", "told", "toldAlone", "inRecord", "inList", "absent", "curried", "onward", "Kept.asked"]) expect(faults(name), name).toMatch(/Lean no end/)
    expect(faults("thrown")).toMatch(/Node throws .*thrown by function 0.*Lean another value/)
    expect(faults("caught")).toMatch(/Lean another value/)
    // The constructor throws in both, and not the same.
    expect(faults("Made.asked")).toMatch(/Node throws .*thrown by function 2.*Lean no object/)
  })

  it("is given so many functions and no more, also where a type answers with itself, or holds one part twice at each of many levels", () => {
    // The front end refuses a type that goes back to itself through a function (TSL-E109), so these are written here.
    const next: TsirType = { k: "fn", params: [], result: { k: "ref", decl: "t:a.ts#Self" as never }, throws: null }
    const field = (name: string, type: TsirType) => ({ name, type, readonly: true, optional: false })
    const self = { id: "t:a.ts#Self", k: "record", name: "Self", fields: [field("left", next), field("right", next)] }
    const [draw, options] = [givenOf([{ path: "a.ts", types: [self], functions: [], constants: [], assumptions: [] } as unknown as TsirModule]).draw, { seed: 1, numRuns: 3 }]
    for (const { plans } of draw([{ k: "ref", decl: "t:a.ts#Self" as never }], options)) {
      expect(plans.length).toBeGreaterThan(MOST)
      expect(plans.length).toBeLessThanOrEqual(2 * MOST + 2)
      expect(plans.every(({ answers }) => answers.length > 0)).toBe(true)
    }
    let wide: TsirType = { k: "num" }
    for (let level = 0; level < 40; level++) wide = { k: "fn", params: [wide], result: wide, throws: null }
    for (const { plans } of draw([wide], options)) expect(plans).toHaveLength(MOST + 1)
    let held: TsirType = { k: "num" }
    for (let level = 0; level < 40; level++) held = { k: "tuple", elems: [held, held], readonly: true }
    for (const { plans } of draw([{ k: "fn", params: [held], result: { k: "num" }, throws: null }], options)) expect(plans[0]!.takes).toEqual([null])
  })
})

describe("T-P6-705: a function that calls a library function without a body in Lean", { timeout: 180000 }, () => {
  const NO_ANSWER = { ofFunctions: "it reaches a library function without a body: an operand holds a function" }
  /** `other`: each 7 is an 8 for Lean, so it makes other calls, while Node runs the source. */
  const library = async (other = false): Promise<ReadonlyMap<string, Compared>> => {
    const program = await modules("library.ts")
    return named(await compareThrowFree(other ? (JSON.parse(JSON.stringify(program).replaceAll('"value":7', '"value":8')) as typeof program) : program, OPTIONS))
  }

  it("is compared by its value and by the calls that it makes", async () => {
    const rows = await library()
    expect([...rows.values()].flatMap((row) => [...row.faults, ...row.unasked])).toEqual([])
    for (const [name, row] of rows) {
      const why = (NO_ANSWER as Readonly<Record<string, string>>)[name]
      expect(row.how, name).toEqual(why === undefined ? { k: "value" } : { k: "throw alone", why })
      if (why !== undefined) continue
      expect(row.same, name).toBeGreaterThan(0)
      if (!["onlyLean", "silent"].includes(name)) expect(row.calls, name).toBeGreaterThan(0)
    }
    expect(rows.size).toBe(19)
  })

  it("is found when it hands over another argument, makes a call that Node does not make, or leaves one out", async () => {
    const rows = await library(true)
    const faults = (name: string): string => rows.get(name)!.faults.join("\n")
    for (const name of ["argument", "receiver", "onlyLean", "callback", "inCallback", "given", "viaOther", "chained"]) expect(faults(name), name).toMatch(/Lean no end/)
    // Its value is the same: the calls alone say it.
    expect(faults("onlyNode")).toMatch(/call 1: String#prototype.padEnd of .*, 3, "-": Lean does not make this call next, and ends with same/)
    expect(faults("inOrder")).toMatch(/call 1: String#prototype.padEnd of .*, 1, "-": Lean does not make this call next, and ends with model/)
  })

  it("is found when Node makes a call at a place that the Lean definition does not reach", async () => {
    const program = changed(await modules("library.ts"), "via", (fn) => JSON.parse(JSON.stringify(fn).replaceAll('library.ts#calls"', 'library.ts#silent"')) as typeof fn)
    const row = named(await compareThrowFree(only(program, "via"), OPTIONS)).get("via")!
    expect(row.same).toBeGreaterThan(0)
    expect(row.faults.join("\n")).toMatch(/Node calls String#prototype.padEnd of .*, 3, "-", and the Lean definition does not reach a place of that call/)
  })

  it("tells -0 from 0 in what the library gets and gives (T-P6-683)", async () => {
    const program = only(await modules("library.ts"), "ofZero", "ofMinusZero")
    for (const row of await compareThrowFree(program, OPTIONS)) expect(row).toMatchObject({ how: { k: "value" }, same: 1, calls: 1, faults: [] })
    const other = changed(program, "ofMinusZero", (fn, all) => ({ ...fn, body: all.find(({ name }) => name === "ofZero")!.body }))
    expect(named(await compareThrowFree(other, OPTIONS)).get("ofMinusZero")!.faults.join("\n")).toMatch(/Lean no end/)
  })

  it("is compared where the library gets and gives thousands of elements, and one of them that differs is found (T-P6-768)", async () => {
    const program = only((await recorded("packages/translate/test/fixtures/literal-of-many-elements/tsconfig.calls.json")).program.modules.filter((m) => m.path.endsWith("/refused.ts")), "joinedList")
    const of = async (modules: readonly TsirModule[]) => named(await compareThrowFree(modules, { seed: 573, cases: 2 })).get("joinedList")!
    expect(await of(program)).toMatchObject({ how: { k: "value" }, same: 2, calls: 2, faults: [] })
    for (const at of [0, 1500, 2999]) {
      const other = changed(program, "joinedList", (fn) => JSON.parse(JSON.stringify(fn).replace(`"value":${at},`, '"value":-1,')) as typeof fn)
      const row = await of(other)
      expect(row, `${at}`).toMatchObject({ how: { k: "value" }, same: 0 })
      expect(row.faults.join("\n"), `${at}`).toMatch(/#joinedList\(.*Lean no end/)
    }
  })

  it("is found when the library throws, which the claim denies", async () => {
    const silent = changed(await modules("library.ts"), "throwing", (fn) => ({ ...fn, throws: null, effects: { ...fn.effects, throws: false } }))
    const row = named(await compareThrowFree(silent, OPTIONS)).get("throwing")!
    expect(row.same).toBeGreaterThan(0)
    expect(row.faults.join("\n")).toMatch(/Node throws .*RangeError.*, Lean no end/)
  })

  it("is found when Node gives two answers for one call of the model", () => {
    const known = new Map<string, string>()
    const call = (asked: string, answer: string) => ({ asked, answer, shown: `${asked} gave ${answer}` })
    expect(twoAnswers([call("f 1", "a"), call("f 2", "b"), call("f 1", "a")], known)).toEqual([])
    expect(twoAnswers([call("f 2", "b"), call("f 1", "c")], known)).toEqual(["f 1 gave c"])
  })
})

describe("T-P6-573: each rule by which a function throws nothing", { timeout: 180000 }, () => {
  const sample = async (): Promise<readonly TsirModule[]> => (await recorded(SAMPLE)).program.modules

  it("is right for that function: Node throws nothing, or the model fails", async () => {
    const rows = named(await compareThrowFree(await sample(), OPTIONS))
    expect([...rows.values()].flatMap((row) => judge(row, undefined).wrong)).toEqual([])
    // Which rule each is for stands in packages/front/test/support/throw-rules.ts. A function that the translator refuses has no row.
    const names = (await sample()).flatMap((m) => m.functions).filter((fn) => fn.exported).map(({ name }) => name)
    expect(names.length).toBeGreaterThan(20)
    expect(names.filter((name) => !rows.has(name) || !["value", "throw alone"].includes(groupOf(rows.get(name)!)))).toEqual([])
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
    expect(judge(row({ how: { k: "not compared", why: TEXT_LIMIT }, same: 0, tooLarge: 5 }), undefined).wrong).toEqual([`v:a.ts#f: ${TEXT_LIMIT}; the list does not have it`])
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

  it("is needed for each call without an answer, also beside compared ones, but for one that does not end", () => {
    for (const why of [NO_COPY, "Node: died", "Node: starved", LIST_LIMIT]) {
      const beside = row({ unanswered: { [ENDLESS]: 1, [why]: 1 } })
      expect(judge(beside, undefined).wrong, why).toEqual([`v:a.ts#f: ${why}; the list does not have it`])
      expect(judge(beside, why), why).toEqual({ wrong: [], gone: false })
      expect(judge(beside, ENDLESS).wrong, why).toHaveLength(1)
    }
    expect(judge(row({ unanswered: { [NO_COPY]: 1, "Node: died": 1 } }), NO_COPY).wrong).toEqual(["v:a.ts#f: Node: died; the list says: Node: uncloneable"])
    expect([ENDLESS, LIST_LIMIT, TEXT_LIMIT, NO_COPY, "Node: load", UNASKED].filter(dependsOnTheLoad)).toEqual([ENDLESS, LIST_LIMIT, TEXT_LIMIT])
  })

  it("is not needed for a function of which one call is compared, and a function without a value is a group of its own", () => {
    expect(judge(row({ unanswered: { [ENDLESS]: 4 } }), undefined)).toEqual({ wrong: [], gone: false })
    expect(groupOf(row({}))).toBe("value")
    expect(groupOf(row({ same: 0, stopped: 5 }))).toBe("never a value")
    const alone = { how: { k: "throw alone", why: "w" }, same: 0 } as const
    expect(groupOf(row({ ...alone, ran: 5 }))).toBe("throw alone")
    expect(groupOf(row({ ...alone, quiet: 1, stopped: 4 }))).toBe("throw alone")
    expect(groupOf(row({ ...alone, stopped: 5 }))).toBe("never a value")
    expect(groupOf(row({ how: { k: "not compared", why: TEXT_LIMIT }, same: 0, tooLarge: 5 }))).toBe("not compared")
    expect(groupOf(row({ ...alone, unasked: ["f(1)"] }))).toBe("throw alone")
  })
})
