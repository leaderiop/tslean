import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { BARE, FIXTURES, NARROWED, ONLY_QUERIES, STATIC, SWEEP, TARGETS, UNREACHED, WIDENED, consumerOf, entryFailures, faultyRun, materialize, nameOf, pickedRuns, removeMaterializedProjects, run, sites, sweepShard, traceOf, tracedRuns } from "./support/lower-panic-sweep.ts"
import type { Run } from "./support/lower-panic-sweep.ts"

/** T-P6-119: the contained-panic sweep of the targets after `panic-survivors`; a new target joins this shard. Its picks need the trace
 * of every target, so the two tests that read every trace are here too (T-P6-383). */
removeMaterializedProjects()

describe("a contained checker panic never accepts what the lowering refuses (T-CHK-04)", () => {
  sweepShard("lower-panic-fixtures")

  // The lines this project reaches are swept on earlier targets, so its picks would be empty: every read of it is one run.
  it.skipIf(NARROWED)("no read of a function that hands state on hides it from code built at run time (T-P6-321)", async () => {
    const target = { fixture: "panic-built-code" }
    const base = await run(target, undefined, true)
    expect(Object.entries(base.outcomes).filter(([decl]) => decl.endsWith("#K")).map(([, outcome]) => outcome)).toEqual([expect.stringContaining("TSL-E244")])
    const failures: string[] = []
    for (let at = 0; at < base.keys.length; at++) failures.push(...entryFailures(base, await run(target, at, false)).map((text) => `read ${at}, ${base.keys[at]}: ${text}`))
    expect(failures).toEqual([])
  }, 300_000)

  // The anonymous type of this project has the name of the interface beside it. A panic at the interface leaves it a record of its own.
  it.skipIf(NARROWED)("a read that refuses a record leaves the anonymous types that had its name their fields", async () => {
    const target = { fixture: "panic-named-record" }
    const id = `t:packages/front/test/fixtures/${target.fixture}/input.ts#`
    const holders = [`${id}AroundTrue`, `${id}AroundFalse`]
    const base = await run(target, undefined, true)
    expect(holders.map((holder) => base.items.get(holder)?.includes(JSON.stringify(`${id}Named`)))).toEqual([true, true])
    const failures: string[] = []
    let moved = 0
    for (let at = 0; at < base.keys.length; at++) {
      const faulty = await run(target, at, false)
      failures.push(...entryFailures(base, faulty).map((text) => `read ${at}, ${base.keys[at]}: ${text}`))
      if (holders.every((holder) => faulty.items.get(holder)?.includes(`${id}RecordVW-`))) moved++
    }
    expect(failures).toEqual([])
    expect(moved).toBeGreaterThan(0)
  }, 300_000)

  // One signature of the package says that any function can stand there, the other that its method does: each question about the two is asked here.
  it.skipIf(NARROWED)("no question about a package's type loses the signature that lets nothing through (T-P6-327)", async () => {
    const target = { fixture: "panic-visible-calls", package: "overloads" }
    const base = await run(target, undefined, true)
    expect(Object.entries(base.outcomes).filter(([decl]) => decl.endsWith("#K")).map(([, outcome]) => outcome)).toEqual([expect.stringContaining("refused:")])
    const asked = base.keys.flatMap((key, at) => (consumerOf(key).startsWith("src/lower/package-types.ts:") ? [at] : []))
    expect(asked.filter((at) => base.keys[at]!.includes("get parameters"))).not.toEqual([])
    const failures: string[] = []
    for (const at of asked) for (const recurs of [false, true]) failures.push(...entryFailures(base, await run(target, at, false, recurs)).map((text) => `read ${at}, ${base.keys[at]}: ${text}`))
    expect(failures).toEqual([])
  }, 300_000)

  // No target of the sweep: these questions are asked while the project is opened, so a panic refuses all of it.
  it.skipIf(NARROWED).each([
    ["declared-twice", "sum"],
    ["script-files", "both"],
    ["unlinked-names", "same"],
  ])("no question of %s.ts lets a declaration through (T-P6-679, T-P6-687, T-P6-826)", async (file, extracted) => {
    const target = { fixture: `panic-${file}` }
    const input = `v:packages/front/test/fixtures/${target.fixture}/input.ts`
    const base = await run(target, undefined, true)
    expect([base.threw, base.outcomes[`${input}#${extracted}`], base.outcomes[`${input}#text`]]).toEqual([false, "extracted:", "refused:TSL-E214"])
    const asked = base.keys.flatMap((key, at) => (consumerOf(key).startsWith(`src/${file}.ts:`) ? [at] : []))
    // Each question of the file is asked here, a new one too.
    expect(new Set(asked.map((at) => consumerOf(base.keys[at]!)))).toEqual(new Set(sites().map(({ at }) => at).filter((at) => at.startsWith(`src/${file}.ts:`))))
    for (const at of asked) for (const recurs of [false, true]) {
      const { threw, error, outcomes } = await run(target, at, false, recurs)
      expect({ threw, error, outcomes }, `${base.keys[at]}, ${recurs ? "again and again" : "once"}`).toEqual({ threw: true, error: expect.stringContaining("the checker panicked on"), outcomes: {} })
    }
  }, 300_000)

  it.skipIf(NARROWED)("a run that two tests share is the one of its project, its read, and a panic that comes once or again and again (T-P6-886)", async () => {
    const [target, other] = [{ fixture: "panic-match" }, { fixture: "overloaded-functions" }]
    const textOf = ({ threw, outcomes, items }: Run): string => JSON.stringify([threw, outcomes, [...items]])
    const { keys } = await run(target, undefined, true)
    const firsts = [...new Map(keys.map((key, at) => [consumerOf(key), at] as const).reverse()).entries()].filter(([line]) => line.startsWith("src/adapters/effect-match")).map(([, at]) => at)
    let at: number | undefined
    for (const each of firsts) if (textOf(await run(target, each, false)) !== textOf(await run(target, each, false, true))) { at = each; break }
    expect(at, "a read whose panic says something else when it comes again").toBeDefined()
    const asked = [[target, false], [other, false], [target, true], [other, true]] as const
    const own: string[] = []
    for (const [of, recurs] of asked) own.push(textOf(await run(of, at, false, recurs)))
    expect(new Set(own.slice(0, 3)).size).toBe(3)
    const shared: string[] = []
    for (const [of, recurs] of asked) shared.push(textOf(await faultyRun(of, at!, recurs)))
    expect(shared).toEqual(own)
    expect(faultyRun(target, at!)).toBe(faultyRun(target, at!))
  }, 120_000)

  // The sweep takes samples; here each question of the file is asked, a new one too.
  it.skipIf(NARROWED)("a panic at any question of silenced-errors.ts refuses the declaration with the error, and its users alone (T-P6-762)", async () => {
    const target = { fixture: "overloaded-functions" }
    const base = await run(target, undefined, true)
    const asked = base.keys.flatMap((key, at) => (consumerOf(key).startsWith("src/silenced-errors.ts:") ? [at] : []))
    expect(new Set(asked.map((at) => consumerOf(base.keys[at]!)))).toEqual(new Set(sites().map(({ at }) => at).filter((at) => at.startsWith("src/silenced-errors.ts:"))))
    for (const at of asked) {
      const { threw, outcomes } = await faultyRun(target, at)
      const changed = Object.entries(outcomes).filter(([decl, outcome]) => outcome !== base.outcomes[decl]).map(([, outcome]) => outcome)
      expect([threw, Object.keys(outcomes).length], base.keys[at]).toEqual([false, Object.keys(base.outcomes).length])
      expect(changed.filter((outcome) => outcome !== "refused:TSL-E217"), base.keys[at]).toEqual(["refused:TSL-E254"])
    }
  }, 300_000)

  // The sweep takes samples; here every read of each question is one run, and each question fails again and again in one more.
  it.skipIf(NARROWED)("a panic at any question about a `Match` or the constructor of a brand refuses the function, and gives it no other body (T-P6-825, T-P6-827)", async () => {
    const target = { fixture: "panic-match" }
    const base = await run(target, undefined, true)
    const brands = sites().filter(({ id }) => id.startsWith("src/types/structural.ts|const [brand,")).map(({ at }) => at)
    expect(brands).toHaveLength(1)
    const ofMatch = (at: string): boolean => /^src\/adapters\/effect-match(?:-place)?\.ts:/.test(at) || brands.includes(at)
    const reads = base.keys.flatMap((key, at) => (ofMatch(consumerOf(key)) ? [{ at, line: consumerOf(key) }] : []))
    const lines = new Set(reads.map(({ line }) => line))
    expect(lines).toEqual(new Set(sites().map(({ at }) => at).filter(ofMatch)))
    const failures: string[] = []
    const refusing = new Set<string>()
    for (const { at, line, recurs } of [...reads.map((read) => ({ ...read, recurs: false })), ...[...lines].map((line) => ({ ...reads.find((read) => read.line === line)!, recurs: true }))]) {
      const faulty = await faultyRun(target, at, recurs)
      failures.push(...entryFailures(base, faulty).map((text) => `read ${at}, ${base.keys[at]}: ${text}`))
      if (Object.entries(base.outcomes).some(([decl, outcome]) => outcome === "extracted:" && faulty.outcomes[decl]?.startsWith("refused:"))) refusing.add(line)
    }
    expect(failures).toEqual([])
    // Each question takes at least one function that is read without its panic.
    expect(refusing).toEqual(lines)
  }, 300_000)

  // A package.json above the temporary directory decided whether the project's file was an ES module, and so what was asked about it.
  it.skipIf(NARROWED)("a project in a temporary directory is read the same wherever that directory lies (T-P6-312)", async () => {
    const modulesUnder = async (type: string): Promise<unknown> => {
      const parent = mkdtempSync(join(tmpdir(), "tsl-panic-parent-"))
      try {
        writeFileSync(join(parent, "package.json"), JSON.stringify({ type }))
        const dir = materialize({ fixture: "panic-packages", package: "rest" }, parent)
        return (await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })).program.modules
      } finally {
        rmSync(parent, { recursive: true, force: true })
      }
    }
    expect(await modulesUnder("commonjs")).toEqual(await modulesUnder("module"))
  })

  // Last, so that in a whole run every trace it reads is already memoised by the tests above.
  it("the sweep's list of (target, adapter query) pairs is the set the traced targets reach", async () => {
    const reached: string[] = []
    const traces = new Map<string, Run>()
    for (const [k, target] of TARGETS.entries()) {
      traces.set(nameOf(target), await traceOf(nameOf(target)))
      for (const query of (await pickedRuns[k]!()).byQuery.keys()) reached.push(`${nameOf(target)}: ${query}`)
    }
    // `PANIC_REACH_DUMP=<file>`: which targets reach each consumer line (a census aid), written once every target is traced.
    if (process.env.PANIC_REACH_DUMP !== undefined) {
      const reach: Record<string, string[]> = {}
      for (const [name, trace] of traces) for (const key of new Set(trace.keys)) (reach[consumerOf(key)] ??= []).includes(name.split("[")[0]!) || reach[consumerOf(key)]!.push(name.split("[")[0]!)
      writeFileSync(process.env.PANIC_REACH_DUMP, JSON.stringify(reach))
    }
    const listed = TARGETS.flatMap((target) => (SWEEP[nameOf(target)] ?? []).filter((query) => ONLY_QUERIES === undefined || ONLY_QUERIES.includes(query)).map((query) => `${nameOf(target)}: ${query}`))
    // A widened run reaches more pairs and sweeps the unlisted ones in its "queries outside the list" tests; a narrowed one reaches fewer.
    if (!WIDENED) expect(reached.filter((pair) => !listed.includes(pair)), "reached pairs SWEEP does not list: add each, in trace order").toEqual([])
    if (!NARROWED) expect(listed.filter((pair) => !reached.includes(pair)), "SWEEP pairs no traced target reaches: remove each").toEqual([])
    expect(Object.keys(SWEEP).filter((name) => !FIXTURES.some((target) => nameOf(target) === name)), "SWEEP names no such target").toEqual([])
  }, 600_000)

  // It awaits the traced run of every target (the first test to read most of them): 27 s alone at load 27 once T-P6-07 added
  // the regex-literal target, 46 s and 122 s inside the whole file at load 45 and 65: the 30 s project default is too tight.
  it.skipIf(!STATIC)("every contained read and certain wrap of the swept files is reached by the fixtures", async () => {
    const reached = new Set<string>()
    for (const name of tracedRuns.keys()) for (const key of new Set((await traceOf(name)).keys)) reached.add(consumerOf(key))
    const all = sites()
    const missed = all.filter((site) => !reached.has(site.at) && UNREACHED[site.id] === undefined && BARE[site.id] === undefined)
    expect(missed.map((site) => `${site.at}: ${site.id.split("|")[1]}`), "add a fixture declaration that reaches each, or justify it in UNREACHED").toEqual([])
    const ids = new Set(all.map((site) => site.id))
    expect(Object.keys(UNREACHED).filter((id) => !ids.has(id)), "UNREACHED entries that no longer exist").toEqual([])
    expect(all.filter((site) => reached.has(site.at) && UNREACHED[site.id] !== undefined).map((site) => site.at), "UNREACHED entries that are now reached").toEqual([])
  }, 300_000)
})
