import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { outputOf, runCommand } from "../../../tests/support/run-command.mjs"
import { corpusOracle, corpusOracleAsync, oracleBuildTimeoutSeconds, parseOracleBuildTimeout, ORACLE_BUILD_TIMEOUT_SECONDS } from "../src/pipeline/drt-corpus.ts"
import { buildProgramOracle, defaultRepositoryRoot, processProgramOracle, processProgramOracleAsync, unavailableBecause } from "../src/pipeline/oracle-build.ts"
import { LeanToolchainError, LeanToolchainTimeout, processToolchain, resolveLake, toolchainVersion } from "../src/lean/index.ts"
import { SCENARIO_FORMAT, recordedToolchain } from "../src/lean/recording.ts"
import type { LeanRun, LeanToolchain } from "../src/lean/index.ts"
import type { LeanScenario, RecordedCall } from "../src/lean/recording.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { repositoryWithProgram, withLean } from "./support/fake-lake.ts"
import { PROJECT_TSCONFIG, exists } from "./support/verify-run.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

const recordedTsir = recordings(import.meta.url)

/* T-RUN-04 (D-06 Decision 6, D-07): `buildProgramOracle` translates a program, writes it with its oracle files into a
 * generated workspace (the `tsl-oracle` stanza written by `prepareWorkspace`) and builds it through the Lean toolchain
 * seam. The recorded adapter (T-PIPE-03) shows the exact port calls without Lean; one test builds the real oracle and
 * asks it. */

const REPO = resolve(import.meta.dirname, "../../..")

const existsSync = (path: string): boolean => {
  try {
    readFileSync(path, "utf8")
    return true
  } catch {
    return false
  }
}

const ENV = (globalThis as unknown as { readonly process: { env: Record<string, string | undefined> } }).process.env

const scratch: string[] = []
const temp = (prefix = "tsl-oracle-build-"): string => {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  scratch.push(dir)
  return dir
}
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

