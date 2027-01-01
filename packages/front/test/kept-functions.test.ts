import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Effect } from "effect"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { extractProgram, type ExtractResult } from "../src/extract.ts"
import { PROTOTYPE_PREFIX } from "../src/no-prototype.ts"
import * as input from "./fixtures/kept-functions/input.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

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

const extracted = async (name: string): Promise<ExtractResult> => {
  const own = join(dir, name)
  cpSync(join(FIXTURE, "tsconfig.json"), join(own, "tsconfig.json"))
  writeFileSync(join(own, "input.ts"), programOf(name))
  return extractProgram(join(own, "tsconfig.json"), { repoRoot: dir })
}
const outcomes = async (name: string): Promise<(decl: string) => readonly [string | undefined, readonly string[] | undefined]> => {
  const { outcomes: found } = await extracted(name)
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

/** What `name` gives, and the last function in it. */
const kept = <A>(name: string): ((o: object) => A) => {
  const [takesList, before] = [/Concat$|With$/.test(name), () => true]
  const answer = (input as unknown as Record<string, (xs: unknown) => unknown>)[name]!(takesList ? [before] : [1])
  const given = Effect.isEffect(answer) ? Effect.runSync(Effect.catch(answer as Effect.Effect<unknown, unknown>, (failure) => Effect.succeed(failure))) : answer
  const all = given instanceof Map ? [...(given as ReadonlyMap<string, unknown>).values()] : Array.isArray(given) ? (given as readonly unknown[]) : [given]
  return all.at(-1) as (o: object) => A
}
const NONE = (): object => Object.create(null) as object
const FROM = (): object => Object.create({ x: 5 }) as object

describe("a function that something keeps, and an object from outside (T-P6-421, T-P6-432, T-P6-440)", () => {
  /** The entries of the program of `name`: its own, and those of the helpers it names, each under its declaration. */
  const entries = async (name: string): Promise<{ readonly here: readonly string[]; readonly helpers: readonly (readonly [string, string])[] }> => {
    const { program, outcomes: found } = await extracted(name)
    expect(found.filter((o) => o.status === "refused")).toEqual([])
    const all = program.modules.flatMap((m) => m.assumptions).filter((a) => a.id.startsWith(PROTOTYPE_PREFIX)).map((a) => [a.id.slice(PROTOTYPE_PREFIX.length), /ASSUMED\): (.* can get to .*?) at input/.exec(a.note.replaceAll(`${name}/`, ""))![1]!] as const)
    return { here: all.filter(([id]) => id.startsWith(`${name}.`)).map(([, asks]) => asks), helpers: all.filter(([id]) => !id.startsWith(`${name}.`)) }
  }
  const IN = "the parameter `d` can get to the `in`"
  const KEY = "the parameter `d` can get to the read by key"
  // Nobody outside reaches a helper, but a theorem can be about it, and speaks of every value of its parameter (T-P6-839).
  /** `strIn` asks `in` of its own parameter. */
  const STR_IN = ["strIn.1", "the parameter `v` can get to the `in`"] as const
  /** `reads` reads `d["x"]` of its own parameter. */
  const READS = ["reads.1", KEY] as const
  /** `failing` asks nothing: it hands `d` on in its failure, which its caller reads. There are too many entries, never too few. */
  const FAILING = ["failing.1", KEY] as const
  it.each(["askPush", "askUnshift", "askSplice", "askMapSet", "askConcat", "askWith", "askArrayOf", "askSeed", "askMapResult"])("%s: an entry for what the caller hands to it, and Node breaks it", async (name) => {
    expect(await entries(name)).toEqual({ here: [IN], helpers: [STR_IN] })
    expect([kept(name)({}), kept(name)(NONE())]).toEqual([true, false])
  })
  it.each([
    ...["readPush", "readUnshift", "readSplice", "readMapSet", "readConcat", "readWith", "readArrayOf", "readSeed"],
    ...["readSucceed", "readFail", "readSyncResult", "readEffectMapResult"],
  ])("%s: an entry for what the caller hands to it, and Node breaks it by a key of the prototype", async (name) => {
    expect(await entries(name)).toEqual({ here: [KEY], helpers: [] })
    expect([kept(name)({}), kept(name)(NONE()), kept(name)(FROM())]).toEqual([0, 0, 5])
  })
  it("askNamed: the entry is of the function that is kept", async () => {
    expect(await entries("askNamed")).toEqual({ here: [], helpers: [["asks.1", IN], STR_IN] })
    expect([kept("askNamed")({}), kept("askNamed")(NONE())]).toEqual([true, false])
  })
  it.each(["readNamed", "readSucceedNamed", "readFailNamed"])("%s: the entry is of the function that is kept", async (name) => {
    expect(await entries(name)).toEqual({ here: [], helpers: [READS] })
    expect([kept(name)({}), kept(name)(FROM())]).toEqual([0, 5])
  })
  it.each([
    ...["keptBeside", "onlyEffectMap", "onlyFlatMap", "onlySync", "onlyGen"].map((name) => [name, []] as const),
    ...["onlyMap", "onlyFilter", "onlySome"].map((name) => [name, [STR_IN]] as const),
    ["onlyEffectMapNamed", [READS]],
    ["onlyCatch", [FAILING]],
  ] as const)("%s: no entry, and the helper that it names has its own", async (name, helpers) => {
    expect(await entries(name)).toEqual({ here: [], helpers })
  })
})
