import { spawn as nodeSpawn } from "node:child_process"
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it, onTestFinished } from "vitest"
import { outputOf, ROW_OF_COMMANDS_MS } from "../../../tests/support/run-command.mjs"
import { analyze, analyzed, CLI, ENV, existsSync, fakeLake, LEAN_REPLAY, NAMES_NOTHING, NODE, once, PROCESSOR_MS, removeTemp, REPO, runCli, tmp } from "./support/lean-replay.ts"
import type { Report } from "./support/lean-replay.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("tsl-oracle")

/* See `analyze-lean-replay.test.ts`: the build of the oracle that fails, hangs or is interrupted, with a `lake` that is none. */

removeTemp()

/** A repository as far as a stand-in for lake asks for it. */
const repository = (): string => {
  const root = mkdtempSync(join(tmpdir(), "tslean-lean-replay-"))
  for (const file of ["lakefile.toml", "lean-toolchain"]) writeFileSync(join(root, file), readFileSync(join(REPO, file), "utf8"))
  return root
}
/** The `--root` of the rows here, but for the one about its default. Even a build that makes nothing in the repository waits for one that is just writing there, and that one may be of the gate. */
const APART = repository()
afterAll(() => rmSync(APART, { recursive: true, force: true }))

describe("the oracle of --project and --bench is built from the analyzed program, once, lazily, timed apart (T-RUN-04)", { timeout: ROW_OF_COMMANDS_MS }, () => {
  const project = ["--project", join(LEAN_REPLAY, "tsconfig.json"), "--root", APART]
  /** A private TMPDIR for the CLI under test: what it leaves there is what the run leaked. */
  const privateTmp = (): string => tmp()
  const leftBehind = (dir: string): string[] => readdirSync(dir).filter((n) => n.startsWith("tslean-analyze-") || n.startsWith("tslean-bench-"))
  /** The project and the bench, each with an oracle that does not build; `left` is what the run left in its temporary folder. */
  const failing = () => {
    const lake = fakeLake(tmp(), 'echo "error: $PWD/TsLeanProject/Oracle.lean: boom"; exit 1')
    const home = privateTmp()
    const run = analyze([...project, "--bench"], { TSL_LAKE: lake, TMPDIR: home })
    return { ...run, left: leftBehind(home) }
  }

  it("a failing oracle build is `skipped: oracle unavailable: <first error>` on every row of the project and of the bench; exit 0, report written, verdicts as with the Lean side off", () => {
    const r = once("a failing build", failing)
    const off = analyzed(...project, "--bench", "--lean-replay", "off")
    expect(r.code).toBe(0)
    const rows = r.report.functions.filter((x) => x.verdict === "REFUTED")
    expect(rows).toHaveLength(2)
    for (const row of rows) expect(row.lean).toEqual({ k: "skipped", reason: "oracle unavailable: lake build tsl-oracle failed (exit 1): - error: <workspace>/TsLeanProject/Oracle.lean: boom" })
    const bench = (r.report as unknown as { bench: { entries: Array<{ bug: string; verdict: string; lean: { k: string; reason?: string } }> } }).bench
    expect(bench.entries).toHaveLength(4)
    expect(r.stdout).toContain("\nanalyze: bench: LEAN WAS NOT COMPARED on 4 of 4 counterexamples.")
    for (const entry of bench.entries) {
      expect(entry.verdict).toBe("REFUTED")
      expect(entry.lean).toEqual({ k: "skipped", reason: "oracle unavailable: lake build tsl-oracle failed (exit 1): - error: <workspace>/TsLeanProject/Oracle.lean: boom" })
    }
    // No scratch path in the report: it is a pure function of the corpus and the flags.
    expect(JSON.stringify(r.report)).not.toMatch(/tslean-(?:bench|analyze)-/)
    const strip = (rep: Report) => JSON.stringify(rep, (k, v: unknown) => (k === "lean" || k === "findings" || k === "leanSkipped" || k === "leanOutcomes" ? undefined : v))
    expect(strip(r.report)).toBe(strip(off.report))
    const again = failing()
    expect(JSON.stringify(again.report)).toBe(JSON.stringify(r.report))
  })

  it("the one-time build is `oracleBuildMs` beside the median and outside every function's and entry's time", () => {
    // `lake env lean --version` takes 4 s: the whole build step of the run, project (once) and bench (once, its own).
    const lake = fakeLake(tmp(), "exit 1", 4)
    const r = analyze([...project, "--bench"], { TSL_LAKE: lake, TMPDIR: privateTmp() })
    expect(r.code).toBe(0)
    const timings = r.timings as { oracleBuildMs: number; functions: Array<{ ms: number }>; bench: { oracleBuildMs: number; entries: Array<{ bug: string; ms: number }>; medianMs: number; confirmedCount: number } }
    expect(timings.oracleBuildMs).toBeGreaterThanOrEqual(4000)
    expect(timings.bench.oracleBuildMs).toBeGreaterThanOrEqual(4000)
    // Without the exclusion the first function and the first entry (which trigger the lazy builds) would each include 4 s.
    for (const f of timings.functions) expect(f.ms).toBeLessThan(3500)
    for (const e of timings.bench.entries) expect(e.ms).toBeLessThan(3500)
    expect(timings.bench.medianMs).toBeLessThan(3500)
    expect(timings.bench.confirmedCount).toBe(4)
    // The report itself carries no time.
    expect(JSON.stringify(r.report)).not.toContain("oracleBuildMs")
  })

  it("--lean-replay off builds nothing and creates no workspace; a run whose analysis never reaches replay builds nothing either", () => {
    const lake = fakeLake(tmp(), "exit 1", 4)
    const home = privateTmp()
    const off = analyze([...project, "--bench", "--lean-replay", "off"], { TSL_LAKE: lake, TMPDIR: home })
    expect(off.code).toBe(0)
    expect(off.timings).not.toHaveProperty("oracleBuildMs")
    expect((off.timings as { bench: Record<string, unknown> }).bench).not.toHaveProperty("oracleBuildMs")
    expect(leftBehind(home)).toEqual([])
    // A project with no counterexample: nothing reaches replay, so nothing is built (and no workspace is made).
    const ok = tmp()
    mkdirSync(join(ok, "src"))
    writeFileSync(join(ok, "tsconfig.json"), readFileSync(join(LEAN_REPLAY, "tsconfig.json"), "utf8"))
    writeFileSync(join(ok, "src/m.ts"), "//@ ensures __result === x\nexport function same(x: boolean): boolean { return x }\n")
    const none = analyze(["--project", join(ok, "tsconfig.json")], { TSL_LAKE: lake, TMPDIR: home })
    expect(none.code).toBe(0)
    expect(none.report.functions.filter((x) => x.verdict === "REFUTED")).toEqual([])
    expect(none.timings).not.toHaveProperty("oracleBuildMs")
    expect(leftBehind(home)).toEqual([])
  })

  it("the generated workspace is removed when the run ends, unless --keep-workspace (stdout names it; it holds the generated lakefile with the oracle stanza and the translated program)", () => {
    const a = once("a failing build", failing)
    expect(a.code).toBe(0)
    expect(a.stdout).not.toContain("oracle workspace kept")
    expect(a.left).toEqual([])
    const lake = fakeLake(tmp(), "exit 1")
    const home = privateTmp()
    const b = analyze([...project, "--bench", "--keep-workspace"], { TSL_LAKE: lake, TMPDIR: home })
    expect(b.code).toBe(0)
    const left = leftBehind(home).filter((n) => n.startsWith("tslean-analyze-"))
    expect(left).toHaveLength(1)
    const dir = join(home, left[0]!)
    expect(b.stdout).toContain(`analyze: oracle workspace kept: ${dir}`)
    expect(readFileSync(join(dir, "lakefile.toml"), "utf8")).toContain('[[lean_exe]]\nname = "tsl-oracle"\nroot = "TsLeanProject.Oracle"\n')
    expect(existsSync(join(dir, "TsLeanProject/Oracle.lean"))).toBe(true)
    expect(existsSync(join(dir, "TsLeanProject/Src/M.lean"))).toBe(true)
    // The report does not name it.
    expect(JSON.stringify(b.report)).not.toContain(dir)
    // The bench workspace is kept the same way; the scratch directory of its modules is not.
    expect(leftBehind(home).filter((n) => n.startsWith("tslean-bench-"))).toHaveLength(1)
    expect(b.stdout).toMatch(/analyze: oracle workspace kept: .*tslean-bench-/)
  })
})

