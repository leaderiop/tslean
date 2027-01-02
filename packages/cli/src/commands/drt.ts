import { spawn } from "node:child_process"
import type { DrtChild } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { moduleHash } from "@ts-lean/tsir"
import type { GoldenSchemaDomain, TsirModule } from "@ts-lean/tsir"
import { DRT_REPORT_FORMAT, SCHEMA_BLIND_SPOT, SchemaModules, ZONES, ZONE_ENV, helperEnded, helperStarted, hostZoneName, isObservabilityWarning, keepCompileCacheIn, leaveExitCodeIn, leftEnded, mergeReports, modulesNotCompared, outsideDrift, runDrt, wasCompared, zoneDataVersions, zoneOf, zoneProblem, zoneText, zonelessProblem } from "@ts-lean/drt"
import type { DrtFunction, DrtOptions, DrtReport, DrtZone, OutsideDrift } from "@ts-lean/drt"
import { readTsirGoldens } from "../corpus.ts"
import { NIGHTLY_MIN_TOTAL, ORACLE_BUILD_TIMEOUT_ENV, ORACLE_BUILD_TIMEOUT_SECONDS, PR_CASES, alteredOracle, boundedToolchain, buildOracleAsync, corpusFunctions, isOracleCommand, oracleBuildTimeoutSeconds, parseOracleBuildTimeout, profileCases, realFiles, toolchainProblem, withSchemaDomains } from "../pipeline/drt-corpus.ts"
import { outsideScopeLines } from "../lean-comparison.ts"
import { emittedForm, SOURCE_FORM, sourcesRanLine, type EmittedForm } from "../pipeline/emitted-form.ts"
import { DEFECT_EXIT, DEFECT_HELP, NO_RESULT_EXIT, defectsMet, failingOnDefects } from "../pipeline/defects.ts"
import { CORPUS } from "../pipeline/layout.ts"
import { defaultRepositoryRoot, installInterruptCleanup, removeTree } from "../pipeline/oracle-build.ts"
import type { InterruptGuard } from "../pipeline/oracle-build.ts"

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
 * `--pin <report>` (T-P4-13, EL-COMP-009 §8.6) holds the run to a committed
 * report of the same run parameters: a declaration whose outside count of a
 * reason rises above the pinned one fails the gate (`outsideDrift`), so a
 * translation defect whose only effect is a model failure is not "outside the
 * model" silently. The check step pins `.reports/tsl/drt/pr.json`; a change
 * that legitimately raises an outside count re-pins by regenerating that
 * report (`ts-lean drt --profile pr`) and says why in its handoff. The pin
 * must be fresh (T-P4-14): its `modules` must be the run's, so a module whose
 * TSIR changed, a new module or a removed one fails the gate (`STALE PIN`)
 * until the change that made it re-pins; there is no flag that waives it.
 *
 * `--zone <name>` (T-P6-77, EL-COMP-007 §10 *The DRT rule*) runs a program that reads local time in one zone of the
 * pinned matrix: the zone is the PROCESS's (realm.8), so the run is its shard processes (one, or `--jobs`), started
 * with `TZ` = the zone and `TSL_ZONE` = its offset table, and the merged report records the zone. `--zones matrix`
 * does so for every zone, one report per zone under `<out>/<zone>/`. A program that reads no local time has no zone:
 * both options are refused for it. Without them a program that reads local time runs only in UTC (`zonelessProblem`).
 *
 * Exit codes: 0 the gate passes (no divergence, no flaky divergence, no
 * harness error, no outside count above the pin, a fresh pin, and the nightly
 * case floor is met, and an exported function was compared, or the modules run export none at all), in every zone run; 1 it
 * fails; 3 nothing failed and nothing of what the run owed was compared (T-P6-411, {@link owed}); 2 usage error, a zone refusal, unreadable TSIR or pin, a pin of other
 * run parameters, or the oracle does not build (or its build outlived the
 * bound: `oracle build timed out after <N>s`); 4 ts-lean met an error of its own, nothing is compared; 5 another build changed the
 * files of the oracle while they were read (T-P6-757).
 *
 * SIGINT and SIGTERM (T-RUN-13, as `analyze` since T-RUN-09): the oracle build
 * is asynchronous, so the handler runs while `lake` does; it kills that lake
 * (and its process group), the `--jobs` shard processes, removes the run's
 * `tsl-drt-shards-*` directory and ends the process with the signal. */

