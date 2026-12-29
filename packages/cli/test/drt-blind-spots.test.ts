import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { CALL_SITUATIONS, runDrt } from "@ts-lean/drt"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/* T-P6-313: each situation the generator did not make, with a defect that only it shows. The model is that of `<name>.ts`, and Node
 * runs `<name>.node.ts`, whose bodies are what the front end would have to refuse or translate otherwise. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/cli/test/fixtures/drt-blind-spots"

async function found(name: string): Promise<Record<string, { readonly divergences: number; readonly status: readonly string[]; readonly called: readonly string[] }>> {
  const { program } = await recorded(`${REPO}/${DIR}/tsconfig.json`)
  const module = program.modules.find((m) => m.path === `${DIR}/${name}.ts`)!
  const dir = mkdtempSync(join(tmpdir(), "tsl-drt-blind-spots-"))
  try {
    const oracle = buildProgramOracle(processToolchain(resolveLake()), { modules: [module], repository: REPO }, dir)
    if ("unavailable" in oracle) throw new Error(oracle.unavailable)
    const corpus = corpusFunctions([module], REPO)
    const report = await runDrt({
      functions: corpus.functions.map((f) => ({ ...f, modulePath: `${REPO}/${DIR}/${name}.node.ts` })),
      codec: corpus.codec, literals: corpus.literals, oracle, modules: [{ path: module.path, tsirHash: "0".repeat(64) }],
      seed: 7, casesPerFunction: 100, timeoutMs: 8000, profile: "test", maxShrinks: 30,
    })
    expect(report.notRun).toEqual([])
    return Object.fromEntries(report.functions.map((f) => [f.key.split("#")[1]!, {
      divergences: f.divergences, status: report.divergences.filter((d) => d.key === f.key).map((d) => d.status),
      // The smallest input is looked for with the same way of calling, and the report names it.
      called: report.divergences.filter((d) => d.key === f.key).flatMap((d) => d.minimal?.calledWith ?? ["no smaller input"]),
    }]))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const none = { divergences: 0, status: [], called: [] }

describe("a situation the generator did not make shows its defect (T-P6-313)", () => {
  it("two arguments, two fields, a field and an argument, two elements that are one object", { timeout: 900000 }, async () => {
    const seen = await found("aliases")
    for (const name of ["same", "sameParts", "sameInside", "sameItems"]) {
      expect(seen[name]!.divergences, name).toBeGreaterThan(5)
      expect(seen[name]!.status, name).toEqual(["confirmed"])
      expect(seen[name]!.called, name).toEqual([CALL_SITUATIONS.aliases])
    }
    // Agreement stays where nothing asks for identity, also when the answer holds one object three times.
    expect([seen["sum"], seen["keep"]]).toEqual([none, none])
  })

  it("a record whose keys are in another order than those of its type, alone and beside an equal one", { timeout: 900000 }, async () => {
    const seen = await found("orders")
    for (const name of ["firstKey", "sameText", "sameInside"]) {
      expect(seen[name]!.divergences, name).toBeGreaterThan(0)
      expect(seen[name]!.status, name).toEqual(["confirmed"])
      expect(seen[name]!.called, name).toContain(CALL_SITUATIONS["key-order"])
    }
    expect([seen["sum"], seen["swap"]]).toEqual([none, none])
  })

  it("a number between two small integers", { timeout: 900000 }, async () => {
    const seen = await found("numbers")
    for (const name of ["between", "roundsUp"]) expect(seen[name]!.divergences, name).toBeGreaterThan(0)
    expect(seen["isNan"]).toEqual(none)
  })

  it("a key that is there and holds undefined", { timeout: 900000 }, async () => {
    const seen = await found("keys")
    expect(seen["isNamed"]!.divergences).toBeGreaterThan(5)
    expect(seen["nameOf"]).toEqual(none)
  })
})