// A row of a stand-in waited 100 s for a build of the gate in the same worktree, and was red. The repository here is a folder of its own, so that the rows wait for nobody either.
// Only on Linux does a build take these locks.
describe.runIf(existsSync("/proc/locks"))("analyze beside a build that holds the repository which the generated workspace requires", { timeout: 120000 }, () => {
  interface Stream {
    on(event: "data", listener: (chunk: unknown) => void): void
  }
  interface Child {
    readonly stdin: { end(): void }
    readonly stdout: Stream
    readonly stderr: Stream
    kill(signal: string): boolean
    on(event: "exit", listener: (code: number | null) => void): void
  }
  const spawn = nodeSpawn as unknown as (command: string, args: readonly string[], options: { readonly env?: Record<string, string | undefined>; readonly stdio: readonly ("pipe" | "ignore")[] }) => Child
  /** Such a repository, whose lock somebody holds until `free`. */
  const held = async (): Promise<{ readonly root: string; readonly free: () => void }> => {
    const root = repository()
    onTestFinished(() => rmSync(root, { recursive: true, force: true }))
    const holder = spawn("flock", ["--no-fork", root, "sh", "-c", "echo held; exec cat"], { stdio: ["pipe", "pipe", "ignore"] })
    await new Promise((resolve) => holder.stdout.on("data", resolve))
    return { root, free: () => holder.stdin.end() }
  }
  const started = (root: string, missing?: string) => {
    const out = join(tmp(), "a.json")
    const lake = fakeLake(tmp(), 'echo "error: no"; exit 1', 0, missing)
    const child = spawn(NODE, ["--experimental-strip-types", CLI, "analyze", "--project", join(LEAN_REPLAY, "tsconfig.json"), "--root", root, "--out", out], { env: { ...ENV, TSL_LAKE: lake, TMPDIR: tmp() }, stdio: ["ignore", "ignore", "pipe"] })
    const waits = new Promise<"waits">((resolve) => {
      let said = ""
      child.stderr.on("data", (more: unknown) => void ((said += String(more)).includes(`has waited 10 s for another build in ${root}`) && resolve("waits")))
    })
    const reasons = new Promise<readonly unknown[]>((resolve, reject) => child.on("exit", (code) => {
      if (code !== 0) reject(new Error(`analyze ended with ${code}`))
      else resolve((JSON.parse(readFileSync(out, "utf8")) as Report).functions.filter((row) => row.verdict === "REFUTED").map((row) => row.lean?.reason))
    }))
    // A row that is red before it awaits them ends the child, and that is no error of its own.
    reasons.catch(() => {})
    return { child, waits, reasons }
  }
  const FAILED = Array<string>(2).fill("oracle unavailable: lake build tsl-oracle failed (exit 1): - error: no")

  it.each([
    ["only modules of the workspace are missing: it is built without a wait", undefined, false],
    ["lake names nothing that is missing: it waits, and is built when the other build has ended", NAMES_NOTHING, true],
  ])("%s", async (_, missing, isToWait) => {
    const { root, free } = await held()
    const { child, waits, reasons } = started(root, missing)
    try {
      expect(await Promise.race([waits, reasons])).toEqual(isToWait ? "waits" : FAILED)
      free()
      expect(await reasons).toEqual(FAILED)
    } finally {
      free()
      child.kill("SIGKILL")
    }
  })
})

