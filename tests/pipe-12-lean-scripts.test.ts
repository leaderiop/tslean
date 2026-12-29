import { spawn } from "node:child_process"
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { delimiter, join, resolve } from "node:path"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { measureE2e } from "../scripts/tsl-census-e2e.mjs"
import { useCompileCache } from "./support/compile-cache.ts"
import { present } from "./support/present.ts"
import { runCommand } from "./support/run-command.mjs"
import { withLean } from "../packages/cli/test/support/fake-lake.ts"

useCompileCache()

/** T-PIPE-12 (D-12 L1): the last three scripts that ran the resolved lake binary themselves go through the
 * LeanToolchain port. A fake lake (`TSL_LAKE`) pins that a failing build is still reported as failing. `run-check.mjs`
 * and `dpg1-pack.mjs` run whole, in a scratch root whose `node`, `pnpm`, `npx` and `go` are no-op shims on PATH. */

const REPO = resolve(import.meta.dirname, "..")

let dir = ""
let lake = ""
let shims = ""

const executable = (file: string, lines: readonly string[]): string => {
  writeFileSync(file, ["#!/bin/sh", ...lines, ""].join("\n"))
  chmodSync(file, 0o755)
  return file
}
const lines = (file: string): string[] => (existsSync(file) ? readFileSync(file, "utf8").trimEnd().split("\n") : [])

beforeAll(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), "tsl-pipe-12-")))
  shims = join(dir, "bin")
  mkdirSync(shims)
  // Enough JSON for dpg1-pack, which parses the report of each proof leg; run-check ignores it.
  for (const tool of ["node", "pnpm", "npx", "go"]) executable(join(shims, tool), [`echo '{"gate":"pass","invariants":[]}'`])
  lake = executable(join(dir, "lake"), [
    'echo "$PWD $*" >> "$FAKE_LAKE_LOG"',
    'if [ "$FAKE_LAKE" = killed ]; then kill -9 $$; fi',
    'if [ "$FAKE_LAKE" = hang ]; then echo $$ > "$FAKE_LAKE_LOG.pid"; exec sleep 120; fi',
    'if [ "$FAKE_LAKE" = failed ]; then',
    '  echo "error: lean/EffectLean/Core.lean:4:15: Type mismatch"',
    '  echo "error: build failed" >&2',
    "  exit 7",
    "fi",
    // A census build fails for the one module FAKE_LAKE_FAILS names ($3: build --no-build <module>).
    'if [ -n "$FAKE_LAKE_FAILS" ] && [ "$3" = "$FAKE_LAKE_FAILS" ]; then exit 3; fi',
    'if [ "$2" = lean ]; then echo "Lean (version 9.9.9, fake)"; fi',
    "exit 0",
  ])
  withLean(lake)
})
afterEach(() => vi.unstubAllEnvs())
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const scratchRoot = (): { root: string; log: string; env: Record<string, string | undefined> } => {
  const root = mkdtempSync(join(dir, "root-"))
  const log = join(root, "lake.log")
  return { root, log, env: { ...process.env, PATH: `${shims}${delimiter}${process.env.PATH ?? ""}`, TSL_LAKE: lake, FAKE_LAKE: "ok", FAKE_LAKE_FAILS: "", FAKE_LAKE_LOG: log } }
}

