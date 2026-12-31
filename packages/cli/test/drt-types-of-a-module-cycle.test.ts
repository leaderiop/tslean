import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { runDrt } from "@ts-lean/drt"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

const recorded = recordings(import.meta.url)

/** T-P6-413: the end-to-end half of `packages/translate/test/types-of-a-module-cycle.test.ts`, kept here because only a test of the cli may
 * reach its pipeline (check-step 82, rule (c)). The oracle of the program is built as its own Lean modules, so the codecs of the types that
 * `Shapes.lean` holds are used from the module of each function. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/translate/test/fixtures/types-of-a-module-cycle"
const MODULES = ["fields/m", "fields/use", "zod/errors", "zod/parse", "zod/types"].map((name) => `${DIR}/${name}.ts`)
const dir = mkdtempSync(join(tmpdir(), "tsl-types-of-a-cycle-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe("DRT on modules that import each other for a type (T-P6-413)", () => {
  it("values of the types that another module holds are read alike in Node and in Lean: 0 divergences", { timeout: 1800000 }, async () => {
    const { program } = await recorded(`${REPO}/${DIR}/tsconfig.json`)
    const modules = program.modules.filter((m) => MODULES.includes(m.path))
    const oracle = buildProgramOracle(processToolchain(resolveLake()), { modules, repository: REPO }, dir)
    if ("unavailable" in oracle) throw new Error(oracle.unavailable)
    const { functions, codec, literals } = corpusFunctions(modules, REPO)
    expect(functions.map((f) => f.name).sort()).toEqual(["a", "add", "all", "count", "depth", "describe", "f", "helper", "size", "valueOf"])
    const report = await runDrt({
      functions, codec, literals, oracle, modules: modules.map((m) => ({ path: m.path, tsirHash: "0".repeat(64) })),
      seed: 0x413, casesPerFunction: 100, timeoutMs: 8000, profile: "test", maxShrinks: 60,
    })
    expect(report.notRun).toEqual([])
    expect(report.divergences).toEqual([])
    expect(report.totals.harness).toBe(0)
    expect(report.verdict).toBe("pass")
    for (const f of report.functions) expect(f.ok, f.key).toBeGreaterThan(25)
  })
})