/* T-RUN-09 (C06.9): the oracle build of `analyze` is bounded and interruptible. */

/** A hanging `lake build` for `fakeLake`: records its pid and its child's in `pids`, then waits (ignoring SIGTERM when asked). */
const hangBody = (pids: string, ignoreTerm = false): string => `${ignoreTerm ? "trap '' TERM\n" : ""}echo $$ >> ${pids}\nsleep 1000 &\necho $! >> ${pids}\nwait`
const pidsOf = (path: string): number[] => readFileSync(path, "utf8").split("\n").filter((l) => l !== "").map(Number)
const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
/** Waits (up to 10 s) for the process to be gone: a killed process stays visible to `kill(pid, 0)` until its parent reaps it. */
const gone = async (pid: number): Promise<boolean> => {
  for (let i = 0; i < 100 && alive(pid); i += 1) await new Promise((r) => setTimeout(r, 100))
  return !alive(pid)
}
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const waitFor = async (what: string, ready: () => boolean, ms = 120000): Promise<void> => {
  for (let waited = 0; !ready(); waited += 100) {
    if (waited > ms) throw new Error(`timed out waiting for ${what}`)
    await sleep(100)
  }
}

describe("analyze: a hung oracle build is `oracle build timed out after <N>s`, exit as for any unavailable oracle (T-RUN-09)", { timeout: ROW_OF_COMMANDS_MS }, () => {
  const project = ["--project", join(LEAN_REPLAY, "tsconfig.json"), "--root", APART]
  const leftBehind = (dir: string): string[] => readdirSync(dir).filter((n) => n.startsWith("tslean-analyze-") || n.startsWith("tslean-bench-"))
  const TIMED_OUT = "oracle unavailable: oracle build timed out after 1s"

  it("--oracle-build-timeout: every Lean side of the project and of the bench is skipped with the reason; lake is killed; the verdicts, workspace cleanup and report bytes are those of any other unavailable oracle", async () => {
    const dir = tmp()
    const pids = join(dir, "pids")
    const lake = fakeLake(dir, hangBody(pids, true))
    const home = tmp()
    const r = analyze([...project, "--bench", "--oracle-build-timeout", "1"], { TSL_LAKE: lake, TMPDIR: home })
    const off = analyzed(...project, "--bench", "--lean-replay", "off")
    expect(r.code).toBe(0)
    const rows = r.report.functions.filter((x) => x.verdict === "REFUTED")
    expect(rows).toHaveLength(2)
    for (const row of rows) expect(row.lean).toEqual({ k: "skipped", reason: TIMED_OUT })
    const bench = (r.report as unknown as { bench: { entries: Array<{ verdict: string; lean: { k: string; reason?: string } }> } }).bench
    expect(bench.entries).toHaveLength(4)
    for (const entry of bench.entries) expect(entry.lean).toEqual({ k: "skipped", reason: TIMED_OUT })
    expect(r.report.summary).toMatchObject({ leanSkipped: { "oracle unavailable": rows.length } })
    // Two builds ran (the project's and the bench's), each with its own lake and child; none survives; no workspace is left.
    const all = pidsOf(pids)
    expect(all).toHaveLength(4)
    for (const pid of all) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
    expect(leftBehind(home)).toEqual([])
    // The verdicts are those of a run with the Lean side off, and a second run writes the same bytes.
    const strip = (rep: Report) => JSON.stringify(rep, (k, v: unknown) => (k === "lean" || k === "findings" || k === "leanSkipped" || k === "leanOutcomes" ? undefined : v))
    expect(strip(r.report)).toBe(strip(off.report))
    const again = analyze([...project, "--bench", "--oracle-build-timeout", "1"], { TSL_LAKE: lake, TMPDIR: tmp() })
    expect(JSON.stringify(again.report)).toBe(JSON.stringify(r.report))
  })

  it("TSL_ORACLE_BUILD_TIMEOUT is the same bound; the flag wins over it; a bad value of either is a usage error (exit 2, nothing written)", () => {
    const lake = fakeLake(tmp(), hangBody(join(tmp(), "pids")))
    const viaEnv = analyze(project, { TSL_LAKE: lake, TSL_ORACLE_BUILD_TIMEOUT: "1", TMPDIR: tmp() })
    expect(viaEnv.code).toBe(0)
    for (const row of viaEnv.report.functions.filter((x) => x.verdict === "REFUTED")) expect(row.lean).toEqual({ k: "skipped", reason: TIMED_OUT })
    const flagWins = analyze([...project, "--oracle-build-timeout", "1"], { TSL_LAKE: lake, TSL_ORACLE_BUILD_TIMEOUT: "nonsense", TMPDIR: tmp() })
    expect(flagWins.code).toBe(0)
    const badEnv = runCli(["analyze", ...project, "--out", join(tmp(), "a.json")], { TSL_ORACLE_BUILD_TIMEOUT: "soon" })
    expect(badEnv.code).toBe(2)
    expect(badEnv.stderr).toContain("TSL_ORACLE_BUILD_TIMEOUT must be a positive number of seconds")
    for (const bad of ["0", "abc", "-3"]) {
      const out = join(tmp(), "a.json")
      const r = runCli(["analyze", ...project, "--oracle-build-timeout", bad, "--out", out])
      expect(r.code, bad).toBe(2)
      expect(r.stderr, bad).toContain("--oracle-build-timeout needs a positive number of seconds")
      expect(existsSync(out)).toBe(false)
    }
  })
})