describe("run-check: lake build EffectLean through the port", () => {
  /** A root with no fixture and one heavy check step, which records that it ran and stops the run (exit 9) before vitest. */
  const checkRoot = () => {
    const scratch = scratchRoot()
    mkdirSync(join(scratch.root, "fixtures/apps"), { recursive: true })
    mkdirSync(join(scratch.root, "scripts/check-steps"), { recursive: true })
    writeFileSync(join(scratch.root, "scripts/check-steps/90-after.mjs"), `import { writeFileSync } from "node:fs"\nexport const title = "after the build"\nexport const run = () => (writeFileSync("after.txt", ""), 9)\n`)
    // TSL_CHECK_SLOT_HELD: this file itself runs under a `pnpm check` that holds a slot; the scratch run has its own slots.
    const env = { ...scratch.env, TSL_SLOT_DIR: join(scratch.root, "slots"), TSL_MIN_FREE_GB: "0", TSL_CHECK_SLOT_HELD: "", TSL_CHECK_PROFILE: "local" }
    return { ...scratch, env }
  }
  const check = (mode: string, lakePath = lake) => {
    const { root, log, env } = checkRoot()
    const r = runCommand(process.execPath, [join(REPO, "scripts/run-check.mjs")], { cwd: root, env: { ...env, FAKE_LAKE: mode, TSL_LAKE: lakePath } })
    return { status: r.code, stdout: r.stdout, stderr: r.stderr, calls: lines(log), root, after: existsSync(join(root, "after.txt")) }
  }

  it("a failing build fails the gate with lake's exit code and text, and no later step runs", () => {
    const r = check("failed")
    expect(r.status, r.stderr).toBe(7)
    expect(r.after).toBe(false)
    expect(r.stderr).toContain("error: lean/EffectLean/Core.lean:4:15: Type mismatch\nerror: build failed\nlake build EffectLean failed\n")
    expect(r.stdout).toMatch(/lake-build:EffectLean +\d+ ms {2}FAILED \(7\)/)
    expect(r.stdout).toContain("run-check: FAILED (exit 7)")
  })
  it("a passing build is one `lake build EffectLean` in the worktree, and the next step runs", () => {
    const r = check("ok")
    expect(r.status, r.stderr).toBe(9)
    expect(r.after).toBe(true)
    expect(r.calls).toEqual([`${r.root} build EffectLean`])
    expect(r.stdout).toContain("> lake build EffectLean\n")
    expect(r.stdout).toMatch(/lake-build:EffectLean +\d+ ms {2}ok/)
  })
  it("a lake killed by a signal, or missing, fails the step and stops the run", () => {
    const killed = check("killed")
    expect(killed.status).toBe(1)
    expect(killed.after).toBe(false)
    expect(killed.stderr).toContain("run-check: lake-build:EffectLean threw: LeanToolchainError: lake was terminated by SIGKILL")
    const missing = check("ok", "/nonexistent/lake")
    expect(missing.status).toBe(1)
    expect(missing.after).toBe(false)
    expect(missing.stderr).toContain("the Lean toolchain is missing: tried TSL_LAKE=/nonexistent/lake")
  })
  it("an interrupted run (SIGTERM) kills the lake it started: the port gives lake its own process group", async () => {
    const { root, log, env } = checkRoot()
    const child = spawn(process.execPath, [join(REPO, "scripts/run-check.mjs")], { cwd: root, stdio: "ignore", env: { ...env, FAKE_LAKE: "hang" } })
    const exited = new Promise<number | null>((done) => child.on("exit", (code) => done(code)))
    let pid = 0
    try {
      await vi.waitFor(() => expect(lines(`${log}.pid`)[0]).toMatch(/^\d+$/), { timeout: 60_000, interval: 50 })
      pid = Number(lines(`${log}.pid`)[0])
      child.kill("SIGTERM")
      expect(await exited).toBe(143)
      await vi.waitFor(() => expect(() => process.kill(pid, 0)).toThrow("ESRCH"), { timeout: 10_000, interval: 50 })
    } finally {
      child.kill("SIGKILL")
      try {
        if (pid !== 0) process.kill(pid, "SIGKILL")
      } catch {
        // already gone: what the test asserts
      }
    }
  })
})

