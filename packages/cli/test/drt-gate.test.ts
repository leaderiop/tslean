import { chmodSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { argsFromJson, classify, compareValues, generateCases, makeCase, mergeReports, openDifferentialProbe, runDrt, wasCompared } from "@ts-lean/drt"
import type { DrtFunction, DrtOptions, DrtReport } from "@ts-lean/drt"
import { idModule, moduleHash, typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import { jsonFrom } from "../../../tests/support/command-file.ts"
import { claimInvariants, judgeFidelity, readDrt } from "../src/claims.ts"
import { readTsirGoldens } from "../src/corpus.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { CORPUS } from "../src/pipeline/layout.ts"
import { parseDrtArgs, pinLines, runDrtCommand, summaryLine } from "../src/commands/drt.ts"
import { buildOracle, corpusFunctions, isOracleCommand } from "../src/pipeline/drt-corpus.ts"
import { outputOf } from "../../../tests/support/run-command.mjs"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("tsl-oracle")

/* T-P4-05, moved here by T-PIPE-05 (C07.7): the DRT gate's own soundness
 * tests, which need the corpus and the real `tsl-oracle`. `packages/drt`
 * tests must not import `packages/cli/src` (ADR-EL-002), so these live with
 * the pipeline that builds both.
 *
 * 1. The real corpus `tsl-oracle` behind a MUTATING PROXY: each seeded
 *    translator-style bug (a wrong integer, a flipped boolean, a dropped
 *    element) must fail the gate with a confirmed, shrunk divergence whose
 *    minimal input still diverges when re-run; timeouts and crashes are
 *    outside the model (restarted, the rest still compared); protocol
 *    violations, request errors and non-reproducible divergences fail the
 *    gate as harness errors / flaky.
 * 2. (stays in packages/drt/test/run.test.ts: the fake oracle.)
 * 3. Determinism: the report is byte-identical across runs and lane counts. */

const REPO = resolve(import.meta.dirname, "../../..")
const ENV = (globalThis as unknown as { readonly process: { readonly env: Readonly<Record<string, string | undefined>>; readonly execPath: string } }).process
/** The built executable, set by `buildOracle` in `beforeAll`. */
let ORACLE = ""
const SEED = 0x5eed4051

/** A proxy in front of the real oracle that perturbs the answers to one
 * declaration (`target`), or misbehaves once (a marker file makes "once"
 * survive the restarts). */
const PROXY = `
import { spawn } from "node:child_process"
import { existsSync, writeFileSync } from "node:fs"
const [real, mutation, target, marker] = process.argv.slice(2)
const child = spawn(real, [], { stdio: ["pipe", "pipe", "inherit"] })
const pending = []
let inBuf = "", outBuf = "", hung = false
const once = () => { if (existsSync(marker)) return false; writeFileSync(marker, "1"); return true }
process.stdin.setEncoding("utf8")
process.stdin.on("data", (chunk) => {
  inBuf += chunk
  let nl
  while ((nl = inBuf.indexOf("\\n")) >= 0) { const line = inBuf.slice(0, nl); inBuf = inBuf.slice(nl + 1); onRequest(line) }
})
process.stdin.on("end", () => child.stdin.end())
// A request that has no end uses the processor, as a program that loops does (T-P6-408), once the requests before it are answered.
const hang = () => { hung = true; if (pending.length > 0) setTimeout(hang, 1); else for (;;) { /* for ever */ } }
function onRequest(line) {
  if (hung) return
  const isTarget = JSON.parse(line).fn === target
  if (isTarget && mutation === "hang-once" && once()) return hang()
  if (isTarget && mutation === "crash-once" && once()) process.exit(3)
  if (isTarget && mutation === "hang-always") return hang()
  if (isTarget && mutation === "crash-always") process.exit(3)
  pending.push(isTarget)
  child.stdin.write(line + "\\n")
}
function mutate(line) {
  switch (mutation) {
    case "int+1": return line.startsWith('{"ok"') ? line.replace(/\\{"int":"(-?\\d+)"\\}/, (_m, d) => '{"int":"' + (BigInt(d) + 1n) + '"}') : line
    case "flaky-int+1": return line.startsWith('{"ok"') && /\\{"int":/.test(line) && once() ? line.replace(/\\{"int":"(-?\\d+)"\\}/, (_m, d) => '{"int":"' + (BigInt(d) + 1n) + '"}') : line
    case "bool": return line === '{"ok":true}' ? '{"ok":false}' : line === '{"ok":false}' ? '{"ok":true}' : line
    case "drop-last": return line.replace(/,("[^"]*"|\\{"int":"-?\\d+"\\})\\]\\}\\}$/, "]}}")
    case "fail": return '{"fail":"unsupported"}'
    case "garbled": return "not json"
    case "error": return '{"error":"injected"}'
    default: return line
  }
}
child.stdout.setEncoding("utf8")
child.stdout.on("data", (chunk) => {
  outBuf += chunk
  let nl
  while ((nl = outBuf.indexOf("\\n")) >= 0) {
    const line = outBuf.slice(0, nl); outBuf = outBuf.slice(nl + 1)
    const isTarget = pending.shift()
    process.stdout.write((isTarget ? mutate(line) : line) + "\\n")
    if (isTarget && mutation === "double") process.stdout.write(line + "\\n")
  }
})
child.on("close", (code) => process.exit(code ?? 1))
`

/** A module whose worker exits while the runner's final settle of it runs: the settle request itself arms the exit. See the F9 rows. */
const EXIT_IN_SETTLE = `
import { parentPort } from "node:worker_threads"
parentPort.on("message", (call) => { if (call.kind === "settle") setTimeout(() => process.exit(3), 10) })
export const leakyExit = () => 9
`

/** The oracle named by the argument, each of its answers 1 s late. */
const LATE_ORACLE = `
const write = process.stdout.write.bind(process.stdout)
process.stdout.write = (chunk) => { setTimeout(() => write(chunk), 1000); return true }
await import(process.argv[2])
`

let dir: string
const scopeModules = readTsirGoldens(join(REPO, CORPUS.goldens)).modules.filter((m) => m.path.startsWith(CORPUS.scopePrefix))
/** What `ts-lean drt` records (T-CLAIM-04): every module of the `apps/` scope with its `moduleHash`. */
const MODULES: DrtOptions["modules"] = scopeModules.map((m) => ({ path: m.path as string, tsirHash: moduleHash(m) }))
const corpus = corpusFunctions(scopeModules, join(REPO, CORPUS.sourceRoot))
const pick = (...keys: string[]): DrtFunction[] => keys.map((k) => {
  const f = corpus.functions.find((x) => x.key === k)
  if (f === undefined) throw new Error(`no corpus function ${k}`)
  return f
})

let markerCount = 0
function proxied(mutation: string, target: string): DrtOptions["oracle"] {
  markerCount += 1
  return { command: ENV.execPath, args: [join(dir, "proxy.mjs"), ORACLE, mutation, target, join(dir, `marker-${markerCount}`)], cwd: REPO }
}

const baseOptions = (functions: DrtFunction[], oracle: DrtOptions["oracle"], cases = 30, timeoutMs = 5000): DrtOptions => ({
  functions, codec: corpus.codec, literals: corpus.literals, oracle, modules: MODULES, seed: SEED, casesPerFunction: cases, timeoutMs, profile: "test", maxShrinks: 60,
})

const RULE_COUNT = "v:apps/rule-policy-mutual.ts#ruleCount"
const EVAL_TREE = "v:apps/predicate-tree.ts#evalTree"
const FLATTEN = "v:apps/role-permissions.ts#flattenPermissions"
const LOOKUP = "v:apps/ledger-service.ts#lookupBalance"

beforeAll(() => {
  const built = buildOracle(processToolchain(resolveLake()), REPO)
  if (!isOracleCommand(built)) throw new Error(built.detail)
  ORACLE = built.command
  dir = mkdtempSync(join(tmpdir(), "tsl-drt-gate-"))
  writeFileSync(join(dir, "proxy.mjs"), PROXY)
  writeFileSync(join(dir, "exit-in-settle.mjs"), EXIT_IN_SETTLE)
}, 900000)
afterAll(() => {
  if (dir !== undefined) rmSync(dir, { recursive: true, force: true })
})

/** A request budget (ms) that a hanging request uses up and a starting process does not (T-P6-193). The gate replaces a process that hangs, so
 * the next request waits for the start of the proxy and of the oracle under it, and a budget below that turns an answer into a timeout: 300 ms
 * did on a busy machine, and the synchronization probe after the chunk was then a harness failure. So the budget is ten times what one start
 * and one answer take now, and at least `least`. */
function budgetAboveStart(least: number): number {
  const [fn] = pick(EVAL_TREE)
  const { command, args } = proxied("none", "")
  const started = Date.now()
  const answer = outputOf(command, args, { cwd: REPO, input: `${generateCases(fn!, SEED, 1, corpus.codec, undefined)[0]!.request}\n` })
  expect(answer).toMatch(/^\{.*\}\n$/)
  return Math.max(least, 10 * (Date.now() - started))
}

/** Re-run a reported minimal input through the (still mutating) oracle and
 * a fresh worker: it must diverge with the same kind. */
async function rerunMinimal(report: DrtReport, fn: DrtFunction, oracle: DrtOptions["oracle"]): Promise<string> {
  const d = report.divergences.find((x) => x.key === fn.key)!
  const input = argsFromJson(d.minimal!.input)
  const c = { index: 0, args: input, request: JSON.stringify({ fn: fn.key, args: d.minimal!.input }), illTyped: false, illTypedReason: null, outside: null }
  const probe = openDifferentialProbe({ codec: corpus.codec, timeoutMs: 5000, oracle }, "per-call")
  try {
    const { verdict } = await probe.runCase(fn, c)
    return verdict!.bucket === "divergence" ? verdict!.kind : verdict!.bucket
  } finally {
    probe.close()
  }
}

describe("corpusFunctions: a monomorphized instance runs through its generic's export (T-P4-17)", () => {
  it("the instance's `exportName` is its generic's, which the real module exports as a function; a plain function keeps its own name", async () => {
    const only = scopeModules.find((m) => m.path === "apps/field-path-shape.ts")!
    const generic = only.functions.find((f) => f.exported)!
    // The instance `f__num` as the front end writes it (`tsir/0.11`): the module exports `f`, never `f__num`.
    const instance = { ...generic, id: `${generic.id}__num` as typeof generic.id, name: `${generic.name}__num`, instanceOf: { name: generic.name } }
    const { functions } = corpusFunctions([{ ...only, functions: [...only.functions, instance] }], join(REPO, CORPUS.sourceRoot))
    const by = (key: string) => functions.find((f) => f.key === key)!
    expect(by(instance.id).exportName).toBe(generic.name)
    expect(by(instance.id).name).toBe(instance.name)
    expect(by(generic.id).exportName).toBe(generic.name)
    const exports = (await import(pathToFileURL(by(instance.id).modulePath).href)) as Record<string, unknown>
    expect(typeof exports[by(instance.id).exportName!]).toBe("function")
    expect(exports[instance.name]).toBeUndefined()
  })
})

describe("the real oracle behind a mutating proxy (T-P4-05)", () => {
  it("the unmutated proxy passes: agreement, no divergence", async () => {
    const report = await runDrt(baseOptions(pick(RULE_COUNT, EVAL_TREE, FLATTEN), proxied("none", "")))
    expect(report.verdict).toBe("pass")
    expect(report.totals.divergences + report.totals.harness + report.totals.flaky).toBe(0)
    expect(report.totals.agree).toBeGreaterThan(0)
  }, 120000)

  for (const [mutation, target, kind] of [["int+1", RULE_COUNT, "ok/ok"], ["bool", EVAL_TREE, "ok/ok"], ["drop-last", FLATTEN, "ok/ok"]] as const) {
    it(`a seeded bug (${mutation} on ${target}) fails the gate with a confirmed, shrunk, reproducible divergence`, async () => {
      const oracle = proxied(mutation, target)
      const [fn] = pick(target)
      const report = await runDrt(baseOptions([fn!], oracle))
      expect(report.verdict).toBe("fail")
      expect(report.totals.divergences).toBeGreaterThan(0)
      const d = report.divergences.find((x) => x.key === target)!
      expect(d).toMatchObject({ kind, status: "confirmed" })
      expect(d.minimal).not.toBeNull()
      // The shrunk input is no larger than the first failing one, and it still diverges.
      expect(JSON.stringify(d.minimal!.input).length).toBeLessThanOrEqual(JSON.stringify(d.input).length)
      // Neither bug is about a zero: the shrunk input has no -0 (T-P6-683).
      expect(JSON.stringify(d.minimal!.input)).not.toContain("negZero")
      expect(await rerunMinimal(report, fn!, oracle)).toBe(kind)
      expect(d.replay).toContain(`--seed ${SEED}`)
    }, 300000)
  }

  it("the seeded bug is found with any seed (not a lucky case)", async () => {
    for (const seed of [1, 2, 3]) {
      const report = await runDrt({ ...baseOptions(pick(RULE_COUNT), proxied("int+1", RULE_COUNT), 20), seed })
      expect(report.verdict, `seed ${seed}`).toBe("fail")
    }
  }, 300000)

  it("model failures are outside the model: counted, not passed, not failed; a run of nothing else compared nothing", async () => {
    const report = await runDrt(baseOptions(pick(LOOKUP), proxied("fail", LOOKUP)))
    expect(report.verdict).toBe("nothing-compared")
    expect(report.totals.agree).toBe(0)
    expect(report.functions[0]).toMatchObject({ outOfModel: 30, outside: { "fail:unsupported": 30 }, outOfModelRatio: 1 })
    expect(report.warnings.some((w) => w.includes(LOOKUP) && w.includes("100 %"))).toBe(true)
  }, 120000)

  it("a request that times out once (machine load) is re-run with a longer budget: no spurious div?", async () => {
    const report = await runDrt(baseOptions(pick(EVAL_TREE, RULE_COUNT), proxied("hang-once", EVAL_TREE), 30, budgetAboveStart(1500)))
    expect(report.verdict).toBe("pass")
    expect(report.totals.outside["div?"]).toBeUndefined()
    expect(report.totals.agree + report.totals.outOfModel).toBe(report.totals.cases)
  }, 600000)

  it("a request that never answers is div? (outside); the process restarts and every other case is still compared", async () => {
    const report = await runDrt(baseOptions(pick(EVAL_TREE, RULE_COUNT), proxied("hang-always", EVAL_TREE), 2, budgetAboveStart(300)))
    expect(report.verdict).toBe("pass")
    const byKey = new Map(report.functions.map((f) => [f.key, f]))
    expect(byKey.get(EVAL_TREE)).toMatchObject({ cases: 2, outOfModel: 2, outside: { "div?": 2 }, ok: 0 })
    expect(byKey.get(RULE_COUNT)!.ok + byKey.get(RULE_COUNT)!.outOfModel).toBe(2)
    expect(byKey.get(RULE_COUNT)!.outside["div?"], "no other case timed out").toBeUndefined()
    expect(report.totals.divergences + report.totals.harness).toBe(0)
  }, 600000)

  it("a process that dies once is re-run; one that always dies is a crash (outside), and the rest is still compared", async () => {
    const once = await runDrt(baseOptions(pick(EVAL_TREE), proxied("crash-once", EVAL_TREE)))
    expect(once.verdict).toBe("pass")
    expect(once.totals.outside.crash).toBeUndefined()
    const always = await runDrt(baseOptions(pick(EVAL_TREE, RULE_COUNT), proxied("crash-always", EVAL_TREE), 4))
    expect(always.verdict).toBe("pass")
    expect(always.functions.find((f) => f.key === EVAL_TREE)).toMatchObject({ outOfModel: 4, outside: { crash: 4 } })
    expect(always.functions.find((f) => f.key === RULE_COUNT)!.divergences).toBe(0)
  }, 120000)

  for (const mutation of ["garbled", "error"]) {
    it(`an oracle ${mutation} answer is a harness failure, never a pass`, async () => {
      const report = await runDrt(baseOptions(pick(EVAL_TREE), proxied(mutation, EVAL_TREE), 10))
      expect(report.verdict).toBe("fail")
      expect(report.totals.harness).toBe(10)
      expect(report.totals.agree).toBe(0)
    }, 120000)
  }

  it("an oracle that answers one request twice is out of step: every case of the chunk is a harness failure, never paired silently", async () => {
    const report = await runDrt(baseOptions(pick(EVAL_TREE, RULE_COUNT), proxied("double", EVAL_TREE), 10))
    expect(report.verdict).toBe("fail")
    expect(report.totals.harness).toBeGreaterThanOrEqual(10)
    expect(report.harness.some((h) => h.detail.includes("out of step"))).toBe(true)
  }, 120000)

  it("a divergence that does not reproduce on fresh processes is flaky, and fails the gate", async () => {
    const report = await runDrt(baseOptions(pick(RULE_COUNT), proxied("flaky-int+1", RULE_COUNT)))
    expect(report.verdict).toBe("fail")
    expect(report.totals.flaky).toBe(1)
    expect(report.divergences[0]).toMatchObject({ status: "flaky", minimal: null })
  }, 120000)
})

describe("strings spelled like number sentinels (T-P4-12)", () => {
  const PARSE = "v:apps/field-path-shape.ts#parseFieldPath"
  const ANON = "v:apps/decisions-fail-closed.ts#resolverAnonymous"

  it("a string input spelled \"NaN\"/\"+Inf\"/\"-Inf\" reaches the oracle as the string ({utf16}), reads back as that string at every type, and is compared", async () => {
    const report = await runDrt(baseOptions(pick(PARSE, ANON), { command: ORACLE, args: [], cwd: REPO }, 200))
    expect(report.verdict).toBe("pass")
    expect(report.totals.harness + report.totals.divergences + report.totals.outOfModel).toBe(0)
    const [anon] = pick(ANON)
    for (const s of ["NaN", "+Inf", "-Inf"]) {
      const c = makeCase(anon!, [s], 0, corpus.codec)
      expect(c.request).toContain('{"utf16":[')
      // fromJson keeps the {utf16} in-memory kind until T-VAL-02; at every type (null included) it is the string, never a number.
      const [back] = argsFromJson(JSON.parse(c.request).args)
      for (const ty of [null, { k: "str" } as const, { k: "num" } as const]) expect(compareValues({ k: "str", value: s }, back!, ty, corpus.codec.types), s).toBeNull()
      const probe = openDifferentialProbe({ codec: corpus.codec, timeoutMs: 5000, oracle: { command: ORACLE, args: [], cwd: REPO } }, "per-module")
      try {
        const r = await probe.runCase(anon!, c)
        expect(r.verdict, s).toEqual({ bucket: "agree", outcome: "ok" })
      } finally {
        probe.close()
      }
    }
    // The generated inputs included the spellings (the literal pool holds them).
    const pool = corpus.literals.get("apps/field-path-shape.ts")!.strings!
    expect(pool).toEqual(expect.arrayContaining(["NaN", "+Inf", "-Inf"]))
  }, 120000)

  it("a Lean string answer spelled \"NaN\"/\"+Inf\" is the {utf16} string, and agrees with Node's string", async () => {
    const [fn] = pick(PARSE)
    const probe = openDifferentialProbe({ codec: corpus.codec, timeoutMs: 5000, oracle: { command: ORACLE, args: [], cwd: REPO } }, "per-module")
    try {
      for (const input of ["a.NaN", "+Inf.-Inf", "NaN.b"]) {
        const r = await probe.runCase(fn!, makeCase(fn!, [input], 0, corpus.codec))
        expect(r.verdict, input).toEqual({ bucket: "agree", outcome: "ok" })
      }
      // The same answer compared with a NUMBER NaN on the Node side is never agreement.
      const r = await probe.runCase(fn!, makeCase(fn!, ["a.NaN"], 0, corpus.codec))
      if (r.lean.k !== "answered") throw new Error("the oracle did not answer")
      const forged = { k: "ok", value: { k: "arr", items: [{ k: "str", value: "a" }, { k: "nan" }] }, post: [], violations: [] } as const
      expect(classify(forged, r.lean.answer, { result: fn!.result, throws: fn!.throws, mutated: [] }, corpus.codec.types).bucket).toBe("divergence")
    } finally {
      probe.close()
    }
  }, 120000)
})

describe("determinism", () => {
  it("the report is byte-identical across runs and lane counts", async () => {
    const fns = pick(RULE_COUNT, EVAL_TREE, FLATTEN, LOOKUP, "v:apps/label-lattice.ts#joinLabel", "v:apps/payment-service.ts#withStoredReceipt")
    const a = await runDrt({ ...baseOptions(fns, { command: ORACLE, args: [], cwd: REPO }, 40), jobs: 1 })
    const b = await runDrt({ ...baseOptions(fns, { command: ORACLE, args: [], cwd: REPO }, 40), jobs: 3 })
    expect(JSON.stringify(b)).toBe(JSON.stringify(a))
    expect(a.verdict).toBe("pass")
    expect(a.totals.cases).toBe(240)
    // Process shards (`--jobs`): disjoint, covering, and merged into the same bytes.
    const parts = await Promise.all([0, 1, 2].map((index) => runDrt({ ...baseOptions(fns, { command: ORACLE, args: [], cwd: REPO }, 40), shard: { index, count: 3 } })))
    expect(parts.reduce((n, p) => n + p.functions.length, 0)).toBe(a.functions.length)
    expect(JSON.stringify(mergeReports(parts))).toBe(JSON.stringify(a))
    // T-CLAIM-04: the recorded modules are the same across lane counts and shards, and are the whole `apps/` scope.
    expect(a.format).toBe("tsl-drt-report/2")
    expect(a.modules.length).toBe(scopeModules.length)
    expect(a.modules.every((m) => m.path.startsWith(CORPUS.scopePrefix) && /^[0-9a-f]{64}$/.test(m.tsirHash))).toBe(true)
    expect(b.modules).toEqual(a.modules)
    for (const p of parts) expect(p.modules).toEqual(a.modules)
    expect(mergeReports(parts).modules).toEqual(a.modules)
    // The claims module's view is satisfied: sorted, unique, 64-hex hashes and no level word anywhere.
    expect(claimInvariants(JSON.parse(JSON.stringify(a)))).toEqual([])
  }, 300000)
})

describe("ts-lean drt writes the modules it read (T-CLAIM-04)", () => {
  it("`<out>/pr.json` records every apps/ module with its moduleHash, for one process, for --jobs and for an --only replay", async () => {
    const runWith = async (name: string, extra: string[]): Promise<DrtReport> => {
      const out = join(dir, name)
      const log = vi.spyOn(console, "log").mockImplementation(() => {})
      try {
        expect(await runDrtCommand(["--root", REPO, "--oracle", ORACLE, "--no-build", "--cases", "4", "--out", out, ...extra])).toBe(0)
      } finally {
        log.mockRestore()
      }
      return JSON.parse(readFileSync(join(out, "pr.json"), "utf8")) as DrtReport
    }
    const whole = await runWith("cli-whole", ["--only", EVAL_TREE, "--only", RULE_COUNT])
    expect(whole.format).toBe("tsl-drt-report/2")
    expect(whole.modules).toEqual([...MODULES].sort((a, b) => (a.path < b.path ? -1 : 1)))
    // `--only` narrows the declarations, never the recorded scope; `--jobs` shards record the same list.
    const replay = await runWith("cli-only", ["--only", EVAL_TREE])
    expect(replay.modules).toEqual(whole.modules)
    expect(replay.functions.length).toBeLessThan(whole.functions.length)
    const jobs = await runWith("cli-jobs", ["--only", EVAL_TREE, "--only", RULE_COUNT, "--jobs", "2"])
    expect(jobs.modules).toEqual(whole.modules)
    expect(claimInvariants(whole)).toEqual([])
  }, 300000)
})

/* T-RUN-03 (D-06 A1, CCR-EL-198): a module whose run left a runner fault, an unhandled promise rejection or an
 * uncaught timer exception that belongs to no call, fails the gate as a divergence of kind `fault`. The fixture
 * `analyze-faults` holds the leaking functions; a faithful fake oracle answers them (the real corpus oracle knows
 * none of them), so the only difference the gate can see is the fault. */
describe("a runner fault fails the gate as a `fault` divergence (D-06 A1)", () => {
  const FIX = join(import.meta.dirname, "fixtures/analyze-faults")
  const NUM: TsirType = { k: "num" }
  const faultCodec = valueCodec(typeTable([]))
  const fake: DrtOptions["oracle"] = { command: ENV.execPath, args: [join(FIX, "fake-oracle.mjs")], cwd: FIX }
  const fnOf = (file: string, name: string, extra: Partial<DrtFunction> = {}): DrtFunction => ({
    key: `v:src/${file}#${name}`, module: `src/${file}`, name, kind: "function", exported: true, params: [NUM], result: NUM, throws: null, refused: null,
    modulePath: join(FIX, "src", file), mutatesParams: [], mutatesCaptures: false, async: false, ...extra,
  })
  /** A function of the DRT-only module `drt/settle.ts` (outside the analyzer's tsconfig). */
  const settleFn = (name: string, extra: Partial<DrtFunction> = {}): DrtFunction => ({ ...fnOf("m.ts", name, extra), key: `v:drt/settle.ts#${name}`, module: "drt/settle.ts", modulePath: join(FIX, "drt", "settle.ts"), ...extra })
  const run = (functions: DrtFunction[], cases = 20, over: Partial<DrtOptions> = {}): Promise<DrtReport> =>
    runDrt({ functions, codec: faultCodec, oracle: fake, modules: [], seed: SEED, casesPerFunction: cases, timeoutMs: 5000, profile: "test", maxShrinks: 20, ...over })
  const faults = (r: DrtReport) => r.divergences.filter((d) => d.kind === "fault")

  it("a rejection raised by a call: one confirmed `fault` divergence naming the message, the gate fails, no other case is touched", async () => {
    const report = await run([fnOf("m.ts", "leakyRejection"), fnOf("m.ts", "clean")])
    expect(report.verdict).toBe("fail")
    const found = faults(report)
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({ key: "v:src/m.ts#leakyRejection", kind: "fault", status: "confirmed" })
    expect(found[0]!.detail).toContain("rej")
    expect(found[0]!.detail).toMatch(/\(raised by call \d+, or by a timer, promise or request that it left behind\)$/)
    // One fault per call of the 20: the record counts every one of them (not a constant).
    expect(found[0]!.occurrences).toBe(20)
    expect(found[0]!.minimal).not.toBeNull()
    expect(found[0]!.minimal!.node).toBe("fault: rej")
    // The fault is an additional observation beside the case verdicts: every case is still agree or outside, in the report's own counts.
    expect(report.totals).toMatchObject({ cases: 40, divergences: 0, flaky: 0, harness: 0 })
    expect(report.totals.agree + report.totals.outOfModel).toBe(40)
    // The neighbour's own report is what it is without the leak beside it.
    const alone = await run([fnOf("m.ts", "clean")])
    expect(report.functions.find((f) => f.key === "v:src/m.ts#clean")).toEqual(alone.functions[0])
    expect(alone.verdict).toBe("pass")
    expect(faults(alone)).toEqual([])
  }, 120000)

  it("a timer exception: `confirmed` or `flaky` (both fail the gate), never silently absent", async () => {
    const report = await run([fnOf("m.ts", "leakyTimer")])
    expect(report.verdict).toBe("fail")
    const found = faults(report)
    expect(found).toHaveLength(1)
    expect(["confirmed", "flaky"]).toContain(found[0]!.status)
    expect(found[0]!.detail).toContain("tick")
    expect(report.totals).toMatchObject({ cases: 20, divergences: 0, harness: 0 })
    expect(report.totals.agree + report.totals.outOfModel).toBe(20)
  }, 120000)

  // T-RUN-03 review F1: timers that fire long after the old 10 ms window. The module's runner settles (waits for the
  // timers the module still holds, up to its bound) before its faults are read, so none of these passes.
  for (const [name, cases, message] of [["leakyLate50", 20, "late50"], ["leakyRejectLate30", 20, "late30"], ["leakyLate15", 1, "late15"]] as const) {
    it(`${name} (${cases} case(s)): a timer firing after the reply fails the gate as a \`fault\` divergence naming it`, async () => {
      const report = await run([fnOf("m.ts", name)], cases)
      expect(report.verdict).toBe("fail")
      expect(faults(report)).toHaveLength(1)
      expect(faults(report)[0]!.detail).toContain(message)
      expect(report.totals).toMatchObject({ cases, divergences: 0, harness: 0 })
    }, 120000)
  }

  it("a module of per-call isolation (mutatesCaptures) is settled before every reply: its late timer fails the gate too", async () => {
    const report = await run([fnOf("m.ts", "leakyLate50", { mutatesCaptures: true }), fnOf("m.ts", "leakyTimer", { mutatesCaptures: true })], 3)
    expect(report.verdict).toBe("fail")
    expect(faults(report).map((d) => d.key)).toEqual(["v:src/m.ts#leakyLate50", "v:src/m.ts#leakyTimer"])
  }, 120000)

  it("LIMIT: a timer later than the settle bound (100 ms; here 600 ms) is not observed, so the gate passes: the documented limit (spec 009 section 8.3)", async () => {
    const report = await run([fnOf("m.ts", "leakyLate600")], 3)
    expect(faults(report)).toEqual([])
    expect(report.verdict).toBe("pass")
  }, 120000)

  // T-RUN-03 review F6: the call's outcome survives its own settle. A timer the module armed exits or blocks the worker after the call returned: the case still agrees (`returned 9`, the oracle's 9), the death is the fault.
  for (const [name, cases] of [["leakyExit", 3], ["leakySpin", 2]] as const) {
    it(`${name} (per-call isolation, ${cases} cases): every case agrees with the oracle, the death of the worker is a \`fault\` divergence, no case turns into a crash, timeout or time-sensitive divergence`, async () => {
      const report = await run([settleFn(name, { mutatesCaptures: true })], cases)
      const fn = report.functions[0]!
      expect(fn.ok + fn.outOfModel, "cases").toBe(cases) // a few generated inputs are outside the fake oracle's model
      expect(fn.ok).toBeGreaterThan(0)
      expect(fn.divergences).toBe(0)
      expect(fn.harness).toBe(0)
      expect(report.totals).toMatchObject({ divergences: 0, harness: 0 })
      expect(faults(report)).toHaveLength(1)
      expect(faults(report)[0]!.detail).toMatch(/killed the worker|blocked the worker/)
      expect(report.divergences.filter((d) => d.kind !== "fault")).toEqual([])
      expect(report.verdict).toBe("fail") // by the fault record alone
    }, 120000)
  }

  // T-RUN-03 review round 3 F9: the same death in a shared worker's single final settle is the same fault.
  // The exit is in-settle by construction (T-P6-193). The 10 ms timer of `drt/settle.ts` was a race: the gate settles a module once the oracle has
  // answered too, and when that takes longer than the timer the worker dies IDLE. That death is the same fault (T-P6-196) and has its own row below.
  for (const [name, cases, extra] of [["leakyExit", 3, () => ({ modulePath: join(dir, "exit-in-settle.mjs") })], ["leakySpin", 2, () => ({})]] as const) {
    it(`${name} (shared worker, ${cases} cases): the death or block of the final settle is a \`fault\` divergence too, the cases agree`, async () => {
      const report = await run([settleFn(name, extra())], cases)
      const fn = report.functions[0]!
      expect(fn.ok + fn.outOfModel, "cases").toBe(cases)
      expect(fn.divergences).toBe(0)
      expect(fn.harness).toBe(0)
      expect(faults(report).length).toBeGreaterThan(0)
      expect(faults(report)[0]!.detail).toMatch(/killed the worker|blocked the worker/)
      expect(report.divergences.filter((d) => d.kind !== "fault")).toEqual([])
      expect(report.verdict).toBe("fail")
    }, 120000)
  }

  // T-P6-196: the gate settles a module once the oracle has answered too, so with a slow oracle the timer of `leakyExit` (10 ms) ends the worker while it
  // is idle. The runner dropped that death and the gate passed. One case: in a longer row the timer of one call may exit during the next one, which is
  // `runner: died` for that call by design (D-06 A1). An exit that comes later than the oracle's answer is the settle's fault, with the same text, so
  // the row does not depend on the load.
  it("leakyExit (shared worker, an oracle that answers 1 s late): the exit of the idle worker is one `fault` divergence, the case agrees", async () => {
    const late = join(dir, "late-oracle.mjs")
    writeFileSync(late, LATE_ORACLE)
    const report = await run([settleFn("leakyExit")], 1, { oracle: { command: ENV.execPath, args: [late, pathToFileURL(join(FIX, "fake-oracle.mjs")).href], cwd: FIX }, timeoutMs: 60000 })
    expect(report.totals).toMatchObject({ cases: 1, agree: 1, divergences: 0, harness: 0 })
    expect(report.divergences.map((d) => d.kind)).toEqual(["fault"])
    expect(report.divergences[0]!.detail).toMatch(/killed the worker .*exited with code 3/)
    expect(report.verdict).toBe("fail")
  }, 180000)

  // Gap A: a module that still holds a timer or request at the settle bound gets one deterministic warning; the verdict does not move.
  it("a module that holds an interval gets a `pending` warning (once per module, whatever its isolation); an unref()ed interval counts too; the verdict and counts are those of a clean run", async () => {
    for (const mutatesCaptures of [false, true]) {
      const report = await run([settleFn("leakyInterval", { mutatesCaptures }), settleFn("leakyUnrefInterval", { mutatesCaptures })], 3)
      // A shared worker holds the interval of every case (3 of each function); a per-call worker is recycled after each case and holds one.
      const held = mutatesCaptures ? 1 : 6
      expect(report.warnings.filter((w) => w.includes("pending timer(s)")), String(mutatesCaptures)).toEqual([`drt/settle.ts: still holds ${held} pending timer(s)/request(s) after the 100 ms settle bound; a fault they raise later is not observable`])
      expect(report.verdict).toBe("pass")
      expect(report.divergences).toEqual([])
      expect(summaryLine(report)).toContain("(1 module(s) still hold pending timers past the settle bound")
    }
    const unrefOnly = await run([settleFn("leakyUnrefInterval"), fnOf("m.ts", "clean")], 3)
    expect(unrefOnly.warnings.filter((w) => w.includes("pending timer(s)"))).toEqual([expect.stringContaining("drt/settle.ts: still holds 3 pending timer(s)")])
    expect(unrefOnly.verdict).toBe("pass")
  }, 120000)

  it("process shards keep the pending warning when merged", async () => {
    const fns = [settleFn("leakyInterval"), fnOf("leaky.ts", "badLeaky")]
    const single = await run(fns, 3)
    const parts = await Promise.all([0, 1].map((index) => run(fns, 3, { shard: { index, count: 2 } })))
    expect(single.warnings.filter((w) => w.includes("pending timer(s)/request(s)"))).toHaveLength(1)
    expect(JSON.stringify(mergeReports(parts))).toBe(JSON.stringify(single))
  }, 120000)

  it("the summary line counts runner faults beside the case divergences (totals.divergences counts cases and stays 0)", async () => {
    const report = await run([fnOf("m.ts", "leakyRejection")], 3)
    expect(report.totals.divergences).toBe(0)
    expect(summaryLine(report)).toContain("divergences 0 (+ 1 runner fault(s)")
    expect(summaryLine(await run([fnOf("m.ts", "clean")], 3))).not.toContain("runner fault")
  }, 120000)

  it("a rejection raised when the module is imported belongs to the first case of its first function, and reproduces on every fresh worker", async () => {
    const report = await run([fnOf("leaky.ts", "badLeaky")])
    expect(report.verdict).toBe("fail")
    expect(faults(report)).toHaveLength(1)
    expect(faults(report)[0]).toMatchObject({ key: "v:src/leaky.ts#badLeaky", status: "confirmed", caseIndex: 0 })
    expect(faults(report)[0]!.detail).toContain("it belongs to no known call")
  }, 120000)

  // T-P6-604. The timer fires after the calls of `clean`, which stood in the window: the fault was placed there.
  it.each([["before", 0], ["after", 1]] as const)("a late fault is the function's that left it, declared %s the other one", async (_, at) => {
    const fns = [fnOf("m.ts", "clean")]
    fns.splice(at, 0, fnOf("m.ts", "leakyLate15"))
    const report = await run(fns)
    expect(faults(report).map((d) => [d.key, d.occurrences])).toEqual([["v:src/m.ts#leakyLate15", 20]])
    expect(report.functions.find((f) => f.key === "v:src/m.ts#clean")).toEqual((await run([fnOf("m.ts", "clean")])).functions[0])
    expect(report.harness).toEqual([])
  }, 120000)

  it("more faults than the runner keeps of one call or of one module hide nobody's: each function has its own", async () => {
    const report = await run([fnOf("m.ts", "leakyRejection"), fnOf("m.ts", "leakyRejectLate30")], 1100)
    expect(faults(report).map((d) => d.key)).toEqual(["v:src/m.ts#leakyRejectLate30", "v:src/m.ts#leakyRejection"])
  }, 120000)

  it("a fault of no known call may be anybody's: no other function of the module counts as agreeing, and one of another module does", async () => {
    const own = (name: string): DrtFunction => settleFn(name, { key: `v:drt/ticks.ts#${name}`, module: "drt/ticks.ts", modulePath: join(FIX, "drt", "ticks.ts") })
    const report = await run([own("bad"), own("clean"), fnOf("m.ts", "clean")], 300)
    expect(faults(report).map((d) => d.key)).toEqual(["v:drt/ticks.ts#bad"])
    expect(report.harness).toEqual([{ key: "v:drt/ticks.ts#clean", caseIndex: -1, input: [], detail: `not judged: the module left a runner fault that belongs to no known call ("tick"), and it may be this function's` }])
    const of = (key: string) => report.functions.find((f) => f.key === key)!
    expect(of("v:drt/ticks.ts#clean")).toMatchObject({ ok: 0, throw: 0, divergences: 0 })
    expect(of("v:drt/ticks.ts#clean").harness + of("v:drt/ticks.ts#clean").outOfModel).toBe(300)
    expect(of("v:src/m.ts#clean").harness).toBe(0)
    expect(report.totals.compared).toBe(2)
    // What `verify` and `report` read.
    const read = readDrt(report as unknown as Record<string, unknown>)
    expect(Object.fromEntries([...read.functions.keys()].map((key) => [key, judgeFidelity(read.evidenceOf(key), [])]))).toMatchObject({
      "v:drt/ticks.ts#bad": { level: "REFUTED", witness: { kind: "fault" } },
      "v:drt/ticks.ts#clean": { level: "untested", reason: expect.stringContaining("harness failures: not judged: the module left a runner fault that belongs to no known call") },
      "v:src/m.ts#clean": { level: "TESTED" },
    })
  }, 120000)

  it("process shards merge into the single-process report, fault records included", async () => {
    const fns = [fnOf("m.ts", "leakyRejection"), fnOf("leaky.ts", "badLeaky"), fnOf("m.ts", "clean")]
    const single = await run(fns)
    const parts = await Promise.all([0, 1].map((index) => run(fns, 20, { shard: { index, count: 2 } })))
    expect(JSON.stringify(mergeReports(parts))).toBe(JSON.stringify(single))
    expect(faults(single).map((d) => d.key)).toEqual(["v:src/leaky.ts#badLeaky", "v:src/m.ts#leakyRejection"])
  }, 180000)

  it("a run with no fault is unchanged: no `fault` record, no fault warning, the same bytes twice", async () => {
    const a = await run([fnOf("m.ts", "clean"), fnOf("m.ts", "bad")])
    const b = await run([fnOf("m.ts", "bad"), fnOf("m.ts", "clean")])
    expect(a.verdict).toBe("pass")
    expect(a.divergences).toEqual([])
    expect(a.warnings.filter((w) => w.startsWith("runner fault"))).toEqual([])
    expect(JSON.stringify(b)).toBe(JSON.stringify(a))
  }, 120000)
})

/* T-P4-13 (EL-COMP-009 §8.6): the outside pin. `ts-lean drt --pin` against a fake oracle that leaves the model
 * (no real oracle is needed), and check-step 80's wiring: the REAL step wrapper driven with an injected spawn that
 * records the argv, so dropping `--pin` from the step fails here. They live in this file, not in drt.test.ts (in the
 * touches of T-TRK-37) and not in a new file (a new spawning file must be listed in vitest.config.ts, which open
 * .tasks tasks touch, D-01 V10). */
describe("ts-lean drt --pin arguments", () => {
  it("--pin names the report the run is held to (T-P4-13); no pin by default, and --pin needs a file", () => {
    expect(parseDrtArgs([])).toMatchObject({ pin: null })
    expect(parseDrtArgs(["--pin", ".reports/tsl/drt/pr.json"])).toMatchObject({ pin: ".reports/tsl/drt/pr.json" })
    expect(typeof parseDrtArgs(["--pin"])).toBe("string")
    expect(typeof parseDrtArgs(["--pin", ""])).toBe("string")
  })
})

describe("runDrtCommand --pin: the outside pin is a gate (T-P4-13, EL-COMP-009 §8.6)", { timeout: 120000 }, () => {
  const scratch: string[] = []
  afterEach(() => {
    vi.restoreAllMocks()
    for (const d of scratch.splice(0)) rmSync(d, { recursive: true, force: true })
  })
  const temp = (): string => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-drt-pin-"))
    scratch.push(dir)
    return dir
  }
  /** An oracle that leaves the model on every call (`fail: unsupported`), as a translated narrowing that falls
   * through to `failModel unsupported` does, and answers the runner's sync probes. */
  const failingOracle = (dir: string): string => oracle(dir, "oracle", `JSON.stringify({ fail: "unsupported" })`)
  /** An oracle that never answers a call, and uses the processor as a program that loops does. */
  const loopingOracle = (dir: string): string => oracle(dir, "looping", "(() => { for (;;) { /* for ever */ } })()")
  /** Loops for every case too, and uses three times the least `--timeout` before it reads its first request. */
  const slowLoopingOracle = (dir: string): string => oracle(dir, "slow", "(() => { for (;;) { /* for ever */ } })()", "for (const end = 300_000; process.cpuUsage().user < end; ) { /* starts */ }")
  const oracle = (dir: string, name: string, answer: string, first = ""): string => {
    const js = join(dir, `${name}.mjs`)
    writeFileSync(js, `${first}
let buf = ""
process.stdin.setEncoding("utf8")
process.stdin.on("data", (chunk) => {
  buf += chunk
  let nl
  while ((nl = buf.indexOf("\\n")) >= 0) {
    const req = JSON.parse(buf.slice(0, nl)); buf = buf.slice(nl + 1)
    process.stdout.write((req.fn.startsWith("v:tsl-drt-sync#") ? JSON.stringify({ error: "unknown declaration " + req.fn }) : ${answer}) + "\\n")
  }
})
`)
    const exe = join(dir, name)
    writeFileSync(exe, `#!/bin/sh\nexec '${(globalThis as unknown as { process: { execPath: string } }).process.execPath}' '${js}'\n`)
    chmodSync(exe, 0o755)
    return exe
  }
  const KEY = "v:apps/field-path-shape.ts#shapeOf"
  const run = async (dir: string, extra: string[], exe: string = failingOracle(dir)): Promise<{ code: number; stdout: string; stderr: string; out: string }> => {
    const out = join(dir, `out-${scratch.length}-${Math.random().toString(36).slice(2)}`)
    const err = vi.spyOn(console, "error").mockImplementation(() => {})
    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    try {
      const code = await runDrtCommand(["--root", REPO, "--oracle", exe, "--only", KEY, "--cases", "4", "--out", out, ...extra])
      return { code, stdout: log.mock.calls.map((c) => c.join(" ")).join("\n"), stderr: err.mock.calls.map((c) => c.join(" ")).join("\n"), out }
    } finally {
      err.mockRestore()
      log.mockRestore()
    }
  }

  it("a run whose outside count rises above the pin fails (exit 1, OUTSIDE DRIFT named), the same run against its own report passes", async () => {
    const dir = temp()
    const first = await run(dir, [])
    // Every case is outside the model: §8.1 counts them and none fails, so only the pin finds a rise. Nothing was compared
    // either, so the run does not pass (T-P6-411).
    expect(first.code).toBe(3)
    const report = jsonFrom<DrtReport>(first, join(first.out, "pr.json"))
    expect(report.functions[0]).toMatchObject({ key: KEY, outside: { "fail:unsupported": 4 } })
    const same = join(dir, "same.json")
    writeFileSync(same, JSON.stringify(report))
    const held = await run(dir, ["--pin", same])
    expect(held.code).toBe(3)
    expect(held.stdout).toContain(`drt: outside pin ${same}: 1 declaration(s) held to their pinned outside counts, 0 rise(s), 0 stale module(s), 0 unpinned`)
    expect(held.stdout).toMatch(/drt: NOTHING COMPARED: 0 of 1 extracted exported function compared with Node/)
    expect(held.stdout).not.toMatch(/PASS/)
    // The pinned run answered every case: the translator change under test turned the answers into model failures.
    const answered = join(dir, "answered.json")
    writeFileSync(answered, JSON.stringify({ ...report, functions: report.functions.map((f: { cases: number }) => ({ ...f, ok: f.cases, outOfModel: 0, outside: {}, outOfModelRatio: 0 })) }))
    const drifted = await run(dir, ["--pin", answered])
    expect(drifted.code).toBe(1)
    expect(drifted.stdout).toContain(`drt: OUTSIDE DRIFT ${KEY}: fail:unsupported pinned 0, now 4`)
    expect(drifted.stdout).toMatch(/drt: FAIL/)
  })

  it("a declaration with more cases stopped early than its pin fails, whatever its counts; with no more it passes, and --full-limits decides (T-P6-408)", async () => {
    const dir = temp()
    // An oracle that loops for every case: three have their second try, the other two are cut.
    const endless = (extra: string[]) => run(dir, ["--timeout", "100", "--cases", "5", ...extra], loopingOracle(dir))
    const first = await endless([])
    expect(first.code).toBe(3)
    const report = jsonFrom<DrtReport>(first, join(first.out, "pr.json"))
    expect(report.functions[0]).toMatchObject({ key: KEY, outside: { "div?": 5 }, cutShort: 2 })
    const pinned = (cutShort: number | undefined): string => {
      const file = join(dir, `cut-${cutShort}.json`)
      writeFileSync(file, JSON.stringify({ ...report, functions: report.functions.map((f: object) => ({ ...f, cutShort })) }))
      return file
    }
    const [none, fewer, same, full] = [await endless(["--pin", pinned(undefined)]), await endless(["--pin", pinned(1)]), await endless(["--pin", pinned(2)]), await endless(["--pin", pinned(undefined), "--full-limits"])]
    expect([none.code, fewer.code, same.code, full.code]).toEqual([1, 1, 3, 3])
    expect(none.stdout).toContain(`drt: PIN NOT DECIDED ${KEY}: 2 case(s) had no end and were stopped early, 0 in the pinned run;`)
    expect(none.stdout).toContain(`--only ${KEY} --full-limits`)
    expect(none.stdout).toMatch(/drt: FAIL/)
    expect(fewer.stdout).toContain(`drt: PIN NOT DECIDED ${KEY}: 2 case(s) had no end and were stopped early, 1 in the pinned run;`)
    expect(same.stdout).toContain(`drt: pin ${KEY}: 2 case(s) of the pinned run were stopped early (2 now)`)
    expect(same.stdout).toMatch(/drt: NOTHING COMPARED/)
    expect(full.stdout).not.toContain("PIN NOT DECIDED")
  })

  it("the time an oracle takes to start is no case's, nor that of the request that closes a chunk (T-P6-527)", async () => {
    const dir = temp()
    const slow = await run(dir, ["--timeout", "100", "--cases", "5"], slowLoopingOracle(dir))
    expect(slow.code).toBe(3)
    const report = jsonFrom<DrtReport>(slow, join(slow.out, "pr.json"))
    expect(report.functions[0]).toMatchObject({ key: KEY, outside: { "div?": 5 }, cutShort: 2, harness: 0 })
  })

  it("a stale pin fails (T-P4-14): a module whose TSIR changed, a new module and a removed one each exit 1, named (STALE PIN)", async () => {
    const dir = temp()
    const first = await run(dir, [])
    const report = jsonFrom<DrtReport>(first, join(first.out, "pr.json"))
    const module = "apps/field-path-shape.ts"
    const at = report.modules.findIndex((m) => m.path === module)
    expect(at).toBeGreaterThanOrEqual(0)
    const changed = join(dir, "changed.json")
    writeFileSync(changed, JSON.stringify({ ...report, modules: report.modules.map((m) => (m.path === module ? { ...m, tsirHash: "0".repeat(64) } : m)) }))
    const c = await run(dir, ["--pin", changed])
    expect(c.code).toBe(1)
    expect(c.stdout).toContain(`drt: STALE PIN ${module}: its TSIR changed since the pin (pinned 000000000000, now ${report.modules[at]!.tsirHash.slice(0, 12)})`)
    // The declaration of the changed module is unpinned and listed, as before; the run fails on the module itself.
    expect(c.stdout).toContain(`drt: unpinned: ${KEY}: its module's TSIR changed since the pin`)
    expect(c.stdout).toContain(`, 0 rise(s), 1 stale module(s), 1 unpinned`)
    expect(c.stdout).toMatch(/drt: FAIL/)
    const added = join(dir, "added.json")
    writeFileSync(added, JSON.stringify({ ...report, modules: report.modules.filter((m) => m.path !== module) }))
    const a = await run(dir, ["--pin", added])
    expect(a.code).toBe(1)
    expect(a.stdout).toContain(`drt: STALE PIN ${module}: a module the pin does not have;`)
    const removed = join(dir, "removed.json")
    writeFileSync(removed, JSON.stringify({ ...report, modules: [...report.modules, { path: "apps/zz-removed.ts", tsirHash: "1".repeat(64) }] }))
    const g = await run(dir, ["--pin", removed])
    expect(g.code).toBe(1)
    expect(g.stdout).toContain("drt: STALE PIN apps/zz-removed.ts: the pin has it, the run does not;")
    // `--only` never makes a pin stale: the report's modules are the corpus scope (§8.6), so the own report holds.
    const same = join(dir, "same.json")
    writeFileSync(same, JSON.stringify(report))
    const own = await run(dir, ["--pin", same])
    expect(own.stdout).toContain(", 0 rise(s), 0 stale module(s), 0 unpinned")
    expect(own.code).toBe(3) // nothing was compared (T-P6-411), and the pin holds
  })

  it("a pin of other run parameters, an unreadable pin, and a pin the run would overwrite are refused (exit 2)", async () => {
    const dir = temp()
    const first = await run(dir, [])
    const report = jsonFrom<DrtReport>(first, join(first.out, "pr.json"))
    const other = join(dir, "other.json")
    writeFileSync(other, JSON.stringify({ ...report, seed: report.seed + 1 }))
    const r = await run(dir, ["--pin", other])
    expect(r.code).toBe(2)
    expect(r.stderr).toContain(`drt: --pin ${other}: the pin is of another run: seed ${report.seed + 1}, this run ${report.seed}`)
    const missing = await run(dir, ["--pin", join(dir, "no-such.json")])
    expect(missing.code).toBe(2)
    expect(missing.stderr).toContain("drt: --pin ")
    const err = vi.spyOn(console, "error").mockImplementation(() => {})
    vi.spyOn(console, "log").mockImplementation(() => {})
    const out = join(dir, "self")
    const self = await runDrtCommand(["--root", REPO, "--oracle", failingOracle(dir), "--only", KEY, "--out", out, "--pin", join(out, "pr.json")])
    expect(self).toBe(2)
    expect(err.mock.calls.map((c) => c.join(" ")).join("\n")).toContain("is the report this run writes")
  })

  it("pinLines: the summary, each rise, and why a declaration is unpinned", () => {
    const stale = [{ path: "apps/a.ts", pinned: "a".repeat(64), now: "b".repeat(64) }, { path: "apps/b.ts", pinned: null, now: "c".repeat(64) }, { path: "apps/c.ts", pinned: "d".repeat(64), now: null }]
    expect(pinLines("p.json", { compared: 2, rises: [{ key: "v:apps/a.ts#f", reason: "fail:unsupported", pinned: 1, now: 3 }], unpinned: [{ key: "v:apps/b.ts#g", why: "not in the pin" }], stale, undecided: [{ key: "v:apps/a.ts#h", pinned: 1, now: 4 }], loose: [{ key: "v:apps/a.ts#k", pinned: 2, now: 0 }] })).toEqual([
      "drt: outside pin p.json: 2 declaration(s) held to their pinned outside counts, 1 rise(s), 3 stale module(s), 1 unpinned",
      "drt: OUTSIDE DRIFT v:apps/a.ts#f: fail:unsupported pinned 1, now 3 (a model failure where the pinned run answered; re-pin only for a documented model change: regenerate p.json)",
      "drt: STALE PIN apps/a.ts: its TSIR changed since the pin (pinned aaaaaaaaaaaa, now bbbbbbbbbbbb); its declarations are not held: re-pin in this change (ts-lean drt --profile pr, then commit p.json)",
      "drt: STALE PIN apps/b.ts: a module the pin does not have; its declarations are not held: re-pin in this change (ts-lean drt --profile pr, then commit p.json)",
      "drt: STALE PIN apps/c.ts: the pin has it, the run does not; its declarations are not held: re-pin in this change (ts-lean drt --profile pr, then commit p.json)",
      "drt: PIN NOT DECIDED v:apps/a.ts#h: 4 case(s) had no end and were stopped early, 1 in the pinned run; one of them might have been outside the model for another reason, so the pin cannot hold. To decide, run it with the options of this run and --only v:apps/a.ts#h --full-limits, which gives every case the full time",
      "drt: pin v:apps/a.ts#k: 2 case(s) of the pinned run were stopped early (0 now), so a rise of up to 2 is not seen; pin a report made with --full-limits to hold it exactly",
      "drt: unpinned: v:apps/b.ts#g: not in the pin",
    ])
  })
})

type Step80 = { PIN: string; run: (options?: { root?: string; spawn?: (command: string, args: string[]) => { status: number | null; error?: Error } }) => Promise<number> }
const step80 = (await import(new URL("../../../scripts/check-steps/80-drt-pr.mjs", import.meta.url).href)) as Step80
const { PIN } = step80
const runStep80 = step80.run
const pathExists = (p: string): boolean => {
  try {
    lstatSync(p)
    return true
  } catch {
    return false
  }
}

type SpawnCall = { command: string; args: string[] }
function recording(status: number | null, error?: Error, report?: DrtReport): { calls: SpawnCall[]; spawn: (command: string, args: string[]) => { status: number | null; error?: Error } } {
  const calls: SpawnCall[] = []
  return {
    calls,
    spawn: (command, args) => {
      calls.push({ command, args: [...args] })
      // A passing run leaves its report, which the step holds to the ceilings (T-P6-411).
      if (status === 0) writeFileSync(join(args[args.indexOf("--out") + 1]!, "pr.json"), report === undefined ? readFileSync(join(REPO, PIN), "utf8") : JSON.stringify(report))
      return error === undefined ? { status } : { status, error }
    },
  }
}

describe("check-step 80 holds the PR run to the committed outside pin", () => {
  it("the pin is the committed PR report", () => {
    expect(PIN).toBe(".reports/tsl/drt/pr.json")
    const pin = JSON.parse(readFileSync(join(REPO, PIN), "utf8"))
    expect(pin).toMatchObject({ profile: "pr" })
    expect(Array.isArray(pin.functions)).toBe(true)
  })

  it("the committed pin is fresh (T-P4-14): its modules are the corpus TSIR now, so a TSIR change that did not re-pin fails here", () => {
    const pin = JSON.parse(readFileSync(join(REPO, PIN), "utf8")) as DrtReport
    expect(pin.modules, `${PIN} is stale: a change moved the corpus TSIR without re-pinning; run \`pnpm ts-lean drt --profile pr\` and commit ${PIN} (EL-COMP-009 §8.6)`).toEqual(MODULES)
  })

  it("runs `ts-lean drt --profile pr --pin <PIN> --out <temp dir>` once, and the temp dir is removed afterwards", async () => {
    const r = recording(0)
    expect(await runStep80({ spawn: r.spawn })).toBe(0)
    expect(r.calls).toHaveLength(1)
    const { command, args } = r.calls[0] as SpawnCall
    expect(command).toBe(process.execPath)
    expect(args.slice(0, 5)).toEqual(["--experimental-strip-types", "packages/cli/src/main.ts", "drt", "--profile", "pr"])
    const pin = args.indexOf("--pin")
    expect(pin, "check-step 80 no longer passes --pin: the outside pin is not gated").toBeGreaterThan(0)
    expect(args[pin + 1]).toBe(PIN)
    expect(args.filter((a: string) => a === "--pin")).toHaveLength(1)
    const out = args[args.indexOf("--out") + 1] as string
    expect(out).not.toBe(dirname(PIN))
    expect(pathExists(out)).toBe(false)
  })

  it("a passing run is held to the ceilings of what was not compared (T-P6-411)", async () => {
    const report = JSON.parse(readFileSync(join(REPO, PIN), "utf8")) as DrtReport
    const { totals } = report
    // The same run, but for one function of a module that has others: it was not compared. The committed list may be empty.
    const lost = report.functions.find((f) => wasCompared(f) && report.functions.some((g) => g !== f && wasCompared(g) && idModule(g.key) === idModule(f.key)))!
    const without = { ...report, functions: report.functions.map((f) => (f === lost ? { ...f, ok: 0, throw: 0, divergences: 0 } : f)) } as DrtReport
    const committed = JSON.parse(readFileSync(join(REPO, ".reports/tsl/drt/ceilings.json"), "utf8")) as { exportedFunctionsNotCompared: string[] }
    expect(committed.exportedFunctionsNotCompared).toHaveLength(totals.exported - totals.compared)
    const root = mkdtempSync(join(tmpdir(), "tsl-step80-"))
    try {
      mkdirSync(join(root, ".reports/tsl/drt"), { recursive: true })
      const at = async (exportedFunctionsNotCompared: string[], of = report): Promise<number> => {
        writeFileSync(join(root, ".reports/tsl/drt/ceilings.json"), JSON.stringify({ ...committed, exportedFunctionsNotCompared }))
        return runStep80({ root, spawn: recording(0, undefined, of).spawn })
      }
      const names = committed.exportedFunctionsNotCompared
      expect([await at(names), await at([...names, "v:z.ts#f"]), await at(names, without), await at([...names, lost.key].sort(), without)]).toEqual([0, 1, 1, 0])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it("the drt exit code is the step's: an outside drift (exit 1) or a refused pin (exit 2) or nothing compared (exit 3) fails the step", async () => {
    for (const status of [1, 2, 3]) expect(await runStep80({ spawn: recording(status).spawn })).toBe(status)
    expect(await runStep80({ spawn: recording(null).spawn })).toBe(1)
    await expect(runStep80({ spawn: recording(null, new Error("spawn failed")).spawn })).rejects.toThrow("spawn failed")
  })
})