describe("analyze: SIGINT and SIGTERM remove the run's workspaces and end the process with the signal (T-RUN-09)", { timeout: 240000 }, () => {
  const project = ["--project", join(LEAN_REPLAY, "tsconfig.json"), "--root", APART]
  const leftBehind = (dir: string): string[] => readdirSync(dir).filter((n) => n.startsWith("tslean-analyze-") || n.startsWith("tslean-bench-"))
  interface Child {
    readonly pid?: number
    kill(signal: string): boolean
    on(event: "exit", listener: (code: number | null, signal: string | null) => void): void
  }
  const spawn = nodeSpawn as unknown as (command: string, args: readonly string[], options: { readonly env: Record<string, string | undefined>; readonly stdio: "ignore" }) => Child

  /** Starts `analyze` with a hanging fake lake, waits until the lake is building, sends `signal`, and returns how it ended. */
  async function interrupted(signal: "SIGINT" | "SIGTERM", extra: string[] = []): Promise<{ code: number | null; signal: string | null; home: string; pids: number[]; out: string }> {
    const dir = tmp()
    const pids = join(dir, "pids")
    const lake = fakeLake(dir, hangBody(pids, true))
    const home = tmp()
    const out = join(tmp(), "a.json")
    const child = spawn(NODE, ["--experimental-strip-types", CLI, "analyze", ...project, "--bench", ...extra, "--out", out], { env: { ...ENV, TSL_LAKE: lake, TMPDIR: home }, stdio: "ignore" })
    const ended = new Promise<{ code: number | null; signal: string | null }>((resolveEnd) => child.on("exit", (code, sig) => resolveEnd({ code, signal: sig })))
    // The build has started when the fake lake recorded its child: a workspace exists and lake is hanging in it.
    await waitFor("the hanging lake to start", () => existsSync(pids) && pidsOf(pids).length >= 2 && leftBehind(home).length > 0)
    child.kill(signal)
    const end = await Promise.race([ended, sleep(60000).then(() => "hung" as const)])
    if (end === "hung") {
      child.kill("SIGKILL")
      throw new Error(`analyze did not end within 60 s of ${signal}`)
    }
    return { ...end, home, pids: pidsOf(pids), out }
  }

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    it(`${signal} while lake hangs: the tslean-* directory is gone, lake and its child are killed, the process ends by ${signal}, no report is written`, async () => {
      const r = await interrupted(signal)
      expect(r.signal).toBe(signal)
      expect(r.code).toBeNull()
      expect(leftBehind(r.home)).toEqual([])
      for (const pid of r.pids) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
      expect(existsSync(r.out)).toBe(false)
    })
  }

  it("--keep-workspace still keeps the generated workspace on SIGINT (the scratch dir of the bench is removed); the signal is still the exit status", async () => {
    const r = await interrupted("SIGINT", ["--keep-workspace"])
    expect(r.signal).toBe("SIGINT")
    const left = leftBehind(r.home)
    expect(left.filter((n) => n.startsWith("tslean-analyze-"))).toHaveLength(1)
    expect(left.filter((n) => n.startsWith("tslean-bench-"))).toHaveLength(0)
    for (const pid of r.pids) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
  })
})