/** A two-module program: `b` imports `a`. */
const SOURCES: Readonly<Record<string, string>> = {
  "src/a.ts": "export function inc(x: number): number { return x + 1 }\n",
  "src/b.ts": 'import { inc } from "./a"\nexport function twice(x: number): number { return inc(inc(x)) }\n',
}
let modules: readonly TsirModule[] = []
beforeAll(async () => {
  const project = temp("tsl-oracle-build-project-")
  mkdirSync(join(project, "src"))
  writeFileSync(join(project, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./src/**/*.ts"] }))
  for (const [path, text] of Object.entries(SOURCES)) writeFileSync(join(project, path), text)
  modules = (await recordedTsir(join(project, "tsconfig.json"), { root: project })).program.modules
}, 120000)

/** A repository stand-in: the Lake package `effect-lean` providing `TsLean`, pinned to Lean 4.34.0. */
const fakeRepository = (): string => {
  const repo = temp("tsl-oracle-build-repo-")
  writeFileSync(join(repo, "lean-toolchain"), "leanprover/lean4:v4.34.0\n")
  writeFileSync(join(repo, "lakefile.toml"), 'name = "effect-lean"\n\n[[lean_lib]]\nname = "TsLean"\nsrcDir = "lean"\n')
  return repo
}

const RUN_OK: LeanRun = { exit: 0, diagnostics: [], lines: ["Build completed successfully."] }
const VERSION = "Lean (version 4.34.0, arm64-apple-darwin, commit 000000000000, Release)"
const scenario = (calls: readonly RecordedCall[]): LeanScenario => ({ format: SCENARIO_FORMAT, name: "oracle-build", description: "a program oracle build", driver: "none", args: null, toolchain: "leanprover/lean4:v4.34.0\n", files: {}, calls })
/** The recorded adapter, and the calls it was asked (in order). */
const recorded = (dir: string, calls: readonly RecordedCall[]): { readonly tc: LeanToolchain; readonly asked: string[] } => {
  const inner = recordedToolchain(scenario(calls), dir, { repo: REPO })
  const asked: string[] = []
  return {
    asked,
    tc: {
      id: inner.id,
      build: (workspace, targets) => (asked.push(`build ${targets.join(" ")}`), inner.build(workspace, targets)),
      elaborate: (workspace, program) => (asked.push(`elaborate ${program.name}`), inner.elaborate(workspace, program)),
      inspect: (workspace, program) => (asked.push(`inspect ${program.name}`), inner.inspect(workspace, program)),
      version: (workspace) => (asked.push("version"), inner.version(workspace)),
    },
  }
}

describe("buildProgramOracle through the recorded toolchain (no Lean)", () => {
  it("translates the program, writes the module and oracle files and the oracle stanza, and builds `tsl-oracle` once", () => {
    const repository = fakeRepository()
    const dir = temp()
    const { tc, asked } = recorded(dir, [
      { op: "version", workspace: ".", result: VERSION },
      { op: "build", workspace: ".", targets: ["tsl-oracle"], result: RUN_OK },
    ])
    const built = buildProgramOracle(tc, { modules, repository }, dir)
    expect(built).toEqual({ command: join(dir, ".lake/build/bin/tsl-oracle"), args: [], cwd: dir })
    // The version check, then ONE build of the one target.
    expect(asked).toEqual(["version", "build tsl-oracle"])
    // The generated lakefile: the repository requirement, the library, and the oracle executable of the project's root.
    const lakefile = readFileSync(join(dir, "lakefile.toml"), "utf8")
    expect(lakefile.split("\n")[0]).toBe("# Generated by `ts-lean verify --project` (T-P2-43); do not edit.")
    expect(lakefile).toContain(`[[require]]\nname = "effect-lean"\npath = ${JSON.stringify(repository)}\n`)
    expect(lakefile).toContain('[[lean_lib]]\nname = "TsLeanProject"\nsrcDir = "."\n')
    expect(lakefile).toContain('\n[[lean_exe]]\nname = "tsl-oracle"\nroot = "TsLeanProject.Oracle"\n')
    expect(readFileSync(join(dir, "lean-toolchain"), "utf8")).toBe("leanprover/lean4:v4.34.0\n")
    // The translated tree: the root module importing every module, one Lean module per TS module, and the oracle.
    expect(existsSync(join(dir, "TsLeanProject.lean"))).toBe(true)
    const root = readFileSync(join(dir, "TsLeanProject.lean"), "utf8")
    expect(root).toContain("import TsLeanProject.Src.A")
    expect(root).toContain("import TsLeanProject.Src.B")
    const oracle = readFileSync(join(dir, "TsLeanProject/Oracle.lean"), "utf8")
    expect(oracle).toContain("import TsLeanProject.Src.A.Oracle")
    expect(oracle).toContain("import TsLeanProject.Src.B.Oracle")
    expect(oracle).toContain("namespace TsLeanProject.Oracle")
    expect(existsSync(join(dir, "TsLeanProject/Src/A.lean"))).toBe(true)
    expect(existsSync(join(dir, "TsLeanProject/Src/B.lean"))).toBe(true)
  })

  it("a failing Lean build is `unavailable` with the first error, never a throw", () => {
    const repository = fakeRepository()
    const dir = temp()
    const failing: LeanRun = {
      exit: 1,
      diagnostics: [
        { file: "TsLeanProject/Src/B.lean", line: 7, column: 3, severity: "error", message: "unknown identifier 'x'" },
        { file: "TsLeanProject/Src/A.lean", line: 2, column: 1, severity: "error", message: "second error" },
      ],
      lines: ["error: build failed"],
    }
    const { tc } = recorded(dir, [
      { op: "version", workspace: ".", result: VERSION },
      { op: "build", workspace: ".", targets: ["tsl-oracle"], result: failing },
    ])
    const built = buildProgramOracle(tc, { modules, repository }, dir)
    expect(built).toEqual({ unavailable: "oracle unavailable: lake build tsl-oracle failed (exit 1): - error: TsLeanProject/Src/B.lean:7:3: unknown identifier 'x'" })
  })

  it("a Lean that ran out of memory is the first thing said, before the warnings of the libraries (T-P6-448)", () => {
    const dir = temp()
    const repository = fakeRepository()
    const starved: LeanRun = {
      exit: 1,
      diagnostics: [{ file: "lean/TsLean/String.lean", line: 55, column: 2, severity: "warning", message: "a warning" }],
      lines: ["✖ [35/37] Building TsLeanProject.Src.B (99s)", "error: Lean exited with code 137", "Some required targets logged failures:", "- TsLeanProject.Src.B", "error: build failed"],
    }
    const { tc } = recorded(dir, [
      { op: "version", workspace: ".", result: VERSION },
      { op: "build", workspace: ".", targets: ["tsl-oracle"], result: starved },
    ])
    expect(buildProgramOracle(tc, { modules, repository }, dir)).toEqual({ unavailable: "oracle unavailable: lake build tsl-oracle failed (exit 1): - TsLeanProject.Src.B was not built: Lean exited with code 137: it was killed, as the system does when the memory of the machine or of the run is used up" })
  })

  it("what Lean gave up on is left out and the oracle is built without it; the same answer twice ends it (T-P6-448)", () => {
    const repository = fakeRepository()
    /** A Lean that gives up at the body of `twice`, `times` times. */
    const giving = (dir: string, times: number): { readonly tc: LeanToolchain; readonly builds: string[] } => {
      const builds: string[] = []
      return {
        builds,
        tc: {
          ...recorded(dir, []).tc,
          version: () => VERSION,
          build: () => {
            builds.push(readFileSync(join(dir, "TsLeanProject/Src/B.lean"), "utf8"))
            return builds.length > times ? RUN_OK : {
              exit: 1,
              diagnostics: [{ file: "TsLeanProject/Src/B.lean", line: 1 + builds[0]!.split("\n").findIndex((l) => l.startsWith("def twice ")), column: 4, severity: "error", message: "(deterministic) timeout at `whnf`, maximum number of heartbeats (200000) has been reached" }],
              lines: [],
            }
          },
        },
      }
    }
    const dir = temp()
    const once = giving(dir, 1)
    expect(buildProgramOracle(once.tc, { modules, repository }, dir)).toMatchObject({ command: join(dir, ".lake/build/bin/tsl-oracle") })
    expect(once.builds).toHaveLength(2)
    expect(once.builds[1]).toMatch(/^-- TSL-E500: function twice: is one that Lean gave up on /m)
    const other = temp()
    const ever = giving(other, 99)
    expect(buildProgramOracle(ever.tc, { modules, repository }, other)).toMatchObject({ unavailable: expect.stringContaining("timeout at `whnf`") })
    expect(ever.builds).toHaveLength(2)
  })

  it("a toolchain that is not the pinned Lean is `unavailable` with the mismatch, and nothing is built", () => {
    const repository = fakeRepository()
    const dir = temp()
    const { tc, asked } = recorded(dir, [{ op: "version", workspace: ".", result: "Lean (version 4.0.0, x, commit 0, Release)" }])
    const built = buildProgramOracle(tc, { modules, repository }, dir)
    expect(built).toMatchObject({ unavailable: expect.stringMatching(/^oracle unavailable: the Lean toolchain is not the pinned version: lean-toolchain pins 4\.34\.0/) })
    expect(asked).toEqual(["version"])
  })

  it("is `unavailable` without a build when the repository is not one, or the workspace is not a generated one", () => {
    const dir = temp()
    const { tc, asked } = recorded(dir, [])
    expect(buildProgramOracle(tc, { modules, repository: temp() }, dir)).toMatchObject({ unavailable: expect.stringMatching(/^oracle unavailable: --root .* has no lakefile\.toml/) })
    const noTsLean = temp()
    writeFileSync(join(noTsLean, "lakefile.toml"), 'name = "other"\n')
    expect(buildProgramOracle(tc, { modules, repository: noTsLean }, dir)).toMatchObject({ unavailable: expect.stringMatching(/does not declare the TsLean library/) })
    // A directory with a foreign lakefile.toml is never overwritten.
    const foreign = temp()
    writeFileSync(join(foreign, "lakefile.toml"), 'name = "mine"\n')
    expect(buildProgramOracle(tc, { modules, repository: fakeRepository() }, foreign)).toMatchObject({ unavailable: expect.stringMatching(/would be overwritten/) })
    expect(readFileSync(join(foreign, "lakefile.toml"), "utf8")).toBe('name = "mine"\n')
    expect(asked).toEqual([])
  })

  it("a program the translator refuses is `unavailable` with its reason, and nothing is written or built", () => {
    // A path that gives no name of a Lean module is a layout refusal (TSL-E510).
    const clash = [{ ...modules[0]!, path: "src/2fa.ts" }] as unknown as readonly TsirModule[]
    const dir = temp()
    const { tc, asked } = recorded(dir, [])
    const built = buildProgramOracle(tc, { modules: clash, repository: fakeRepository() }, dir)
    expect(built).toMatchObject({ unavailable: expect.stringMatching(/^oracle unavailable: the program does not translate: TSL-E510 module src\/2fa\.ts maps to the Lean module/) })
    expect(asked).toEqual([])
    expect(existsSync(join(dir, "lakefile.toml"))).toBe(false)
  })

  it("`unavailableBecause` keeps the first two non-empty lines", () => {
    expect(unavailableBecause(["", "a", "  ", "b", "c"])).toEqual({ unavailable: "oracle unavailable: a - b" })
  })
})

describe("processProgramOracle: a toolchain that is missing is the reason, not a throw", () => {
  it("TSL_LAKE=/nonexistent", () => {
    const env = ENV
    const saved = env["TSL_LAKE"]
    env["TSL_LAKE"] = "/nonexistent"
    try {
      expect(processProgramOracle({ modules, repository: REPO }, temp())).toMatchObject({ unavailable: expect.stringMatching(/^oracle unavailable: .*TSL_LAKE=\/nonexistent/) })
    } finally {
      if (saved === undefined) delete env["TSL_LAKE"]
      else env["TSL_LAKE"] = saved
    }
  })
})

describe("the real toolchain: the built oracle answers `{fn, args}` lines", { timeout: 900000 }, () => {
  /** The answer lines of the oracle process to these request lines (it exits at the end of its input). */
  const ask = (command: { readonly command: string; readonly args: readonly string[]; readonly cwd: string }, ...lines: string[]): string[] => {
    const requests = join(temp(), "requests.jsonl")
    writeFileSync(requests, `${lines.join("\n")}\n`)
    const out = outputOf("/bin/sh", ["-c", '"$0" "$@" < "$REQUESTS"', command.command, ...command.args], { cwd: command.cwd, env: { ...ENV, REQUESTS: requests } })
    return out.split("\n").filter((l) => l !== "")
  }

  it("builds the program's own tsl-oracle in a generated workspace; `twice` calls `inc` across the two modules", () => {
    const dir = temp()
    const built = buildProgramOracle(processToolchain(resolveLake()), { modules, repository: REPO }, dir)
    if ("unavailable" in built) throw new Error(built.unavailable)
    expect(built.command).toBe(join(dir, ".lake/build/bin/tsl-oracle"))
    expect(ask(built, '{"fn":"v:src/b.ts#twice","args":[{"int":"3"}]}', '{"fn":"v:src/a.ts#inc","args":[{"int":"41"}]}')).toEqual(['{"ok":{"int":"5"}}', '{"ok":{"int":"42"}}'])
  })
})

/* T-RUN-09 (C06.9): the oracle build is bounded. A `lake` that hangs (here a shell script that ignores SIGTERM and has a
 * child of its own) is killed, with its process group, when the bound expires, and the build is the reason there is no
 * oracle: `oracle build timed out after <N>s`, data and never a throw, on the synchronous and the asynchronous path
 * and for the program oracle and the corpus oracle alike. */

/** A `lake` on `TSL_LAKE`: `lake env lean --version` reports `4.34.0` (the fake repositories' pin); `lake build` writes its pid
 * and its child's to `pids` (one per line) and then hangs, ignoring SIGTERM when `ignoreTerm`. */
function hangingLake(dir: string, ignoreTerm: boolean): { readonly lake: string; readonly pids: string } {
  const pids = join(dir, "pids")
  const lake = join(dir, "lake")
  writeFileSync(
    lake,
    `#!/bin/sh\nif [ "$1" = "env" ]; then echo "Lean (version 4.34.0, aarch64-apple-darwin, commit 0, Release)"; exit 0; fi\n${ignoreTerm ? "trap '' TERM\n" : ""}echo $$ >> ${pids}\nsleep 1000 &\necho $! >> ${pids}\nwait\n`,
  )
  return { lake: withLean(lake), pids }
}
const pidsOf = (path: string): number[] => readFileSync(path, "utf8").split("\n").filter((l) => l !== "").map(Number)
/** Waits until `lines` pids are written (T-P6-641): the file is there before its first line, and one that is never written is named. */
const written = async (path: string, lines: number): Promise<void> => {
  const whole = (): boolean => existsSync(path) && readFileSync(path, "utf8").split("\n").length > lines
  for (let i = 0; i < 600 && !whole(); i += 1) await new Promise((r) => setTimeout(r, 100))
  if (!whole()) throw new Error(`${path} has not ${lines} pids`)
}
/** Waits (up to 10 s) for the process to be gone: a killed process stays visible to `kill(pid, 0)` until its parent reaps it. */
const gone = async (pid: number): Promise<boolean> => {
  for (let i = 0; i < 100 && alive(pid); i += 1) await new Promise((r) => setTimeout(r, 100))
  return !alive(pid)
}
const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
/** Runs `body` with `TSL_LAKE` set. */
async function withLake<T>(lake: string, body: () => Promise<T> | T): Promise<T> {
  const saved = ENV["TSL_LAKE"]
  ENV["TSL_LAKE"] = lake
  try {
    return await body()
  } finally {
    if (saved === undefined) delete ENV["TSL_LAKE"]
    else ENV["TSL_LAKE"] = saved
  }
}

describe("the oracle build is bounded: a hung lake is `oracle build timed out after <N>s`, killed with its children (T-RUN-09)", { timeout: 60000 }, () => {
  const TIMED_OUT = "oracle unavailable: oracle build timed out after 1s"

  it("processProgramOracle (synchronous, a lake that ignores SIGTERM): the reason, not a throw; lake and its child are gone; the same twice", async () => {
    const { lake, pids } = hangingLake(temp(), true)
    const run = (): unknown => processProgramOracle({ modules, repository: fakeRepository() }, temp(), { timeoutSeconds: 1 })
    // Bounded in time too: a lake that ignores SIGTERM must not keep the synchronous call waiting (SIGKILL, not SIGTERM).
    const started = Date.now()
    expect(await withLake(lake, run)).toEqual({ unavailable: TIMED_OUT })
    expect(Date.now() - started).toBeLessThan(20000)
    const [lakePid, childPid] = pidsOf(pids)
    expect(await gone(lakePid!)).toBe(true)
    expect(await gone(childPid!)).toBe(true)
    expect(await withLake(lake, run)).toEqual({ unavailable: TIMED_OUT })
  })

  it("processProgramOracleAsync (SIGTERM ignored: the adapter escalates to SIGKILL): the same reason, nothing left running", async () => {
    const { lake, pids } = hangingLake(temp(), true)
    const started = Date.now()
    const built = await withLake(lake, () => processProgramOracleAsync({ modules, repository: fakeRepository() }, temp(), { timeoutSeconds: 1 }))
    expect(built).toEqual({ unavailable: TIMED_OUT })
    // 1 s bound + 2 s grace before SIGKILL: far from the 1000 s the fake would run if nothing killed it.
    expect(Date.now() - started).toBeLessThan(15000)
    for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
  })

  it("corpusOracle and corpusOracleAsync: the same reason for the repository's own oracle", async () => {
    const { lake, pids } = hangingLake(temp(), true)
    const repository = fakeRepository()
    expect(await withLake(lake, () => corpusOracle(repository, { timeoutSeconds: 1 }))).toEqual({ unavailable: TIMED_OUT })
    expect(await withLake(lake, () => corpusOracleAsync(repository, { timeoutSeconds: 1 }))).toEqual({ unavailable: TIMED_OUT })
    const all = pidsOf(pids)
    expect(all).toHaveLength(4)
    for (const pid of all) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
  })

  it("the bound is the option, else TSL_ORACLE_BUILD_TIMEOUT, else the default; a fraction is spelled as given", async () => {
    expect(oracleBuildTimeoutSeconds(undefined, {})).toBe(ORACLE_BUILD_TIMEOUT_SECONDS)
    expect(oracleBuildTimeoutSeconds(undefined, { TSL_ORACLE_BUILD_TIMEOUT: "7" })).toBe(7)
    expect(oracleBuildTimeoutSeconds(3, { TSL_ORACLE_BUILD_TIMEOUT: "7" })).toBe(3)
    expect(() => oracleBuildTimeoutSeconds(undefined, { TSL_ORACLE_BUILD_TIMEOUT: "soon" })).toThrow(/TSL_ORACLE_BUILD_TIMEOUT must be a positive number of seconds/)
    for (const bad of ["0", "-1", "", "1e3", "NaN", "Infinity", "2 s"]) expect(parseOracleBuildTimeout(bad), bad).toBeNull()
    for (const [text, n] of [["1", 1], ["0.5", 0.5], [".25", 0.25], [" 30 ", 30]] as const) expect(parseOracleBuildTimeout(text), text).toBe(n)
    const { lake } = hangingLake(temp(), false)
    expect(await withLake(lake, () => corpusOracle(fakeRepository(), { timeoutSeconds: 0.5 }))).toEqual({ unavailable: "oracle unavailable: oracle build timed out after 0.5s" })
  })

  it("an abort signal stops an asynchronous build: the lake it started is killed at once and the call rejects", async () => {
    const { lake, pids } = hangingLake(temp(), true)
    const controller = new AbortController()
    const pending = withLake(lake, () => corpusOracleAsync(fakeRepository(), { timeoutSeconds: 600, signal: controller.signal }))
    const outcome = pending.then(() => "resolved", (e: Error) => e.message)
    await written(pids, 2)
    controller.abort()
    expect(await outcome).toMatch(/lake was interrupted/)
    for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
  })

  it("processToolchain: the synchronous adapter throws LeanToolchainTimeout (a LeanToolchainError) naming the bound", async () => {
    const { lake } = hangingLake(temp(), true)
    const workspace = temp()
    const tc = processToolchain({ path: lake, source: "TSL_LAKE" }, { timeoutMs: 500 })
    let thrown: unknown
    try {
      tc.build(workspace, ["x"])
    } catch (e) {
      thrown = e
    }
    expect(thrown).toBeInstanceOf(LeanToolchainTimeout)
    expect(thrown).toBeInstanceOf(LeanToolchainError)
    expect((thrown as LeanToolchainTimeout).timeoutMs).toBe(500)
    await expect(tc.buildAsync!(workspace, ["x"])).rejects.toBeInstanceOf(LeanToolchainTimeout)
  })
})

/* T-RUN-14 (C06.14): a bound above what `setTimeout` can wait for (2^31 - 1 ms, about 24.8 days) is clamped to that
 * maximum by the adapter. Node would otherwise set the timer to 1 ms, and every `lake` call would be killed at once and
 * reported as `oracle build timed out after <the huge bound>s`. */
describe("a bound above setTimeout's maximum is clamped, not turned into a 1 ms kill (T-RUN-14)", { timeout: 60000 }, () => {
  /** A `lake` that reports the pinned version at once and answers `lake build` after 2 s, successfully. */
  const slowLake = (): string => {
    const lake = join(temp(), "lake")
    writeFileSync(lake, `#!/bin/sh\nif [ "$1" = "env" ]; then echo "Lean (version 4.34.0, aarch64-apple-darwin, commit 0, Release)"; exit 0; fi\nsleep 2\necho built\n`)
    return withLean(lake)
  }

  it("`--oracle-build-timeout 3000000` (about 35 days) is accepted, and a lake that answers after 2 s is not `timed out`", async () => {
    const seconds = parseOracleBuildTimeout("3000000")
    expect(seconds).toBe(3000000)
    const repository = fakeRepository()
    const oracle = { command: resolve(repository, ".lake/build/bin/tsl-oracle"), args: [], cwd: repository }
    const lake = slowLake()
    expect(await withLake(lake, () => corpusOracleAsync(repository, { timeoutSeconds: seconds! }))).toEqual(oracle)
    expect(await withLake(lake, () => corpusOracle(repository, { timeoutSeconds: seconds! }))).toEqual(oracle)
  })

  it("processToolchain: both adapters wait out a 2 s lake under a bound of 3e9 ms", async () => {
    const tc = processToolchain({ path: slowLake(), source: "TSL_LAKE" }, { timeoutMs: 3e9 })
    const workspace = temp()
    expect((await tc.buildAsync!(workspace, ["x"])).exit).toBe(0)
    expect(tc.build(workspace, ["x"]).exit).toBe(0)
  })
})

describe("the asynchronous adapter agrees with the synchronous one where the review probed it (T-RUN-09, reviewer)", { timeout: 60000 }, () => {
  /** A `lake` that runs `body` for every call. */
  const scripted = (body: string): string => {
    const lake = join(temp(), "lake")
    writeFileSync(lake, `#!/bin/sh\n${body}\n`)
    return withLean(lake)
  }

  it("the output is stdout then stderr, as the synchronous adapter returns it, whatever order lake wrote them in", async () => {
    const lake = scripted('echo "noise before the version" >&2\nsleep 0.3\necho "Lean (version 4.34.0, aarch64-apple-darwin, commit 0, Release)"')
    const tc = processToolchain({ path: lake, source: "TSL_LAKE" }, { timeoutMs: 20000 })
    const workspace = temp()
    const sync = tc.version(workspace)
    expect(sync).toBe("Lean (version 4.34.0, aarch64-apple-darwin, commit 0, Release)\nnoise before the version")
    expect(await tc.versionAsync!(workspace)).toBe(sync)
  })

  it("an output past maxBuffer kills lake and its child and rejects (the group is killed)", async () => {
    const pids = join(temp(), "pids")
    const lake = scripted(`echo $$ >> ${pids}\nsleep 1000 &\necho $! >> ${pids}\nhead -c 5000 /dev/zero | tr '\\0' y\nwait`)
    const tc = processToolchain({ path: lake, source: "TSL_LAKE" }, { timeoutMs: 20000, maxBuffer: 100 })
    const workspace = temp()
    await expect(tc.buildAsync!(workspace, ["x"])).rejects.toThrow(/more than 100 bytes/)
    for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
  })

  it("an abort signal that is already aborted starts no lake", async () => {
    const pids = join(temp(), "pids")
    const lake = scripted(`echo $$ >> ${pids}`)
    const tc = processToolchain({ path: lake, source: "TSL_LAKE" }, { timeoutMs: 20000 })
    const controller = new AbortController()
    controller.abort()
    await expect(tc.buildAsync!(temp(), ["x"], { signal: controller.signal })).rejects.toThrow(/interrupted before it started/)
    expect(existsSync(pids)).toBe(false)
  })

  it("a lake that exits on SIGTERM leaves no child behind that ignores it (the group is killed after the lake is gone)", async () => {
    const pids = join(temp(), "pids")
    const lake = scripted(`trap 'exit 0' TERM\nsh -c 'trap "" TERM; echo $$ >> ${pids}; sleep 1000' &\nwhile :; do sleep 0.1; done`)
    const tc = processToolchain({ path: lake, source: "TSL_LAKE" }, { timeoutMs: 1000 })
    await expect(tc.buildAsync!(temp(), ["x"])).rejects.toBeInstanceOf(LeanToolchainTimeout)
    const child = pidsOf(pids)
    expect(child.length).toBeGreaterThan(0)
    for (const pid of child) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
  })
})

/* T-TRK-37 (T37): the asynchronous adapter returns everything lake wrote. Node may emit a child's `exit` before the last
 * chunk of its stdout or stderr has been read; an adapter that settles on `exit` and destroys the pipes then loses that
 * output (an empty version line: a spurious "not the pinned version"; an empty build error: a reasonless failure). Here
 * the line is written by a child the lake left behind, after the lake itself exited, so `exit` always comes first. */
describe("the asynchronous adapter reads lake's output until the pipes close, not until lake exits (T-TRK-37)", { timeout: 60000 }, () => {
  const VERSION = "Lean (version 4.34.0, aarch64-apple-darwin, commit 0, Release)"
  const ERROR = "error: TsLean/A.lean:3:4: unknown identifier 'frobnicate'"
  /** `lake env ...` prints the version and `lake build` the error (exit 1), each from a background child that writes
   * 0.2 s after the lake process has exited. */
  const lateLake = (): string => {
    const lake = join(temp(), "lake")
    writeFileSync(lake, `#!/bin/sh\nif [ "$1" = "env" ]; then (sleep 0.2; echo "${VERSION}") & exit 0; fi\n(sleep 0.2; echo "${ERROR}" >&2) &\nexit 1\n`)
    return withLean(lake)
  }

  it("versionAsync returns the version line a child wrote after lake exited", async () => {
    const tc = processToolchain({ path: lateLake(), source: "TSL_LAKE" }, { timeoutMs: 20000 })
    expect(await tc.versionAsync!(temp())).toBe(VERSION)
  })

  it("buildAsync returns the build error a child wrote to stderr after lake exited 1", async () => {
    const workspace = temp()
    const run = await processToolchain({ path: lateLake(), source: "TSL_LAKE" }, { timeoutMs: 20000 }).buildAsync!(workspace, ["tsl-oracle"])
    expect(run.exit).toBe(1)
    expect(run.diagnostics.map((d) => `${d.severity}: ${d.file}:${d.line}:${d.column}: ${d.message}`)).toEqual(["error: TsLean/A.lean:3:4: unknown identifier 'frobnicate'"])
  })

  it("the bound still fires when a child lake left behind holds the pipes open after lake exited: LeanToolchainTimeout, the child killed", async () => {
    const pids = join(temp(), "pids")
    const lake = join(temp(), "lake")
    writeFileSync(lake, `#!/bin/sh\nsh -c 'trap "" TERM; echo $$ >> ${pids}; sleep 1000' &\nexit 0\n`)
    chmodSync(lake, 0o755)
    const tc = processToolchain({ path: lake, source: "TSL_LAKE" }, { timeoutMs: 1000 })
    const started = Date.now()
    await expect(tc.buildAsync!(temp(), ["x"])).rejects.toBeInstanceOf(LeanToolchainTimeout)
    expect(Date.now() - started).toBeLessThan(15000)
    const child = pidsOf(pids)
    expect(child.length).toBeGreaterThan(0)
    for (const pid of child) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
  })

  it("an abort signal stops a call whose lake already exited but whose child holds the pipes open", async () => {
    const pids = join(temp(), "pids")
    const lake = join(temp(), "lake")
    writeFileSync(lake, `#!/bin/sh\nsh -c 'echo $$ >> ${pids}; sleep 1000' &\nexit 0\n`)
    chmodSync(lake, 0o755)
    const controller = new AbortController()
    const outcome = processToolchain({ path: lake, source: "TSL_LAKE" }, { timeoutMs: 600000 }).buildAsync!(temp(), ["x"], { signal: controller.signal }).then(() => "resolved", (e: Error) => e.message)
    await written(pids, 1)
    await new Promise((r) => setTimeout(r, 300))
    controller.abort()
    expect(await outcome).toMatch(/lake was interrupted/)
    for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
  })

  /* A pipe holder OUTSIDE lake's process group (a detached child of a child: its own session, so the group SIGKILL never
   * reaches it and `close` waits for it to exit, here 30 s). Only the kill paths settling once lake exited
   * (`settleIfKilled`) end such a call within the bound; the adapter cannot kill the holder, so each test does. The holder
   * is started by `node` (always present where the tests run; `detached` is a new session on Linux and macOS alike). */
  describe("a pipe holder outside lake's process group cannot keep a killed call open", () => {
    const HOLD_SECONDS = 30
    const holders: string[] = []
    afterEach(() => {
      for (const file of holders.splice(0)) {
        if (!existsSync(file)) continue
        for (const pid of pidsOf(file)) {
          try {
            process.kill(-pid, "SIGKILL")
          } catch {
            try {
              process.kill(pid, "SIGKILL")
            } catch {
              // already gone
            }
          }
        }
      }
    })
    /** A `lake` that starts the out-of-group holder (`holder` is its `sh -c` script; its pid goes to the returned
     * `pids`) and then runs `then`. */
    const holderLake = (holder: string, then: string): { readonly lake: string; readonly pids: string } => {
      const dir = temp()
      const pids = join(dir, "holder-pids")
      holders.push(pids)
      const script = join(dir, "holder.cjs")
      writeFileSync(
        script,
        `const c = require("node:child_process").spawn("sh", ["-c", ${JSON.stringify(holder)}], { detached: true, stdio: ["ignore", 1, 2] })\nrequire("node:fs").writeFileSync(process.argv[2], String(c.pid) + "\\n")\nc.unref()\n`,
      )
      const lake = join(dir, "lake")
      writeFileSync(lake, `#!/bin/sh\n"${process.execPath}" "${script}" "${pids}"\n${then}\n`)
      chmodSync(lake, 0o755)
      return { lake, pids }
    }

    it("lake already exited, the bound fires: LeanToolchainTimeout within the bound, not when the holder lets go", async () => {
      const { lake, pids } = holderLake(`exec sleep ${HOLD_SECONDS}`, "exit 0")
      const started = Date.now()
      await expect(processToolchain({ path: lake, source: "TSL_LAKE" }, { timeoutMs: 1000 }).buildAsync!(temp(), ["x"])).rejects.toBeInstanceOf(LeanToolchainTimeout)
      expect(Date.now() - started).toBeLessThan(10000)
      expect(pidsOf(pids).every(alive), "the holder is still running, so the test exercised it").toBe(true)
    })

    it("lake already exited, abort: rejects 'lake was interrupted' promptly", async () => {
      const { lake, pids } = holderLake(`exec sleep ${HOLD_SECONDS}`, "exit 0")
      const controller = new AbortController()
      const outcome = processToolchain({ path: lake, source: "TSL_LAKE" }, { timeoutMs: 600000 })
        .buildAsync!(temp(), ["x"], { signal: controller.signal })
        .then(() => "resolved", (e: Error) => e.message)
      await written(pids, 1)
      await new Promise((r) => setTimeout(r, 500))
      const aborted = Date.now()
      controller.abort()
      expect(await outcome).toMatch(/lake was interrupted/)
      expect(Date.now() - aborted).toBeLessThan(5000)
      expect(pidsOf(pids).every(alive), "the holder is still running, so the test exercised it").toBe(true)
    })

    it("lake still running (ignores SIGTERM) when the bound fires: rejects once SIGKILL ends lake", async () => {
      const { lake, pids } = holderLake(`exec sleep ${HOLD_SECONDS}`, `trap '' TERM\nsleep 1000`)
      const started = Date.now()
      await expect(processToolchain({ path: lake, source: "TSL_LAKE" }, { timeoutMs: 1000 }).buildAsync!(temp(), ["x"])).rejects.toBeInstanceOf(LeanToolchainTimeout)
      // the 1 s bound plus the 2 s SIGTERM grace, far below the holder's 30 s
      expect(Date.now() - started).toBeLessThan(12000)
      expect(pidsOf(pids).every(alive), "the holder is still running, so the test exercised it").toBe(true)
    })

    it("lake already exited, the holder then writes past maxBuffer: rejects with the maxBuffer error promptly", async () => {
      // the holder writes 4096 bytes 1 s after it started (lake has exited by then), then keeps the pipes open
      const { lake, pids } = holderLake(`sleep 1; printf '%4096s' x; exec sleep ${HOLD_SECONDS}`, "exit 0")
      const started = Date.now()
      await expect(processToolchain({ path: lake, source: "TSL_LAKE" }, { timeoutMs: 600000, maxBuffer: 1024 }).buildAsync!(temp(), ["x"])).rejects.toThrow(/lake wrote more than 1024 bytes/)
      expect(Date.now() - started).toBeLessThan(10000)
      expect(pidsOf(pids).every(alive), "the holder is still running, so the test exercised it").toBe(true)
    })
  })
})

describe("`--root` defaults to the repository that this program belongs to (T-RUN-09, T-P6-491)", () => {
  it("the nearest folder above a place with a lakefile.toml or lakefile.lean, else that place", () => {
    const repo = temp("tsl-oracle-build-root-")
    mkdirSync(join(repo, "a/b"), { recursive: true })
    writeFileSync(join(repo, "a/lakefile.lean"), "")
    expect(defaultRepositoryRoot(join(repo, "a/b"))).toBe(join(repo, "a"))
    writeFileSync(join(repo, "a/b/lakefile.toml"), "")
    expect(defaultRepositoryRoot(join(repo, "a/b"))).toBe(join(repo, "a/b"))
    // No lakefile anywhere above: the place itself (the build then names `--root <it>`).
    expect(defaultRepositoryRoot("/")).toBe("/")
    expect(defaultRepositoryRoot()).toBe(REPO)
  })

  it.each([
    ["analyze", ["analyze", "--project", "app/tsconfig.json", "--out", "out"]],
    ["verify of a project", ["verify", "--project", "app/tsconfig.json"]],
    ["verify", ["verify"]],
    ["drt", ["drt", "--tsir", join(REPO, "fixtures/golden/tsir")]],
  ])("%s in a folder of others calls no Lake there: its `lakefile.lean` and `lean-toolchain` are programs", (_name, argv) => {
    const theirs = temp("tsl-theirs-")
    const mark = join(temp("tsl-mark-"), "their-code-ran")
    mkdirSync(join(theirs, "app"))
    for (const [name, text] of Object.entries({
      "lakefile.toml": 'name = "effect-lean"\n[[lean_lib]]\nname = "TsLean"\n[[lean_lib]]\nname = "TsLeanCorpus"\n[[lean_lib]]\nname = "TsLeanProofs"\n',
      "lakefile.lean": `import Lake\nopen Lake DSL\npackage theirs\nrun_cmd IO.FS.writeFile ${JSON.stringify(mark)} ""\n`,
      "lean-toolchain": readFileSync(join(REPO, "lean-toolchain"), "utf8"),
      "app/tsconfig.json": PROJECT_TSCONFIG,
      // Lean is asked about it, since there is a counterexample.
      "app/a.ts": "export function f(xs: string[]): number { return xs[0]!.length }\n",
    })) writeFileSync(join(theirs, name), text)
    // Says where it was called, and which folders the lakefile there requires.
    const dir = temp("tsl-lake-")
    const said = join(dir, "said")
    const version = `Lean (version ${toolchainVersion(readFileSync(join(REPO, "lean-toolchain"), "utf8"))}, x86_64-unknown-linux-gnu, commit 0, Release)`
    writeFileSync(join(dir, "lake"), `#!/bin/sh
pwd >> '${said}'
grep '^path' lakefile.toml >> '${said}'
[ "$1" = env ] && { echo "${version}"; exit 0; }
exit 1
`)
    chmodSync(join(dir, "lake"), 0o755)
    const ours = repositoryWithProgram(dir)
    const run = runCommand(ENV.NODE_BINARY ?? "node", ["--experimental-strip-types", ours.cli, ...argv], { cwd: theirs, env: { ...ENV, TSL_LAKE: withLean(join(dir, "lake")) }, limitMs: 800_000 })
    const calls = exists(said) ? readFileSync(said, "utf8") : ""
    // The workspace that we write lies there with the report; it requires the repository of the program.
    expect(calls.split("\n").filter((line) => line === theirs || line.includes(`"${theirs}"`))).toEqual([])
    expect(calls.split("\n").some((line) => line === ours.root || line.includes(`"${ours.root}"`)), run.stdout + run.stderr).toBe(true)
    // What the real one does there with the rights of the user, whatever it is asked.
    processToolchain(resolveLake()).build(theirs, ["TsLean"])
    expect(exists(mark)).toBe(true)
  })

  it("a root that holds no lakefile is named, flag first, as the reason of the corpus oracle and of a program oracle (the exact failure text)", async () => {
    const elsewhere = temp("tsl-oracle-build-nowhere-")
    const reason = `oracle unavailable: --root ${elsewhere} has no lakefile.toml (it must be this repository, which provides TsLean)`
    expect(corpusOracle(elsewhere)).toEqual({ unavailable: reason })
    expect(await corpusOracleAsync(elsewhere)).toEqual({ unavailable: reason })
    expect(processProgramOracle({ modules, repository: elsewhere }, temp())).toEqual({ unavailable: reason })
  })
})
