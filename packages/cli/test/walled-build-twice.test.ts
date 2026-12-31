import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { removeScratch, tsProject, verifyInProcess } from "./support/verify-run.ts"
import { args, ENTRIES, entries, newStore, put, report, SAME, watched } from "./support/walled-runs.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* See `walled-build.test.ts`: a real `verify`, twice. */

removeScratch()
afterEach(() => {
  vi.unstubAllEnvs()
})

describe("a real verify, twice", { timeout: 900_000 }, () => {
  beforeEach(() => {
    vi.stubEnv("TSL_BUILD_STORE", "on")
  })

  it("builds nothing the second time and reports the same; a changed program is built again; what lies in the workspace counts for nothing", async () => {
    const dir = tsProject({ "index.ts": SAME, "P.lean": "import TsLeanProject.Index\nopen TsLean TsLeanProject.Index in\ntheorem P.t : same (ε := Empty) (JsNum.int 2) = pure (JsNum.int 2) := by rfl\n" })
    const store = newStore()
    // A run without a wall was stopped: the next one empties the store, and keeps what it builds all the same.
    put(join(store, ".lake/ts-lean-trusted"), { stopped: "" })
    const run = async (): Promise<readonly [number, readonly string[], string]> => {
      const { toolchain, built } = watched()
      const { code, stdout } = await verifyInProcess(args(dir), toolchain, store)
      return [code, built, stdout]
    }
    const [code, built, said] = await run()
    expect(code, said).toBe(0)
    expect([built, entries(store).length]).toEqual([["TsLeanProject", "P"], 2])
    expect(said).not.toContain("kept")
    const first = report(dir)
    // The compiled files that the first run left in the workspace, changed under the names that Lake believes.
    const left = join(dir, "out/workspace", ENTRIES, "lib/lean/TsLeanProject/Index.olean")
    writeFileSync(left, "forged")
    expect((await run()).slice(0, 2)).toEqual([0, []])
    expect(report(dir)).toBe(first)
    expect(readFileSync(left, "utf8")).not.toBe("forged")
    writeFileSync(join(dir, "index.ts"), SAME.replace("return n", "return n + 1"))
    // The theorem is false of this program.
    expect((await run()).slice(0, 2)).toEqual([1, ["TsLeanProject", "P"]])
  })
})
