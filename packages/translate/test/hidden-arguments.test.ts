import { appendFileSync } from "node:fs"
import { beforeAll, describe, expect, it } from "vitest"
import { catalogueRows } from "@ts-lean/tsir/builtins"
import { SITES, judged, nameOf, sampleOf, wellTyped } from "./support/hidden-arguments.ts"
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
  let all: readonly Combination[]
  let programs: readonly Combination[]
  let results: readonly Judged[]
  beforeAll(async () => {
    all = await wellTyped()
    const [part, parts] = (PART ?? "").split("/").map(Number)
    programs = parts === undefined ? sampleOf(all, 1, 303) : all.filter((_, i) => i % parts === part! - 1)
    results = await judged(programs)
  }, 3_600_000)
  const count = (verdict: Judged["verdict"]): number => results.filter((r) => r.verdict === verdict).length

  it("each member of the catalogue that calls a function is a place", () => {
    const members = new Set([...catalogueRows()].filter((row) => row.facts.callbacks.length > 0).map((row) => memberOf(row.ref)))
    const here = SITES.flatMap(({ member }) => (member === undefined ? [] : [member === "Uint8Array.map" ? "a typed array" : member]))
    expect([...new Set([...here, ...Object.keys(NOT_HERE)])].sort()).toEqual([...members].sort())
  })

  it("the product has each type under each bound that it satisfies", () => {
    const pairs = new Set(all.map(({ seen, bound }) => `${seen} in ${bound}`))
    const satisfied = ["one in one", "one in two", "one in rest", "one in optional", "two in two", "two in rest", "rest in one", "rest in two", "rest in rest", "optional in one", "optional in two", "optional in rest", "optional in optional"]
    expect([...pairs].sort()).toEqual([...satisfied, "one in undefined", "two in undefined", "rest in undefined", "optional in undefined"].sort())
  })

  it("each program is refused, gives Node's value, or says how many arguments are given and how many the type shows", () => {
    if (PART !== undefined) appendFileSync("/dev/stderr", `${results.length} programs: ${JSON.stringify(Object.fromEntries([...Map.groupBy(results, (r) => (r.verdict === "refused" ? r.why.slice(0, 8) : r.verdict))].map(([k, rows]) => [k, rows.length])))}\n`)
    expect(results).toHaveLength(programs.length)
    expect(results.filter((r) => r.verdict === "wrong").map((r) => `${r.name}: ${r.why}\n${r.program}`)).toEqual([])
  })

  it.runIf(PART === undefined)("the sample has programs of each kind, and of each combination of a type, a bound and a place", () => {
    const pairOf = (of: Combination): string => nameOf({ ...of, shape: programs[0]!.shape, way: undefined })
    expect(new Set(programs.filter((of) => of.way !== undefined).map(pairOf))).toEqual(new Set(all.map(pairOf)))
    expect({ value: count("Node's value") > 60, stated: count("stated") > 10, "nothing hidden": count("nothing hidden") > 3 }).toEqual({ value: true, stated: true, "nothing hidden": true })
  })
})
