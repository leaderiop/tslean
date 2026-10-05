import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { goldenFileName, toCanonicalJson } from "@ts-lean/tsir"
import type { TsirExpr } from "@ts-lean/tsir"
import { extractProgram } from "../src/lower/module.ts"

/** T-BLT-18 — the committed `pkg:` goldens.
 *
 * The verified corpus can never hold a `pkg:effect/` libCall: the gate (`effectComputationUse`, TSL-E400) withholds every
 * declaration that builds one until the translator's Effect adapter exists (T-P5-03b), and the option that keeps them
 * (`keepEffectComputations`) is test-only (`adapter-effect.test.ts` pins that no generator, script or CLI sets it). So the
 * `form: null` rule over `pkg:` calls (D-03 §6, D-10 §5) is proved over real extracted output here: the adapter fixture's
 * modules are extracted with the test-only option and committed as canonical TSIR under
 * `packages/tsir/test/fixtures/effect-adapter/`, which `packages/tsir/test/form-migration.test.ts` reads.
 *
 * THIS test is their generator: it byte-compares a fresh extraction to the committed files, and
 * `TSL_UPDATE_EFFECT_GOLDENS=1 pnpm vitest run packages/front/test/effect-adapter-golden.test.ts` rewrites them. */

const repoRoot = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/effect-adapter"
const GOLDEN_DIR = "packages/tsir/test/fixtures/effect-adapter"
const MODULES = ["rows.ts", "services.ts", "data.ts"] as const

type Extraction = Awaited<ReturnType<typeof extractProgram>>
let kept: Promise<Extraction> | undefined
const keptFixture = (): Promise<Extraction> => (kept ??= extractProgram(`${DIR}/tsconfig.json`, { repoRoot, keepEffectComputations: true }))

/** Every node of a lowered value, depth-first. */
function nodes(value: unknown, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (value === null || typeof value !== "object") return out
  if (Array.isArray(value)) {
    for (const item of value) nodes(item, out)
    return out
  }
  out.push(value as Record<string, unknown>)
  for (const child of Object.values(value)) nodes(child, out)
  return out
}

describe("T-BLT-18 the pkg: libCalls of the adapter fixture are committed as TSIR goldens", () => {
  it("the committed goldens are byte-identical to a fresh extraction (TSL_UPDATE_EFFECT_GOLDENS=1 rewrites them)", async () => {
    const x = await keptFixture()
    const files: Record<string, string> = {}
    for (const file of MODULES) {
      const module = x.program.modules.find((m) => m.path === `${DIR}/${file}`)
      expect(module, file).toBeDefined()
      files[goldenFileName(module!.path)] = `${toCanonicalJson(module)}\n`
    }
    const dir = join(repoRoot, GOLDEN_DIR)
    if ((process as unknown as { env: Record<string, string | undefined> }).env["TSL_UPDATE_EFFECT_GOLDENS"] === "1") {
      mkdirSync(dir, { recursive: true })
      for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text, "utf8")
    }
    expect(readdirSync(dir).filter((f) => f.endsWith(".tsir.json")).sort()).toEqual(Object.keys(files).sort())
    for (const [name, text] of Object.entries(files)) expect(readFileSync(join(dir, name), "utf8"), name).toBe(text)
  })

  it("every pkg: libCall of the fixture records `form: null`, over every row the adapter lowers", async () => {
    const x = await keptFixture()
    const calls = nodes(x.program.modules).filter((n) => n["k"] === "libCall" && String(n["model"]).startsWith("pkg:")) as unknown as (TsirExpr & { k: "libCall" })[]
    expect(calls.length).toBeGreaterThanOrEqual(30)
    for (const call of calls) {
      expect("form" in call, call.model).toBe(true)
      expect(call.form, call.model).toBeNull()
    }
    const models = new Set<string>(calls.map((c) => c.model))
    for (const row of ["succeed", "fail", "sync", "map", "flatMap", "catchTag", "catch", "result", "option", "all", "gen"]) expect(models, row).toContain(`pkg:effect/Effect#${row}`)
    expect(models).toContain("pkg:effect/Context#Service")
    expect(models).toContain("pkg:effect/Context#Service.op")
  })
})