describe("analyze: an interrupt after the program oracle is settled still cleans up (T-RUN-09, reviewer)", { timeout: 240000 }, () => {
  const project = ["--project", join(LEAN_REPLAY, "tsconfig.json"), "--root", APART]
  const leftBehind = (dir: string): string[] => readdirSync(dir).filter((n) => n.startsWith("tslean-analyze-") || n.startsWith("tslean-bench-"))
  const start = (args: string[], env: Record<string, string>): { readonly child: { kill(signal: string): boolean }; readonly ended: Promise<{ code: number | null; signal: string | null }> } => {
    interface Child {
      kill(signal: string): boolean
      on(event: "exit", listener: (code: number | null, signal: string | null) => void): void
    }
    const spawn = nodeSpawn as unknown as (command: string, args: readonly string[], options: { readonly env: Record<string, string | undefined>; readonly stdio: "ignore" }) => Child
    const child = spawn(NODE, ["--experimental-strip-types", CLI, "analyze", ...args], { env: { ...ENV, ...env }, stdio: "ignore" })
    return { child, ended: new Promise((resolveEnd) => child.on("exit", (code, signal) => resolveEnd({ code, signal }))) }
  }

  it("SIGINT while the BENCH oracle build hangs (the program oracle already failed): the bench scratch directory and workspace are gone, lake is killed", async () => {
    const dir = tmp()
    const pids = join(dir, "pids")
    const count = join(dir, "count")
    // The first `lake build` (the program's) fails at once; the second (the bench's) hangs, under the lock of its workspace.
    const lake = fakeLake(dir, `n=$(cat ${count} 2>/dev/null || echo 0)\necho $((n + 1)) > ${count}\nif [ "$n" = "0" ]; then echo "error: first build fails"; exit 1; fi\n${hangBody(pids, true)}`)
    const home = tmp()
    const { child, ended } = start([...project, "--bench", "--out", join(tmp(), "a.json")], { TSL_LAKE: lake, TMPDIR: home })
    try {
      await waitFor("the bench build to hang", () => existsSync(pids) && pidsOf(pids).length >= 2 && leftBehind(home).filter((n) => n.startsWith("tslean-bench-")).length >= 2)
    } catch (error) {
      child.kill("SIGKILL")
      throw error
    }
    child.kill("SIGINT")
    const end = await Promise.race([ended, sleep(60000).then(() => "hung" as const)])
    if (end === "hung") {
      child.kill("SIGKILL")
      throw new Error("analyze did not end within 60 s of SIGINT")
    }
    expect(end.signal).toBe("SIGINT")
    expect(leftBehind(home)).toEqual([])
    for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
  })

  it("SIGINT while an --oracle process is answering: the replay target is closed first, the oracle process is gone, the process ends by the signal", async () => {
    const dir = tmp()
    const pid = join(dir, "oracle.pid")
    const oracle = join(dir, "hanging-oracle.sh")
    writeFileSync(oracle, `#!/bin/sh\necho $$ > ${pid}\nexec sleep 1000\n`)
    chmodSync(oracle, 0o755)
    const { child, ended } = start([...project, "--oracle", oracle, "--out", join(tmp(), "a.json")], { TMPDIR: tmp() })
    await waitFor("the oracle process to start", () => existsSync(pid) && readFileSync(pid, "utf8").trim() !== "")
    const oraclePid = Number(readFileSync(pid, "utf8").trim())
    await sleep(500)
    child.kill("SIGINT")
    const end = await Promise.race([ended, sleep(60000).then(() => "hung" as const)])
    if (end === "hung") {
      child.kill("SIGKILL")
      process.kill(oraclePid, "SIGKILL")
      throw new Error("analyze did not end within 60 s of SIGINT")
    }
    expect(end.signal).toBe("SIGINT")
    const oracleGone = await gone(oraclePid)
    if (!oracleGone) process.kill(oraclePid, "SIGKILL")
    expect(oracleGone, "the oracle process outlived the interrupted run").toBe(true)
  })
})

