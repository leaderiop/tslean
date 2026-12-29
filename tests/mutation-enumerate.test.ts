/**
 * T-P2-94 (D-15 decision 3): the mutation plan enumerator, scripts/mutation-enumerate.mjs. The pure parts (keys,
 * counts, canonical JSON, the overlap and outside queries, the CLI) run on a recorded plan event
 * (tests/fixtures/mutation-enumerate/plan-event.json); the reporter's stop is pinned to the installed Stryker's
 * planner source; one test runs the real enumerator (Stryker in a worker process) on a small tsir file. In
 * SPAWNING_TESTS: the module starts its worker with a child-process API.
 */
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  ENUMERATION_OVERRIDES,
  FORMAT,
  MUTANT_SET_OPTIONS,
  REPORTER,
  buildPlan,
  canonicalJson,
  capturePlan,
  enumerate,
  assertCaptured,
  enumerationOptions,
  main,
  mutantKey,
  outside,
  overlapping,
  parseArgs,
  parseHunks,
  render,
  sandboxOf,
  strykerPlugins,
  workerEnv,
} from "../scripts/mutation-enumerate.mjs"
import { PACKAGES, reportPath } from "../stryker.config.gate.mjs"
import { present } from "./support/present.ts"

const ROOT = "/repo/root"
const FIXTURE = "tests/fixtures/mutation-enumerate"
const STATIC_REASON = 'Static mutant (and "ignoreStatic" was enabled)'

type Captured = Parameters<typeof assertCaptured>[0]
type Plans = { mutantPlans: Array<{ plan: string; mutant: Record<string, unknown> }> }

/** The recorded plan event, with `<root>` replaced by ROOT. */
const planEvent = (): Plans => JSON.parse(readFileSync(path.join(FIXTURE, "plan-event.json"), "utf8").replaceAll("<root>", ROOT))

/** The reporter's snapshot of the recorded event. */
const snapshots = (event = planEvent()) => {
  const into: Captured = { plans: undefined, tested: 0 }
  capturePlan(event, into)
  return into.plans ?? []
}

const fixturePlan = (timing = false) =>
  buildPlan({ pkg: "translate", mutate: ["src/**/*.ts"], ignoreStatic: true, snapshots: snapshots(), root: ROOT, timing })

const KEY = {
  body: 'src/a.ts:10:41-21:2 BlockStatement "{}"',
  cond: 'src/a.ts:15:7-15:21 ConditionalExpression "true"',
  hybrid: 'src/a.ts:3:15-3:20 StringLiteral "\\"\\""',
  onlyStatic: 'src/a.ts:4:15-4:23 StringLiteral "\\"\\""',
  disabled: 'src/a.ts:25:10-25:17 EqualityOperator "a !== b"',
  other: 'src/nested/b.ts:5:10-5:15 ArithmeticOperator "x - 1"',
}

const coreDir = path.dirname(createRequire(import.meta.url).resolve("@stryker-mutator/core/package.json"))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe("mutant keys (D-15: evidence merges by file, mutator, location, replacement)", () => {
  it("spells file, 1-based schema location, mutator and the JSON replacement, and separates every component", () => {
    const mutant = { mutatorName: "StringLiteral", replacement: 'a "b"', location: { start: { line: 3, column: 15 }, end: { line: 4, column: 2 } } }
    expect(mutantKey("packages/x/src/a.ts", mutant)).toBe('packages/x/src/a.ts:3:15-4:2 StringLiteral "a \\"b\\""')
    const variants = [
      mutantKey("packages/x/src/b.ts", mutant),
      mutantKey("packages/x/src/a.ts", { ...mutant, mutatorName: "BlockStatement" }),
      mutantKey("packages/x/src/a.ts", { ...mutant, replacement: "a" }),
      mutantKey("packages/x/src/a.ts", { ...mutant, location: { ...mutant.location, start: { line: 3, column: 16 } } }),
      mutantKey("packages/x/src/a.ts", { ...mutant, location: { ...mutant.location, end: { line: 5, column: 2 } } }),
      mutantKey("packages/x/src/a.ts", { ...mutant, location: { start: { line: 2, column: 15 }, end: { line: 4, column: 2 } } }),
      mutantKey("packages/x/src/a.ts", { ...mutant, location: { ...mutant.location, end: { line: 4, column: 3 } } }),
    ]
    expect(new Set([mutantKey("packages/x/src/a.ts", mutant), ...variants]).size).toBe(8)
  })

  it("an enumerated mutant and the same mutant in a mutation-testing report (schema positions, files key) share a key", () => {
    const plan = fixturePlan()
    const reported = { mutatorName: "ConditionalExpression", replacement: "true", location: { start: { line: 15, column: 7 }, end: { line: 15, column: 21 } } }
    expect(present(plan.files["src/a.ts"]).mutants.map((m: { key: string }) => m.key)).toContain(mutantKey("src/a.ts", reported))
  })
})

