import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { runDrt } from "@ts-lean/drt"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"

/* T-P6-09: the end-to-end half of packages/front/test/class-member-kinds.test.ts, kept here because only a test under
 * packages/cli may reach the CLI pipeline (check-step 82, rule (c)). The front end's fixture is extracted, translated and
 * its oracle BUILT by the real Lean toolchain; the DRT runs the functions in Node and in the oracle. A class with a
 * constructor (that computes a field and, in `Positive`, throws), a field initialiser, get accessors and a static method:
 * each function builds an instance with `new` or the static method, and reads its fields and accessors (Instruction 5).
 * The corpus is filtered to these module functions (NAMES) until T-P6-49: the class member functions (`Rect.constructor`,
 * `Rect.area`, `Rect.square`, …) are oracle entries Node cannot call as module exports (harness failures), and a function
 * that returns an instance diverges (`shape`: an instance, the model has plain values only). */

const REPO = resolve(import.meta.dirname, "../../..")
const FIXTURE = "packages/front/test/fixtures/class-member-kinds"
const ADMITTED = `${FIXTURE}/admitted.ts`
const SEED = 0x7e0f0609
const NAMES = ["rectWidth", "rectArea", "rectPerimeter", "squareSide", "defaultsCount", "positiveDoubled", "rectKind"]

let module: TsirModule | undefined
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

beforeAll(async () => {
  const { program } = await extractTypeValid(`${REPO}/${FIXTURE}/tsconfig.json`, { repoRoot: REPO })
  module = program.modules.find((m) => m.path === ADMITTED)
}, 600000)

describe("DRT agrees with Node on class member kinds in real Lean (T-P6-09)", () => {
  it("a constructor, a field initialiser, get accessors and a static method: 0 divergences", { timeout: 1800000 }, async () => {
    if (module === undefined) throw new Error(`no module ${ADMITTED}`)
    const dir = mkdtempSync(join(tmpdir(), "tsl-class-member-kinds-"))
    dirs.push(dir)
    const oracle = buildProgramOracle(processToolchain(resolveLake()), { modules: [module], repository: REPO }, dir)
    if ("unavailable" in oracle) throw new Error(oracle.unavailable)
    const corpus = corpusFunctions([module], REPO)
    const functions = corpus.functions.filter((f) => NAMES.includes(f.name))
    expect(functions.map((f) => f.name).sort()).toEqual([...NAMES].sort())
    const report = await runDrt({
      functions, codec: corpus.codec, literals: corpus.literals, oracle, modules: [{ path: ADMITTED, tsirHash: "0".repeat(64) }],
      seed: SEED, casesPerFunction: 100, timeoutMs: 8000, profile: "test", maxShrinks: 60,
    })
    expect(report.notRun).toEqual([])
    expect(report.divergences).toEqual([])
    expect(report.totals.harness).toBe(0)
    expect(report.verdict).toBe("pass")
    for (const f of report.functions) expect(f.ok, f.key).toBeGreaterThan(0)
    // The throwing constructor is exercised on both outcomes.
    expect(report.functions.find((f) => f.key.endsWith("#positiveDoubled"))?.throw).toBeGreaterThan(0)
    for (const f of report.functions.filter((g) => !g.key.endsWith("#defaultsCount"))) expect(f.distinctInputs, f.key).toBeGreaterThan(1)
  })
})
