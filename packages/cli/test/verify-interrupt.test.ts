import { execFileSync, spawn as nodeSpawn } from "node:child_process"
import { readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { afterAll, describe, expect, it, vi } from "vitest"
import { runVerify, validateReport } from "../src/commands/verify.ts"
import { toolchainVersion } from "../src/lean/index.ts"
import { CLI, DOUBLE, ENV, REPO, exists, removeScratch, runCli, tempDir, tsProject } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"
import { withLean } from "./support/fake-lake.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-RUN-13 (C06.13): every `lake` call of `ts-lean verify` is bounded (`--lake-timeout`, `TSL_LAKE_TIMEOUT`) and the
 * command cleans up on SIGINT/SIGTERM like `analyze` (T-RUN-09). A fake `lake` on `TSL_LAKE` reports the pinned Lean
 * and hangs in `lake build` (or in `lake env`), ignoring SIGTERM, with a child of its own; both pids go to a file. */

removeScratch()

describe("ts-lean verify: every lake call is bounded and an interrupt cleans up (T-RUN-13)", { timeout: 180000 }, () => {
  const env = ENV as Record<string, string | undefined>
  const started: number[] = []
  afterAll(() => {
    // Whatever a failing test left running (a mutant that drops the bound or the handler) is killed here.
    for (const pid of started) {
      try {
        process.kill(pid, "SIGKILL")
      } catch {
        // gone
      }
    }
  })
  const pinned = toolchainVersion(readFileSync(join(REPO, "lean-toolchain"), "utf8"))
  /** The hanging lake (in `lake build`, or in `lake env` with `hangVersion`) and the file it writes its pids to. A build in the repository fails at once: where
   * nothing is compiled there, `verify` first asks for the judge (`compiledLibrary`), and does without it. These rows are about the build of the workspace. */
  const hangingLake = (hangVersion = false): { readonly lake: string; readonly pids: string } => {
    const dir = tempDir("tsl-verify-lake-")
    const pids = join(dir, "pids")
    const lake = join(dir, "lake")
    const hang = `trap '' TERM\necho $$ >> ${pids}\nsleep 1000 &\necho $! >> ${pids}\nwait\n`
    writeFileSync(lake, `#!/bin/sh\nif [ "$1" = "env" ]; then\n${hangVersion ? hang : ""}echo "Lean (version ${pinned}, x86_64-unknown-linux-gnu, commit 0, Release)"; exit 0; fi\n[ "$(pwd -P)" != '${realpathSync(REPO)}' ] || { [ "$2" = tsl-carry ]; exit; }\n${hang}`)
    return { lake: withLean(lake), pids }
  }
  /** A lake whose version check answers, whose `lake build` passes, and whose `lake env lean <file>` (the theorem
   * introspection and the kernel audit, both synchronous `inspect` calls) hangs like {@link hangingLake}'s. With
   * `auditOnly`, the introspection fails at once (exit 1) and only the kernel audit (`KernelAudit.lean`) hangs. */
  const elaborateHangingLake = (auditOnly = false): { readonly lake: string; readonly pids: string } => {
    const dir = tempDir("tsl-verify-lake-")
    const pids = join(dir, "pids")
    const lake = join(dir, "lake")
    const fastIntrospection = auditOnly ? `case "$3" in *Introspect.lean) echo "introspection refused by the fake lake"; exit 1;; esac\n` : ""
    writeFileSync(lake, `#!/bin/sh\nif [ "$1" = "env" ] && [ "$3" = "--version" ]; then echo "Lean (version ${pinned}, x86_64-unknown-linux-gnu, commit 0, Release)"; exit 0; fi\nif [ "$1" = "build" ]; then exit 0; fi\n${fastIntrospection}trap '' TERM\necho $$ >> ${pids}\nsleep 1000 &\necho $! >> ${pids}\nwait\n`)
    return { lake: withLean(lake), pids }
  }
  /** A lake whose version check answers, whose `lake build` passes, whose theorem introspection fails at once, and
   * whose kernel audit (`lake env lean .../KernelAudit.lean`) runs for `seconds` then exits 1 on its own: the audit
   * returns normally (`auditLibrary` does not throw), well inside the bound. Its pids go to the file too. */
  const slowAuditLake = (seconds: number): { readonly lake: string; readonly pids: string } => {
    const dir = tempDir("tsl-verify-lake-")
    const pids = join(dir, "pids")
    const lake = join(dir, "lake")
    writeFileSync(lake, `#!/bin/sh\nif [ "$1" = "env" ] && [ "$3" = "--version" ]; then echo "Lean (version ${pinned}, x86_64-unknown-linux-gnu, commit 0, Release)"; exit 0; fi\nif [ "$1" = "build" ]; then exit 0; fi\ncase "$3" in *Introspect.lean) echo "introspection refused by the fake lake"; exit 1;; esac\necho $$ >> ${pids}\nsleep ${seconds} &\necho $! >> ${pids}\nwait\nexit 1\n`)
    return { lake: withLean(lake), pids }
  }
  const pidsOf = (path: string): number[] => {
    const pids = exists(path) ? readFileSync(path, "utf8").split("\n").filter((l) => l !== "").map(Number) : []
    for (const pid of pids) if (!started.includes(pid)) started.push(pid)
    return pids
  }
  const alive = (pid: number): boolean => {
    try {
      process.kill(pid, 0)
      return true
    } catch {
      return false
    }
  }
  const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
  const gone = async (pid: number): Promise<boolean> => {
    for (let i = 0; i < 100 && alive(pid); i += 1) await sleep(100)
    return !alive(pid)
  }
  /** `runVerify` in this process with the default (bounded process) toolchain on `lake`. */
  async function verifyWith(lake: string, argv: readonly string[], extraEnv: Record<string, string> = {}): Promise<{ code: number; stdout: string }> {
    const saved = Object.fromEntries(["TSL_LAKE", "TSL_LAKE_TIMEOUT", ...Object.keys(extraEnv)].map((k) => [k, env[k]]))
    env.TSL_LAKE = lake
    delete env.TSL_LAKE_TIMEOUT
    Object.assign(env, extraEnv)
    const lines: string[] = []
    const keep = (...parts: unknown[]): void => void lines.push(parts.map(String).join(" "))
    const spies = [vi.spyOn(console, "log").mockImplementation(keep), vi.spyOn(console, "error").mockImplementation(keep)]
    try {
      return { code: await runVerify(argv), stdout: lines.join("\n") }
    } finally {
      for (const spy of spies) spy.mockRestore()
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete env[k]
        else env[k] = v
      }
    }
  }

  it("parses --lake-timeout (seconds, fractions allowed) and refuses anything else (exit 2)", () => {
    expect(runCli(["verify", "--lake-timeout", "0"]).code).toBe(2)
    expect(runCli(["verify", "--lake-timeout", "soon"]).stderr).toContain("--lake-timeout needs a positive number of seconds")
  })

  /** A `verify` with a lake that hangs, under a bound that this machine can keep: 1 s, and only when that was `tooShort` for
   * what has to happen before the lake hangs (a busy machine may need more than a second to start a shell), 4 s, then 16 s.
   * Each try has a lake, a project and a report of its own; what a try that was too short started must be gone too. */
  const outlived = async (hanging: () => { readonly lake: string; readonly pids: string }, args: readonly string[], tooShort: (r: Awaited<ReturnType<typeof verifyWith>>, pids: string, seconds: number) => boolean) => {
    for (let seconds = 1; ; seconds *= 4) {
      const { lake, pids } = hanging()
      const project = tsProject({ "index.ts": DOUBLE })
      const out = tempDir("tsl-verify-bound-")
      const t0 = performance.now()
      const r = await verifyWith(lake, [...args, "--root", REPO, "--project", join(project, "tsconfig.json"), "--report", join(out, "r.json"), "--lake-timeout", String(seconds)])
      const ms = performance.now() - t0
      const again = r.stdout.startsWith(`verify: lean --version timed out after ${seconds}s`) || tooShort(r, pids, seconds)
      if (!again || seconds === 16) return { r, seconds, out, pids, ms }
      for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
    }
  }

  it("a lake build that outlives --lake-timeout fails the build step with `timed out after <N>s` (exit 1, the report written); lake and its child are gone", async () => {
    // Too short is also a bound in which the fake build could not say who it is.
    const { r, seconds, out, pids, ms } = await outlived(hangingLake, ["--gate"], (_, pids) => pidsOf(pids).length < 2)
    expect(r.code, r.stdout).toBe(1)
    expect(r.stdout).toContain("verify: build: fail — lake build TsLeanProject: 1 error(s)")
    expect(r.stdout).toContain(`lake build TsLeanProject timed out after ${seconds}s (the lake it started was killed)`)
    expect(r.stdout).toMatch(/verify: audit: skipped/)
    const report = JSON.parse(readFileSync(join(out, "r.json"), "utf8")) as Report
    expect(validateReport(report)).toEqual([])
    expect(report.verdict).toBe("fail")
    // The bound + 2 s grace before SIGKILL (the fake ignores SIGTERM): far from the 1000 s it would hang.
    expect(ms).toBeLessThan(60000 + 1000 * seconds)
    const all = pidsOf(pids)
    expect(all).toHaveLength(2)
    for (const pid of all) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
  })

  it("a theorem introspection (lake env lean) that outlives --lake-timeout is an introspection failure, not a crash: exit 1, a valid report, the theorems step says why; every lake it started is gone", async () => {
    // The same bound holds for the fake build, which has to pass first.
    const { r, seconds, out, pids } = await outlived(elaborateHangingLake, [], (r, pids, seconds) => r.stdout.includes(`lake build TsLeanProject timed out after ${seconds}s`) || pidsOf(pids).length < 2)
    expect(r.code, r.stdout).toBe(1)
    const report = JSON.parse(readFileSync(join(out, "r.json"), "utf8")) as Report
    expect(validateReport(report)).toEqual([])
    expect(report.verdict).toBe("fail")
    const byName = new Map(report.steps.map((s) => [s.step, s]))
    expect(byName.get("build")?.status).toBe("pass")
    expect(byName.get("theorems")?.status).toBe("fail")
    expect(byName.get("theorems")?.detail).toBe(`introspection failed: the theorem introspection (lake env lean) timed out after ${seconds}s (the lake it started was killed)`)
    // The kernel audit's own `lake env lean` hangs too and is bounded the same way.
    expect(byName.get("audit")?.status).toBe("fail")
    const all = pidsOf(pids)
    expect(all.length).toBeGreaterThanOrEqual(2)
    for (const pid of all) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
  })

  it("TSL_LAKE_TIMEOUT bounds the version check when the flag is absent: exit 2, `lean --version timed out after 0.5s`, no report; an invalid value is a usage error", async () => {
    const { lake, pids } = hangingLake(true)
    const out = tempDir("tsl-verify-bound-")
    const r = await verifyWith(lake, ["--root", REPO, "--report", join(out, "r.json")], { TSL_LAKE_TIMEOUT: "0.5" })
    expect(r.code, r.stdout).toBe(2)
    expect(r.stdout).toBe("verify: lean --version timed out after 0.5s (the lake it started was killed)")
    expect(exists(join(out, "r.json"))).toBe(false)
    for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
    const bad = await verifyWith(lake, ["--root", REPO, "--report", join(out, "r.json")], { TSL_LAKE_TIMEOUT: "soon" })
    expect(bad.code).toBe(2)
    expect(bad.stdout).toContain('TSL_LAKE_TIMEOUT must be a positive number of seconds, got "soon"')
  })

  interface Child {
    readonly pid?: number
    kill(signal: string): boolean
    on(event: "exit", listener: (code: number | null, signal: string | null) => void): void
  }
  const spawnChild = nodeSpawn as unknown as (command: string, args: readonly string[], options: { readonly env: Record<string, string | undefined>; readonly stdio: "ignore" }) => Child

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    it(`${signal} while lake build hangs: lake and its child are killed, the generated workspace is removed (nothing left in TMPDIR), no report, the process ends by ${signal}`, async () => {
      const { lake, pids } = hangingLake()
      const project = tsProject({ "index.ts": DOUBLE })
      const home = tempDir("tsl-verify-home-")
      // The report (and so the default workspace, workspace/ next to it) inside the child's TMPDIR.
      const report = join(home, "out", "r.json")
      const child = spawnChild(process.execPath, ["--experimental-strip-types", CLI, "verify", "--root", REPO, "--project", join(project, "tsconfig.json"), "--report", report], { env: { ...ENV, TSL_LAKE: lake, TMPDIR: home }, stdio: "ignore" })
      if (child.pid !== undefined) started.push(child.pid)
      const ended = new Promise<{ code: number | null; signal: string | null }>((done) => child.on("exit", (code, sig) => done({ code, signal: sig })))
      for (let i = 0; i < 1200 && pidsOf(pids).length < 2; i += 1) await sleep(100)
      expect(pidsOf(pids)).toHaveLength(2)
      // The build is hanging inside the workspace this run generated.
      expect(exists(join(home, "out", "workspace", "lakefile.toml"))).toBe(true)
      child.kill(signal)
      const end = await Promise.race([ended, sleep(60000).then(() => "hung" as const)])
      if (end === "hung") {
        child.kill("SIGKILL")
        throw new Error(`verify did not end within 60 s of ${signal}`)
      }
      expect(end.signal).toBe(signal)
      expect(end.code).toBeNull()
      for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
      expect(readdirSync(home)).toEqual([])
    })
  }

  it("SIGTERM while lake build hangs and a wall waits for the code of the proofs: what the run made for the wall is removed too", async () => {
    const { lake, pids } = hangingLake()
    const project = tsProject({ "index.ts": DOUBLE })
    const proofs = tempDir("tsl-verify-proofs-")
    writeFileSync(join(proofs, "Mine.lean"), "theorem Mine.t : 1 = 1 := rfl\n")
    const home = tempDir("tsl-verify-home-")
    // The report (and so the default workspace, workspace/ next to it) inside the child's TMPDIR.
    const report = join(home, "out", "r.json")
    const child = spawnChild(process.execPath, ["--experimental-strip-types", CLI, "verify", "--root", REPO, "--project", join(project, "tsconfig.json"), "--proofs", "Mine", "--proof-dir", proofs, "--report", report], { env: { ...ENV, TSL_LAKE: lake, TMPDIR: home }, stdio: "ignore" })
    if (child.pid !== undefined) started.push(child.pid)
    const ended = new Promise<{ code: number | null; signal: string | null }>((done) => child.on("exit", (code, sig) => done({ code, signal: sig })))
    for (let i = 0; i < 1200 && pidsOf(pids).length < 2; i += 1) await sleep(100)
    expect(pidsOf(pids)).toHaveLength(2)
    // The build is hanging inside the workspace this run generated.
    expect(exists(join(home, "out", "workspace", "lakefile.toml"))).toBe(true)
    expect(readdirSync(home).map((name) => name.replace(/-[^-]*$/, "")).sort()).toEqual(["out", "tsl-build", "tsl-wall"])
    child.kill("SIGTERM")
    const end = await Promise.race([ended, sleep(60000).then(() => "hung" as const)])
    if (end === "hung") {
      child.kill("SIGKILL")
      throw new Error(`verify did not end within 60 s of SIGTERM`)
    }
    expect(end.signal).toBe("SIGTERM")
    expect(end.code).toBeNull()
    for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
    expect(readdirSync(home)).toEqual([])
  })

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    it(`${signal} while the theorem introspection (a blocking lake env lean) hangs is not lost: once the bounded call returns, the process ends by ${signal}, no report, nothing left in TMPDIR`, async () => {
      const { lake, pids } = elaborateHangingLake()
      const project = tsProject({ "index.ts": DOUBLE })
      const home = tempDir("tsl-verify-home-")
      const report = join(home, "out", "r.json")
      // The introspection blocks the event loop until the bound kills its lake (the lake is detached, so the signal does
      // not reach it): the signal is dispatched when the call returns, and must still end the run.
      const child = spawnChild(process.execPath, ["--experimental-strip-types", CLI, "verify", "--root", REPO, "--project", join(project, "tsconfig.json"), "--report", report, "--lake-timeout", "6"], { env: { ...ENV, TSL_LAKE: lake, TMPDIR: home }, stdio: "ignore" })
      if (child.pid !== undefined) started.push(child.pid)
      const ended = new Promise<{ code: number | null; signal: string | null }>((done) => child.on("exit", (code, sig) => done({ code, signal: sig })))
      for (let i = 0; i < 1200 && pidsOf(pids).length < 2; i += 1) await sleep(100)
      expect(pidsOf(pids)).toHaveLength(2)
      expect(exists(join(home, "out", "workspace", "lakefile.toml"))).toBe(true)
      child.kill(signal)
      const end = await Promise.race([ended, sleep(90000).then(() => "hung" as const)])
      if (end === "hung") {
        child.kill("SIGKILL")
        throw new Error(`verify did not end within 90 s of ${signal}`)
      }
      expect(end.signal).toBe(signal)
      expect(end.code).toBeNull()
      // Only the introspection's lake was started: the audit never ran.
      expect(pidsOf(pids)).toHaveLength(2)
      for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
      expect(readdirSync(home)).toEqual([])
    })
  }

  it("SIGTERM while the kernel audit (a blocking lake env lean) hangs is not lost either: the process ends by SIGTERM, no report, nothing left in TMPDIR", async () => {
    const { lake, pids } = elaborateHangingLake(true)
    const project = tsProject({ "index.ts": DOUBLE })
    const home = tempDir("tsl-verify-home-")
    const report = join(home, "out", "r.json")
    const child = spawnChild(process.execPath, ["--experimental-strip-types", CLI, "verify", "--root", REPO, "--project", join(project, "tsconfig.json"), "--report", report, "--lake-timeout", "6"], { env: { ...ENV, TSL_LAKE: lake, TMPDIR: home }, stdio: "ignore" })
    if (child.pid !== undefined) started.push(child.pid)
    const ended = new Promise<{ code: number | null; signal: string | null }>((done) => child.on("exit", (code, sig) => done({ code, signal: sig })))
    for (let i = 0; i < 1200 && pidsOf(pids).length < 2; i += 1) await sleep(100)
    expect(pidsOf(pids)).toHaveLength(2)
    child.kill("SIGTERM")
    const end = await Promise.race([ended, sleep(90000).then(() => "hung" as const)])
    if (end === "hung") {
      child.kill("SIGKILL")
      throw new Error("verify did not end within 90 s of SIGTERM")
    }
    expect(end.signal).toBe("SIGTERM")
    expect(end.code).toBeNull()
    // The first audited library's lake only: no second audit started after the signal.
    expect(pidsOf(pids)).toHaveLength(2)
    for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
    expect(readdirSync(home)).toEqual([])
  })

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    it(`${signal} during a kernel audit that finishes on its own (lake exits, auditLibrary returns) is not lost: the process ends by ${signal}, no report, nothing left in TMPDIR`, async () => {
      // The real interrupted audit: lake is not killed by the bound (30 s, far above its 4 s run) and returns, so the
      // pipeline continues on the audit's success path, which must still yield to the pending signal.
      const { lake, pids } = slowAuditLake(4)
      const project = tsProject({ "index.ts": DOUBLE })
      const home = tempDir("tsl-verify-home-")
      const report = join(home, "out", "r.json")
      const child = spawnChild(process.execPath, ["--experimental-strip-types", CLI, "verify", "--root", REPO, "--project", join(project, "tsconfig.json"), "--report", report, "--lake-timeout", "30"], { env: { ...ENV, TSL_LAKE: lake, TMPDIR: home }, stdio: "ignore" })
      if (child.pid !== undefined) started.push(child.pid)
      const ended = new Promise<{ code: number | null; signal: string | null }>((done) => child.on("exit", (code, sig) => done({ code, signal: sig })))
      for (let i = 0; i < 1200 && pidsOf(pids).length < 2; i += 1) await sleep(100)
      expect(pidsOf(pids)).toHaveLength(2)
      await sleep(500)
      child.kill(signal)
      const end = await Promise.race([ended, sleep(90000).then(() => "hung" as const)])
      if (end === "hung") {
        child.kill("SIGKILL")
        throw new Error(`verify did not end within 90 s of ${signal}`)
      }
      expect(end.signal).toBe(signal)
      expect(end.code).toBeNull()
      expect(exists(report)).toBe(false)
      // The first audited library's lake only: no second audit started after the signal.
      expect(pidsOf(pids)).toHaveLength(2)
      for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
      expect(readdirSync(home)).toEqual([])
    })
  }

  it("an interrupted run keeps a workspace it did not create (a reused --workspace is the user's)", async () => {
    const { lake, pids } = hangingLake()
    const project = tsProject({ "index.ts": DOUBLE })
    const home = tempDir("tsl-verify-home-")
    const ws = tempDir("tsl-verify-ws-")
    const child = spawnChild(process.execPath, ["--experimental-strip-types", CLI, "verify", "--root", REPO, "--project", join(project, "tsconfig.json"), "--workspace", ws, "--report", join(home, "r.json")], { env: { ...ENV, TSL_LAKE: lake, TMPDIR: home }, stdio: "ignore" })
    if (child.pid !== undefined) started.push(child.pid)
    const ended = new Promise<{ code: number | null; signal: string | null }>((done) => child.on("exit", (code, sig) => done({ code, signal: sig })))
    for (let i = 0; i < 1200 && pidsOf(pids).length < 2; i += 1) await sleep(100)
    child.kill("SIGINT")
    const end = await Promise.race([ended, sleep(60000).then(() => "hung" as const)])
    if (end === "hung") {
      child.kill("SIGKILL")
      throw new Error("verify did not end within 60 s of SIGINT")
    }
    expect(end.signal).toBe("SIGINT")
    expect(exists(join(ws, "lakefile.toml"))).toBe(true)
    for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
    expect(readdirSync(home)).toEqual([])
  })
})
