import { spawn } from "node:child_process"
import type { DrtSpawn } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { programTypeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirModule, ValueCodec } from "@ts-lean/tsir"
import { literalPools, mergeReports, runDrt } from "@ts-lean/drt"
import type { DrtFunction, DrtReport } from "@ts-lean/drt"
import type { LiteralPools } from "@ts-lean/drt"
import { DEFAULT_LEAN_ROOT, translate } from "@ts-lean/translate"
import { readTsirGoldens } from "../corpus.ts"
import { CORPUS } from "../pipeline/layout.ts"
import { LeanToolchainError, LeanToolchainMismatch, LeanToolchainMissing, checkToolchainVersion, processToolchain, resolveLake, toolchainHint } from "../lean/index.ts"

/** `ts-lean drt` (T-P4-05): the differential random testing gate
 * (ADR-EL-014, EL-COMP-009 §8). Every exported corpus function runs on
 * seeded inputs in Node (the real TypeScript) and in the `tsl-oracle` (the
 * generated Lean definitions); each case is agree / outside the model /
 * divergence / harness error. Divergences are confirmed, shrunk and written
 * with their seed and minimal input to `<out>/divergences.json`; the
 * per-function report goes to `<out>/<profile>.json`. Both files are
 * deterministic for a given seed (no timings; `--bench` writes the timing
 * record separately).
 *
 * Exit codes: 0 the gate passes (no divergence, no flaky divergence, no
 * harness error, and the nightly case floor is met); 1 it fails; 2 usage
 * error, unreadable TSIR, or the oracle does not build. */

export interface DrtArgs {
  profile: "pr" | "nightly"
  seed: number
  cases: number | null
  only: string[]
  jobs: number
  timeoutMs: number
  oracle: string | null
  build: boolean
  out: string
  root: string
  tsir: string
  bench: boolean
  verbose: boolean
  shard: { index: number; count: number } | null
  help: boolean
}

/** The default run seed (CONVENTIONS §2: fixed, logged in every report). */
export const DEFAULT_SEED = 0x5eed4050
/** PR profile: cases per function with parameters. */
export const PR_CASES = 200
/** Nightly profile: the case floor over the whole corpus (TSL-S3). */
export const NIGHTLY_MIN_TOTAL = 1_000_000

const parseInteger = (v: string | undefined): number | null => {
  if (v === undefined) return null
  const n = /^0x[0-9a-f]+$/i.test(v) ? Number.parseInt(v.slice(2), 16) : /^\d+$/.test(v) ? Number(v) : Number.NaN
  return Number.isSafeInteger(n) ? n : null
}

export function parseDrtArgs(argv: readonly string[]): DrtArgs | string {
  const args: DrtArgs = {
    profile: "pr", seed: DEFAULT_SEED, cases: null, only: [], jobs: 1, timeoutMs: 5000, oracle: null, build: true,
    out: ".reports/tsl/drt", root: ".", tsir: CORPUS.goldens, bench: false, verbose: false, shard: null, help: false,
  }
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]!
    const value = (): string | undefined => argv[++i]
    if (a === "--profile") {
      const v = value()
      if (v !== "pr" && v !== "nightly") return "--profile must be pr or nightly"
      args.profile = v
    } else if (a === "--seed") {
      const v = parseInteger(value())
      if (v === null || v > 0xffffffff) return "--seed needs a 32-bit unsigned integer (decimal or 0x hex)"
      args.seed = v
    } else if (a === "--cases") {
      const v = parseInteger(value())
      if (v === null || v < 1) return "--cases needs a positive integer"
      args.cases = v
    } else if (a === "--only") {
      const v = value()
      if (v === undefined || v === "") return "--only needs a declaration id (v:<path>#<name>) or a module (v:<path>)"
      args.only.push(v)
    } else if (a === "--jobs") {
      const v = parseInteger(value())
      if (v === null || v < 1 || v > 64) return "--jobs needs an integer in 1..64"
      args.jobs = v
    } else if (a === "--timeout") {
      const v = parseInteger(value())
      if (v === null || v < 100) return "--timeout needs milliseconds (>= 100)"
      args.timeoutMs = v
    } else if (a === "--oracle") {
      const v = value()
      if (v === undefined) return "--oracle needs an executable path"
      args.oracle = v
    } else if (a === "--no-build") args.build = false
    else if (a === "--out") {
      const v = value()
      if (v === undefined) return "--out needs a directory"
      args.out = v
    } else if (a === "--root") {
      const v = value()
      if (v === undefined) return "--root needs a directory"
      args.root = v
    } else if (a === "--tsir") {
      const v = value()
      if (v === undefined) return "--tsir needs a directory"
      args.tsir = v
    } else if (a === "--bench") args.bench = true
    else if (a === "--verbose") args.verbose = true
    else if (a === "--shard") {
      const m = /^(\d+)\/(\d+)$/.exec(value() ?? "")
      if (m === null || Number(m[1]) >= Number(m[2]) || Number(m[2]) > 64) return "--shard needs i/n with 0 <= i < n <= 64"
      args.shard = { index: Number(m[1]), count: Number(m[2]) }
    }
    else if (a === "--help" || a === "-h") args.help = true
    else return `unknown option ${a}`
  }
  return args
}

