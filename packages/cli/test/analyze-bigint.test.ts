import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

// Regression for B1/T-BUG-01: `ts-lean analyze` used to crash with an
// uncatchable throw (a post-state bigint argument is outside tsl-value/0's
// model) instead of reporting the function as REFUTED with `u` defaulted.

const CLI = join(import.meta.dirname, "../src/main.ts")
const NODE = process.execPath
const FIXTURE = join(import.meta.dirname, "fixtures/analyze-bigint")

const tempDirs: string[] = []
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function runCli(args: string[]): { code: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(NODE, ["--experimental-strip-types", CLI, ...args], {
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    })
    return { code: 0, stdout, stderr: "" }
  } catch (error) {
    const e = error as { status?: number; stdout?: string; stderr?: string }
    return { code: e.status ?? 1, stdout: e.stdout ?? "", stderr: e.stderr ?? "" }
  }
}

describe("analyze: a post-state bigint argument no longer crashes the process (B1, T-BUG-01)", { timeout: 60000 }, () => {
  it("reports f REFUTED with u defaulted, instead of dying on an uncaught throw", () => {
    const dir = mkdtempSync(join(tmpdir(), "tslean-analyze-bigint-"))
    tempDirs.push(dir)
    const out = join(dir, "a.json")
    const r = runCli(["analyze", "--project", join(FIXTURE, "tsconfig.json"), "--out", out])

    expect(r.stderr).not.toContain("outside the model")
    expect(r.code).toBe(0)

    const report = JSON.parse(readFileSync(out, "utf8")) as {
      functions: ReadonlyArray<{
        fn: string
        query?: string
        verdict: string
        defaulted?: readonly string[]
        input?: Record<string, unknown>
        lean?: { k: string; reason?: string }
      }>
    }
    const row = report.functions.find((f) => f.fn === "f" && f.query === "spec")
    expect(row, JSON.stringify(report.functions)).toMatchObject({
      verdict: "REFUTED",
      defaulted: ["u"],
      input: { x: { int: "3" }, u: { unencodable: "0n" } },
    })
    // T-RUN-03 (D-06 Consequences 1): the Lean side is skipped, and its reason names the argument and the type.
    expect(row?.lean?.k).toBe("skipped")
    expect(row?.lean?.reason).toMatch(/^argument u \(.*\): .*bigint/)
  })
})
