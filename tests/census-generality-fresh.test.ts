// T-TRK-40 (D-14): check-step 88 holds the committed generality census to a fresh run of its generator.
// The spawn is injected and no real census runs here, but the file is still a SPAWNING_TESTS entry: it imports a step
// module that reaches `node:child_process`, and tests/vitest-projects.test.ts rule (d) classifies by that import.
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { CENSUS_ARGV, run as runStep88, title } from "../scripts/check-steps/88-census-generality-fresh.mjs"

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..")

type SpawnCall = { command: string; args: string[]; cwd: unknown; stdio: unknown }

function recording(status: number | null, error?: Error) {
  const calls: SpawnCall[] = []
  const spawn = (command: string, args: string[], options: { cwd?: unknown; stdio?: unknown } = {}) => {
    calls.push({ command, args: [...args], cwd: options.cwd, stdio: options.stdio })
    return error === undefined ? { status } : { status, error }
  }
  return { calls, spawn }
}

describe("check-step 88 (generality census freshness, D-14)", () => {
  it("its title names the generality census", () => {
    expect(title).toMatch(/generality census/)
  })

  it("runs exactly `node scripts/tsl-census.mjs --corpus generality --check` once, from the repository root", () => {
    expect(CENSUS_ARGV).toEqual(["scripts/tsl-census.mjs", "--corpus", "generality", "--check"])
    const r = recording(0)
    expect(runStep88({ spawn: r.spawn })).toBe(0)
    expect(r.calls).toHaveLength(1)
    const call = r.calls[0] as SpawnCall
    expect(call.command).toBe(process.execPath)
    expect(call.args, "check-step 88 must pass --check: without it the generator rewrites the tracked census").toEqual([
      "scripts/tsl-census.mjs",
      "--corpus",
      "generality",
      "--check",
    ])
    expect(call.cwd).toBe(REPO)
  })

  it("the generator's exit code is the step's: a stale census (exit 1) fails the step", () => {
    for (const status of [1, 4]) expect(runStep88({ spawn: recording(status).spawn })).toBe(status)
    expect(runStep88({ spawn: recording(null).spawn }), "a child killed by a signal has no status: the step fails").toBe(1)
  })

  it("a spawn error throws", () => {
    expect(() => runStep88({ spawn: recording(null, new Error("spawn failed")).spawn })).toThrow("spawn failed")
  })
})