export const DRT_HELP = `ts-lean drt — differential random testing: Node (TypeScript) vs the Lean oracle

Usage: ts-lean drt [--profile pr|nightly] [--seed <n>] [options]

Options:
  --profile pr|nightly  pr: ${PR_CASES} cases per function (the pnpm check gate);
                        nightly: at least ${NIGHTLY_MIN_TOTAL} cases in total (TSL-S3)
  --seed <n>            run seed, decimal or 0x hex (default 0x${DEFAULT_SEED.toString(16)})
  --cases <n>           cases per function (overrides the profile)
  --only <id>           run one declaration (v:<path>#<name>) or module (v:<path>); repeatable
  --jobs <n>            parallel processes (each with its oracle and workers); results do not depend on it
  --timeout <ms>        per-call timeout on each side (default 5000)
  --oracle <exe>        oracle executable (default: lake build tsl-oracle, then .lake/build/bin/tsl-oracle)
  --no-build            do not run lake build first
  --out <dir>           report directory (default .reports/tsl/drt)
  --root <dir>          repository root (default .)
  --tsir <dir>          TSIR goldens (default ${CORPUS.goldens})
  --verbose             per-function progress on stderr
  --shard <i>/<n>       run shard i of n and write its raw report (used by --jobs)
  --bench               also measure throughput (cases/s per lane, TSL-P4) into <out>/bench.json
  --help, -h            Show this help

Exit codes:
  0  pass: 0 divergences, 0 flaky, 0 harness errors (nightly: the case floor met)
  1  fail
  2  usage error, unreadable TSIR, or the oracle does not build`

/** The corpus as the DRT run sees it: every function/constant with its
 * oracle entry, effect summary and TypeScript file. */
export function corpusFunctions(modules: readonly TsirModule[], sourceRoot: string): { functions: DrtFunction[]; codec: ValueCodec; literals: Map<string, LiteralPools> } {
  const codec = valueCodec(programTypeTable(modules))
  const byId = new Map(modules.flatMap((m) => m.functions.map((f) => [f.id as string, f] as const)))
  // The table is the same under every root: the oracle this command runs is the corpus's.
  const functions = translate(modules, { root: DEFAULT_LEAN_ROOT }).oracle.map((e): DrtFunction => {
    const fn = byId.get(e.key)
    const mutated = new Set<string>(fn?.effects.mutatesParams ?? [])
    return {
      key: e.key,
      module: e.module,
      name: e.name,
      kind: e.kind,
      exported: e.exported,
      params: e.params,
      result: e.result,
      throws: e.throws,
      refused: e.refused,
      modulePath: resolve(sourceRoot, e.module),
      mutatesParams: (fn?.params ?? []).flatMap((p, i) => (mutated.has(p.id) ? [i] : [])),
      mutatesCaptures: fn?.effects.mutatesCaptures ?? false,
      async: fn?.effects.async ?? false,
    }
  })
  const literals = new Map(modules.map((m) => [m.path as string, literalPools(m)] as const))
  return { functions, codec, literals }
}

/** Cases per function with parameters: `--cases`, else the profile's (PR:
 * `PR_CASES`; nightly: the `NIGHTLY_MIN_TOTAL` floor spread over the WHOLE
 * corpus's runnable declarations, one case per constant or nullary one), so
 * a declaration's cases never depend on which others `--only` selects. */
export function profileCases(profile: "pr" | "nightly", cases: number | null, corpus: readonly DrtFunction[]): number {
  if (cases !== null) return cases
  if (profile === "pr") return PR_CASES
  const runnable = corpus.filter((f) => f.exported && f.refused === null && f.mutatesParams.length === 0)
  const withParams = runnable.filter((f) => f.kind === "function" && f.params.length > 0).length
  const nullary = runnable.length - withParams
  return Math.ceil(Math.max(0, NIGHTLY_MIN_TOTAL - nullary) / Math.max(1, withParams))
}

