import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { CALL_SITUATIONS, runDrt } from "@ts-lean/drt"
import type { TsirModule } from "@ts-lean/tsir"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

const recorded = recordings(import.meta.url)

/* T-P6-659: the members of a class that `new` gives no values run on objects whose fields are filled, in Node and in real Lean. The front end's half is
 * packages/front/test/class-no-construction.test.ts. */

const REPO = resolve(import.meta.dirname, "../../..")
const FIXTURE = "packages/front/test/fixtures/class-no-construction"
const FILLED = ["Again.idLength", "Again.isLike", "Again.text", "Entity.idLength", "Made.twice", "Named.idLength", "Named.isLike", "Named.text", "Optional.isOpen", "Point.sum", "Shape.half", "Tag.m"]

let modules: readonly TsirModule[] = []
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

beforeAll(async () => {
  const { program } = await recorded(`${REPO}/${FIXTURE}/tsconfig.json`)
  modules = program.modules
}, 600000)

async function drt(program: readonly TsirModule[], runs: (name: string) => boolean) {
  const dir = mkdtempSync(join(tmpdir(), "tsl-filled-objects-"))
  dirs.push(dir)
  const oracle = buildProgramOracle(processToolchain(resolveLake()), { modules: program, repository: REPO }, dir)
  if ("unavailable" in oracle) throw new Error(oracle.unavailable)
  const corpus = corpusFunctions(program, REPO)
  return runDrt({
    functions: corpus.functions.filter((f) => runs(f.name)), codec: corpus.codec, literals: corpus.literals, oracle, modules: program.map((m) => ({ path: m.path, tsirHash: "0".repeat(64) })),
    seed: 0x7e0f0659, casesPerFunction: 100, timeoutMs: 8000, profile: "test", maxShrinks: 60,
  })
}
const nameOf = (key: string): string => key.slice(key.indexOf("#") + 1)

describe("DRT runs the members of a class that `new` gives no values (T-P6-659)", () => {
  it("each of them agrees with Node, and none counts as called on an object that `new` made", { timeout: 1800000 }, async () => {
    const report = await drt(modules, () => true)
    expect(report.divergences).toEqual([])
    expect(report.totals.harness).toBe(0)
    const filled = report.functions.filter((f) => f.situations?.["fields-filled"] !== undefined)
    expect(filled.map((f) => nameOf(f.key)).sort()).toEqual([...FILLED].sort())
    for (const f of filled) {
      expect(f.situations!["fields-filled"]!.cases, f.key).toBe(f.cases)
      expect(f.situations!["class-member"], f.key).toBeUndefined()
      expect(f.ok, f.key).toBeGreaterThan(25)
      expect(f.distinctInputs, f.key).toBeGreaterThan(1)
    }
    // Neither made by `new` nor filled: the TSIR does not say that there is no code.
    const reasons = Object.fromEntries(report.notRun.map(({ key, reason }) => [nameOf(key), reason]))
    expect(reasons["Declared.sum"]).toContain("the model has no constructor of Declared, and the TSIR does not say that `new` gives its fields no value, so no object to call the member on")
  })

  it("a fault in a member is found, and its report says that the fields were filled", { timeout: 1800000 }, async () => {
    const wrong = modules.map((m) => ({ ...m, functions: m.functions.map((fn) => (fn.name !== "Tag.m" ? fn : JSON.parse(JSON.stringify(fn).replace('"op":"mul"', '"op":"add"')) as typeof fn)) }))
    expect(wrong).not.toEqual(modules)
    const report = await drt(wrong, (name) => name === "Tag.m")
    expect(report.divergences).toHaveLength(1)
    const said = JSON.stringify(report.divergences[0])
    expect(said).toContain(CALL_SITUATIONS["fields-filled"])
    expect(said).not.toContain(CALL_SITUATIONS["class-member"])
    expect(report.verdict).toBe("fail")
  })
})
