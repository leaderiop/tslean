import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { runDrt } from "@ts-lean/drt"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

const recorded = recordings(import.meta.url)

/* T-P6-279: a value thrown under the opaque error carrier is captured in Node with no type, so it has each constant of its type
 * (EL-COMP-018), and the oracle's answer must have it too. The fixture's rows against Lean are in `throw-values.test.ts` of the translator. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/translate/test/fixtures/throw-values"
const THROWERS = ["constantThrower", "otherConstantThrower", "onlyConstantThrower", "constantTupleThrower", "constantInRecordThrower", "constantUnionThrower", "constantVariantThrower"]

describe("DRT compares the constants of a thrown value (T-P6-279)", () => {
  it("0 divergences, and every function throws", { timeout: 900000 }, async () => {
    const { program } = await recorded(`${REPO}/${DIR}/tsconfig.json`)
    const path = `${DIR}/input.ts`
    const module = program.modules.find((m) => m.path === path)!
    const dir = mkdtempSync(join(tmpdir(), "tsl-drt-thrown-constants-"))
    try {
      const oracle = buildProgramOracle(processToolchain(resolveLake()), { modules: [module], repository: REPO }, dir)
      if ("unavailable" in oracle) throw new Error(oracle.unavailable)
      const corpus = corpusFunctions([module], REPO)
      const report = await runDrt({
        functions: corpus.functions.filter((f) => THROWERS.includes(f.name)), codec: corpus.codec, literals: corpus.literals, oracle, modules: [{ path, tsirHash: "0".repeat(64) }],
        seed: 7, casesPerFunction: 60, timeoutMs: 8000, profile: "test", maxShrinks: 30,
      })
      expect(report.notRun).toEqual([])
      expect(report.divergences).toEqual([])
      expect(report.verdict).toBe("pass")
      expect(report.functions).toHaveLength(THROWERS.length)
      for (const f of report.functions) expect(f.throw, f.key).toBeGreaterThan(5)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