export async function runDrtCommand(argv: readonly string[]): Promise<number> {
  const args = parseDrtArgs(argv)
  if (typeof args === "string") {
    console.error(`error: ${args}`)
    console.error(DRT_HELP)
    return 2
  }
  if (args.help) {
    console.log(DRT_HELP)
    return 0
  }
  const root = resolve(args.root)
  let modules: readonly TsirModule[]
  try {
    modules = readTsirGoldens(resolve(root, args.tsir)).modules.filter((m) => m.path.startsWith(CORPUS.scopePrefix))
  } catch (error) {
    console.error(`drt: TSIR refused: ${error instanceof Error ? error.message : String(error)}`)
    return 2
  }
  let oracle = args.oracle === null ? null : resolve(args.oracle)
  if (oracle === null) {
    if (args.build) {
      let build
      try {
        const tc = processToolchain(resolveLake())
        checkToolchainVersion(tc, root)
        build = tc.build(root, ["tsl-oracle"])
      } catch (error) {
        if (error instanceof LeanToolchainMissing || error instanceof LeanToolchainMismatch) console.error(`drt: ${toolchainHint(error)}`)
        else if (error instanceof LeanToolchainError) console.error(`drt: ${error.message}`)
        else throw error
        return 2
      }
      if (build.exit !== 0) {
        const shown = [...build.diagnostics.map((d) => `${d.severity}: ${d.file}:${d.line}:${d.column}: ${d.message}`), ...build.lines]
        console.error(`drt: lake build tsl-oracle failed (exit ${build.exit}):\n${shown.join("\n")}`)
        return 2
      }
    }
    oracle = join(root, ".lake/build/bin/tsl-oracle")
  }
  const corpus = corpusFunctions(modules, join(root, CORPUS.sourceRoot))
  const functions = args.only.length === 0
    ? corpus.functions
    : corpus.functions.filter((f) => args.only.some((o) => f.key === o || f.key.startsWith(`${o}#`)))
  if (functions.length === 0) {
    console.error(`drt: --only matches no declaration`)
    return 2
  }
  const runnable = functions.filter((f) => f.exported && f.refused === null && f.mutatesParams.length === 0)
  // From the whole corpus, not the `--only` selection: a replay runs exactly
  // the cases the full run gave that declaration.
  const casesPerFunction = profileCases(args.profile, args.cases, corpus.functions)
  const options = {
    functions,
    codec: corpus.codec,
    literals: corpus.literals,
    oracle: { command: oracle, args: [], cwd: root },
    seed: args.seed,
    casesPerFunction,
    timeoutMs: args.timeoutMs,
    profile: args.profile,
    ...(args.verbose ? { log: (line: string) => console.error(`drt: ${line}`) } : {}),
  }
  if (args.shard !== null) {
    // A `--jobs` child: run one shard, write its report, print nothing.
    const part = await runDrt({ ...options, shard: args.shard })
    const out = resolve(root, args.out)
    mkdirSync(out, { recursive: true })
    writeFileSync(join(out, `${args.profile}.json`), `${JSON.stringify(part)}\n`)
    return 0
  }
  console.log(`drt: profile ${args.profile}, seed ${args.seed} (0x${args.seed.toString(16)}), ${casesPerFunction} cases per function, ${runnable.length} functions, ${args.jobs} process(es), timeout ${args.timeoutMs} ms`)
  const started = performance.now()
  let report: DrtReport
  if (args.jobs === 1) report = await runDrt(options)
  else {
    const merged = await runShards(args, argv, root, oracle)
    if (typeof merged === "string") {
      console.error(`drt: ${merged}`)
      return 2
    }
    report = merged
  }
  const seconds = (performance.now() - started) / 1000
  const floorMet = args.profile !== "nightly" || args.cases !== null || args.only.length > 0 || report.totals.cases >= NIGHTLY_MIN_TOTAL
  const out = resolve(root, args.out)
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, `${args.profile}.json`), `${JSON.stringify(report, null, 2)}\n`)
  writeFileSync(join(out, "divergences.json"), `${JSON.stringify({ format: "tsl-drt-divergences/0", profile: report.profile, seed: report.seed, divergences: report.divergences, harness: report.harness }, null, 2)}\n`)
  printSummary(report, floorMet)
  const rate = report.totals.cases / Math.max(seconds, 1e-9)
  console.log(`drt: ${report.totals.cases} cases in ${seconds.toFixed(1)} s (${Math.round(rate)} cases/s, ${Math.round(rate / args.jobs)} per process)`)
  if (args.bench) {
    const bench = {
      format: "tsl-drt-bench/0",
      profile: args.profile,
      seed: args.seed,
      processes: args.jobs,
      cases: report.totals.cases,
      seconds: Math.round(seconds * 100) / 100,
      casesPerSecond: Math.round(rate),
      casesPerSecondPerProcess: Math.round(rate / args.jobs),
      note: "one process = one driver thread (generation, encoding, comparison), one Node worker thread per module and one tsl-oracle process; timings are machine- and load-dependent",
    }
    writeFileSync(join(out, "bench.json"), `${JSON.stringify(bench, null, 2)}\n`)
    console.log(`drt bench: ${bench.casesPerSecondPerProcess} cases/s per process (${bench.processes} process(es))`)
  }
  return report.verdict === "pass" && floorMet ? 0 : 1
}

