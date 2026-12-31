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

/* T-P6-06: the end-to-end half of packages/front/test/class-heritage.test.ts, kept here because only a test under
 * packages/cli may reach the CLI pipeline (check-step 82, rule (c)). The front end's fixture is extracted, translated and
 * its oracle BUILT by the real Lean toolchain; the DRT runs the functions in Node and in the oracle. Subclass records (a
 * base in another module, a chain) are built by the generator and read on both sides; a thrown error class (through a
 * chain, with a forwarding constructor) round-trips the throw channel: Node's instance of the class against the Lean
 * error record of its native base. */

const REPO = resolve(import.meta.dirname, "../../..")
const FIXTURE = "packages/front/test/fixtures/class-heritage"
const RECORDS = `${FIXTURE}/records.ts`
const BASE = `${FIXTURE}/base.ts`
const ERRORS = `${FIXTURE}/errors.ts`
const SEED = 0x7e0f0606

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

async function drt(paths: readonly string[], names: readonly string[], prefix: string) {
  const selected = paths.map(moduleAt)
  const dir = mkdtempSync(join(tmpdir(), prefix))
  dirs.push(dir)
  const oracle = buildProgramOracle(processToolchain(resolveLake()), { modules: selected, repository: REPO }, dir)
  if ("unavailable" in oracle) throw new Error(oracle.unavailable)
  const corpus = corpusFunctions(selected, REPO)
  const functions = corpus.functions.filter((f) => names.includes(f.name))
  expect(functions.map((f) => f.name).sort()).toEqual([...names].sort())
  return runDrt({
    functions, codec: corpus.codec, literals: corpus.literals, oracle, modules: selected.map((m) => ({ path: m.path, tsirHash: "0".repeat(64) })),
    seed: SEED, casesPerFunction: 100, timeoutMs: 8000, profile: "test", maxShrinks: 60,
  })
}

describe("DRT agrees with Node on class heritage in real Lean (T-P6-06)", () => {
  it("subclass records (a chain, a base in another module, `implements`) built by the generator, passed and read: 0 divergences", { timeout: 1800000 }, async () => {
    // `viaBase` (a Point3 passed where a Point is expected): the record of Point drops `z`, an own property the object keeps,
    // but `baseX` reads only `x` and `y` and lets nothing of its parameter out, so the run agrees (T-P6-70; refused
    // TSL-E214 by T-P6-67 between the two).
    const report = await drt([BASE, RECORDS], ["sum3", "sum4", "nameLength", "baseX", "viaBase", "pairX"], "tsl-class-heritage-records-")
    expect(report.notRun).toEqual([])
    expect(report.divergences).toEqual([])
    expect(report.totals.harness).toBe(0)
    expect(report.verdict).toBe("pass")
    for (const f of report.functions) {
      expect(f.ok + f.throw, f.key).toBeGreaterThan(25)
      expect(f.distinctInputs, f.key).toBeGreaterThan(1)
    }
  })

  it("a thrown error class round-trips the throw channel: Node's instance against the error record of its native base, 0 divergences", { timeout: 1800000 }, async () => {
    const report = await drt([ERRORS], ["lookup", "checkDigit", "either"], "tsl-class-heritage-errors-")
    expect(report.notRun).toEqual([])
    expect(report.divergences).toEqual([])
    expect(report.totals.harness).toBe(0)
    expect(report.verdict).toBe("pass")
    for (const f of report.functions) expect(f.throw, f.key).toBeGreaterThan(0)
    // Both outcomes are exercised where the function can return.
    for (const f of report.functions.filter((g) => !g.key.endsWith("#either"))) expect(f.ok, f.key).toBeGreaterThan(0)
  })
})
