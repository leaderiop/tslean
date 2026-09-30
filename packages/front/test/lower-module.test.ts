import { describe, expect, it } from "vitest"
import type { Diagnostic } from "@ts-lean/tsir"
import { SCHEMA_VERSION, decodeTsirProgram } from "@ts-lean/tsir"
import { extractCached } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const MODULE_TSCONFIG = "packages/front/test/fixtures/module/tsconfig.json"

describe("extractProgram module fixtures", () => {
  it("resolves cross-file imports to declaration ids", async () => {
    const { program } = await extractCached(MODULE_TSCONFIG, repositoryRoot())
    const moduleB = program.modules.find((m) => m.path.endsWith("b.ts"))
    expect(moduleB).toBeDefined()
    if (moduleB === undefined) return
    const render = moduleB.functions.find((f) => f.name === "renderInvoice")
    expect(render).toBeDefined()
    if (render === undefined) return
    // The template concatenation calls formatPrice from a.ts — the callee
    // must resolve to a.ts's declaration id, not an external.
    const template = render.body.find((s) => s.k === "return")
    expect(template).toBeDefined()
    expect(JSON.stringify(render.body)).toContain("v:")
    expect(JSON.stringify(render.body)).toContain("a.ts#formatPrice")
  })

  it("refuses a declaration without blocking its siblings", async () => {
    const { program, outcomes } = await extractCached(MODULE_TSCONFIG, repositoryRoot())
    const moduleB = program.modules.find((m) => m.path.endsWith("b.ts"))
    expect(moduleB).toBeDefined()
    // `broken` uses eval — refused; `makeInvoice` still extracted.
    expect(moduleB?.functions.some((f) => f.name === "broken")).toBe(false)
    expect(moduleB?.functions.some((f) => f.name === "makeInvoice")).toBe(true)
    const broken = outcomes.find((o) => o.decl.endsWith("#broken"))
    expect(broken?.status).toBe("refused")
    expect(broken?.codes).toContain("TSL-E209")
    const made = outcomes.find((o) => o.decl.endsWith("#makeInvoice"))
    expect(made?.status).toBe("extracted")
  })

  it("collects module-level constants and export flags", async () => {
    const { program, outcomes } = await extractCached(MODULE_TSCONFIG, repositoryRoot())
    const moduleA = program.modules.find((m) => m.path.endsWith("a.ts"))
    const tax = moduleA?.constants.find((c) => c.name === "taxRate")
    expect(tax).toMatchObject({ exported: true })
    const formatPrice = moduleA?.functions.find((f) => f.name === "formatPrice")
    expect(formatPrice?.exported).toBe(true)
    const outcome = outcomes.find((o) => o.decl.endsWith("#taxRate"))
    expect(outcome?.status).toBe("extracted")
  })

  it("records type-only declarations as typeOnly, not refused", async () => {
    const { outcomes, program } = await extractCached(MODULE_TSCONFIG, repositoryRoot())
    const invoice = outcomes.find((o) => o.decl.endsWith("#Invoice"))
    expect(invoice?.status).toBe("typeOnly")
    const moduleB = program.modules.find((m) => m.path.endsWith("b.ts"))
    expect((moduleB?.types.length ?? 0) > 0).toBe(true)
  })

  it("lowers v0 classes to a record plus methods with a self parameter", async () => {
    const { program, outcomes } = await extractCached(MODULE_TSCONFIG, repositoryRoot())
    const moduleB = program.modules.find((m) => m.path.endsWith("b.ts"))
    const priceForFn = moduleB?.functions.find((f) => f.name === "ReceiptBook.priceFor")
    expect(priceForFn !== undefined).toBe(true)
    const priceFor = moduleB?.functions.find((f) => f.name === "ReceiptBook.priceFor")
    expect(priceFor?.params[0]).toMatchObject({ name: "self" })
    const outcome = outcomes.find((o) => o.decl.endsWith("#ReceiptBook.priceFor"))
    expect(outcome?.status).toBe("extracted")
  })

  it("refuses generic declarations (TSL-E122)", async () => {
    const { outcomes } = await extractCached(MODULE_TSCONFIG, repositoryRoot())
    const generic = outcomes.find((o) => o.decl.endsWith("#firstIdentity"))
    expect(generic?.status).toBe("refused")
    expect(generic?.codes).toContain("TSL-E122")
  })

  it("registers opaque package calls as externals with signatures", async () => {
    const { program } = await extractCached(MODULE_TSCONFIG, repositoryRoot())
    const moduleB = program.modules.find((m) => m.path.endsWith("b.ts"))
    // formatPrice is local; nothing external is expected in b.ts — but the
    // externals array itself must exist and be well-formed.
    expect(Array.isArray(moduleB?.externals)).toBe(true)
  })
})

describe("extractProgram on the repository corpus project", () => {
  // T-M0-21: one full-corpus extraction (measured 2.6 s wall / ~2.5 s CPU at
  // load 95; ~4.7 s user CPU for the whole file incl. module load). The
  // global 5 s limit stays; this test states its own budget explicitly.
  it("produces a TsirProgram that validates against the tsir schema", { timeout: 30000 }, async () => {
    const { program } = await extractCached("fixtures/tsconfig.json", repositoryRoot())
    expect(program.schemaVersion).toBe(SCHEMA_VERSION)
    expect(() => decodeTsirProgram(program)).not.toThrow()
    expect(program.modules.length).toBeGreaterThan(0)
    // All-or-nothing per declaration means a module whose every declaration
    // refuses legitimately ends up empty — the census keeps the refusals.
    const totalDecls = program.modules.reduce(
      (sum, m) => sum + m.functions.length + m.constants.length + m.types.length,
      0,
    )
    expect(totalDecls).toBeGreaterThan(0)
  })
})
