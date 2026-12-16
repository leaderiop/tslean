import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { runDrt } from "@ts-lean/drt"
import type { OracleCommand } from "@ts-lean/drt"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"

/* T-P6-09: the end-to-end half of packages/front/test/class-member-kinds.test.ts, kept here because only a test under
 * packages/cli may reach the CLI pipeline (check-step 82, rule (c)). The front end's fixture is extracted, translated and
 * its oracle BUILT by the real Lean toolchain; the DRT runs the functions in Node and in the oracle. A class with a
 * constructor (that computes a field and, in `Positive`, throws), a field initialiser, get accessors and a static method:
 * each function builds an instance with `new` or the static method, and reads its fields and accessors (Instruction 5).
 * T-P6-49: the WHOLE corpus of the module runs (no filter by name). Functions that return a fresh instance (`initRecord`,
 * `rectOf`, `squareOf`, `rectPair`) agree with the model's record (the instance is compared by its own data properties),
 * and the class members (`Rect.constructor`, `Rect.area`, `Rect.square`, …) are listed under notRun with a reason that
 * names the member: Node reaches them only through their class, and the module functions above run them. */

const REPO = resolve(import.meta.dirname, "../../..")
const FIXTURE = "packages/front/test/fixtures/class-member-kinds"
const ADMITTED = `${FIXTURE}/admitted.ts`
const SEED = 0x7e0f0609
/** The module functions that run: every exported one the front end admits (`areaOf` is refused TSL-E310). */
const RUN = ["literalRect", "rectWidth", "rectArea", "rectPerimeter", "squareSide", "defaultsCount", "positiveDoubled", "rectKind", "initRecord", "rectOf", "squareOf", "rectPair"]
/** The class members, by name: never called as module exports. */
const MEMBERS = ["Rect.constructor", "Rect.area", "Rect.perimeter", "Rect.square", "Rect.scaledArea", "Rect.sumWith", "Defaults.constructor", "Positive.constructor", "Positive.doubled", "Init.constructor"]

let module: TsirModule | undefined
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

beforeAll(async () => {
  const { program } = await extractTypeValid(`${REPO}/${FIXTURE}/tsconfig.json`, { repoRoot: REPO })
  module = program.modules.find((m) => m.path === ADMITTED)
}, 600000)

/** The module, its oracle (built once by the real toolchain) and its DRT corpus. */
let cached: { module: TsirModule; oracle: OracleCommand; corpus: ReturnType<typeof corpusFunctions> } | undefined
function built(): NonNullable<typeof cached> {
  if (cached !== undefined) return cached
  if (module === undefined) throw new Error(`no module ${ADMITTED}`)
  const dir = mkdtempSync(join(tmpdir(), "tsl-class-member-kinds-"))
  dirs.push(dir)
  const oracle = buildProgramOracle(processToolchain(resolveLake()), { modules: [module], repository: REPO }, dir)
  if ("unavailable" in oracle) throw new Error(oracle.unavailable)
  cached = { module, oracle, corpus: corpusFunctions([module], REPO) }
  return cached
}

describe("DRT agrees with Node on class member kinds in real Lean (T-P6-09)", () => {
  it("a constructor, a field initialiser, get accessors, a static method and returned instances: 0 divergences, 0 harness", { timeout: 1800000 }, async () => {
    const { oracle, corpus } = built()
    const functions = corpus.functions
    for (const name of [...RUN, ...MEMBERS]) expect(functions.map((f) => f.name), name).toContain(name)
    const report = await runDrt({
      functions, codec: corpus.codec, literals: corpus.literals, oracle, modules: [{ path: ADMITTED, tsirHash: "0".repeat(64) }],
      seed: SEED, casesPerFunction: 100, timeoutMs: 8000, profile: "test", maxShrinks: 60,
    })
    // The one divergence is real, and not the DRT's: `literalRect` returns an object literal of the class type whose own
    // `area`, `perimeter`, `scaledArea` and `sumWith` (functions among them) the model's record drops (filed as T-P6-62). Every
    // other function agrees, and nothing is a harness failure.
    expect(report.divergences.map((d) => [d.key.slice(d.key.indexOf("#") + 1), d.kind, d.status])).toEqual([["literalRect", "unencodable/ok", "confirmed"]])
    expect(report.totals.harness).toBe(0)
    expect(report.harness).toEqual([])
    for (const f of report.functions.filter((g) => !g.key.endsWith("#literalRect"))) expect([f.key, f.divergences, f.harness]).toEqual([f.key, 0, 0])
    expect(report.functions.map((f) => f.key.slice(f.key.indexOf("#") + 1)).sort()).toEqual([...RUN].sort())
    // Every class member is not run, with a reason that names it; the rest of notRun is the two refused functions.
    const memberReasons = new Map(report.notRun.filter((n) => n.key.slice(n.key.indexOf("#") + 1).includes(".")).map((n) => [n.key.slice(n.key.indexOf("#") + 1), n.reason]))
    expect([...memberReasons.keys()].sort()).toEqual(MEMBERS.filter((m) => functions.some((f) => f.name === m)).sort())
    for (const [member, reason] of memberReasons) {
      const [cls, key] = member.split(".") as [string, string]
      expect(reason).toContain(key === "constructor" ? `the constructor of ${cls}` : member)
    }
    // The rest of notRun is the module constant `k`, which is not exported.
    expect(report.notRun.filter((n) => !n.key.slice(n.key.indexOf("#") + 1).includes(".")).map((n) => [n.key.slice(n.key.indexOf("#") + 1), n.reason])).toEqual([["k", "not exported: Node cannot call it (reached through the exported functions)"]])
    for (const f of report.functions.filter((g) => !g.key.endsWith("#literalRect"))) expect(f.ok, f.key).toBeGreaterThan(0)
    // The throwing constructor is exercised on both outcomes.
    expect(report.functions.find((f) => f.key.endsWith("#positiveDoubled"))?.throw).toBeGreaterThan(0)
    for (const f of report.functions.filter((g) => !g.key.endsWith("#defaultsCount") && !g.key.endsWith("#literalRect"))) expect(f.distinctInputs, f.key).toBeGreaterThan(1)
  })

  it("the reproduction of T-P6-49: initRecord, seed 7, 50 cases: 0 divergences, 0 harness", { timeout: 1800000 }, async () => {
    const { oracle, corpus } = built()
    const report = await runDrt({
      functions: corpus.functions.filter((f) => f.name === "initRecord"), codec: corpus.codec, literals: corpus.literals, oracle,
      modules: [{ path: ADMITTED, tsirHash: "0".repeat(64) }], seed: 7, casesPerFunction: 50, timeoutMs: 8000, profile: "test", maxShrinks: 60,
    })
    expect(report.divergences).toEqual([])
    expect(report.totals.divergences).toBe(0)
    expect(report.totals.harness).toBe(0)
    expect(report.functions.map((f) => [f.key.slice(f.key.indexOf("#") + 1), f.ok])).toEqual([["initRecord", 50]])
  })
})
