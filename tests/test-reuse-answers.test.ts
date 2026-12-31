import { readdirSync } from "node:fs"
import path from "node:path"
import { expect, it, vi } from "vitest"
import { lean } from "../packages/translate/test/support/lean-probe.ts"
import { record, timeNow } from "../packages/translate/test/support/lean-probe-cache.ts"
import { FRESH_TESTS, offReason } from "../scripts/lib/test-reuse.mjs"
import { dir, environment, root, store, test, useRepository } from "./support/reuse-repository.ts"

/** The kept answers of Lean and the reuse (T-P6-393). A file of its own: the probe loads the whole translator, and the other rows of tests/test-reuse.test.ts do not depend on that. */

/** Many processes per row, on a machine that may be busy with other checks: a bound on a hang only. */
vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })
useRepository()

it("a wrong answer of Lean that was kept is used by a test, and a run without reuse finds it and turns the reuse off", async () => {
  const answers = path.join(dir, "cache/tslean/lean-probe")
  // The answers are kept for this row on GitHub too, where the job switches that off.
  for (const [name, value] of Object.entries(environment({ TSL_LEAN_PROBE: "", TSL_LEAN_PROBE_CACHE: "", GITHUB_ACTIONS: "" }))) vi.stubEnv(name, value)
  try {
    const ask = () => lean("import Seven\nexample : seven = 7 := rfl\n", { workspace: root, buildTargets: ["Seven"] })
    expect(await ask()).toEqual({ status: 0, output: "" })
    const [entry] = readdirSync(answers)
    // The time of the files: `Date` is moved where this file runs alone, and also else it can be ahead of them. Such an answer does not count (T-P6-763).
    record(answers, path.basename(entry!, ".json"), { status: 1, output: "planted" }, timeNow())
    expect(await ask(), "the plant works").toEqual({ status: 1, output: "planted" })
    for (const [name, value] of Object.entries(FRESH_TESTS)) vi.stubEnv(name, value)
    await expect(ask()).rejects.toThrow('was exit 1, "planted", now it is exit 0, ""')
    expect(offReason(store)).toContain("turned off by a kept answer of Lean")
    vi.stubEnv("TSL_LEAN_PROBE_CACHE", "")
    expect(await ask(), "nobody takes it any more").toEqual({ status: 0, output: "" })
  } finally {
    vi.unstubAllEnvs()
  }
})