describe("tsl-census-e2e: lake build --no-build through the port", () => {
  const MODULE = "apps/identity-schema.ts"
  const ROOT_NS = "TsLeanPipe12"

  /** `measureE2e` over one golden TSIR module; the CLI is a stub that writes what `verify` leaves behind. */
  const measure = async (env: { readonly mode?: string; readonly fails?: string; readonly lake?: string }) => {
    const { root, log } = scratchRoot()
    vi.stubEnv("TSL_LAKE", env.lake ?? lake)
    vi.stubEnv("FAKE_LAKE", env.mode ?? "ok")
    vi.stubEnv("FAKE_LAKE_FAILS", env.fails ?? "")
    vi.stubEnv("FAKE_LAKE_LOG", log)
    const runCli = vi.fn((args: readonly string[]) => {
      if (args[0] === "verify") {
        const tsir = join(root, "workspace/tsir")
        mkdirSync(tsir, { recursive: true })
        // The version of the goldens the module is copied from: the script decodes a module as its manifest says.
        const { schemaVersion } = JSON.parse(readFileSync(join(REPO, "fixtures/golden/tsir/manifest.json"), "utf8")) as { schemaVersion: string }
        writeFileSync(join(tsir, "manifest.json"), JSON.stringify({ schemaVersion, modules: [MODULE] }))
        copyFileSync(join(REPO, "fixtures/golden/tsir/apps__identity-schema.tsir.json"), join(tsir, "apps__identity-schema.tsir.json"))
        writeFileSync(join(root, "report.json"), JSON.stringify({ verdict: "pass", steps: [{ step: "build", status: "pass", detail: "", failures: [] }], declarations: [] }))
        return { status: 0, stdout: "verify: pass", stderr: "" }
      }
      return { status: 0, stdout: `${JSON.stringify({ outcomes: [] })}\nextract: 0 declarations`, stderr: "" }
    })
    const result = measureE2e({ tsconfig: join(root, "tsconfig.json"), cacheDir: root, namespace: ROOT_NS, header: {}, runCli })
    return { result, runCli, log, workspace: join(root, "workspace") }
  }
  const statuses = (census: { modules: { lean: string; leanStatus: string }[]; sharedModules: { lean: string; leanStatus: string }[] }) =>
    Object.fromEntries([...census.sharedModules, ...census.modules].map((m) => [m.lean, m.leanStatus]))

  it("asks lake about every generated module in the workspace, and a module whose build fails is `failed`, never `built`", async () => {
    const clean = await measure({})
    const built = statuses(present((await clean.result).census))
    const names = Object.keys(built)
    expect(names).toHaveLength(3)
    expect(new Set(Object.values(built))).toEqual(new Set(["built"]))
    expect(lines(clean.log).sort()).toEqual(names.map((lean) => `${clean.workspace} build --no-build ${lean}`).sort())
    for (const fails of names) {
      const r = await measure({ fails })
      expect(statuses(present((await r.result).census)), fails).toEqual({ ...built, [fails]: "failed" })
    }
  })
  it("a lake that cannot run is an error, not a module that is not built", async () => {
    await expect((await measure({ mode: "killed" })).result).rejects.toThrow("lake was terminated by SIGKILL")
  })
  it("a missing lake is an error before the CLI runs", async () => {
    const r = await measure({ lake: "/nonexistent/lake" })
    await expect(r.result).rejects.toThrow("the Lean toolchain is missing: tried TSL_LAKE=/nonexistent/lake")
    expect(r.runCli).not.toHaveBeenCalled()
  })
})

describe("dpg1-pack: the Lean version through the port", () => {
  const pack = (mode: string, lakePath = lake) => {
    const { root, log, env } = scratchRoot()
    mkdirSync(join(root, "fixtures/golden"), { recursive: true })
    for (const app of ["payment-service", "ledger-service", "authorization-service"]) {
      for (const kind of ["elir.json", "lean"]) writeFileSync(join(root, `fixtures/golden/${app}.${kind}`), "")
    }
    const r = runCommand(process.execPath, [join(REPO, "scripts/dpg1-pack.mjs")], { cwd: root, env: { ...env, FAKE_LAKE: mode, TSL_LAKE: lakePath } })
    expect(r.code, r.stderr).toBe(0)
    return { root, calls: lines(log), lean: JSON.parse(readFileSync(join(root, ".reports/dpg1/pack-summary.json"), "utf8")).toolchain.lean as string }
  }
  it("records what the `lean` beside lake says of its version in the worktree", () => {
    const r = pack("ok")
    expect(r.lean).toBe("Lean (version 9.9.9, fake)")
    expect(r.calls).toEqual([`${r.root} env lean --version`])
  })
  it("records UNAVAILABLE when lake fails or is missing", () => {
    expect(pack("failed").lean).toBe("UNAVAILABLE")
    expect(pack("ok", "/nonexistent/lake").lean).toBe("UNAVAILABLE")
  })
})
