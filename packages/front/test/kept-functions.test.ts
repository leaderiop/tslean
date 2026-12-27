import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Effect } from "effect"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { extractProgram, type ExtractResult } from "../src/extract.ts"
import * as input from "./fixtures/kept-functions/input.ts"

/** T-P6-440 (EL-COMP-007 §10): a function handed to a built-in counts as kept, and as called from anywhere, unless the catalogue says
 * that the built-in only calls it (`facts.onlyCalls`). `fs.push(() => Object.groupBy(xs, k))` was taken for a callback of that `push`, and
 * `"toString" in fs[0]()` was proven never `false`.
 *
 * Each function of the fixture is a program of its own here, with the helpers it names: one that uses a function as a value makes the rule
 * refuse others beside it, so a row of a shared program can be right for the reason of its neighbour. */
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const FIXTURE = join(ROOT, "packages/front/test/fixtures/kept-functions")
const lines = readFileSync(join(FIXTURE, "input.ts"), "utf8").split("\n").filter((line) => /^(export |const |type |class |import )/.test(line))
const named = new Map(lines.map((line) => [/^(?:export )?(?:const|type|class|import \{) ?(\w+)/.exec(line)![1]!, line]))

/** The line of `name` with each line it names, in the order of the file. */
function programOf(name: string): string {
  const used = new Set([name])
  for (const one of used) for (const word of named.get(one)!.match(/\w+/g)!) if (named.has(word)) used.add(word)
  return lines.filter((line) => [...used].some((one) => named.get(one) === line)).join("\n") + "\n"
}

let dir!: string
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "tsl-kept-functions-"))
  symlinkSync(join(ROOT, "node_modules"), join(dir, "node_modules"))
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const outcomes = async (name: string): Promise<(decl: string) => readonly [string | undefined, readonly string[] | undefined]> => {
  const own = join(dir, name)
  cpSync(join(FIXTURE, "tsconfig.json"), join(own, "tsconfig.json"))
  writeFileSync(join(own, "input.ts"), programOf(name))
  const { outcomes: found }: ExtractResult = await extractProgram(join(own, "tsconfig.json"), { repoRoot: dir })
  return (decl) => {
    const one = found.find((o) => o.decl === `v:${name}/input.ts#${decl}`)
    return [one?.status, one?.codes]
  }
}
type Fn = (xs: readonly number[]) => unknown
const run = async (name: string, xs: readonly number[]): Promise<unknown> => {
  const answer = await (input as unknown as Record<string, Fn>)[name]!(xs)
  return Effect.isEffect(answer) ? Effect.runSync(answer as Effect.Effect<unknown>) : answer
}

describe("a function that something keeps, and an object without a prototype (T-P6-440)", () => {
  it.each([
    ...["byPush", "byUnshift", "bySplice", "byMapSet", "byWith", "byConcat", "byToSpliced", "byArrayOf", "bySeed", "askedByPush", "askedByConcat"],
    ...["byPop", "byShift", "bySlice", "byToReversed", "byLoop", "byReduceResult"],
    ...["byArrayFrom", "byNewMap", "byNewSet", "bySetAdd", "byAssign", "byFromEntries", "byMapResult", "byFromResult", "byFlatMapResult"],
    ...["byList", "byRecord", "byListSpread", "byRecordSpread", "byClosure", "byField", "bySucceed", "bySync", "byEffectMap"],
  ])("%s: refused where the object is made, and Node answers `false`", async (name) => {
    expect((await outcomes(name))(name)).toEqual(["refused", ["TSL-E214"]])
    expect([await run(name, [1]), await run(name, [])]).toEqual([false, false])
  })
  it.each([
    ["groups", "TSL-E214", "byName", "TSL-E217"],
    ["orDefault", "TSL-E214", "byDefault", "TSL-E217"],
  ])("%s has the object, %s, and what uses it is refused with it", async (made, code, user, used) => {
    const outcome = await outcomes(user)
    expect([outcome(made), outcome(user)]).toEqual([["refused", [code]], ["refused", [used]]])
    expect(await run(user, [1])).toBe(false)
  })
  it.each([
    ["byFill", "TSL-E313"],
    ["byBind", "TSL-E313"],
    ["byEveryOfFunctions", "TSL-E313"],
    ["byReduceOfFunctions", "TSL-E313"],
    ["byThen", "TSL-E407"],
    ["byThenKept", "TSL-E407"],
  ])("%s: refused for another reason, %s", async (name, code) => {
    expect((await outcomes(name))(name)).toEqual(["refused", [code]])
    expect(await run(name, [1])).toBe(false)
  })
  it.each(["inMap", "inFilter", "inSome", "inEvery", "inReduce", "inFrom", "inMapBeside", "groupsOnly"])("%s: a member that only calls its function refuses nothing", async (name) => {
    expect((await outcomes(name))(name)).toEqual(["extracted", []])
  })
})