/** `--jobs N`: N child processes of this command, one shard of the modules
 * each (`--shard i/N`), their reports merged into the report one process
 * would have written (the per-declaration seeds make the partition
 * irrelevant to the result). */
async function runShards(args: DrtArgs, argv: readonly string[], root: string, oracle: string): Promise<DrtReport | string> {
  const tmp = mkdtempSync(join(tmpdir(), "tsl-drt-shards-"))
  try {
    const forwarded: string[] = []
    for (let i = 0; i < argv.length; i += 1) {
      const a = argv[i]!
      if (a === "--jobs" || a === "--out" || a === "--oracle" || a === "--root" || a === "--shard") i += 1
      else if (a !== "--bench" && a !== "--no-build") forwarded.push(a)
    }
    const main = join(import.meta.dirname, "..", "main.ts")
    const children = Array.from({ length: args.jobs }, (_, i) => new Promise<string | null>((done) => {
      const out = join(tmp, String(i))
      const child = (spawn as unknown as DrtSpawn)(process.execPath, ["--experimental-strip-types", main, "drt", ...forwarded, "--root", root, "--oracle", oracle, "--no-build", "--out", out, "--shard", `${i}/${args.jobs}`], { cwd: root, stdio: ["pipe", "pipe", "pipe"] })
      child.stdin.end()
      child.stdout.setEncoding("utf8")
      child.stdout.on("data", () => {})
      child.stderr.setEncoding("utf8")
      let errors = ""
      child.stderr.on("data", (chunk: string) => {
        errors += chunk
        if (args.verbose) console.error(chunk.trimEnd())
      })
      child.on("exit", (code: number | null) => done(code === 0 ? null : `shard ${i}/${args.jobs} exited with ${code}: ${errors.slice(-2000)}`))
    }))
    const failures = (await Promise.all(children)).filter((f): f is string => f !== null)
    if (failures.length > 0) return failures.join("\n")
    return mergeReports(Array.from({ length: args.jobs }, (_, i) => JSON.parse(readFileSync(join(tmp, String(i), `${args.profile}.json`), "utf8")) as DrtReport))
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

function printSummary(report: DrtReport, floorMet: boolean): void {
  const t = report.totals
  console.log(`drt: ${t.functions} functions, ${t.cases} cases: agree ${t.agree} (ok ${t.ok}, throw ${t.throw}), outside the model ${t.outOfModel} ${JSON.stringify(t.outside)}, divergences ${t.divergences}, flaky ${t.flaky}, harness ${t.harness}`)
  for (const n of report.notRun) console.log(`drt: not run: ${n.key}: ${n.reason}`)
  for (const w of report.warnings) console.log(`drt: warning: ${w}`)
  for (const d of report.divergences) {
    console.log(`drt: DIVERGENCE ${d.key} [${d.kind}] ${d.status}, ${d.occurrences} case(s), first #${d.caseIndex} (function seed ${d.functionSeed}): ${d.detail}`)
    if (d.minimal !== null) {
      console.log(`drt:   minimal input ${JSON.stringify(d.minimal.input)} after ${d.minimal.shrinks} shrink(s): ${d.minimal.detail}`)
      console.log(`drt:   node: ${d.minimal.node}`)
      console.log(`drt:   lean: ${d.minimal.lean}`)
    }
    console.log(`drt:   replay: ${d.replay}`)
  }
  for (const h of report.harness.slice(0, 20)) console.log(`drt: HARNESS ${h.key} #${h.caseIndex}: ${h.detail}`)
  if (!floorMet) console.log(`drt: FAIL: the nightly profile needs at least ${NIGHTLY_MIN_TOTAL} cases, ran ${t.cases}`)
  console.log(`drt: ${report.verdict === "pass" && floorMet ? "PASS" : "FAIL"} (seed ${report.seed})`)
}

/** Canonical CLI entry point (see main.ts dispatcher). */
export const run = runDrtCommand
