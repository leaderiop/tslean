import { readFileSync } from "node:fs"
import path from "node:path"
import { expect, it } from "vitest"

/** T-P6-391: the watchdog of helper programs is kept twice, because the Lean module imports nothing outside itself (D-12
 * L2) and `drt` must not import the Lean module (ADR-EL-002). A change of one is a change of both. */
it("the two copies of helper-watch.ts are the same file", () => {
  const [drt, lean] = ["packages/drt/src/helper-watch.ts", "packages/cli/src/lean/helper-watch.ts"].map((file) => readFileSync(path.resolve(import.meta.dirname, "..", file), "utf8"))
  expect(lean).toBe(drt)
})