describe("analyze: `--root` defaults to the repository holding the lakefile above the working directory (T-RUN-09)", { timeout: ROW_OF_COMMANDS_MS }, () => {
  const project = ["--project", join(LEAN_REPLAY, "tsconfig.json")]
  it("run from a subdirectory of the repository, the generated workspace requires the repository; `--root` still wins", () => {
    const dir = tmp()
    const lake = fakeLake(dir, "exit 1")
    const out = join(tmp(), "a.json")
    const sub = join(REPO, "packages/cli")
    const home = tmp()
    const run = (args: string[]): void => void outputOf(NODE, ["--experimental-strip-types", CLI, "analyze", ...project, "--out", out, "--keep-workspace", ...args], { cwd: sub, env: { ...ENV, TSL_LAKE: lake, TMPDIR: home }, processorMs: PROCESSOR_MS })
    run([])
    const workspace = readdirSync(home).filter((n) => n.startsWith("tslean-analyze-"))
    expect(workspace).toHaveLength(1)
    // The default root is the repository (the nearest ancestor of packages/cli with a lakefile), not the working directory.
    expect(readFileSync(join(home, workspace[0]!, "lakefile.toml"), "utf8")).toContain(REPO)
    const report = JSON.parse(readFileSync(out, "utf8")) as Report
    expect(JSON.stringify(report)).not.toContain("has no lakefile.toml")
    // A root that is not the repository is named, with the flag, as the reason on every Lean side.
    const elsewhere = tmp()
    run(["--root", elsewhere])
    const refused = JSON.parse(readFileSync(out, "utf8")) as Report
    for (const row of refused.functions.filter((x) => x.verdict === "REFUTED")) expect(row.lean).toEqual({ k: "skipped", reason: `oracle unavailable: --root ${elsewhere} has no lakefile.toml (it must be this repository, which provides TsLean)` })
  })
})
