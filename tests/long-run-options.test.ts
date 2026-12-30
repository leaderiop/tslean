import { spawnSync } from "node:child_process"
import { readdirSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

/** T-P6-480: `run-check.mjs --list` was passed over and ran the whole check of main. A script that can start a long run ends at an argument it does not know. */

const ROOT = path.resolve(import.meta.dirname, "..")
const run = (script: string, ...args: string[]) => {
  // The timeout is for a script that starts its run after all.
  const { status, stdout, stderr } = spawnSync(process.execPath, [`scripts/${script}.mjs`, ...args], { cwd: ROOT, encoding: "utf8", timeout: 30_000, killSignal: "SIGKILL" })
  return { status, stdout, stderr }
}

describe("an argument that a script of long runs does not know", { timeout: 60_000 }, () => {
  it.each([
    ["run-check", ["--lsit"]],
    ["run-check", ["13-idiom-freeze"]],
    ["run-check", ["--list", "--step"]],
    ["run-check", ["--step", "13-idiom-freeze", "--lsit"]],
    ["run-check", ["--tests-only", "--lsit"]],
    ["run-check", ["--ratchet-report", "a.json", "--lsit", "b"]],
    ["gate", ["--lsit"]],
    ["gate-together", ["--lsit"]],
    ["heavy", ["--lsit"]],
    ["heavy", ["--kind", "suite", "--lsit", "--", "true"]],
    ["hand-mutants", ["--lsit"]],
    ["drt-mutation", ["--lsit"]],
    ["record-tsir", ["--lsit"]],
    ["lean-of-recordings", ["--lsit"]],
  ])("%s %j ends with exit 2 and a line of help, and starts nothing", (script, args) => {
    const { status, stdout, stderr } = run(script, ...args)
    expect({ status, stdout }).toEqual({ status: 2, stdout: "" })
    expect(stderr).toMatch(/usage: |--help|unknown option/)
    expect(stderr).not.toMatch(/^ {4}at /m)
  })

  it("run-check --list names every step of the full check, and runs none", () => {
    const { status, stdout, stderr } = run("run-check", "--list")
    expect({ status, stderr }).toEqual({ status: 0, stderr: "" })
    const names = stdout.trimEnd().split("\n")
    const modules = readdirSync(path.join(ROOT, "scripts/check-steps")).filter((file) => /^\d\d-.*\.mjs$/.test(file)).map((file) => file.slice(0, -4))
    expect(names.filter((name) => /^\d\d-/.test(name)).sort()).toEqual(modules.sort())
    expect(new Set(names).size).toBe(names.length)
    expect(names.slice(-2)).toEqual(["vitest", "gate-readers"])
  })
})
