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

/* T-P6-430: a value thrown under the opaque error carrier is captured in Node with no type, as the object or the `Map` it is, and the
 * oracle's answer must be the same one. The rows against Lean alone are in `thrown-dictionary.test.ts` of the translator. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/translate/test/fixtures/thrown-dictionary"

describe("DRT tells a thrown dictionary from a thrown Map (T-P6-430)", () => {
  it("0 divergences: those that throw one under no type, and those that return one at its type", { timeout: 900000 }, async () => {
    const { program } = await recorded(`${REPO}/${DIR}/tsconfig.json`)
    const path = `${DIR}/input.ts`
    const module = program.modules.find((m) => m.path === path)!
    const dir = mkdtempSync(join(tmpdir(), "tsl-drt-thrown-dictionary-"))
    try {
      const oracle = buildProgramOracle(processToolchain(resolveLake()), { modules: [module], repository: REPO }, dir)
      if ("unavailable" in oracle) throw new Error(oracle.unavailable)
      const corpus = corpusFunctions([module], REPO)
      const exported = corpus.functions.filter((f) => f.name !== "dict" && f.name !== "map")
      const report = await runDrt({
        functions: exported, codec: corpus.codec, literals: corpus.literals, oracle, modules: [{ path, tsirHash: "0".repeat(64) }],
        seed: 7, casesPerFunction: 60, timeoutMs: 8000, profile: "test", maxShrinks: 30,
      })
      expect(report.notRun).toEqual([])
      expect(report.divergences).toEqual([])
      expect(report.verdict).toBe("pass")
      expect(report.functions.filter((f) => f.throw > 5)).toHaveLength(26)
      expect(report.functions.filter((f) => f.throw === 0).map((f) => f.key.split("#")[1]).sort()).toEqual(["returnsDict", "returnsMap", "takesHeld"])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
