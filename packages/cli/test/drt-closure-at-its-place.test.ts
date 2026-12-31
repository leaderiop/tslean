import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, expect, it } from "vitest"
import { runDrt } from "@ts-lean/drt"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

const recorded = recordings(import.meta.url)

/* T-P6-722: the closures of `packages/translate/test/closure-at-its-place.test.ts`, on drawn numbers: a value that a closure in a
 * field throws is the one that Node throws. Real Lean, real Node. */

const REPO = resolve(import.meta.dirname, "../../..")
const INPUT = "packages/translate/test/fixtures/closure-at-its-place/input.ts"
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

it("a closure in a field, a list or a local gives and throws what it does in Node", { timeout: 1800000 }, async () => {
  const { program } = await recorded(`${REPO}/${INPUT.replace("input.ts", "tsconfig.json")}`)
  const modules = program.modules.filter((m) => m.path === INPUT)
  const dir = mkdtempSync(join(tmpdir(), "tsl-closure-place-"))
  dirs.push(dir)
  const oracle = buildProgramOracle(processToolchain(resolveLake()), { modules, repository: REPO }, dir)
  if ("unavailable" in oracle) throw new Error(oracle.unavailable)
  const corpus = corpusFunctions(modules, REPO)
  const report = await runDrt({
    functions: corpus.functions, codec: corpus.codec, literals: corpus.literals, oracle, modules: [{ path: INPUT, tsirHash: "0".repeat(64) }],
    seed: 0x722, casesPerFunction: 40, timeoutMs: 8000, profile: "test", maxShrinks: 20,
  })
  expect(report.divergences).toEqual([])
  expect(report.harness).toEqual([])
  const compared = new Map(report.functions.map((f) => [f.key.slice(f.key.indexOf("#") + 1), f]))
  const numbers = modules[0]!.functions.filter((f) => f.exported && f.result.k === "num").map((f) => f.name)
  expect(numbers.filter((name) => !compared.has(name))).toEqual([])
  // Those that throw did so, and gave a number too.
  for (const name of ["throwerRead", "inTryAndAfter", "refusingRead"]) expect({ name, ok: compared.get(name)!.ok > 0, thrown: compared.get(name)!.throw > 0 }).toEqual({ name, ok: true, thrown: true })
  expect(compared.get("throwerCaught")!.throw).toBe(0)
})
