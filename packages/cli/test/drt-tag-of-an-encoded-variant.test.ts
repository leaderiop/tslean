import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { runDrt } from "@ts-lean/drt"
import type { DrtFunction, DrtReport, OracleCommand } from "@ts-lean/drt"
import type { TsirModule } from "@ts-lean/tsir"
import { runAnalyze } from "../src/commands/analyze.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

const recorded = recordings(import.meta.url)

/* T-P6-352: the DRT gate, end to end, at the type of ONE variant of a union. The TSIR record of a variant leaves its tag out, so the gate called
 * Node with a value that had no tag (a right model diverged), and took a result with any tag for the variant (a wrong model agreed). Both
 * directions are here: the program against its own oracle, and `other-tags.ts`, whose values differ in the tag alone, against the same. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/cli/test/fixtures/tag-of-an-encoded-variant"
const CASES = 40
const RIGHT = [
  "asSides", "extracted", "forkOf", "inField", "inList", "inMap", "inOption", "inTuple", "kindOf", "kindOnly", "leafOf", "low", "made", "madeIo", "madeLow", "noOf", "num", "ofKinds",
  "ofR", "ofSides", "ofTree", "ofU", "okOf", "plainOf", "sameA", "sameIo", "sameNo", "sideOf", "tagOf", "thrown", "typeU", "widened",
]
const WRONG = ["asSides", "inField", "inOption", "inTuple", "made", "madeIo", "sameA", "sameIo", "sameNo", "tagOf"]

let dir = ""
let module: TsirModule
let oracle: OracleCommand
afterAll(() => {
  if (dir !== "") rmSync(dir, { recursive: true, force: true })
})

beforeAll(async () => {
  const { program } = await recorded(`${REPO}/${DIR}/tsconfig.json`)
  module = program.modules.find((m) => m.path === `${DIR}/input.ts`) as TsirModule
  dir = mkdtempSync(join(tmpdir(), "tsl-drt-tag-of-a-variant-"))
  const built = buildProgramOracle(processToolchain(resolveLake()), { modules: [module], repository: REPO }, dir)
  if ("unavailable" in built) throw new Error(built.unavailable)
  oracle = built
}, 900000)

async function run(names: readonly string[], as: (f: DrtFunction) => DrtFunction = (f) => f): Promise<DrtReport> {
  const corpus = corpusFunctions([module], REPO)
  const functions = corpus.functions.filter((f) => names.includes(f.name)).map(as)
  expect(functions.map((f) => f.name).sort()).toEqual([...names].sort())
  return runDrt({
    functions, codec: corpus.codec, literals: corpus.literals, oracle, modules: [{ path: module.path, tsirHash: "0".repeat(64) }],
    seed: 0x352, casesPerFunction: CASES, timeoutMs: 20000, profile: "test", maxShrinks: 30,
  })
}

describe("DRT at the type of one variant (T-P6-352)", () => {
  it("a right model agrees: Node gets the variant with its tag", { timeout: 900000 }, async () => {
    const report = await run(RIGHT)
    expect(report.notRun).toEqual([])
    expect(report.divergences).toEqual([])
    expect(report.totals.harness).toBe(0)
    expect(report.totals.agree).toBe(RIGHT.length * CASES)
  })

  it("a model that is wrong in the tag alone diverges", { timeout: 900000 }, async () => {
    const report = await run(WRONG, (f) => ({ ...f, modulePath: `${REPO}/${DIR}/other-tags.ts` }))
    expect(report.totals.harness).toBe(0)
    expect(report.functions.filter((f) => f.divergences === 0).map((f) => f.key)).toEqual([])
    expect(report.functions).toHaveLength(WRONG.length)
    expect(report.verdict).toBe("fail")
  })

  it("a counterexample at a variant is one: Node and Lean are called with its tag, and agree", { timeout: 900000 }, async () => {
    const { report } = await runAnalyze(
      { bench: false, depth: 3, timeoutMs: 20000, leanReplay: "auto", help: false, root: REPO, project: `${REPO}/${DIR}/tsconfig.json` },
      undefined, (tsconfig, root) => recorded(tsconfig, { root }),
    )
    const rows = (report["functions"] as { fn: string; query?: string; verdict: string; lean?: unknown; input?: unknown }[]).filter((r) => r.fn.startsWith("refuted") && r.query === "spec")
    expect(rows.map((r) => [r.fn, r.verdict, r.lean])).toEqual(["refuted", "refutedBeside", "refutedInside"].map((name) => [name, "REFUTED", { k: "agree" }]))
  })
})
