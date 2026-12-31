import { appendFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { catalogueRows } from "@ts-lean/tsir/builtins"
import { onDemand } from "../../../tests/support/asked-rows.ts"
import { INDEX_KEYS, SITES, judged, sampleOf, wellTyped } from "./support/hidden-arguments.ts"
import type { Combination, Judged } from "./support/hidden-arguments.ts"

/** T-P6-303: the product of what a function takes, the type it is seen at, the way it gets to a place and the place that calls it. No
 * program shows Lean fewer arguments than Node gives without saying so.
 *
 * `TSL_HIDDEN_ARGUMENTS=<i>/<n>` runs the i-th of n parts of the whole product in place of the sample. */
const PART = process.env["TSL_HIDDEN_ARGUMENTS"]

/** The members that call a function and have no place here, with the reason. */
const NOT_HERE: Readonly<Record<string, string>> = {
  "Array.fromAsync": "it gives a promise",
  "Map.getOrInsertComputed": "it gives the function one argument, which each type shows",
  "WeakMap.getOrInsertComputed": "it gives the function one argument, which each type shows",
  "FinalizationRegistry.constructor": "it gives the function one argument, at no time that a program can see",
}
/** The members of a typed array stand together, and so do those of the two array types. */
const memberOf = ({ owner, member }: { readonly owner: string; readonly member: string }): string =>
  owner === "ReadonlyArray" ? `Array.${member}` : /^(?:Big)?(?:Int|Uint|Float)\d+(?:Clamped)?Array$/.test(owner) ? "a typed array" : `${owner}.${member}`

describe("a function that takes more than its type shows, at each place that calls one (T-P6-303)", () => {
  /** The first row that asks waits for the type checker, and for Lean. */
  const LONG = 3_600_000
  const product = onDemand(wellTyped)
  const judgedOnce = onDemand(async () => {
    const all = await product()
    const [part, parts] = (PART ?? "").split("/").map(Number)
    const programs = parts === undefined ? sampleOf(all, 311) : all.filter((_, i) => i % parts === part! - 1)
    return { all, programs, results: await judged(programs) }
  })

  it("each member of the catalogue that calls a function is a place", () => {
    const members = new Set([...catalogueRows()].filter((row) => row.facts.callbacks.length > 0).map((row) => memberOf(row.ref)))
    const here = SITES.flatMap(({ member }) => (member === undefined ? [] : [member === "Uint8Array.map" ? "a typed array" : member]))
    expect([...new Set([...here, ...Object.keys(NOT_HERE)])].sort()).toEqual([...members].sort())
  })

  it("the product has each type under each bound that it satisfies", async () => {
    const all = await product()
    const pairs = new Set(all.map(({ seen, bound }) => `${seen} in ${bound}`))
    const satisfied = ["one in one", "one in two", "one in rest", "one in optional", "two in two", "two in rest", "rest in one", "rest in two", "rest in rest", "optional in one", "optional in two", "optional in rest", "optional in optional"]
    expect([...pairs].sort()).toEqual([...satisfied, "one in undefined", "two in undefined", "rest in undefined", "optional in undefined"].sort())
  }, LONG)

  it("each program is refused, gives Node's value, or says how many arguments are given and how many the type shows", async () => {
    const { programs, results } = await judgedOnce()
    if (PART !== undefined) appendFileSync("/dev/stderr", `${results.length} programs: ${JSON.stringify(Object.fromEntries([...Map.groupBy(results, (r) => (r.verdict === "refused" ? r.why.slice(0, 8) : r.verdict))].map(([k, rows]) => [k, rows.length])))}\n`)
    expect(results).toHaveLength(programs.length)
    expect(results.filter((r) => r.verdict === "wrong").map((r) => `${r.name}: ${r.why}\n${r.program}`)).toEqual([])
  }, LONG)

  it.runIf(PART === undefined)("`Object.keys` of groups lists the keys that are array indices first, in rising order, as Node does (T-P6-786)", async () => {
    const results = await judged(INDEX_KEYS)
    const listed = (r: Judged): string => (r.verdict === "Node's value" ? (/^Node (.*?), given/.exec(r.why)?.[1] ?? "") : `${r.verdict}: ${r.why}`)
    expect(Object.fromEntries(results.map((r) => [r.name.split(" ")[0], listed(r)]))).toEqual({ rest: '["18"]', tail: '["18"]', default: '["9","10"]', optional: '["9","10"]', two: '["4","15"]' })
  }, LONG)

  it.runIf(PART === undefined)("the sample has programs of each kind, each type under each bound, each way and each place", async () => {
    const { all, programs, results } = await judgedOnce()
    const count = (verdict: Judged["verdict"]): number => results.filter((r) => r.verdict === verdict).length
    const partsOf = (of: Combination): readonly string[] => [`${of.seen} in ${of.bound}`, of.shape.name, of.way?.name ?? "outside", of.site.name]
    expect(new Set(programs.flatMap(partsOf))).toEqual(new Set(all.flatMap(partsOf)))
    expect({ value: count("Node's value") > 30, stated: count("stated") > 5, "nothing hidden": count("nothing hidden") > 3 }).toEqual({ value: true, stated: true, "nothing hidden": true })
  }, LONG)
})
