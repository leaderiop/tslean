import { describe, expect, it } from "vitest"
import type { LeanRun } from "../../cli/src/lean/index.ts"
import { renderRun } from "./support/lean-probe.ts"

/** T-PIPE-06 review: `lean-probe.ts` is a wrapper over the Lean port, and its callers match on the text it renders
 * (`not.toContain("error")`, `KEYCASE n verdict`). The rendering keeps lake's shape: severity in every diagnostic row. */
describe("renderRun: the text of a Lean run, in the shape raw lake output had", () => {
  const run = (diagnostics: LeanRun["diagnostics"], lines: readonly string[]): LeanRun => ({ exit: 1, diagnostics: [...diagnostics], lines: [...lines] })
  it("renders each diagnostic as file:line:column: severity: message, then the plain lines", () => {
    const out = renderRun(run([{ file: "<Probe>/Probe.lean", line: 3, column: 8, severity: "error", message: "Type mismatch" }], ["KEYCASE 0 ok"]))
    expect(out).toBe("<Probe>/Probe.lean:3:8: error: Type mismatch\nKEYCASE 0 ok\n")
  })
  it("keeps warnings distinguishable from errors, and an empty run empty", () => {
    expect(renderRun(run([{ file: "A.lean", line: 1, column: 1, severity: "warning", message: "unused" }], []))).not.toContain("error")
    expect(renderRun(run([], []))).toBe("")
  })
})