describe("the plan reporter (stops Stryker before any mutant runs)", () => {
  it("copies the announced plan and empties the array Stryker would execute; a second announcement is an error", () => {
    const event = planEvent()
    const into: Captured = { plans: undefined, tested: 0 }
    capturePlan(event, into)
    expect(event.mutantPlans).toEqual([])
    expect(into.plans).toHaveLength(6)
    expect(into.plans?.[3]).toEqual({
      fileName: `${ROOT}/src/a.ts`,
      mutatorName: "StringLiteral",
      replacement: '""',
      location: { start: { line: 3, column: 14 }, end: { line: 3, column: 22 } },
      static: true,
      tests: 0,
      plan: "EarlyResult",
      status: "Ignored",
      netTime: 0,
    })
    expect(() => capturePlan(planEvent(), into)).toThrow("the mutation plan was announced twice")
    // A plan made without coverage data carries no `static` flag: the snapshot says false, never undefined.
    const bare = planEvent()
    delete present(bare.mutantPlans[0]).mutant.static
    expect(snapshots(bare)[0]).toHaveProperty("static", false)
  })

  it("emptying the announced array stops the run: the installed planner returns the array it announced, and the executor runs only that", () => {
    const planner = readFileSync(path.join(coreDir, "dist/src/mutants/mutant-test-planner.js"), "utf8")
    expect(planner).toMatch(/const mutantPlans = mutantsDiff\.map\(\(mutant\) => this\.planMutant\(mutant\)\);\s*this\.reporter\.onMutationTestingPlanReady\(\{ mutantPlans \}\);\s*this\.warnAboutSlow\(mutantPlans\);\s*return mutantPlans;/)
    const executor = readFileSync(path.join(coreDir, "dist/src/process/4-mutation-test-executor.js"), "utf8")
    expect(executor).toMatch(/const mutantTestPlans = await this\.planner\.makePlan\(this\.mutants\);\s*const \{ earlyResult\$, runMutant\$ \} = this\.executeEarlyResult\(from\(mutantTestPlans\)\);/)
    // The broadcast calls each reporter synchronously (an async arrow runs to its first await), so the copy and the
    // emptying happen before makePlan returns.
    const broadcast = readFileSync(path.join(coreDir, "dist/src/reporters/broadcast-reporter.js"), "utf8")
    expect(broadcast).toMatch(/onMutationTestingPlanReady\(event\) \{\s*void this\.broadcast\('onMutationTestingPlanReady', event\);/)
  })

  it("declares a Reporter plugin in the shape @stryker-mutator/api's declareClassPlugin returns, under the name the options list", async () => {
    const api = await import(pathToFileURL(path.join(coreDir, "../api/dist/src/plugin/index.js")).href)
    const plugin = present(strykerPlugins[0])
    expect(strykerPlugins).toHaveLength(1)
    expect(plugin).toEqual(api.declareClassPlugin(api.PluginKind.Reporter, REPORTER, plugin.injectableClass))
    expect(plugin.injectableClass.inject).toEqual([])
    expect(enumerationOptions({}, "tsir", "/p.mjs").reporters).toEqual([REPORTER])
  })
})

describe("the worker", () => {
  it("selects the package, sets or removes the narrowing, and drops the incremental switch", () => {
    const ambient = { PATH: "/bin", TSL_STRYKER_PACKAGE: "front", TSL_STRYKER_MUTATE: "stale.ts", TSL_STRYKER_INCREMENTAL: "1" }
    expect(workerEnv(ambient, "tsir", undefined)).toEqual({ PATH: "/bin", TSL_STRYKER_PACKAGE: "tsir" })
    expect(workerEnv(ambient, "tsir", "")).toEqual({ PATH: "/bin", TSL_STRYKER_PACKAGE: "tsir" })
    expect(workerEnv(ambient, "translate", "a.ts:1-2")).toEqual({ PATH: "/bin", TSL_STRYKER_PACKAGE: "translate", TSL_STRYKER_MUTATE: "a.ts:1-2" })
    expect(ambient.TSL_STRYKER_MUTATE).toBe("stale.ts")
  })

  it("fails when no plan was announced, or when a mutant ran anyway", () => {
    expect(() => assertCaptured({ plans: undefined, tested: 0 })).toThrow("Stryker announced no mutation plan")
    expect(() => assertCaptured({ plans: [], tested: 2 })).toThrow("2 mutant(s) ran: the plan was not emptied")
    expect(() => assertCaptured({ plans: [], tested: 0 })).not.toThrow()
  })
})

describe("the enumeration's options are the real run's (stryker.config.mjs) plus overrides that cannot change the mutant set", () => {
  it("overrides exactly ENUMERATION_OVERRIDES, none of them a mutant-set option, and keeps the config file's plugins and thresholds", () => {
    const base = { plugins: ["@stryker-mutator/vitest-runner"], thresholds: { high: 90, low: 80, break: 80 }, mutate: ["x"] }
    const options = enumerationOptions(base, "front", "/abs/scripts/mutation-enumerate.mjs")
    expect(Object.keys(options).sort()).toEqual(["configFile", ...ENUMERATION_OVERRIDES].sort())
    expect(ENUMERATION_OVERRIDES.filter((key: string) => MUTANT_SET_OPTIONS.includes(key))).toEqual([])
    expect(options).toEqual({
      configFile: "stryker.config.mjs",
      plugins: ["@stryker-mutator/vitest-runner", "/abs/scripts/mutation-enumerate.mjs"],
      reporters: [REPORTER],
      incremental: false,
      tempDirName: sandboxOf("front"),
      thresholds: { high: 90, low: 80, break: null },
      concurrency: 1,
    })
    expect(enumerationOptions({}, "tsir", "/p.mjs").plugins).toEqual(["/p.mjs"])
  })

  it.each(PACKAGES)("for %s, every mutant-set option of the merged options equals stryker.config.mjs's, and the sandbox and report are not the real run's", async (pkg) => {
    vi.stubEnv("TSL_STRYKER_PACKAGE", pkg)
    vi.stubEnv("TSL_STRYKER_MUTATE", "")
    const base = (await import("../stryker.config.mjs")).default as Record<string, unknown>
    const merged = { ...base, ...enumerationOptions(base, pkg, "/p.mjs") } as Record<string, unknown>
    for (const key of MUTANT_SET_OPTIONS) expect(merged[key], key).toEqual(base[key])
    expect(merged.tempDirName).not.toBe(base.tempDirName)
    expect(merged.reporters).not.toContain("json")
    expect(reportPath(pkg)).not.toContain("enumerate")
  })
})

describe("the enumeration (per file: ordered keys, counts, covering-test time)", () => {
  it("counts total, static, hybrid (load time and a test) and only-static (load time only) per file and in total", () => {
    const plan = fixturePlan()
    expect(plan.format).toBe(FORMAT)
    expect(Object.keys(plan.files).sort()).toEqual(["src/a.ts", "src/nested/b.ts"])
    expect(present(plan.files["src/a.ts"]).counts).toEqual({ total: 5, static: 2, hybrid: 1, onlyStatic: 1 })
    expect(present(plan.files["src/nested/b.ts"]).counts).toEqual({ total: 1, static: 0, hybrid: 0, onlyStatic: 0 })
    expect(plan.counts).toEqual({ total: 6, static: 2, hybrid: 1, onlyStatic: 1 })
  })

  it("tells hybrid from only-static by the covering tests (two hybrids, one only-static)", () => {
    const entry = (line: number, tests: number) => ({
      fileName: `${ROOT}/a.ts`, mutatorName: "StringLiteral", replacement: '""', location: { start: { line, column: 0 }, end: { line, column: 4 } }, static: true, tests, plan: "Run", netTime: 0,
    })
    const plan = buildPlan({ pkg: "translate", mutate: [], ignoreStatic: false, snapshots: [entry(0, 3), entry(1, 1), entry(2, 0)], root: ROOT })
    expect(plan.counts).toEqual({ total: 3, static: 3, hybrid: 2, onlyStatic: 1 })
  })

  it("orders a file's mutants by location, converts to 1-based positions, and keeps an early result's status (an Ignored only-static mutant still counts)", () => {
    const plan = fixturePlan()
    const mutants = present(plan.files["src/a.ts"]).mutants
    expect(mutants.map((m: { key: string }) => m.key)).toEqual([KEY.hybrid, KEY.onlyStatic, KEY.body, KEY.cond, KEY.disabled])
    expect(mutants[1]).toEqual({
      key: KEY.onlyStatic,
      mutator: "StringLiteral",
      replacement: '""',
      location: { start: { line: 4, column: 15 }, end: { line: 4, column: 23 } },
      static: true,
      tests: 0,
      plan: "EarlyResult",
      status: "Ignored",
    })
    expect(mutants[2]).not.toHaveProperty("status")
  })

  it("orders mutants at one start by end, then by key", () => {
    const at = (line: number, column: number) => ({ line, column })
    const entry = (end: number, mutatorName: string) => ({
      fileName: `${ROOT}/a.ts`, mutatorName, replacement: "x", location: { start: at(0, 0), end: at(end, 0) }, static: false, tests: 0, plan: "Run", netTime: 0,
    })
    // Ends 1 and 10: their keys ("…-2:1 Z", "…-11:1 A") sort the other way round as strings.
    const plan = buildPlan({ pkg: "tsir", mutate: [], ignoreStatic: false, snapshots: [entry(10, "B"), entry(1, "Z"), entry(10, "A")], root: ROOT })
    expect(present(plan.files["a.ts"]).mutants.map((m: { mutator: string }) => m.mutator)).toEqual(["Z", "A", "B"])
  })

  it("sums the covering-test netTime per file and in total only with timing (a clock reading, kept out of the canonical output)", () => {
    const timed = fixturePlan(true)
    expect(present(timed.files["src/a.ts"]).netTime).toBe(23.5)
    expect(present(timed.files["src/nested/b.ts"]).netTime).toBe(0)
    expect(timed.netTime).toBe(23.5)
    const plain = fixturePlan()
    expect(plain).not.toHaveProperty("netTime")
    expect(plain.files["src/a.ts"]).not.toHaveProperty("netTime")
  })

  it("refuses a duplicate key", () => {
    const first = present(snapshots()[0])
    expect(() => buildPlan({ pkg: "tsir", mutate: [], ignoreStatic: false, snapshots: [first, { ...first }], root: ROOT })).toThrow(/^duplicate mutant key src\/a\.ts:15:7-15:21/)
  })

  it("canonical JSON is independent of the announcement order and carries no absolute path or clock", () => {
    const event = planEvent()
    event.mutantPlans.reverse()
    const reversed = buildPlan({ pkg: "translate", mutate: ["src/**/*.ts"], ignoreStatic: true, snapshots: snapshots(event), root: ROOT })
    const text = canonicalJson(fixturePlan())
    expect(canonicalJson(reversed)).toBe(text)
    expect(text).toBe(readFileSync(path.join(FIXTURE, "enumeration.json"), "utf8"))
    expect(text).not.toContain(ROOT)
    expect(text).not.toContain("netTime")
    expect(text.endsWith("}\n")).toBe(true)
  })

  it("canonicalJson sorts the keys of nested objects and keeps array order", () => {
    expect(canonicalJson({ b: [{ d: 1, c: 2 }, 3], a: null })).toBe('{\n  "a": null,\n  "b": [\n    {\n      "c": 2,\n      "d": 1\n    },\n    3\n  ]\n}\n')
  })
})

describe("the overlap query (D-15 decision 11: PR mode selects enclosing nodes)", () => {
  it("selects a mutant whose node encloses a one-line hunk", () => {
    expect(overlapping(fixturePlan(), [{ file: "src/a.ts", start: 12, end: 12 }])).toEqual([KEY.body])
    expect(overlapping(fixturePlan(), [{ file: "src/a.ts", start: 15, end: 15 }])).toEqual([KEY.body, KEY.cond].sort())
  })

  it("counts both ends of the intersection, skips a hunk just outside, and matches the file", () => {
    const plan = fixturePlan()
    expect(overlapping(plan, [{ file: "src/a.ts", start: 21, end: 24 }])).toEqual([KEY.body])
    expect(overlapping(plan, [{ file: "src/a.ts", start: 5, end: 10 }])).toEqual([KEY.body])
    expect(overlapping(plan, [{ file: "src/a.ts", start: 22, end: 24 }])).toEqual([])
    expect(overlapping(plan, [{ file: "src/a.ts", start: 5, end: 9 }])).toEqual([])
    expect(overlapping(plan, [{ file: "src/nested/b.ts", start: 12, end: 12 }])).toEqual([])
    expect(overlapping(plan, [{ file: "src/nested/b.ts", start: 1, end: 9 }, { file: "src/a.ts", start: 3, end: 4 }])).toEqual([KEY.hybrid, KEY.onlyStatic, KEY.other].sort())
  })
})

describe("the outside query (the cut-spanning mutants a set of Stryker line ranges never mutates)", () => {
  it("lists a node crossing a cut, and no node lying wholly inside one range (both ends inclusive)", () => {
    const plan = fixturePlan()
    const slices = parseHunks("src/a.ts:1-14,15-30")
    expect(outside(plan, slices)).toEqual([KEY.body])
    expect(outside(plan, parseHunks("src/a.ts:3-4,10-21,25"))).toEqual([])
    expect(outside(plan, parseHunks("src/a.ts:4-21,25"))).toEqual([KEY.hybrid])
    expect(outside(plan, parseHunks("src/a.ts:3-20,25"))).toEqual([KEY.body])
    expect(outside(plan, parseHunks("src/a.ts:3-21,26"))).toEqual([KEY.disabled])
  })

  it("considers only the files the ranges name", () => {
    expect(outside(fixturePlan(), parseHunks("src/nested/b.ts:1-4"))).toEqual([KEY.other])
    expect(outside(fixturePlan(), parseHunks("src/nested/b.ts:5"))).toEqual([])
    // A range of another file never includes a mutant of this one.
    expect(outside(fixturePlan(), parseHunks("src/a.ts:1-14,15-30,src/nested/b.ts:1-30"))).toEqual([KEY.body])
  })
})

describe("hunk specs <file>:<l1>-<l2>[,…]", () => {
  it("parses ranges, single lines and continuation items of the previous file", () => {
    expect(parseHunks("a.ts:1-2, 5,b/c.ts:7-9,10")).toEqual([
      { file: "a.ts", start: 1, end: 2 },
      { file: "a.ts", start: 5, end: 5 },
      { file: "b/c.ts", start: 7, end: 9 },
      { file: "b/c.ts", start: 10, end: 10 },
    ])
  })

  it.each([
    ["1-2", "names no file"],
    ["a.ts:x", "malformed hunk"],
    ["a.ts:3-2", "is not a line range"],
    ["a.ts:0-2", "is not a line range"],
    ["a.ts:", "malformed hunk"],
  ])("refuses %s", (spec, message) => {
    expect(() => parseHunks(spec)).toThrow(message)
  })
})

describe("the CLI", () => {
  const io = () => {
    const out = { stdout: "", stderr: "" }
    return { out, io: { stdout: { write: (s: string) => (out.stdout += s) }, stderr: { write: (s: string) => (out.stderr += s) } } }
  }

  it("parses its flags and refuses incomplete or contradictory ones", () => {
    expect(parseArgs(["--package", "tsir", "--mutate", "a.ts", "--json", "--timing", "--overlap", "a.ts:1"])).toEqual({
      package: "tsir", mutate: "a.ts", json: true, timing: true, overlap: "a.ts:1",
    })
    expect(parseArgs(["--plan", "p.json", "--outside", "a.ts:1-2"])).toEqual({ plan: "p.json", outside: "a.ts:1-2", json: false, timing: false })
    expect(() => parseArgs([])).toThrow("exactly one of --package and --plan")
    expect(() => parseArgs(["--package", "tsir", "--plan", "p"])).toThrow("exactly one of --package and --plan")
    expect(() => parseArgs(["--package"])).toThrow("--package needs a value")
    expect(() => parseArgs(["--package", "tsir", "--bogus"])).toThrow('unknown argument "--bogus"')
    expect(() => parseArgs(["--plan", "p", "--mutate", "x"])).toThrow("need a Stryker run")
    expect(() => parseArgs(["--plan", "p", "--timing"])).toThrow("need a Stryker run")
    expect(() => parseArgs(["--plan", "p", "--overlap", "a:1", "--outside", "a:1"])).toThrow("at most one of --overlap and --outside")
  })

  it("exits 2 with the usage on a bad flag or hunk, before any Stryker run", async () => {
    const a = io()
    expect(await main(["--package", "tsir", "--overlap", "1-2"], a.io)).toBe(2)
    expect(a.out.stderr).toMatch(/hunk "1-2" names no file\nusage:/)
    const b = io()
    expect(await main(["--plan", "p.json", "--outside", "a:x"], b.io)).toBe(2)
    expect(b.out.stdout).toBe("")
  })

  it("answers from a saved enumeration (--plan): the plan, a summary, the overlap and outside queries", async () => {
    const saved = path.join(FIXTURE, "enumeration.json")
    const json = io()
    expect(await main(["--plan", saved, "--json"], json.io)).toBe(0)
    expect(json.out.stdout).toBe(readFileSync(saved, "utf8"))
    const summary = io()
    expect(await main(["--plan", saved], summary.io)).toBe(0)
    expect(summary.out.stdout).toBe(
      "src/a.ts: 5 mutants (2 static: 1 hybrid, 1 only-static)\nsrc/nested/b.ts: 1 mutants (0 static: 0 hybrid, 0 only-static)\ntranslate: 6 mutants (2 static: 1 hybrid, 1 only-static)\n",
    )
    const overlap = io()
    expect(await main(["--plan", saved, "--overlap", "src/a.ts:12"], overlap.io)).toBe(0)
    expect(overlap.out.stdout).toBe(`${KEY.body}\n`)
    const overlapJson = io()
    expect(await main(["--plan", saved, "--overlap", "src/a.ts:12", "--json"], overlapJson.io)).toBe(0)
    expect(JSON.parse(overlapJson.out.stdout)).toEqual({ format: FORMAT, package: "translate", query: "overlap", ranges: [{ file: "src/a.ts", start: 12, end: 12 }], mutants: [KEY.body] })
    const out = io()
    expect(await main(["--plan", saved, "--outside", "src/a.ts:1-14,15-30", "--json"], out.io)).toBe(0)
    expect(JSON.parse(out.out.stdout)).toMatchObject({ query: "outside", mutants: [KEY.body] })
  })

  it("exits 1 on a file that is not an enumeration, and on an unknown package", async () => {
    const a = io()
    expect(await main(["--plan", path.join(FIXTURE, "plan-event.json")], a.io)).toBe(1)
    expect(a.out.stderr).toContain(`is not a ${FORMAT} enumeration`)
    const b = io()
    expect(await main(["--package", "lean"], b.io)).toBe(1)
    expect(b.out.stderr).toContain('--package must be one of tsir, front, translate; got "lean"')
  })

  it("render lists the keys of a query one per line, sorted", () => {
    expect(render(fixturePlan(), { json: false, timing: false, overlap: "src/a.ts:15" })).toBe(`${[KEY.body, KEY.cond].sort().join("\n")}\n`)
  })
})

// Stryker's sandbox walks the whole repository for node_modules folders (Sandbox.symlinkNodeModulesIfNeeded, which
// does not honour ignorePatterns); under `pnpm check` another test's temporary folder under .reports/tmp can vanish
// between the listing and the walk (ENOENT, scandir). The retry absorbs that race only; a real failure fails every try.
const REAL_RUN = { timeout: 300_000, retry: 2 }

describe("the real enumerator (Stryker 10.1.1 in the worker, plan only)", () => {
  it(
    "enumerates packages/tsir/src/ids.ts with the real run's options and runs no mutant",
    REAL_RUN,
    async () => {
      const plan = await enumerate("tsir", { mutate: "packages/tsir/src/ids.ts", timing: true })
      expect(plan.mutate).toEqual(["packages/tsir/src/ids.ts"])
      expect(plan.ignoreStatic).toBe(false)
      expect(Object.keys(plan.files)).toEqual(["packages/tsir/src/ids.ts"])
      const mutants = present(plan.files["packages/tsir/src/ids.ts"]).mutants
      expect(mutants.length).toBe(plan.counts.total)
      expect(plan.counts.total).toBeGreaterThan(20)
      // Every mutant was planned, none executed (the worker fails on a tested mutant): a Run plan has no status.
      expect(mutants.every((m: { plan: string; status?: string }) => m.plan === "Run" && m.status === undefined)).toBe(true)
      expect(mutants.some((m: { tests: number }) => m.tests > 0)).toBe(true)
      expect(canonicalJson(plan)).not.toContain(process.cwd())
      // --timing carries the dry run's covering-test time through to the enumeration.
      expect(plan.netTime).toBeGreaterThan(0)
      expect(present(plan.files["packages/tsir/src/ids.ts"]).netTime).toBe(plan.netTime)
    },
  )

  it(
    "fails, naming the worker's exit, when Stryker fails (a narrowing that matches no file runs no test)",
    REAL_RUN,
    async () => {
      await expect(enumerate("tsir", { mutate: "packages/tsir/src/no-such-file.ts" })).rejects.toThrow(/^the enumeration worker exited 1: Stryker failed/)
    },
  )
})
