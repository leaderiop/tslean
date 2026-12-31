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

/* T-P6-135: the DRT over a union of primitives and one record (`string | Options`), end to end. The oracle of the
 * fixture is built with the real Lean toolchain, and every function of it runs against Node, one of them with a wrong
 * model. The generator and the comparison have their own rows in `packages/drt/test/record-member-union.test.ts`. */

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x)
const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/drt/test/fixtures/record-member-union"
const REL = `${DIR}/input.ts`
const CASES = 120
/** The function whose model the test makes wrong. */
const WRONG = "sizeOf"
const AGREEING = ["same", "textOf", "chosen", "fourKinds", "held", "swapped", "records", "maybe", "lookup", "sameTree", "leftOf", "leafSize", "shapeOf"]

let dir = ""
let module: TsirModule
let oracle: OracleCommand

/** The module with the literal `from` of `WRONG` replaced by `to`: a model that is not its source's. */
function seeded(mod: TsirModule, from: number, to: number): TsirModule {
  let hits = 0
  const functions = mod.functions.map((f) =>
    f.name !== WRONG ? f : (JSON.parse(JSON.stringify(f), (_key, v: unknown) => {
      if (isRecord(v) && v["value"] === from) {
        hits += 1
        return { ...v, value: to }
      }
      return v
    }) as typeof f))
  // The literal and its literal type.
  expect(hits).toBe(2)
  return { ...mod, functions }
}

describe("the DRT gate over a union with a record member, against the real oracle (T-P6-135)", () => {
  beforeAll(async () => {
    const { program } = await recorded(`${REPO}/${DIR}/tsconfig.json`)
    module = seeded(program.modules.find((m) => m.path === REL) as TsirModule, 7, 8)
    dir = mkdtempSync(join(tmpdir(), "tsl-drt-record-member-"))
    const built = buildProgramOracle(processToolchain(resolveLake()), { modules: [module], repository: REPO }, dir)
    if ("unavailable" in built) throw new Error(built.unavailable)
    oracle = built
  }, 900000)
  afterAll(() => {
    if (dir !== "") rmSync(dir, { recursive: true, force: true })
  })

  const run = async (names: readonly string[]): Promise<DrtReport> => {
    const corpus = corpusFunctions([module], REPO)
    const functions = corpus.functions.filter((f) => names.includes(f.name))
    expect(functions.map((f) => f.name).sort()).toEqual([...names].sort())
    return runDrt({
      functions, codec: corpus.codec, literals: corpus.literals, oracle, modules: [{ path: REL, tsirHash: "0".repeat(64) }],
      seed: 0x7e0f0135, casesPerFunction: CASES, timeoutMs: 8000, profile: "test", maxShrinks: 60,
    })
  }

  it("every function that takes, holds or returns such a union runs and agrees with Node", { timeout: 900000 }, async () => {
    const report = await run(AGREEING)
    expect(report.notRun).toEqual([])
    expect(report.divergences).toEqual([])
    expect(report.totals.harness).toBe(0)
    expect(report.verdict).toBe("pass")
    for (const f of report.functions) {
      expect(f.ok, f.key).toBeGreaterThan(CASES / 2)
      expect(f.distinctInputs, f.key).toBeGreaterThan(1)
    }
  })

  it("control: a wrong model of the record member's branch diverges", { timeout: 900000 }, async () => {
    const report = await run([WRONG])
    expect(report.verdict).toBe("fail")
    expect(report.divergences.length).toBeGreaterThan(0)
    expect(JSON.stringify(report.divergences)).toContain("ok/ok")
  })
})
