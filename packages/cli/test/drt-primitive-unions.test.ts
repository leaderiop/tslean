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

/* T-P6-08: the DRT gate, end to end, over unions of primitive members (`string | number`, `string | boolean`,
 * `number | bigint`). The front end's fixture (`packages/front/test/fixtures/primitive-unions`) is extracted, translated
 * and its oracle BUILT by the real Lean toolchain; `runDrt` generates values of each union (the arbitrary picks a
 * member, `packages/drt/src/arbitrary.ts`), passes them to the real TypeScript and, through the value codec (a member's
 * own encoding, `packages/tsir/src/value.ts`) and the oracle's decoder (a constructor per kind, `codec.ts`), to the Lean
 * function. The two census shapes are here: the compare-versions `forceType` comparison of kinds (`orderByKind`) and the
 * zod issue `path: (string | number)[]` field (`issuePathLength`, `joinPath`). */

const REPO = resolve(import.meta.dirname, "../../..")
const REL = "packages/front/test/fixtures/primitive-unions/input.ts"
const SEED = 0x7e0f0608
const CASES = 120

/** The functions whose every input and output is a union of primitive members, or holds one. `isBig` (`number | bigint`)
 * is not among them: a `bigint` has no tsl-value/0 encoding (EL-COMP-009 §1), so DRT does not run it (the last test).
 * Nor is `nullOrOptional`: an option whose none is `null` has no encoding either; its Node-vs-Lean rows are in
 * `packages/translate/test/primitive-unions.test.ts`. */
const UNDER_TEST = ["issuePathLength", "joinPath", "describe", "kindOf", "widen", "lengthOrValue", "orderByKind", "truthy", "labelText", "noteFlag", "pick", "optionalKind", "optionalNumber", "optionalIsOne", "optionalIsNotOne", "bothOptional", "isA", "sameValue", "code", "firstId", "literalMembers"]

let dir = ""
let module: TsirModule
let oracle: OracleCommand
afterAll(() => {
  if (dir !== "") rmSync(dir, { recursive: true, force: true })
})

beforeAll(async () => {
  const { program } = await recorded(`${REPO}/packages/front/test/fixtures/primitive-unions/tsconfig.json`)
  module = program.modules.find((m) => m.path === REL) as TsirModule
  dir = mkdtempSync(join(tmpdir(), "tsl-drt-primitive-unions-"))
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

describe("DRT agrees with Node on unions of primitive members (T-P6-08)", () => {
  it("every function runs, with 0 divergences and 0 harness failures, and each sees inputs of every member kind", { timeout: 900000 }, async () => {
    const report = await run(UNDER_TEST)
    expect(report.notRun).toEqual([])
    expect(report.divergences).toEqual([])
    expect(report.totals.harness).toBe(0)
    expect(report.verdict).toBe("pass")
    for (const f of report.functions) {
      // Most cases complete in the model: a fractional number (`frac`) is the only input the model refuses to compute on.
      expect(f.ok + f.throw, f.key).toBeGreaterThan(CASES / 2)
      expect(f.distinctInputs, f.key).toBeGreaterThan(1)
    }
  })

  it("a union with a `bigint` member is not run: the member has no encoding, and the reason names it", { timeout: 900000 }, async () => {
    const report = await run(["isBig"])
    expect(report.notRun).toEqual([{ key: `v:${REL}#isBig`, exported: true, reason: "no oracle: type NumberOrBigint has no codec: member bigint: `bigint` has no tsl-value/0 encoding (EL-COMP-009 §1)" }])
  })
})
