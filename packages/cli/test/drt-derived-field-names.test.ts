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

/* T-P6-254: the end-to-end row of `packages/translate/test/derived-field-names.test.ts`, which owns the fixture and says what
 * the rule is. It is here because only a test under packages/cli may reach the CLI pipeline (check-step 82, rule (c)).
 * Every function of the fixture runs in Node and in the oracle the real Lean toolchain builds, so a field with the name of
 * a constant Lean declares is also encoded, decoded, scripted as an operation of a port and bound as a service. */

const REPO = resolve(import.meta.dirname, "../../..")
const FIXTURE = "packages/translate/test/fixtures/derived-field-names"
const SEED = 0x254

describe("DRT of records and ports whose fields have the name of a constant Lean derives (T-P6-254)", () => {
  it("every function of the fixture answers in Lean what it answers in Node, its records and ports passed in and out", { timeout: 1800000 }, async () => {
    const { program, outcomes } = await recorded(`${REPO}/${FIXTURE}/tsconfig.json`)
    expect(outcomes.filter((o) => o.status === "refused").map((o) => `${o.decl} ${o.codes.join(",")}`)).toEqual([])
    const { modules } = program
    const dir = mkdtempSync(join(tmpdir(), "tsl-derived-field-names-"))
    try {
      const oracle = buildProgramOracle(processToolchain(resolveLake()), { modules, repository: REPO }, dir)
      if ("unavailable" in oracle) throw new Error(oracle.unavailable)
      const { functions, codec, literals } = corpusFunctions(modules, REPO, { effects: "run" })
      expect(functions.map((f) => f.name).sort()).toEqual(modules.flatMap((m) => [...m.functions, ...m.constants.filter((c) => c.exported)].map((f) => f.name)).sort())
      const report = await runDrt({
        functions, codec, literals, oracle, modules: modules.map((m) => ({ path: m.path, tsirHash: "0".repeat(64) })),
        seed: SEED, casesPerFunction: 80, timeoutMs: 20000, profile: "test", maxShrinks: 30,
      })
      // The rest is reached through these: a helper that is not exported, a constructor.
      expect(report.notRun.filter((f) => !/^(?:not exported: |a class member )/.test(f.reason))).toEqual([])
      expect(report.divergences).toEqual([])
      expect(report.totals.harness).toBe(0)
      expect(report.verdict).toBe("pass")
      // Each function returned a value on both sides, it did not only fail alike.
      for (const f of report.functions) expect(f.ok, f.key).toBeGreaterThan(f.key.endsWith("#FIXED") ? 0 : 4)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
