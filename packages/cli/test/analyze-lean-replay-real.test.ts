import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { programTypeTable, valueCodec } from "@ts-lean/tsir"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { buildOracle, isOracleCommand } from "../src/pipeline/drt-corpus.ts"
import { drtFunctionOf, openReplayTarget } from "../src/replay-target.ts"
import { analyze, building, BUILDS_MS, FAKE, LEAN_REPLAY, MEMBERS, NODE, removeTemp, REPO, rowOf, tmp } from "./support/lean-replay.ts"
import type { Row } from "./support/lean-replay.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("tsl-oracle")

/* See `analyze-lean-replay.test.ts`: the rows that ask the real Lean oracle. */

/** The runs whose subject is the report read the fixture's TSIR from its recording (T-P6-370); the ones that start the CLI extract. */
const recorded = recordings(import.meta.url)
const extract = (tsconfig: string, root: string) => recorded(tsconfig, { root })

removeTemp()

describe("the real tsl-oracle (built once through the toolchain port): a corpus function with a false ensures replays to `lean: agree`", { timeout: 900000 }, () => {
  let oracle = ""
  let project = ""
  beforeAll(() => {
    const built = buildOracle(processToolchain(resolveLake()), REPO)
    if (!isOracleCommand(built)) throw new Error(built.detail)
    oracle = built.command
    // The corpus module path and declaration are the oracle's key (`v:apps/decisions-fail-closed.ts#resolverAnonymous`);
    // the body is the corpus's own, with an ensures that is false (the function returns "none").
    project = mkdtempSync(join(tmpdir(), "tslean-lean-replay-corpus-"))
    mkdirSync(join(project, "apps"))
    writeFileSync(join(project, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./apps/**/*.ts"] }))
    writeFileSync(join(project, "apps/decisions-fail-closed.ts"), '//@ ensures __result === "other"\nexport const resolverAnonymous = (subject: string): string => "none"\n')
  }, 900000)
  afterAll(() => rmSync(project, { recursive: true, force: true }))

  it("the Lean side answers the same value the TypeScript returned: agree, no finding, REFUTED by the TS side", () => {
    const r = analyze(["--project", join(project, "tsconfig.json"), "--oracle", oracle], {}, BUILDS_MS)
    expect(r.code).toBe(0)
    const row = rowOf(r.report, "resolverAnonymous")
    expect(row).toMatchObject({ verdict: "REFUTED", replayStatus: "ok", result: { actual: "none", expected: "other" } })
    expect(row.lean).toEqual({ k: "agree" })
    expect(row.findings).toEqual([])
    expect(r.report.summary).toMatchObject({ translationDivergences: 0, leanSkipped: {} })
  })
})

describe("the real program oracle: --project and --bench replay on the Lean oracle the run built (T-RUN-04)", { timeout: 900000 }, () => {
  const project = ["--project", join(LEAN_REPLAY, "tsconfig.json")]

  it("(e) --project <fixture> with a false ensures: the program's own built oracle answers what the TypeScript returned, `lean: agree`, no finding", () => {
    const r = analyze(project, {}, BUILDS_MS)
    expect(r.code).toBe(0)
    const replayed = r.report.functions.filter((x) => x.verdict === "REFUTED")
    expect(replayed.map((x) => x.query)).toEqual(["spec", "no-fail"])
    for (const row of replayed) {
      expect(row.lean, JSON.stringify(row)).toEqual({ k: "agree" })
      expect(row.findings).toEqual([])
    }
    expect(rowOf(r.report, "wrong")).toMatchObject({ input: { x: { int: "3" } }, result: { actual: { int: "0" } } })
    expect(r.report.summary).toMatchObject({ translationDivergences: 0, leanSkipped: {}, leanOutcomes: { agree: 2, skipped: 0 } })
    // The build happened once, and is timed apart.
    expect(typeof r.timings["oracleBuildMs"]).toBe("number")
  })

  it("a declaration that Node cannot call is not replayed: the row says why, without a finding, and Lean is asked about the others (T-P6-628)", () => {
    const r = building("--project", join(MEMBERS, "tsconfig.json"))
    expect(r.code).toBe(0)
    const absent = (name: string) => `not replayed: the module does not export \`${name}\``
    const skipped = (reason: string) => ({ verdict: "unconfirmed", reason, replayStatus: "failed", lean: { k: "skipped", reason }, findings: [] })
    expect(rowOf(r.report, "inner", "no-fail")).toMatchObject({ ...skipped(absent("inner")), input: { x: expect.anything() } })
    expect(rowOf(r.report, "Hidden.less", "no-fail")).toMatchObject(skipped(absent("Hidden.less")))
    // Functions handed in: as a parameter and in a record.
    const handed = "not replayed: the parameter `f` is a function, and a counterexample has no value for it"
    expect(rowOf(r.report, "ignored", "no-fail")).toMatchObject(skipped(handed))
    expect(rowOf(r.report, "inside", "no-fail")).toMatchObject({ verdict: "unconfirmed", reason: "not replayed: reify inside/r.f: a function, and replay makes none", findings: [] })
    // The constructor makes the object of this one (T-P6-648).
    expect(rowOf(r.report, "Low.from", "no-fail")).toMatchObject({ verdict: "REFUTED", made: [{ at: "low", call: expect.stringMatching(/^new Low\(/) }], lean: { k: "agree" }, findings: [] })
    // Static methods, and functions that take a record.
    for (const fn of ["Low.less", "Low.plain", "Low.of", "field", "perhaps"]) expect(rowOf(r.report, fn, "no-fail"), fn).toMatchObject({ verdict: "REFUTED", lean: { k: "agree" }, findings: [] })
    expect(r.report.summary).toMatchObject({ leanSkipped: { "replay did not run": 23 }, leanOutcomes: { agree: 58, harness: 0, skipped: 23 } })
    // Not every declaration says how it is exported: a list, another name, a default export, the instance of a generic function.
    for (const fn of ["listed", "late", "Listed.less", "byDefault", "use__str", "Kept.minus", "renamed"]) expect(rowOf(r.report, fn, "no-fail"), fn).toMatchObject({ verdict: "REFUTED", lean: { k: "agree" }, findings: [] })
    expect(r.stdout).toContain(`analyze:   1 (src/members.ts Hidden.less): ${absent("Hidden.less")}. To compare them, export it.\n`)
    expect(r.stdout).toContain(`analyze:   1 (src/members.ts ignored): ${handed}. To compare them, write an exported function that calls it with a function of its own.\n`)
    for (const blame of ["fault of ts-lean", "is not a function", "harness finding", "encoder bug", "drt --only"]) expect(r.stdout, blame).not.toContain(blame)
  })

  it("a method and a get accessor are called on an object that a call of the class makes, in Node and in Lean (T-P6-637)", () => {
    const r = building("--project", join(MEMBERS, "tsconfig.json"))
    const rowIn = (module: string, fn: string, query: string) => r.report.functions.find((row) => row.module === `src/${module}.ts` && row.fn === fn && row.query === query)!
    const refuted = (...made: (readonly [at: string, call: RegExp])[]) => ({ verdict: "REFUTED", made: made.map(([at, call]) => ({ at, call: expect.stringMatching(call) })), lean: { k: "agree" }, findings: [] })
    for (const fn of ["Low.add", "Low.twice"]) expect(rowIn("members", fn, "no-fail"), fn).toMatchObject(refuted(["self", /^new Low\(/]))
    // A static method whose first parameter is named `self`, and a class that only the default export names.
    expect(rowIn("members", "Low.own", "no-fail")).toMatchObject({ ...refuted(["self", /^new Low\(-0\)$/]), result: { actual: "-Inf" } })
    expect(rowIn("kept", "Kept.less", "no-fail")).toMatchObject(refuted(["self", /^new Kept\(/]))
    for (const fn of ["Kept.value", "Kept.read"]) expect(rowIn("methods", fn, "spec"), fn).toMatchObject(refuted(["self", /^new Kept\(-/]))
    expect(rowIn("methods", "Kept.minus", "spec")).toMatchObject(refuted(["self", /^new Kept\(/], ["other", /^new Kept\(/]))
    // Lean has no entry for an object that a static method makes, and the row says so.
    const notInLean = "not replayed: the constructor did not make the object, and the Lean side makes one by the constructor only"
    expect(rowIn("methods", "Given.value", "spec")).toMatchObject({ ...refuted(["self", /^Given\.of\(-/]), lean: { k: "skipped", reason: notInLean } })
    expect(rowIn("methods", "Pair.least", "spec")).toMatchObject(refuted(["self", /^new Pair\(new Kept\(/], ["other", /^new Kept\(/]))
    // The constructor throws below 0, so 0 is the one number that breaks the claim.
    expect(rowIn("methods", "Never.above", "spec")).toMatchObject(refuted(["self", /^new Never\(-?0\)$/]))
    // These constructors compute the field, so the solver is asked for their arguments (T-P6-782).
    expect(rowIn("methods", "Far.above", "spec")).toMatchObject(refuted(["self", /^new Far\((-?0|NaN)\)$/]))
    expect(rowIn("methods", "Far.nonZero", "spec")).toMatchObject(refuted(["self", /^new Far\(-?0\)$/]))
    expect(rowIn("methods", "Flag.falseOk", "spec")).toMatchObject({ ...refuted(["self", /^new Flag\(/]), result: { actual: false } })
    expect(rowIn("methods", "Moved.plus", "spec")).toMatchObject(refuted(["self", /^new Moved\(1\d(\.\d+)?, false\)$/]))
  })

  it("no object that the class does not give refutes a method, and no member that other code cannot call is called (T-P6-637)", () => {
    const r = building("--project", join(MEMBERS, "tsconfig.json"))
    const reasonOf = (fn: string): string => {
      const row = r.report.functions.find((row) => row.module === "src/methods.ts" && row.fn === fn && row.query === "spec")!
      expect(row, fn).toMatchObject({ verdict: "unconfirmed", findings: [] })
      expect(row.made, fn).toBeUndefined()
      return row.reason!
    }
    const unmade = (name: string) => `not replayed: the call is on an object of the type \`${name}\` by its fields, and whether the program can make one is not known`
    for (const fn of ["Never.value", "Far.value"]) expect(reasonOf(fn)).toContain(`${unmade(fn.split(".")[0]!)} (none of the 3 calls that were tried gives it)`)
    expect(reasonOf("Closed.value")).toContain(`${unmade("Closed")} (3 further`)
    for (const fn of ["Kept.hidden", "Kept.near"]) expect(reasonOf(fn)).toBe(`not replayed: the input is an object of the class \`Kept\`, and nothing says that code outside the class can call \`${fn}\` on one`)
    expect(reasonOf("Moved.value")).toContain(unmade("Moved"))
    expect(r.report.functions.filter((row) => row.fn === "Written.next")).toEqual([])
  })

  it("the target alone: a member of an object, a static one whose first parameter is named `self`, and no object where nothing says who makes one (T-P6-637)", async () => {
    const { program } = await extract(join(MEMBERS, "tsconfig.json"), MEMBERS)
    const module = program.modules.find(({ path }) => path === "src/members.ts")!
    const callableMembers = new Map([["src/members.ts", new Set(["Low.constructor", "Low.own", "Low#add", "Low#twice"])]])
    const answers = async (plainTypes?: ReadonlySet<string>) => {
      const target = openReplayTarget({ timeoutMs: 30_000, callableMembers, classTypes: new Set(["t:src/members.ts#Low"]), modules: program.modules, codec: valueCodec(programTypeTable(program.modules)), ...(plainTypes === undefined ? {} : { plainTypes }) })
      const replay = async (name: string, args: readonly unknown[]) => (await target.replay({ module, fn: module.functions.find((f) => f.name === name)!, modulePath: join(MEMBERS, module.path), args })).ts
      try {
        return [await replay("Low.add", [{ n: 3 }, 4]), await replay("Low.twice", [{ n: 3 }]), await replay("Low.own", [{ n: 3 }, 4])]
      } finally {
        target.close()
      }
    }
    expect(await answers(new Set())).toMatchObject([{ k: "returned", value: 7 }, { k: "returned", value: 6 }, { k: "returned", value: -1 }])
    const unmade = (name: string) => ({ k: "unmade", reason: `no call is known that makes the object of the call of \`${name}\`` })
    expect(await answers()).toMatchObject([unmade("Low.add"), unmade("Low.twice"), { k: "returned", value: -1 }])
  })

  it("the target alone: an object that no known call makes is looked for again with the arguments that the solver names (T-P6-782)", async () => {
    const { program } = await extract(join(MEMBERS, "tsconfig.json"), MEMBERS)
    const module = program.modules.find(({ path }) => path === "src/methods.ts")!
    const target = openReplayTarget({ timeoutMs: 30_000, callableMembers: new Map([[module.path, new Set(["Moved.constructor", "Moved#plus"])]]), classTypes: new Set([`t:${module.path}#Moved`]), plainTypes: new Set(), modules: program.modules, codec: valueCodec(programTypeTable(program.modules)) })
    const replay = async (from?: readonly unknown[]) => (await target.replay({ module, fn: module.functions.find(({ name }) => name === "Moved.plus")!, modulePath: join(MEMBERS, module.path), args: [{ n: 1 }, 1], ...(from === undefined ? {} : { from }) })).ts
    try {
      expect(await replay()).toMatchObject({ k: "unmade" })
      expect(await replay([11, false])).toEqual({ k: "returned", value: 2 })
      // The answer for one list of arguments is not the one for another.
      expect(await replay([5, false])).toMatchObject({ k: "unmade" })
    } finally {
      target.close()
    }
  })

  it("an object that the constructor takes, and one that the member takes, is of its class too (T-P6-637)", async () => {
    const { program } = await extract(join(MEMBERS, "tsconfig.json"), MEMBERS)
    const module = program.modules.find(({ path }) => path === "src/methods.ts")!
    const [maker, fn] = ["Pair.constructor", "Pair.least"].map((name) => module.functions.find((f) => f.name === name)!) as [(typeof module.functions)[0], (typeof module.functions)[0]]
    // The same declarations in a source that calls a method on both objects, which a record does not have.
    const source = readFileSync(join(MEMBERS, module.path), "utf8")
    const calling = source.replace("this.first = kept.n", "this.first = kept.value()").replace("this.first - other.n", "this.first - other.value()")
    expect(calling.split(".value()")).toHaveLength(source.split(".value()").length + 2)
    const root = tmp()
    mkdirSync(join(root, "src"))
    writeFileSync(join(root, module.path), calling)
    const targetWith = (args: number) => openReplayTarget({
      timeoutMs: 30_000,
      callableMembers: new Map([[module.path, new Set(["Kept.constructor", "Pair.constructor", "Pair#least"])]]),
      classTypes: new Set([`t:${module.path}#Kept`]),
      plainTypes: new Set(),
      modules: [module],
      codec: valueCodec(programTypeTable(program.modules)),
      functions: (_, request) => ({ ...drtFunctionOf(request), params: [...maker.params, ...fn.params.slice(1)].map(({ type }) => type), made: { args, rest: true } }),
    })
    const target = targetWith(2)
    try {
      const run = await target.replay({ module, fn, modulePath: join(root, module.path), args: [{ first: 5, rest: [] }, { n: 3 }] })
      expect(run).toMatchObject({ ts: { k: "returned", value: 2 }, made: [{ at: "self", call: "new Pair(new Kept(5))" }, { at: "other", call: "new Kept(3)" }] })
    } finally {
      target.close()
    }
    // What is said where no call runs, or Lean cannot be asked (T-P6-782).
    const again = async (args: number) => {
      const other = targetWith(args)
      try {
        return await other.replay({ module, fn, modulePath: join(root, module.path), args: [{ first: 5, rest: [] }, { n: 3 }] })
      } finally {
        other.close()
      }
    }
    expect(await again(3)).toMatchObject({ ts: { k: "returned", value: 2 }, lean: { k: "skipped", reason: "not replayed: the call that made the object gives the constructor 2 arguments, and its entry on the Lean side takes 3" } })
    writeFileSync(join(root, module.path), `${calling}\nthrow new Error("no start")\n`)
    const { ts } = await again(2)
    expect(ts).toMatchObject({ k: "unmade", reason: expect.stringMatching(/Node could not try the calls that may make it: .*no start/) })
    expect(JSON.stringify(ts)).not.toContain("none of the")
  })

  it("an entry of the table is used as it is: a call that reads the clock is outside, not a difference (T-P6-628)", async () => {
    const modulePath = join(tmp(), "index.ts")
    writeFileSync(modulePath, "export const wrong = (x: number): number => (x > Date.now() ? x : 0)\n")
    const module = (await extract(join(LEAN_REPLAY, "tsconfig.json"), LEAN_REPLAY)).program.modules[0]!
    const request = { module, fn: module.functions.find((f) => f.name === "wrong")!, modulePath, args: [3] }
    const leanOf = async (clock: { readonly readsClock?: true }) => {
      const target = openReplayTarget({ timeoutMs: 5000, functions: () => ({ ...drtFunctionOf(request), ...clock }), oracle: () => ({ command: NODE, args: [FAKE], cwd: REPO }) })
      try {
        return (await target.replay(request)).lean
      } finally {
        target.close()
      }
    }
    expect(await leanOf({ readsClock: true })).toMatchObject({ k: "outside", reason: expect.stringContaining("clock") })
    expect(await leanOf({})).toMatchObject({ k: "diverge" })
  })

  it("Node runs the declaration that is judged, or nothing: another one is exported under its name (T-P6-643)", () => {
    const r = building("--project", join(MEMBERS, "tsconfig.json"))
    const row = (module: string, fn: string): Row => r.report.functions.find((x) => x.module === `src/${module}.ts` && x.fn === fn && x.query === "no-fail")!
    // `x - 1` is no integer for an infinite `x`; the function that has the name answers 1 or 2 for each.
    const own = { verdict: "REFUTED", result: { actual: "+Inf" }, lean: { k: "agree" }, findings: [] }
    for (const [module, fn] of [["names", "swapped"], ["default-class", "C.less"], ["default-name", "f"]] as const) expect(row(module, fn), `${module} ${fn}`).toMatchObject(own)
    for (const fn of ["f", "C.less", "starred", "taken", "typed"]) {
      expect(row("names", fn), fn).toMatchObject({ verdict: "unconfirmed", reason: `not replayed: the module does not export \`${fn}\``, findings: [] })
      expect(row("names", fn), fn).not.toHaveProperty("result")
    }
    expect(r.report.summary).toMatchObject({ translationDivergences: 0 })
  })

  it("an input that the function does not read is no fault: it has the simplest value of its type, or the row says that there is none (T-P6-639)", () => {
    const r = building("--project", join(MEMBERS, "tsconfig.json"))
    const row = (fn: string): Row => r.report.functions.find((x) => x.module === "src/unread.ts" && x.fn === fn && x.query === "no-fail")!
    const compared = ["opt", "optRecord", "both", "nothing", "pair", "literals", "shape", "primitive", "map", "dictionary", "set", "record", "within", "anything", "optFunction", "absent", "loop"]
    for (const fn of compared) expect(row(fn), fn).toMatchObject({ verdict: "REFUTED", defaulted: ["y"], result: { actual: "+Inf" }, lean: { k: "agree" }, findings: [] })
    expect(row("date")).toMatchObject({ verdict: "unconfirmed", reason: "outside the model: the structured clone erases an instance of Date at $arg1", lean: { k: "agree" }, findings: [] })
    const none = (fn: string, why: string) => expect(row(fn), fn).toMatchObject({ verdict: "unconfirmed", reason: `not replayed: reify ${fn}/y${why}`, findings: [] })
    none("endless", ".next: a value of the type `Endless` has another one in it")
    none("expression", ": a value of the type `RegExp`, which ts-lean does not know, and replay makes none")
    none("functions", ".0: a function, and replay makes none")
    expect(r.stdout).not.toContain("encoder bug")
  })

  it("a function that Node does not find is a fault where its own declaration or a list exports it (T-P6-628, T-P6-643)", async () => {
    const modulePath = join(tmp(), "index.ts")
    writeFileSync(modulePath, "export const other = 1\n")
    const module = (await extract(join(LEAN_REPLAY, "tsconfig.json"), LEAN_REPLAY)).program.modules[0]!
    const declared = module.functions.find((f) => f.name === "wrong")!
    const run = async (exported: boolean, leanReplay: "auto" | "off", listed: Readonly<Record<string, string>> = {}) => {
      const target = openReplayTarget({ timeoutMs: 5000, leanReplay, listedExports: new Map([[module.path, new Map(Object.entries(listed))]]), oracle: () => ({ command: NODE, args: [FAKE], cwd: REPO }) })
      try {
        return await target.replay({ module, fn: { ...declared, exported }, modulePath, args: [3] })
      } finally {
        target.close()
      }
    }
    const reason = "the module does not export `wrong`"
    expect(await run(false, "auto")).toMatchObject({ ts: { k: "absent", reason }, lean: { k: "skipped", reason: `not replayed: ${reason}` } })
    expect(await run(false, "off")).toMatchObject({ ts: { k: "absent" }, lean: { k: "skipped", reason: "disabled" } })
    expect(await run(true, "auto")).toMatchObject({ ts: { k: "failed", reason: 'export "wrong" is not a function' }, lean: { k: "harness" } })
    expect(await run(false, "auto", { wrong: "right" })).toMatchObject({ ts: { k: "failed", reason: 'export "right" is not a function' }, lean: { k: "harness" } })
    expect(await run(false, "auto", { other: "wrong" })).toMatchObject({ ts: { k: "absent", reason } })
    writeFileSync(modulePath, "throw new Error('stops here')\n")
    expect(await run(false, "auto", { wrong: "wrong" })).toMatchObject({ ts: { k: "failed", reason: expect.stringContaining("stops here") }, lean: { k: "harness" } })
  })

  it("(f) --bench: every REFUTED bench entry has a Lean side that is no skip (the seeded functions' oracle), `oracleBuildMs` is timed apart, and two runs give byte-identical reports", () => {
    // Two reports of the whole corpus are compared once a day, with the real oracle: `check-report-claims.mjs --twice` (step 90).
    const a = building(...project, "--bench")
    const b = analyze([...project, "--bench"], {}, BUILDS_MS)
    expect(a.code).toBe(0)
    const bench = (a.report as unknown as { bench: { entries: Array<{ bug: string; verdict: string; lean?: { k: string; reason?: string }; findings?: unknown[] }> } }).bench
    expect(bench.entries.map((e) => e.verdict)).toEqual(["REFUTED", "REFUTED", "REFUTED", "REFUTED"])
    for (const entry of bench.entries) {
      expect(entry.lean, JSON.stringify(entry)).toBeDefined()
      expect(["agree", "diverge", "outside", "harness"]).toContain(entry.lean!.k)
      expect(JSON.stringify(entry.lean)).not.toContain("T-RUN-04")
    }
    // The seeded functions translate faithfully: the real TypeScript and the Lean oracle agree on every counterexample.
    expect(bench.entries.map((e) => e.lean)).toEqual([{ k: "agree" }, { k: "agree" }, { k: "agree" }, { k: "agree" }])
    const timings = a.timings as { bench: { oracleBuildMs: number; entries: Array<{ ms: number }>; medianMs: number } }
    expect(typeof timings.bench.oracleBuildMs).toBe("number")
    expect(timings.bench.entries).toHaveLength(4)
    // The median is the replay time: the entries' times sum to less than the run's wall time plus nothing of the build.
    expect(timings.bench.medianMs).toBe([...timings.bench.entries.map((e) => e.ms)].sort((x, y) => x - y)[2])
    expect(JSON.stringify(a.report)).toBe(JSON.stringify(b.report))
    expect(JSON.stringify(a.report)).not.toContain("oracleBuildMs")
  })
})
