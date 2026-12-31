import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, expect, it } from "vitest"
import { runDrt } from "@ts-lean/drt"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { summaryLine } from "../src/commands/drt.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

const recorded = recordings(import.meta.url)

/* T-P6-262: a `void` may be any value, and the model holds none of them (`TsLean.JsVoid`). The gate that compares Node
 * with the oracle leaves such a value out and counts the case: it reports neither a divergence of a right program nor an
 * agreement on a value that it did not compare. Real Lean, real Node; the rows without a process are in
 * packages/drt/test/dropped-void-values.test.ts. */

const REPO = resolve(import.meta.dirname, "../../..")
const INPUT = "packages/cli/test/fixtures/drt-dropped-void/input.ts"
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

it("counts each case in which a `void` held a value, and compares the rest of the result", { timeout: 1800000 }, async () => {
  const { program, outcomes } = await recorded(`${REPO}/${INPUT.replace("input.ts", "tsconfig.json")}`)
  expect(outcomes.filter((o) => o.status !== "extracted").map((o) => o.decl)).toEqual([])
  const modules = program.modules.filter((m) => m.path === INPUT)
  const dir = mkdtempSync(join(tmpdir(), "tsl-dropped-void-"))
  dirs.push(dir)
  const oracle = buildProgramOracle(processToolchain(resolveLake()), { modules, repository: REPO }, dir)
  if ("unavailable" in oracle) throw new Error(oracle.unavailable)
  const corpus = corpusFunctions(modules, REPO)
  const report = await runDrt({
    functions: corpus.functions, codec: corpus.codec, literals: corpus.literals, oracle, modules: [{ path: INPUT, tsirHash: "0".repeat(64) }],
    seed: 0x262, casesPerFunction: 20, timeoutMs: 8000, profile: "test", maxShrinks: 20,
  })
  expect(report.divergences).toEqual([])
  expect(report.harness).toEqual([])
  expect(report.notRun.map((n) => n.key.split("#")[1])).toEqual(["adder", "given", "next", "nothing"])
  expect(Object.fromEntries(report.functions.map((f) => [f.key.slice(f.key.indexOf("#") + 1), [f.ok, f.dropped]]))).toEqual({
    number: [20, 20], aFunction: [20, 20], field: [20, 20], element: [20, 20], awaited: [20, 20], undefinedOnly: [20, undefined], neverThere: [20, undefined],
  })
  expect(report.totals.dropped).toBe(100)
  expect(summaryLine(report)).toContain("agree 140 (ok 140, throw 0; in 100 of them a value at a void place was not compared)")
})
