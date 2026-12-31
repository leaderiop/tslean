import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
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

/* T-P6-644: `JSON.parse` throws a `SyntaxError` out of the function, and the model has that error without its message. The case is outside the model,
 * no difference and no agreement. What else differs in it is reported as before: the same Lean is compared with a program that was changed. */

const recorded = recordings(import.meta.url)
const ROOT = join(import.meta.dirname, "fixtures/drt-uncaught-syntax-error")
const PATH = "src/input.ts"

/** The module of the fixture, changed: each function does another thing than its Lean. */
const CHANGED = `
export const helper = (s) => { if (s === "{") throw new RangeError("SyntaxError"); return 4 }
export function counted(xs, s) { const n = xs.length; xs.push(2); return n + JSON.parse(s) }
export function record(s) { return 4 }
export function cleaned(s) { return JSON.parse("{") }
class Other extends SyntaxError {}
export class Reader { constructor(base) { this.base = base } read(s) { if (s === "{") throw new Other("m"); return this.base + 4 } }
export const never = (s) => { throw "SyntaxError" }
export function text(s) { return JSON.parse(s) }
`

describe("DRT and a SyntaxError of JSON.parse that leaves the function (T-P6-644)", { timeout: 900_000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-drt-syntax-error-"))
  let module: TsirModule
  let oracle: OracleCommand
  beforeAll(async () => {
    const { program } = await recorded(join(ROOT, "tsconfig.json"), { root: ROOT })
    module = program.modules.find((m) => m.path === PATH)!
    const built = buildProgramOracle(processToolchain(resolveLake()), { modules: [module], repository: join(import.meta.dirname, "../../..") }, join(dir, "oracle"))
    if ("unavailable" in built) throw new Error(built.unavailable)
    oracle = built
  }, 900_000)
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  const compare = (root: string): Promise<DrtReport> => {
    const corpus = corpusFunctions([module], root)
    return runDrt({
      functions: corpus.functions, codec: corpus.codec, literals: corpus.literals, oracle, modules: [{ path: PATH, tsirHash: "0".repeat(64) }],
      seed: 7, casesPerFunction: 40, timeoutMs: 8000, profile: "test", maxShrinks: 10,
    })
  }

  it("is outside the model under its own reason, in no count of agreement", async () => {
    const report = await compare(ROOT)
    expect(report.divergences).toEqual([])
    expect(report.notRun).toEqual([])
    const of = (name: string) => report.functions.find((f) => f.key === `v:${PATH}#${name}`)!
    for (const name of ["helper", "counted", "record", "cleaned", "Reader.read"]) {
      const f = of(name)
      expect(f.outside["error-message"], name).toBeGreaterThan(0)
      expect(f.ok, name).toBeGreaterThan(0)
      expect([f.throw, f.harness], name).toEqual([0, 0])
    }
    expect(of("never")).toMatchObject({ ok: 0, throw: 0, outside: { "error-message": of("never").cases } })
    expect(of("text").throw).toBeGreaterThan(0)
    expect(of("text").outside).toEqual({})
    // `never` is a function that nothing was compared of.
    expect(report.totals).toMatchObject({ exported: 8, compared: 7 })
    expect(report.warnings).toContain(`v:${PATH}#never: no case agreed on a value (nothing was compared)`)
  })

  it("control: every other difference is reported, with the same Lean", async () => {
    const changed = join(dir, "changed")
    mkdirSync(join(changed, "src"), { recursive: true })
    writeFileSync(join(changed, PATH), CHANGED)
    writeFileSync(join(changed, "package.json"), '{ "type": "module" }')
    const report = await compare(changed)
    const kinds = (name: string) => [...new Set(report.divergences.filter((d) => d.key === `v:${PATH}#${name}`).map((d) => d.kind))].sort()
    expect(Object.fromEntries(["helper", "counted", "record", "cleaned", "Reader.read", "never", "text"].map((name) => [name, kinds(name)]))).toEqual({
      helper: ["error/throw"], counted: ["shape"], record: ["ok/throw"], cleaned: ["error/ok"], "Reader.read": ["error/throw"], never: ["throw/throw"], text: ["error/throw"],
    })
    expect(report.verdict).toBe("fail")
  })
})
