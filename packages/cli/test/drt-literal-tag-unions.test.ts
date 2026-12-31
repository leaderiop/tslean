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

/* T-P6-14: the DRT gate, end to end, over unions discriminated by a common literal-typed property other than
 * `_tag`/`kind`/`type`: `code` and `status` (string literals) and `success` (boolean literals, `tsir/0.8`). The front
 * end's fixture (`packages/front/test/fixtures/literal-tag-unions`) is extracted, translated and its oracle BUILT by the
 * real Lean toolchain; `runDrt` generates values of each union (the arbitrary puts each variant's tag, a boolean for
 * `success`, into the tag field, `packages/drt/src/arbitrary.ts`), passes them to the real TypeScript and, through the
 * value codec (`{variant}` named `"true"`/`"false"`, `packages/tsir/src/value.ts`) and the oracle's decoder, to the Lean
 * function; a union result comes back the same way. */

const REPO = resolve(import.meta.dirname, "../../..")
const REL = "packages/front/test/fixtures/literal-tag-unions/input.ts"
const SEED = 0x7e0f0614
const CASES = 120

/** Every function of the fixture whose declarations map (the refused unions' functions, `injectExtra` and
 * `relabelExtra` (TSL-E305), are not candidates). The `as`
 * casts `castArm` and `castNamed` are left out: on the other arm the cast's assumption is false (Node reads `undefined`
 * where the declared result is a number, the model fails), which is the cast assumption's report, not this gate's. */
const STRING_TAGGED = ["issueBound", "issueLabel", "issueCode", "tooSmall", "parsedValue", "isAborted", "dirty", "twoTagsN", "byMode", "optionalMode", "kindFirst", "toFlatTagged", "issueFlat", "toFlatLitS"]
const BOOLEAN_TAGGED = ["unwrap", "unwrapFailureFirst", "unwrapNegated", "successOf", "succeed", "failWith", "switchSuccess", "toFlat", "notedValue", "injectRead", "injectTrue", "toFlatLit", "altValue", "relabel", "narrowedSuccess", "maybeUnwrap", "maybeData"]

let dir = ""
let module: TsirModule
let oracle: OracleCommand
afterAll(() => {
  if (dir !== "") rmSync(dir, { recursive: true, force: true })
})

beforeAll(async () => {
  const { program } = await recorded(`${REPO}/packages/front/test/fixtures/literal-tag-unions/tsconfig.json`)
  module = program.modules.find((m) => m.path === REL) as TsirModule
  dir = mkdtempSync(join(tmpdir(), "tsl-drt-literal-tag-unions-"))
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

function expectAgreement(report: DrtReport): void {
  expect(report.notRun).toEqual([])
  expect(report.divergences).toEqual([])
  expect(report.totals.harness).toBe(0)
  expect(report.verdict).toBe("pass")
  for (const f of report.functions) {
    expect(f.ok + f.throw, f.key).toBeGreaterThan(CASES / 2)
    expect(f.distinctInputs, f.key).toBeGreaterThan(1)
  }
}

describe("DRT agrees with Node on unions discriminated by any common literal-typed property (T-P6-14)", () => {
  it("string tags (`code`, `status`, a chosen `level`, `kind` before `code`): 0 divergences, 0 harness failures", { timeout: 900000 }, async () => {
    expectAgreement(await run(STRING_TAGGED))
  })

  it("boolean tags (`success`): 0 divergences, 0 harness failures, and both variants are generated", { timeout: 900000 }, async () => {
    const report = await run(BOOLEAN_TAGGED)
    expectAgreement(report)
    // `successOf` returns the tag itself: with more than one distinct input over 120 cases and a boolean result, both
    // variants reached the Lean function and agreed with Node.
    const successOf = report.functions.find((f) => f.key === `v:${REL}#successOf`)
    expect(successOf?.ok).toBe(CASES)
  })
})