export interface DrtArgs {
  profile: "pr" | "nightly"
  seed: number
  cases: number | null
  only: string[]
  jobs: number
  timeoutMs: number
  /** `--full-limits`: no case is cut short (EL-COMP-009 §8.5). */
  fullLimits: boolean
  oracle: string | null
  build: boolean
  out: string
  root: string
  tsir: string
  bench: boolean
  verbose: boolean
  shard: { index: number; count: number } | null
  /** `--oracle-build-timeout`: the bound on each `lake` call of the oracle build, in seconds; `null`: the environment
   * variable `TSL_ORACLE_BUILD_TIMEOUT`, else the default (`ORACLE_BUILD_TIMEOUT_SECONDS`). */
  oracleBuildTimeout: number | null
  /** `--pin`: the committed report whose outside counts this run may not exceed (EL-COMP-009 §8.6); `null`: no pin. */
  pin: string | null
  /** `--zone`: the one zone of the matrix the run is in; `null`: the run states no zone. */
  zone: string | null
  /** `--zones matrix`: one run per zone of the matrix. */
  zones: boolean
  help: boolean
}

/** The default run seed (CONVENTIONS §2: fixed, logged in every report). */
export const DEFAULT_SEED = 0x5eed4050

const parseInteger = (v: string | undefined): number | null => {
  if (v === undefined) return null
  const n = /^0x[0-9a-f]+$/i.test(v) ? Number.parseInt(v.slice(2), 16) : /^\d+$/.test(v) ? Number(v) : Number.NaN
  return Number.isSafeInteger(n) ? n : null
}

