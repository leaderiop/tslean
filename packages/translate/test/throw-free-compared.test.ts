import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import type { TsirFunction, TsirModule } from "@ts-lean/tsir"
import { recordings } from "./support/recorded-tsir.ts"
import { type Compared, compareThrowFree } from "./support/throw-free.ts"

/** T-P6-573: a function that says it throws nothing, called with values made from the types of its parameters, in Node and in Lean. `!`, a cast or a
 * type predicate that is wrong makes it throw in Node; then Lean has to fail in the model and give no value. All such functions of the recorded
 * programs are compared by `scripts/throw-free.mjs`, by hand; here is a small program for each case, and the check that the comparison finds a
 * false claim. */

beforeAll(() => void vi.stubEnv("TZ", "UTC"))
afterAll(() => void vi.unstubAllEnvs())

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/throw-free-compared"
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
      applied: "not compared: no value of its parameters: tsl-value: a function value cannot cross the oracle boundary",
    })
    expect([...rows.values()].flatMap((row) => row.faults)).toEqual([])
    // A wrong claim is met, and so is a right one: a comparison in which every call stops says nothing.
    for (const name of ["first", "castTag", "claimedTag", "caught", "firstOf"]) {
      expect(rows.get(name), name).toMatchObject({ same: expect.toSatisfy((n: number) => n > 0), stopped: expect.toSatisfy((n: number) => n > 0) })
    }
    for (const name of ["longer", "boxed", "claimedTexts"]) expect(rows.get(name), name).toMatchObject({ same: OPTIONS.cases, stopped: 0 })
  })

  it("is found when it throws", async () => {
    const program = changed(await modules(), "checked", (fn) => ({ ...fn, throws: null, effects: { ...fn.effects, throws: false } }))
    const { faults } = named(await compareThrowFree(program, OPTIONS)).get("checked")!
    expect(faults.join("\n")).toMatch(/#checked\(.*Node throws .*large/)
  })

  it("is found when Lean cannot be asked and Node throws", async () => {
    const program = changed(await modules(), "checked", (_, all) => ({ ...all.find((fn) => fn.name === "point")!, id: all.find((fn) => fn.name === "checked")!.id, name: "checked" }))
    const { faults } = named(await compareThrowFree(program, OPTIONS)).get("checked")!
    expect(faults.join("\n")).toMatch(/#checked\(.*throws in Node, and Lean cannot be asked/)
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
