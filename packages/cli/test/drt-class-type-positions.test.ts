import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { runDrt } from "@ts-lean/drt"
import type { TsirModule } from "@ts-lean/tsir"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

const recorded = recordings(import.meta.url)

/* T-P6-05: the end-to-end half of the front end's `packages/front/test/class-type-positions.test.ts`, kept here because
 * only a test under packages/cli may reach the CLI pipeline (check-step 82, rule (c)). The front end's fixture
 * (`packages/front/test/fixtures/class-type-positions`) is extracted, translated and its oracle BUILT by the real Lean
 * toolchain; DRT runs the functions in Node and in the oracle. An instance of an admitted class is built by the DRT's
 * generator (a record value; `new` is outside the registry, TSL-E205), passed and read on both sides. The methods module
 * (review F1) also proves that a module holding refused method reads still builds: before the fix `lake build tsl-oracle`
 * failed on a `field` read of a method the record does not have. */

const REPO = resolve(import.meta.dirname, "../../..")
const FIXTURE = "packages/front/test/fixtures/class-type-positions"
const REL = `${FIXTURE}/input.ts`
const METHODS_REL = `${FIXTURE}/methods.ts`
const SEED = 0x7e0f0605

let modules: readonly TsirModule[] = []
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

beforeAll(async () => {
  const { program } = await recorded(`${REPO}/${FIXTURE}/tsconfig.json`)
  modules = program.modules
}, 600000)

const moduleAt = (path: string): TsirModule => {
  const module = modules.find((m) => m.path === path)
  if (module === undefined) throw new Error(`no module ${path}`)
  return module
}

function build(module: TsirModule, prefix: string) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  dirs.push(dir)
  const built = buildProgramOracle(processToolchain(resolveLake()), { modules: [module], repository: REPO }, dir)
  if ("unavailable" in built) throw new Error(built.unavailable)
  return built
}

describe("a method of an admitted class is not a field of its record, end to end (T-P6-05 review F1)", () => {
  it("the methods module still builds in real Lean, and its field reads agree with Node (0 divergences)", { timeout: 1800000 }, async () => {
    const module = moduleAt(METHODS_REL)
    const oracle = build(module, "tsl-class-type-methods-")
    const names = ["readN", "readNOpt", "destrN"]
    const corpus = corpusFunctions([module], REPO)
    const functions = corpus.functions.filter((f) => names.includes(f.name))
    expect(functions.map((f) => f.name).sort()).toEqual([...names].sort())
    const report = await runDrt({
      functions, codec: corpus.codec, literals: corpus.literals, oracle, modules: [{ path: METHODS_REL, tsirHash: "0".repeat(64) }],
      seed: SEED, casesPerFunction: 50, timeoutMs: 8000, profile: "test", maxShrinks: 60,
    })
    expect(report.notRun).toEqual([])
    expect(report.divergences).toEqual([])
    expect(report.verdict).toBe("pass")
  })
})

describe("DRT agrees with Node on class-typed values in real Lean (T-P6-05)", () => {
  it("an instance built by the generator, passed and read, gives the same result: 0 divergences, every function run", { timeout: 1800000 }, async () => {
    const module = moduleAt(REL)
    const oracle = build(module, "tsl-class-type-positions-")
    const names = ["sumXY", "start", "width", "labelOf", "sumOfStart"]
    const corpus = corpusFunctions([module], REPO)
    const functions = corpus.functions.filter((f) => names.includes(f.name))
    expect(functions.map((f) => f.name).sort()).toEqual([...names].sort())
    const report = await runDrt({
      functions, codec: corpus.codec, literals: corpus.literals, oracle, modules: [{ path: REL, tsirHash: "0".repeat(64) }],
      seed: SEED, casesPerFunction: 100, timeoutMs: 8000, profile: "test", maxShrinks: 60,
    })
    expect(report.notRun).toEqual([])
    expect(report.divergences).toEqual([])
    expect(report.totals.harness).toBe(0)
    expect(report.verdict).toBe("pass")
    // A fractional number is the one input the model refuses to compute on; most cases complete on both sides.
    for (const f of report.functions) {
      expect(f.ok + f.throw, f.key).toBeGreaterThan(25)
      expect(f.distinctInputs, f.key).toBeGreaterThan(1)
    }
  })
})
