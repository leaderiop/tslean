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

/* T-P6-277: the DRT gate on a spread of a record with an optional key, end to end (only a test under packages/cli may reach
 * the CLI pipeline, check-step 82 rule (c)). `{ ...a, ...b }` with `b: { n?: number; m: number }` is right in Lean, and the
 * gate reported a divergence in a third of the cases: it called Node with `n: undefined`, which the type excludes under
 * `exactOptionalPropertyTypes`. Where the type admits it (`n?: number | undefined`, or the flag off) it is still drawn. */

const REPO = resolve(import.meta.dirname, "../../..")
const FIXTURE = "packages/cli/test/fixtures/exact-optional-field"
const SEED = 0x254

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

async function gate(kind: "exact" | "loose") {
  const path = `${FIXTURE}/${kind}/input.ts`
  const { program, outcomes } = await recorded(`${REPO}/${FIXTURE}/${kind}/tsconfig.json`)
  const module = program.modules.find((m) => m.path === path)!
  const dir = mkdtempSync(join(tmpdir(), "tsl-exact-optional-"))
  dirs.push(dir)
  const oracle = buildProgramOracle(processToolchain(resolveLake()), { modules: [module], repository: REPO }, dir)
  if ("unavailable" in oracle) throw new Error(oracle.unavailable)
  const corpus = corpusFunctions([module], REPO)
  const report = await runDrt({
    functions: corpus.functions, codec: corpus.codec, literals: corpus.literals, oracle, modules: [{ path, tsirHash: "0".repeat(64) }],
    seed: SEED, casesPerFunction: 100, timeoutMs: 8000, profile: "test", maxShrinks: 60,
  })
  return { report, refused: outcomes.filter((o) => o.status === "refused").map((o) => `${o.decl.split("#")[1]}:${o.codes.join("+")}`) }
}

describe("the gate calls a function with values its declared types allow (T-P6-277)", () => {
  it("a spread of an exact optional key agrees in every case, and so do the reads of a key that admits `undefined` and the flows into it", { timeout: 1800000 }, async () => {
    const { report, refused } = await gate("exact")
    expect(refused).toEqual([])
    expect(report.divergences).toEqual([])
    expect(report.notRun).toEqual([])
    expect(report.verdict).toBe("pass")
    expect(report.functions.map((f) => [f.key.split("#")[1], f.ok])).toEqual(["flowCallback", "flowFold", "flowFunction", "flowKind", "flowList", "flowNested", "flowNil", "flowPredicate", "flowRecord", "flowTuple", "flowUnion", "merged", "mergedRef", "openAbsent", "openFromExact", "openRead", "openSame", "openUpdate"].map((name) => [name, 100]))
  })

  it("with the flag off the spread is refused (TSL-E246), and the reads agree on a present `undefined`", { timeout: 1800000 }, async () => {
    const { report, refused } = await gate("loose")
    expect(refused).toEqual(["merged:TSL-E246"])
    expect(report.divergences).toEqual([])
    expect(report.verdict).toBe("pass")
    expect(report.functions.map((f) => [f.key.split("#")[1], f.ok])).toEqual([["read", 100], ["same", 100]])
  })
})
