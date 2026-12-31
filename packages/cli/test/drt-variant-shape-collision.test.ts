import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { runDrt } from "@ts-lean/drt"
import type { DrtReport, OracleCommand } from "@ts-lean/drt"
import type { TsirModule } from "@ts-lean/tsir"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

const recorded = recordings(import.meta.url)

/* T-P6-41: the DRT gate, end to end, over two unions that share a member of the same shape (declared separately in each,
 * or one type literal that is a member of both), with string and boolean tags. The front end's fixture
 * (`packages/front/test/fixtures/variant-shape-collision`) is extracted, translated and its oracle BUILT by the real Lean
 * toolchain (a module whose narrowed member is projected on the union value does not build); `runDrt` generates values
 * of each union, passes them to the real TypeScript and to the Lean function, and compares the results.
 * `byKindData`, `kindToTag` and `bySuccess` read a shared member whose variant records are two Lean types (T-P6-398). */

const REPO = resolve(import.meta.dirname, "../../..")
const REL = "packages/front/test/fixtures/variant-shape-collision/input.ts"
const SEED = 0x7e0f0641
const CASES = 120

const FUNCTIONS = [
  "outcomeData", "altData", "outcomeToAlt", "altToOutcome", "viaAlt",
  "safeData", "safeAltData", "safeToAlt", "altToSafe",
  "sharedFirstData", "sharedSecondData", "holderData", "maybeSecond", "secondToFirst",
  "boolFirstData", "boolSecondData", "boolSecondToFirst", "byTagData", "byKindData", "kindToTag", "bySuccess", "wrapData", "wrapFirstData", "wrapSecondToFirst",
]

let dir = ""
let module: TsirModule
let oracle: OracleCommand
afterAll(() => {
  if (dir !== "") rmSync(dir, { recursive: true, force: true })
})

beforeAll(async () => {
  const { program } = await recorded(`${REPO}/packages/front/test/fixtures/variant-shape-collision/tsconfig.json`)
  module = program.modules.find((m) => m.path === REL) as TsirModule
  dir = mkdtempSync(join(tmpdir(), "tsl-drt-variant-shape-collision-"))
  const built = buildProgramOracle(processToolchain(resolveLake()), { modules: [module], repository: REPO }, dir)
  if ("unavailable" in built) throw new Error(built.unavailable)
  oracle = built
}, 900000)

async function run(names: readonly string[]): Promise<DrtReport> {
  const corpus = corpusFunctions([module], REPO)
  const functions = corpus.functions.filter((f) => names.includes(f.name))
  expect(functions.map((f) => f.name).sort()).toEqual([...names].sort())
  return runDrt({
    functions, codec: corpus.codec, literals: corpus.literals, oracle, modules: [{ path: REL, tsirHash: "0".repeat(64) }],
    seed: SEED, casesPerFunction: CASES, timeoutMs: 8000, profile: "test", maxShrinks: 60,
  })
}

describe("DRT agrees with Node on narrowed members shared between two unions (T-P6-41)", () => {
  it("every function of the fixture: 0 divergences, 0 harness failures, more than one distinct input each", { timeout: 900000 }, async () => {
    const report = await run(FUNCTIONS)
    expect(report.notRun).toEqual([])
    expect(report.divergences).toEqual([])
    expect(report.totals.harness).toBe(0)
    expect(report.verdict).toBe("pass")
    for (const f of report.functions) {
      expect(f.ok + f.throw, f.key).toBeGreaterThan(CASES / 2)
      expect(f.distinctInputs, f.key).toBeGreaterThan(1)
    }
  })
})
