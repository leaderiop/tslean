import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { goldenFileName, toCanonicalJson } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"

/** T-BLT-22 (C03.20) — the `form: null` rule over the corpus' `pkg:` libCalls, from a fresh front extraction.
 *
 * T-BLT-18 proved the rule (D-03 §6, D-10 §5) over test-only goldens of the adapter fixture, because the TSL-E400
 * gate kept every `pkg:effect/` libCall out of the verified corpus. T-P5-03b lifted the gate, and
 * `fixtures/apps/workflow-effect-rows.ts` now carries every Effect row in the corpus, so the separate golden set is
 * gone and this test reads the corpus instead: it extracts `fixtures/tsconfig.json` (the extraction
 * `scripts/gen-tsir-goldens.mjs` runs) and holds every `pkg:` libCall to `form: null`, then checks that the committed
 * corpus goldens (`fixtures/golden/tsir/`) record the same calls. A producer that writes `form: undefined` for a
 * `pkg:` call (`adapters/effect.ts`, `lower/gen.ts`) fails both: the in-memory value is not `null`, and its canonical
 * JSON drops the key the golden holds. This is the front-running kill the BLT README's "two tests need each other"
 * asks for; `packages/tsir/test/form-migration.test.ts` reads the same goldens on the TSIR side. */

const repoRoot = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const CORPUS_ROOT = join(repoRoot, "fixtures")
const GOLDEN_DIR = join(CORPUS_ROOT, "golden/tsir")

/** Every Effect row the adapter lowers (EL-COMP-011 §4 and §7) and the two port rows (§5). */
const EFFECT_ROWS = ["succeed", "fail", "sync", "map", "flatMap", "catchTag", "catch", "result", "option", "all", "gen"] as const
const PORT_ROWS = ["pkg:effect/Context#Service", "pkg:effect/Context#Service.op"] as const

type Json = Record<string, unknown>
type Extraction = Awaited<ReturnType<typeof extractTypeValid>>
let extraction: Promise<Extraction> | undefined
const corpus = (): Promise<Extraction> => (extraction ??= extractTypeValid("tsconfig.json", { repoRoot: CORPUS_ROOT }))

/** Every `pkg:` libCall node of a value, depth-first in document order. */
function pkgCalls(value: unknown, out: Json[] = []): Json[] {
  if (Array.isArray(value)) for (const item of value) pkgCalls(item, out)
  else if (value !== null && typeof value === "object") {
    const node = value as Json
    if (node["k"] === "libCall" && String(node["model"]).startsWith("pkg:")) out.push(node)
    for (const child of Object.values(node)) pkgCalls(child, out)
  }
  return out
}

/** What a golden records of a call: its model, whether it has a `form` key, and the form. */
const recorded = (call: Json): readonly unknown[] => [call["model"], "form" in call, call["form"]]

describe("T-BLT-22 the corpus' pkg: libCalls record form null (fresh front extraction)", () => {
  it("every pkg: libCall of the corpus has form null, at least 30 of them, over every Effect row and both port rows", { timeout: 120000 }, async () => {
    const x = await corpus()
    const calls = pkgCalls(x.program.modules)
    expect(calls.length).toBeGreaterThanOrEqual(30)
    for (const call of calls) {
      expect("form" in call, String(call["model"])).toBe(true)
      expect(call["form"], String(call["model"])).toBeNull()
    }
    const models = new Set(calls.map((call) => String(call["model"])))
    for (const row of EFFECT_ROWS) expect(models, row).toContain(`pkg:effect/Effect#${row}`)
    for (const row of PORT_ROWS) expect(models).toContain(row)
  })

  it("the committed corpus goldens record the same pkg: libCalls, module by module, with the form key present", { timeout: 120000 }, async () => {
    const x = await corpus()
    let compared = 0
    for (const module of x.program.modules.filter((m) => m.path.startsWith("apps/"))) {
      const fresh = pkgCalls(JSON.parse(toCanonicalJson(module))).map(recorded)
      const golden = pkgCalls(JSON.parse(readFileSync(join(GOLDEN_DIR, goldenFileName(module.path)), "utf8"))).map(recorded)
      expect(fresh, module.path).toEqual(golden)
      compared += fresh.length
    }
    expect(compared).toBeGreaterThanOrEqual(30)
  })
})
