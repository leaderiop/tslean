import { readFileSync } from "node:fs"
import { join } from "node:path"
import { expect, it } from "vitest"
import { removeScratch, runCli, tempDir } from "./support/verify-run.ts"

/* T-P6-700: the encoder has one module, and a function that calls one of another was reported as an internal error of ts-lean. */

const PROJECT = join(import.meta.dirname, "fixtures/analyze-call-of-another-module/tsconfig.json")
removeScratch()

interface Row {
  readonly module: string
  readonly fn: string
  readonly verdict: string
  readonly reason?: string
}

it("a function that calls one of another module is unknown for that call, and no internal error is reported", { timeout: 300_000 }, () => {
  const out = join(tempDir("tsl-call-of-another-module-"), "a.json")
  const run = runCli(["analyze", "--project", PROJECT, "--lean-replay", "off", "--out", out])
  expect(run.code, `${run.stdout}${run.stderr}`).toBe(0)
  const text = readFileSync(out, "utf8")
  expect(text).not.toContain("internal error")
  const rows = (JSON.parse(text) as { readonly functions: readonly Row[] }).functions.filter((r) => r.module === "src/input.ts")
  const called = { quarter: "half", sum: "add", next: "step", throughConstant: "same", renamed: "half", claimed: "half" }
  for (const [fn, callee] of Object.entries(called)) {
    const own = rows.filter((r) => r.fn === fn)
    expect(own.length, fn).toBeGreaterThan(0)
    for (const row of own) expect(row, fn).toMatchObject({ verdict: "unknown", reason: expect.stringMatching(new RegExp(`^unsupported forms truncate the unrolling: call to v:src/half\\.ts#${callee}(;|$)`)) })
  }
  expect(rows.filter((r) => r.fn === "wrong").map((r) => r.verdict)).toContain("REFUTED")
})