export function parseDrtArgs(argv: readonly string[]): DrtArgs | string {
  const args: DrtArgs = {
    profile: "pr", seed: DEFAULT_SEED, cases: null, only: [], jobs: 1, timeoutMs: 5000, fullLimits: false, oracle: null, build: true,
    out: ".reports/tsl/drt", root: defaultRepositoryRoot(), tsir: CORPUS.goldens, bench: false, verbose: false, shard: null, oracleBuildTimeout: null, pin: null, zone: null, zones: false, help: false,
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
    } else if (a === "--full-limits") args.fullLimits = true
    else if (a === "--oracle") {
      const v = value()
      if (v === undefined) return "--oracle needs an executable path"
      args.oracle = v
    } else if (a === "--oracle-build-timeout") {
      const v = value()
      const seconds = v === undefined ? null : parseOracleBuildTimeout(v)
      if (seconds === null) return "--oracle-build-timeout needs a positive number of seconds"
      args.oracleBuildTimeout = seconds
    } else if (a === "--pin") {
      const v = value()
      if (v === undefined || v === "") return `--pin needs a report file (a ${DRT_REPORT_FORMAT} of the same run parameters)`
      args.pin = v
    } else if (a === "--zone") {
      const v = value()
      if (v === undefined || !ZONES.includes(v)) return `--zone needs a zone of the matrix: ${ZONES.join(", ")}`
      args.zone = v
    } else if (a === "--zones") {
      if (value() !== "matrix") return "--zones must be matrix (every zone of the matrix; one zone is --zone <name>)"
      args.zones = true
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
  if (args.zones) {
    if (args.zone !== null) return "--zones matrix and --zone exclude each other"
    if (args.pin !== null) return "--zones matrix writes one report per zone and --pin is one report: pin a --zone run"
    if (args.shard !== null) return "--zones matrix and --shard exclude each other (a shard is of one zone's run)"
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
  --full-limits         a case with no answer is tried again with six times the timeout; after
                        three of one function had none, the others get a tenth of it and
                        no second try. This gives every case the full time
  --oracle <exe>        oracle executable (default: build the tsl-oracle target, then use .lake/build/bin/tsl-oracle)
  --no-build            do not run lake build first
  --oracle-build-timeout <seconds>
                        the bound on each lake call of the oracle build (default
                        ${ORACLE_BUILD_TIMEOUT_SECONDS}, or the environment variable ${ORACLE_BUILD_TIMEOUT_ENV});
                        a build that outlives it is killed: exit 2, "oracle build
                        timed out after <N>s"
  --out <dir>           report directory (default .reports/tsl/drt)
  --root <dir>          repository root (default: the one this program belongs
                        to); its lakefile and lean-toolchain are run
  --tsir <dir>          TSIR goldens (default ${CORPUS.goldens})
  --verbose             per-function progress on stderr
  --shard <i>/<n>       run shard i of n and write its raw report (used by --jobs)
  --pin <report>        fail when a declaration's outside count of a reason rises above
                        this committed report of the same run parameters (the outside
                        pin, EL-COMP-009 §8.6; the check step pins .reports/tsl/drt/pr.json;
                        re-pin by regenerating it); timeouts, crashes and Node stack
                        overflows are not held; a pin whose modules' TSIR is not the
                        run's (a changed, new or removed module) fails: re-pin. A
                        declaration with more cases stopped early than the pin has
                        fails too: --full-limits decides
  --zone <name>         run a program that reads local time in this zone of the matrix
                        (${ZONES.slice(0, 3).join(", ")},
                        ${ZONES.slice(3, 6).join(", ")},
                        ${ZONES.slice(6).join(", ")}): in processes whose TZ is the
                        zone and whose ${ZONE_ENV} is its offset table; the report records
                        the zone. Without it such a program runs only in UTC. Refused for a
                        program that reads no local time
  --zones matrix        the same in every zone of the matrix, one report per zone in
                        <out>/<zone>/ (not with --pin)
  --bench               also measure throughput (cases/s per lane, TSL-P4) into <out>/bench.json
  --help, -h            Show this help

Exit codes:
  0  pass: 0 divergences, 0 flaky, 0 harness errors, no outside count above
     the --pin, no more cases stopped early than it has, and its TSIR is the run's (nightly: the case floor met);
     with --zones matrix, in every zone
  1  fail
  3  nothing compared with Node, and nothing failed: no exported function was, or --only names a declaration
     that is none, or there is only what the front end refused; 0 when the modules run export nothing at all
  2  usage error, a --jobs shard that broke off, a program that reads local time outside UTC with no --zone,
     a --zone for a program that reads none, unreadable TSIR or --pin, a --pin of other run parameters,
     or the oracle does not build (or timed out), or is not what its build made
${DEFECT_HELP}; nothing is compared
  ${NO_RESULT_EXIT}  no result: another build changed the compiled files of the oracle while they
     were read; nothing is compared. Start it again when that build has ended

A function that Node itself cannot stop (docs/cli.md) is reported like one that
does not end. Before Node 22.15, and on Windows, a run without --jobs then ends
itself: exit 137 (1 on Windows), a line on stderr with the exit code it would
have had, and a report that is complete.

SIGINT/SIGTERM kill the lake build and the --jobs shard processes, remove the
run's temporary directory and end the process with the signal.`

export const runDrtCommand = failingOnDefects(async (argv: readonly string[]): Promise<number> => {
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
  // The bound on the oracle build is refused up front when the environment spells it wrongly (a usage error).
  let timeoutSeconds: number
  try {
    timeoutSeconds = oracleBuildTimeoutSeconds(args.oracleBuildTimeout ?? undefined)
  } catch (error) {
    console.error(`error: ${error instanceof Error ? error.message : String(error)}`)
    return 2
  }
  // SIGINT and SIGTERM kill what the run started and remove what it created (T-RUN-13); installed for the run.
  const guard = installInterruptCleanup()
  const temporary: string[] = []
  const schemas = new SchemaModules()
  try {
    return await drtRun(args, argv, timeoutSeconds, guard, temporary, schemas)
  } finally {
    schemas.close()
    for (const dir of temporary) removeTree(dir)
    guard.dispose()
  }
})

async function drtRun(args: DrtArgs, argv: readonly string[], timeoutSeconds: number, guard: InterruptGuard, temporary: string[], schemas: SchemaModules): Promise<number> {
  const root = resolve(args.root)
  let modules: readonly TsirModule[]
  let schemaDomains: readonly GoldenSchemaDomain[]
  let refusedByFrontEnd: readonly string[]
  let notEs: readonly string[]
  try {
    const goldens = readTsirGoldens(resolve(root, args.tsir))
    modules = goldens.modules.filter((m) => m.path.startsWith(CORPUS.scopePrefix))
    if (args.shard === null) for (const line of outsideScopeLines("drt", "NOT COMPARED", CORPUS.scopePrefix, goldens.modules.filter((m) => !modules.includes(m)).map((m) => m.path))) console.log(line)
    schemaDomains = goldens.manifest.schemaDomains ?? []
    notEs = goldens.manifest.notEs ?? []
    refusedByFrontEnd = goldens.manifest.refused.map((r) => r.decl).filter((id) => id.startsWith(`v:${CORPUS.scopePrefix}`))
  } catch (error) {
    console.error(`drt: TSIR refused: ${error instanceof Error ? error.message : String(error)}`)
    return 2
  }
  // The pin is read before the run, and never overwritten by it (a run that rewrote its own pin would re-pin itself).
  let pin: DrtReport | null = null
  if (args.pin !== null && args.shard === null) {
    const pinPath = resolve(root, args.pin)
    if (pinPath === resolve(root, args.out, `${args.profile}.json`)) {
      console.error(`drt: --pin ${args.pin} is the report this run writes: pass another --out (re-pin by running without --pin)`)
      return 2
    }
    try {
      pin = JSON.parse(readFileSync(pinPath, "utf8")) as DrtReport
    } catch (error) {
      console.error(`drt: --pin ${args.pin}: ${error instanceof Error ? error.message : String(error)}`)
      return 2
    }
  }
  // The gate's view: an answered Effect function runs through its Effect path (T-P5-11, EL-COMP-009 §7.6).
  const corpus = corpusFunctions(modules, join(root, CORPUS.sourceRoot), { effects: "run" })
  // What ts-lean could not translate for an error of its own is not left out of a comparison that then passes (T-P6-464).
  if (defectsMet()) return DEFECT_EXIT
  const wanted = (id: string): boolean => args.only.length === 0 || args.only.some((o) => id === o || id.startsWith(`${o}#`))
  const selected = corpus.functions.filter((f) => wanted(f.key))
  const notExtracted = refusedByFrontEnd.filter(wanted).length
  if (selected.length === 0 && notExtracted > 0) {
    console.log(`drt: NOTHING COMPARED: the front end refused all that was asked for (${plural(notExtracted, "function or constant", "functions or constants")})`)
    return NOTHING_COMPARED_EXIT
  }
  if (selected.length === 0) {
    console.error(`drt: --only matches no declaration`)
    return 2
  }
  // The zone is settled before the oracle is built: a refused run builds and writes nothing.
  const shardZone: DrtZone | undefined = args.shard !== null && args.zone !== null ? { name: args.zone, table: zoneText() } : undefined
  const refusal = zoneRefusal(args, selected, shardZone)
  if (refusal !== null) {
    console.error(`drt: ${refusal}`)
    return 2
  }
  let oracle = args.oracle === null ? null : resolve(args.oracle)
  if (oracle === null) {
    if (args.build) {
      let built
      try {
        // Bounded, and asynchronous so that a signal is handled while lake runs (the guard's signal kills it).
        built = await buildOracleAsync(boundedToolchain(timeoutSeconds), root, { signal: guard.signal })
      } catch (error) {
        const problem = toolchainProblem(error)
        if (problem === null) throw error
        console.error(`drt: ${problem}`)
        return 2
      }
      if (!isOracleCommand(built)) {
        console.error(`drt: ${built.detail}`)
        return 2
      }
      oracle = built.command
    } else {
      oracle = join(root, ".lake/build/bin/tsl-oracle")
      const altered = alteredOracle(root)
      if (altered !== null) {
        console.error(`drt: ${altered}`)
        return 2
      }
      if (args.shard === null) console.log("drt: --no-build: .lake/build/bin/tsl-oracle is taken as it was last built; if the Lean text changed since, this run compares the older one")
    }
  }
  // Files that are no ES modules for TypeScript run as its output (T-P6-627).
  let form: EmittedForm = SOURCE_FORM
  if (notEs.length > 0) {
    const work = mkdtempSync(join(tmpdir(), "tsl-drt-form-"))
    temporary.push(work)
    guard.track(work)
    form = await emittedForm({ tsconfig: join(root, CORPUS.tsconfig), sources: join(root, CORPUS.sourceRoot), notEs, work, signal: guard.signal })
  }
  // From here on code of the program runs, and a signal that it sends ends this process (T-P6-868): the report of an earlier run must not stand there as the one of this run.
  if (args.shard === null) for (const out of args.zones ? ZONES.map((name) => resolve(root, args.out, name)) : [resolve(root, args.out)]) for (const name of [`${args.profile}.json`, "divergences.json"]) {
    const left = removeEarlier(join(out, name))
    if (left !== null) {
      console.error(`drt: what an earlier run wrote is still at ${join(out, name)}, for it cannot be removed: ${left}`)
      return 2
    }
  }
  // A parameter declared with an exported Effect schema's decoded type is drawn from the schema (T-P5-12), by the process that draws.
  const draws = args.shard !== null || (args.jobs === 1 && args.zone === null && !args.zones)
  const functions = (draws ? await withSchemaDomains(schemas, selected, schemaDomains, join(root, CORPUS.sourceRoot), form.fileOf) : selected).map((f) => ({ ...f, modulePath: form.fileOf(f.modulePath) }))
  const runnable = functions.filter((f) => f.exported && f.refused === null)
  // From the whole corpus, not the `--only` selection: a replay runs exactly
  // the cases the full run gave that declaration.
  const casesPerFunction = profileCases(args.profile, args.cases, corpus.functions)
  // Every module of the `apps/` scope the run read, not only those of the `--only` selection: a replay and the full run
  // record the same list, and a combined report compares it per path with the modules `verify` covered.
  const options = {
    functions,
    modules: modules.map((m) => ({ path: m.path as string, tsirHash: moduleHash(m) })),
    codec: corpus.codec,
    literals: corpus.literals,
    oracle: { command: oracle, args: [], cwd: root },
    seed: args.seed,
    casesPerFunction,
    timeoutMs: args.timeoutMs,
    fullLimits: args.fullLimits,
    ...(notEs.length === 0 ? {} : { notEs: realFiles(join(root, CORPUS.sourceRoot), notEs) }),
    ...(form.sourcesRan === undefined ? {} : { sourcesRan: form.sourcesRan }),
    profile: args.profile,
    ...(args.verbose ? { log: (line: string) => console.error(`drt: ${line}`) } : {}),
  }
  if (args.shard !== null) {
    // A `--jobs` child: run one shard, write its report, print nothing. Its parent may kill it, and then removes the directory of `--out`.
    const out = resolve(root, args.out)
    mkdirSync(out, { recursive: true })
    keepCompileCacheIn(out)
    const part = await runDrt({ ...options, shard: args.shard, ...(shardZone === undefined ? {} : { zone: shardZone }) })
    writeFileSync(join(out, `${args.profile}.json`), `${JSON.stringify(part)}\n`)
    leaveExitCodeIn(join(out, SHARD_EXIT))
    return 0
  }
  if (args.zone === null && !args.zones) return await runAndReport(args, argv, root, options, { runnable: runnable.length, notExtracted }, pin, guard, null, resolve(root, args.out))
  let exit = 0
  for (const name of args.zones ? ZONES : [args.zone!]) {
    let zone: DrtZone
    try {
      zone = await zoneOf(name)
    } catch (error) {
      console.error(`drt: ${error instanceof Error ? error.message : String(error)}`)
      return 2
    }
    const code = await runAndReport(args, argv, root, options, { runnable: runnable.length, notExtracted }, pin, guard, zone, args.zones ? resolve(root, args.out, name) : resolve(root, args.out))
    if (code === 2) return 2
    exit = exitOfBoth(exit, code)
  }
  return exit
}

/** Why the run cannot be in the zone it asks for, or states none and needs one; `null`: it can (EL-COMP-007 §10). */
function zoneRefusal(args: DrtArgs, selected: readonly DrtFunction[], shardZone: DrtZone | undefined): string | null {
  if (args.zone === null && !args.zones) return zonelessProblem(selected, process.env, hostZoneName())
  if (!selected.some((f) => f.readsLocalTime === true)) return `${args.zones ? "--zones" : "--zone"}: the program reads no local time, so its run has no zone: run it without the option`
  return shardZone === undefined ? null : zoneProblem(shardZone, process.env)
}

/** One run in this process, or (`--jobs`, or a stated `zone`) in shard processes; its reports go to `out`. */
async function runAndReport(args: DrtArgs, argv: readonly string[], root: string, options: DrtOptions, functions: { readonly runnable: number; readonly notExtracted: number }, pin: DrtReport | null, guard: InterruptGuard, zone: DrtZone | null, out: string): Promise<number> {
  console.log(`drt: profile ${args.profile}, seed ${args.seed} (0x${args.seed.toString(16)}), ${options.casesPerFunction} cases per function, ${functions.runnable} functions, ${args.jobs} process(es), timeout ${args.timeoutMs} ms${zone === null ? "" : `, zone ${zone.name} (${zoneDataVersions()})`}`)
  const started = performance.now()
  let report: DrtReport
  if (args.jobs === 1 && zone === null) report = await runDrt(options)
  else {
    const merged = await runShards(args, argv, root, options.oracle.command, guard, zone)
    if (typeof merged === "string") {
      console.error(`drt: ${merged}`)
      return 2
    }
    report = merged
  }
  report = owed(report, args.only, functions.notExtracted)
  const seconds = (performance.now() - started) / 1000
  const floorMet = args.profile !== "nightly" || args.cases !== null || args.only.length > 0 || report.totals.cases >= NIGHTLY_MIN_TOTAL
  let unwritten: string | null = null
  try {
    mkdirSync(out, { recursive: true })
    writeFileSync(join(out, `${args.profile}.json`), `${JSON.stringify(report, null, 2)}\n`)
    writeFileSync(join(out, "divergences.json"), `${JSON.stringify({ format: "tsl-drt-divergences/0", profile: report.profile, seed: report.seed, divergences: report.divergences, harness: report.harness }, null, 2)}\n`)
  } catch (error) {
    // The findings are printed all the same.
    unwritten = error instanceof Error ? error.message : String(error)
  }
  let drift: OutsideDrift | null = null
  if (pin !== null) {
    const d = outsideDrift(pin, report)
    if (typeof d === "string") {
      console.error(`drt: --pin ${args.pin}: ${d}`)
      return 2
    }
    drift = d
  }
  printSummary(report, functions.notExtracted, floorMet, drift === null ? null : { file: args.pin!, drift })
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
  if (unwritten !== null) {
    console.error(`drt: THE REPORT WAS NOT WRITTEN to ${out}: ${unwritten}. The lines above are all there is of this run`)
    return 1
  }
  return exitOf(report, floorMet && (drift === null || pinHolds(drift)))
}

/** Removes a report of an earlier run, and gives the reason when it is still there. There is none below a file, and a folder is none: that no report can be written
 * there is said at the end, beside the findings. */
function removeEarlier(path: string): string | null {
  try {
    rmSync(path, { force: true })
    return null
  } catch (error) {
    return ["ENOTDIR", "ERR_FS_EISDIR"].includes((error as { readonly code?: string }).code ?? "") ? null : (error as Error).message
  }
}

/** The report with the verdict that the selection asks for (T-P6-411). A run without an exported function passes only when it is about
 * whole modules that export nothing: who names one declaration (`only`) asked for its comparison, and what the front end refused
 * (`notExtracted`; the manifest does not say whether it is exported) may have been owed one. */
export function owed(report: DrtReport, only: readonly string[], notExtracted: number): DrtReport {
  const asked = notExtracted > 0 || only.some((o) => o.includes("#"))
  return report.verdict === "pass" && report.totals.exported === 0 && asked ? { ...report, verdict: "nothing-compared" } : report
}

/** The exit code of a run in which nothing that was owed a comparison had one and nothing failed (T-P6-411): no agreement, no defect. */
export const NOTHING_COMPARED_EXIT = 3
/** The exit code of two zones: a failure in one outweighs a zone in which nothing was compared, and that a pass. */
export const exitOfBoth = (a: number, b: number): number => (a === 1 || b === 1 ? 1 : Math.max(a, b))
/** The exit code of one run; `held`: the case floor is met and the pin holds. */
export const exitOf = (report: Pick<DrtReport, "verdict">, held: boolean): number =>
  report.verdict === "fail" || !held ? 1 : report.verdict === "nothing-compared" ? NOTHING_COMPARED_EXIT : 0

/** Where a shard leaves its exit code when it cannot end with it (T-P6-292), beside its report. */
const SHARD_EXIT = "exit-code"
/** The exit code that a shard left in `out`; null when it left none, as every shard that was ended by something else. */
const leftExitCode = (out: string): number | null => {
  try {
    const m = /^(\d+)\n$/.exec(readFileSync(join(out, SHARD_EXIT), "utf8"))
    return m === null ? null : Number(m[1])
  } catch {
    return null
  }
}

type ShardSpawn = (command: string, args: readonly string[], options: { readonly cwd: string; readonly env: Readonly<Record<string, string | undefined>>; readonly stdio: readonly ["pipe", "pipe", "pipe"] }) => DrtChild

/** `--jobs N`: N child processes of this command, one shard of the modules
 * each (`--shard i/N`), their reports merged into the report one process
 * would have written (the per-declaration seeds make the partition
 * irrelevant to the result). A `zone` is the environment they start in (`TZ` and its offset table, which the oracle
 * inherits), never this process's: each shard derives the table again and refuses to run when it is not the one it got. */
async function runShards(args: DrtArgs, argv: readonly string[], root: string, oracle: string, guard: InterruptGuard, zone: DrtZone | null): Promise<DrtReport | string> {
  const tmp = mkdtempSync(join(tmpdir(), "tsl-drt-shards-"))
  // An interrupt kills the shard processes first (a terminal signals the whole group, a `kill` only this process;
  // SIGKILL, since all they leave is in the directory they write into), then removes that directory.
  const running = new Set<{ kill(signal: "SIGKILL"): boolean }>()
  guard.onInterrupt(() => {
    for (const child of running) child.kill("SIGKILL")
  })
  guard.track(tmp)
  try {
    const forwarded: string[] = []
    for (let i = 0; i < argv.length; i += 1) {
      const a = argv[i]!
      if (a === "--jobs" || a === "--out" || a === "--oracle" || a === "--root" || a === "--shard" || a === "--pin" || a === "--zone" || a === "--zones") i += 1
      else if (a !== "--bench" && a !== "--no-build") forwarded.push(a)
    }
    if (zone !== null) forwarded.push("--zone", zone.name)
    const env = zone === null ? process.env : { ...process.env, TZ: zone.name, [ZONE_ENV]: zone.table }
    const main = join(import.meta.dirname, "..", "main.ts")
    const children = Array.from({ length: args.jobs }, (_, i) => new Promise<string | null>((done) => {
      const out = join(tmp, String(i))
      const child = (spawn as unknown as ShardSpawn)(process.execPath, ["--experimental-strip-types", main, "drt", ...forwarded, "--root", root, "--oracle", oracle, "--no-build", "--out", out, "--shard", `${i}/${args.jobs}`], { cwd: root, env, stdio: ["pipe", "pipe", "pipe"] })
      running.add(child)
      helperStarted(child.pid)
      child.stdin.end()
      child.stdout.setEncoding("utf8")
      child.stdout.on("data", () => {})
      child.stderr.setEncoding("utf8")
      let errors = ""
      child.stderr.on("data", (chunk: string) => {
        errors += chunk
        if (args.verbose) console.error(chunk.trimEnd())
      })
      child.on("exit", () => {
        running.delete(child)
        helperEnded(child.pid)
      })
      // Not at its exit: the reason for its end can still be in the pipe then (T-P6-532).
      child.on("close", (status: number | null, signal: string | null) => {
        // Not asked by the signal: on Windows a process that ends itself has the exit code 1 and no signal.
        const code = leftExitCode(out) ?? status
        done(code === 0 ? null : `shard ${i}/${args.jobs} ${code === null ? `was ended by ${signal ?? "a signal"}` : `exited with ${code}`}: ${errors.slice(-2000)}`)
      })
    }))
    const failures = (await Promise.all(children)).filter((f): f is string => f !== null)
    if (failures.length > 0) return failures.join("\n")
    const parts: DrtReport[] = []
    for (let i = 0; i < args.jobs; i += 1) {
      try {
        parts.push(JSON.parse(readFileSync(join(tmp, String(i), `${args.profile}.json`), "utf8")) as DrtReport)
      } catch (failure) {
        return `shard ${i}/${args.jobs} ended without a whole report: ${failure instanceof Error ? failure.message : String(failure)}`
      }
    }
    return mergeReports(parts)
  } finally {
    removeTree(tmp)
  }
}

/** The `drt:` totals line. `totals.divergences` counts cases; a runner fault belongs to none, so it is counted
 * beside it (the gate fails on it all the same). */
export function summaryLine(report: DrtReport): string {
  const t = report.totals
  const runnerFaults = report.divergences.filter((d) => d.kind === "fault").length
  const pendingModules = report.warnings.filter(isObservabilityWarning).filter((w) => !w.startsWith("runner fault: ")).length
  return `drt: ${t.functions} functions, ${t.cases} cases: agree ${t.agree} (ok ${t.ok}, throw ${t.throw}${t.dropped === undefined ? "" : `; in ${t.dropped} of them a value at a void place was not compared`}), outside the model ${t.outOfModel} ${JSON.stringify(t.outside)}, divergences ${t.divergences}${runnerFaults === 0 ? "" : ` (+ ${runnerFaults} runner fault(s): module behaviour that belongs to no case, a record beside the counts)`}, flaky ${t.flaky}, harness ${t.harness}${pendingModules === 0 ? "" : ` (${pendingModules} module(s) still hold pending timers past the settle bound: later faults are not observable)`}${t.left === undefined ? "" : `, calls given and not compared ${leftOut(t.left)}`}${t.inexact === undefined ? "" : `, calls given and ${INEXACT} ${t.inexact}`}`
}

/** How many calls that somebody made were not compared, and why. */
/** What is said of a call whose copy lost a part of it (T-P6-831). */
const INEXACT = "compared on a copy that is not exactly the input"
const leftOut = (left: Readonly<Record<string, number>>): string => `${Object.values(left).reduce((n, x) => n + x, 0)} (${Object.entries(left).map(([why, n]) => `${n} ${why}`).join("; ")})`

/** The pin holds: no outside count rose, none may have risen unseen in a case that was cut short (T-P6-408), and the pin
 * is fresh (its modules' TSIR is the run's, T-P4-14). */
export const pinHolds = (drift: OutsideDrift): boolean => drift.rises.length === 0 && drift.undecided.length === 0 && drift.stale.length === 0

/** The outside pin's lines (EL-COMP-009 §8.6): what it held, each rise, each stale module, and the declarations it
 * could not hold. */
export function pinLines(file: string, drift: OutsideDrift): string[] {
  const lines = [`drt: outside pin ${file}: ${drift.compared} declaration(s) held to their pinned outside counts, ${drift.rises.length} rise(s), ${drift.stale.length} stale module(s), ${drift.unpinned.length} unpinned`]
  for (const r of drift.rises) lines.push(`drt: OUTSIDE DRIFT ${r.key}: ${r.reason} pinned ${r.pinned}, now ${r.now} (a model failure where the pinned run answered; re-pin only for a documented model change: regenerate ${file})`)
  for (const m of drift.stale) {
    const what = m.pinned === null ? "a module the pin does not have" : m.now === null ? "the pin has it, the run does not" : `its TSIR changed since the pin (pinned ${m.pinned.slice(0, 12)}, now ${m.now.slice(0, 12)})`
    lines.push(`drt: STALE PIN ${m.path}: ${what}; its declarations are not held: re-pin in this change (ts-lean drt --profile pr, then commit ${file})`)
  }
  for (const u of drift.undecided) lines.push(`drt: PIN NOT DECIDED ${u.key}: ${u.now} case(s) had no end and were stopped early, ${u.pinned} in the pinned run; one of them might have been outside the model for another reason, so the pin cannot hold. To decide, run it with the options of this run and --only ${u.key} --full-limits, which gives every case the full time`)
  for (const u of drift.loose) lines.push(`drt: pin ${u.key}: ${u.pinned} case(s) of the pinned run were stopped early (${u.now} now), so a rise of up to ${u.pinned} is not seen; pin a report made with --full-limits to hold it exactly`)
  for (const u of drift.unpinned) lines.push(`drt: unpinned: ${u.key}: ${u.why}`)
  return lines
}

function printSummary(report: DrtReport, notExtracted: number, floorMet: boolean, pinned: { readonly file: string; readonly drift: OutsideDrift } | null): void {
  console.log(summaryLine(report))
  const t = report.totals
  if (report.sourcesRan !== undefined) console.log(`drt: ${sourcesRanLine(report.sourcesRan)}`)
  for (const n of report.notRun) console.log(`drt: not run: ${n.key}: ${n.reason}`)
  for (const d of report.inputDomains ?? []) console.log(`drt: input domain ${d.decl} #${d.param}: drawn from ${d.drawn === "schema" ? d.schemaId : `its TSIR type (${d.schemaId} did not load)`}, ${d.cases} argument(s) checked by Schema.is, ${d.outside} outside`)
  if (report.blindSpots.includes(SCHEMA_BLIND_SPOT)) console.log(`drt: not shown: ${SCHEMA_BLIND_SPOT}`)
  for (const w of report.warnings) console.log(`drt: warning: ${w}`)
  for (const d of report.divergences) {
    console.log(`drt: DIVERGENCE ${d.key} [${d.kind}] ${d.status}, ${d.occurrences} case(s), first #${d.caseIndex} (function seed ${d.functionSeed}): ${d.detail}`)
    if (d.calledWith !== undefined) console.log(`drt:   the first input was called so: ${d.calledWith.join("; ")}`)
    if (d.shrinkEnded !== undefined) console.log(`drt:   ${d.shrinkEnded}`)
    if (d.minimal !== null) {
      console.log(`drt:   minimal input ${JSON.stringify(d.minimal.input)} after ${d.minimal.shrinks} shrink(s): ${d.minimal.detail}`)
      if (d.minimal.calledWith !== undefined) console.log(`drt:   called so: ${d.minimal.calledWith.join("; ")}`)
      console.log(`drt:   node: ${d.minimal.node}`)
      console.log(`drt:   lean: ${d.minimal.lean}`)
    }
    console.log(`drt:   replay: ${d.replay}`)
  }
  for (const h of report.harness.slice(0, 20)) console.log(`drt: HARNESS ${h.key} #${h.caseIndex}: ${h.detail}`)
  if (!floorMet) console.log(`drt: FAIL: the nightly profile needs at least ${NIGHTLY_MIN_TOTAL} cases, ran ${t.cases}`)
  if (pinned !== null) for (const line of pinLines(pinned.file, pinned.drift)) console.log(line)
  const drifted = pinned !== null && !pinHolds(pinned.drift)
  console.log(`drt: situations: ${Object.entries(t.situations).map(([s, { cases, outside }]) => `${s} ${cases} case(s), ${outside} outside the model`).join("; ")}`)
  for (const line of comparedLines(report, notExtracted)) console.log(line)
  console.log(verdictLine(report, floorMet && !drifted))
}

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

/** What the last line leaves out: what no case shows of a function that was compared (`notCompared`), the modules in which nothing was compared, for a run that compared something elsewhere, and how many
 * values and functions the front end refused (`notExtracted`), exported or not: they are in no number of the run. */
export function comparedLines(report: DrtReport, notExtracted = 0): string[] {
  const none = modulesNotCompared(report)
  const unseen = new Map<string, string[]>()
  for (const f of report.functions) for (const what of f.notCompared ?? []) unseen.set(what, [...(unseen.get(what) ?? []), f.key])
  return [
    ...report.functions.flatMap(({ key, given }) => (given?.left === undefined && given?.inexact === undefined ? [] : [`drt: of the calls given for ${key}, ${given.cases + (given.same ?? 0)} were compared${given.inexact === undefined ? "" : ` (${given.inexact} ${INEXACT})`}${given.left === undefined ? "" : ` and not compared were ${leftOut(given.left)}`}${given.cases + (given.same ?? 0) === 0 ? "; it was compared on drawn values only" : ""}`])),
    ...[...unseen].map(([what, keys]) => `drt: not compared in ${plural(keys.length, "function")}: ${what}: ${keys.join(", ")}`),
    ...(report.totals.compared === 0 || none.length === 0 ? [] : [`drt: nothing was compared with Node in ${plural(none.length, "module")}: ${none.join(", ")}`]),
    ...(notExtracted === 0 ? [] : [`drt: ${plural(notExtracted, "function or constant", "functions or constants")} refused by the front end, never compared and in no number here`]),
  ]
}

/** The last word of a run. It says how much was compared, because no divergence in what never ran is no agreement
 * (T-P6-411). `held`: as in {@link exitOf}. */
export function verdictLine(report: DrtReport, held: boolean): string {
  const { exported, compared } = report.totals
  const run = `(seed ${report.seed}${report.zone === undefined ? "" : `, zone ${report.zone}`})`
  const share = exported === 0 ? "no exported function was extracted" : `compared ${compared} of ${plural(exported, "extracted exported function")}`
  if (report.verdict === "fail" || !held) return `drt: FAIL: ${share} ${run}`
  if (report.verdict === "nothing-compared") return `drt: NOTHING COMPARED: ${exported === 0 ? share : `0 of ${plural(exported, "extracted exported function")} compared with Node`}, so this run says nothing about the translation ${run}`
  return `drt: ${exported === 0 ? "NOTHING TO COMPARE" : "PASS"}: ${share} ${run}`
}

/** Canonical CLI entry point (see main.ts dispatcher). */
export async function run(argv: readonly string[]): Promise<number> {
  try {
    return await runDrtCommand(argv)
  } finally {
    await leftEnded()
  }
}
