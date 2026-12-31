import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { runDrt, undeclaredFields } from "@ts-lean/drt"
import type { OracleCommand } from "@ts-lean/drt"
import type { TsirModule } from "@ts-lean/tsir"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

const recorded = recordings(import.meta.url)

/* T-P6-69: the end-to-end DRT row of a value of a wider record type at an interface, alias or object record type, kept
 * here because only a test under packages/cli may reach the CLI pipeline (check-step 82, rule (c)). The fixture is
 * extracted, translated and its oracle BUILT by the real Lean toolchain; DRT runs every function in Node and in the oracle.
 * TypeScript does not excess-check a value that is not a fresh literal, so `const o = { x, y: 2, z: 3 }; return o` is an
 * `IPt`; the translation converts `o` to the record (D-02) and Node returns the object with `z`. Before T-P6-69 the DRT
 * held that plain object to the record's keys and reported `$.z: undeclared field on the Node value` on every case of
 * every wide* function but `wideReadArgument` (572 divergences: the handoff); a plain object at a declared plain record
 * type is now compared by its declared fields (EL-COMP-009 §8.3), as verified code reads it (R-Exact refuses every
 * reflective read of a value that is not exact, EL-COMP-007 §6). An admitted record class's instance is still held to its
 * record's keys (packages/drt/test/record-wider-value-plain.test.ts). */

const REPO = resolve(import.meta.dirname, "../../..")
const FIXTURE = "packages/cli/test/fixtures/record-wider-value-plain"
const INPUT = `${FIXTURE}/input.ts`
const SEED = 0x7e0f0669
const WIDE = ["wideIface", "wideAlias", "wideField", "wideElement", "wideArgument", "wideReadArgument", "wideOption", "wideThrow"]
const EXACT = ["idI", "takeI", "exactLocal", "exactParam", "exactArgument", "exactField", "exactElements"]

let module: TsirModule | undefined
let outcomes: readonly { readonly decl: string; readonly status: string }[] = []
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

beforeAll(async () => {
  const result = await recorded(`${REPO}/${FIXTURE}/tsconfig.json`)
  module = result.program.modules.find((m) => m.path === INPUT)
  outcomes = result.outcomes
}, 600000)

let cached: { module: TsirModule; oracle: OracleCommand; corpus: ReturnType<typeof corpusFunctions> } | undefined
function built(): NonNullable<typeof cached> {
  if (cached !== undefined) return cached
  if (module === undefined) throw new Error(`no module ${INPUT}`)
  const dir = mkdtempSync(join(tmpdir(), "tsl-record-wider-plain-"))
  dirs.push(dir)
  const oracle = buildProgramOracle(processToolchain(resolveLake()), { modules: [module], repository: REPO }, dir)
  if ("unavailable" in oracle) throw new Error(oracle.unavailable)
  cached = { module, oracle, corpus: corpusFunctions([module], REPO) }
  return cached
}

describe("DRT agrees with Node on a wider record value at a declared plain record type, in real Lean (T-P6-69)", () => {
  it("every function of the fixture is extracted: the wider value is converted at the flow, not refused", () => {
    for (const name of [...WIDE, ...EXACT]) expect(outcomes.find((o) => o.decl === `v:${INPUT}#${name}`)?.status, name).toBe("extracted")
  })

  it("the Node value keeps the extra own key the record drops (what the strict walk reports), and DRT reports 0 divergences, 0 harness", { timeout: 1800000 }, async () => {
    const { oracle, corpus } = built()
    const functions = corpus.functions
    const wideIface = functions.find((f) => f.name === "wideIface")!
    // The Node object at the declared type holds `z`: without the instance paths, the walk names it.
    expect(undeclaredFields({ x: 1, y: 2, z: 3 }, wideIface.result, corpus.codec.types)).toEqual(["$.z: undeclared field on the Node value"])
    const report = await runDrt({
      functions, codec: corpus.codec, literals: corpus.literals, oracle, modules: [{ path: INPUT, tsirHash: "0".repeat(64) }],
      seed: SEED, casesPerFunction: 100, timeoutMs: 8000, profile: "test", maxShrinks: 60,
    })
    expect(report.divergences).toEqual([])
    expect(report.totals.divergences).toBe(0)
    expect(report.totals.harness).toBe(0)
    expect(report.harness).toEqual([])
    expect(report.verdict).toBe("pass")
    expect(report.notRun).toEqual([])
    expect(report.functions.map((f) => f.key.slice(f.key.indexOf("#") + 1)).sort()).toEqual([...WIDE, ...EXACT].sort())
    for (const f of report.functions) expect([f.key, f.divergences, f.harness]).toEqual([f.key, 0, 0])
    // The wide functions ran and agreed (a throw counts as agreeing when both sides threw the same record).
    for (const name of WIDE) {
      const f = report.functions.find((r) => r.key.endsWith(`#${name}`))!
      expect(f.ok + f.throw, name).toBeGreaterThan(50)
    }
    expect(report.blindSpots.filter((b) => b.startsWith("an extra own property of a plain object at a declared plain record type"))).toHaveLength(1)
  })
})
