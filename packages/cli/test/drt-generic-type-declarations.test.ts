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

/* T-P6-13: the end-to-end half of the front end's `packages/front/test/generic-type-declarations.test.ts`, kept here
 * because only a test under packages/cli may reach the CLI pipeline (check-step 82, rule (c)). The fixture's functions
 * over generic records instantiated at `string` (`Box__str`) and at `number` (`Box__num`, `Pair__num_str`, a recursive
 * `Chain__num`) are extracted, translated and their oracle BUILT by the real Lean toolchain; DRT runs them in Node and in
 * the oracle with generated records of each instantiation. */

const REPO = resolve(import.meta.dirname, "../../..")
const FIXTURE = "packages/front/test/fixtures/generic-type-declarations"
const REL = `${FIXTURE}/input.ts`
const SEED = 0x7e0f0613

let module: TsirModule | undefined
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

beforeAll(async () => {
  const { program } = await recorded(`${REPO}/${FIXTURE}/tsconfig.json`)
  module = program.modules.find((m) => m.path === REL)
}, 600000)

describe("DRT agrees with Node on generic records instantiated at string and at number, in real Lean (T-P6-13)", () => {
  it("every function over an instantiation runs, with 0 divergences", { timeout: 1800000 }, async () => {
    if (module === undefined) throw new Error(`no module ${REL}`)
    const dir = mkdtempSync(join(tmpdir(), "tsl-generic-type-declarations-"))
    dirs.push(dir)
    const oracle = buildProgramOracle(processToolchain(resolveLake()), { modules: [module], repository: REPO }, dir)
    if ("unavailable" in oracle) throw new Error(oracle.unavailable)
    const names = ["unboxString", "unboxNumber", "pairFirst", "pairBoth", "boxedPair", "callValueOf", "chainHead"]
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
    for (const f of report.functions) {
      expect(f.ok + f.throw, f.key).toBeGreaterThan(25)
      expect(f.distinctInputs, f.key).toBeGreaterThan(1)
    }
  })
})
