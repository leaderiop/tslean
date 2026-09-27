import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const EFFECTS_TSCONFIG = "packages/front/test/fixtures/effects/tsconfig.json"

async function extractEffectsFixture() {
  return extractProgram(EFFECTS_TSCONFIG, { repoRoot: repositoryRoot() })
}

describe("effect summary propagation (T-P0-10)", () => {
  it("a direct throw marks the function throwing", async () => {
    const { program } = await extractProgram(EFFECTS_TSCONFIG, { repoRoot: repositoryRoot() })
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const thrower = module?.functions.find((f) => f.name === "thrower")
    expect(thrower?.effects.throws).toBe(true)
  })

  it("throws propagates from callee to caller through the fixpoint", async () => {
    const { program } = await extractProgram(EFFECTS_TSCONFIG, { repoRoot: repositoryRoot() })
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const caller = module?.functions.find((f) => f.name === "caller")
    expect(caller?.effects.throws).toBe(true)
  })

  it("a function that never throws and calls nothing stays pure", async () => {
    const { program } = await extractProgram(EFFECTS_TSCONFIG, { repoRoot: repositoryRoot() })
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const independent = module?.functions.find((f) => f.name === "independent")
    expect(independent?.effects.throws).toBe(false)
  })

  it("calls to opaque package/lib functions are conservatively throwing", async () => {
    const { program } = await extractProgram(EFFECTS_TSCONFIG, { repoRoot: repositoryRoot() })
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const logIt = module?.functions.find((f) => f.name === "logIt")
    expect(logIt?.effects.throws).toBe(true)
  })

  it("externals are registered once per opaque callee", async () => {
    const { program } = await extractProgram(EFFECTS_TSCONFIG, { repoRoot: repositoryRoot() })
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const consoleExternals = module?.externals.filter((e) => /console/i.test(e.id)) ?? []
    expect(consoleExternals.length).toBe(1)
    expect(consoleExternals[0]?.origin.k).toBe("lib")
  })
})

describe("trust annotator (TSL-S4)", () => {
  it("x as Foo yields exactly one cast assumption at the cast expression's span", async () => {
    const { program } = await extractProgram(EFFECTS_TSCONFIG, { repoRoot: repositoryRoot() })
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const casts = module?.assumptions.filter((a) => a.k === "cast") ?? []
    expect(casts).toHaveLength(1)
    expect(casts[0]?.span.file.endsWith("input.ts")).toBe(true)
    expect(casts[0]?.note.length ?? 0).toBeGreaterThan(0)
  })

  it("any-typed parameters are recorded as any assumptions", async () => {
    const { program } = await extractProgram(EFFECTS_TSCONFIG, { repoRoot: repositoryRoot() })
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const anyAssumptions = module?.assumptions.filter((a) => a.k === "any") ?? []
    expect(anyAssumptions.length).toBeGreaterThan(0)
  })

  it("@ts-ignore comments yield tsIgnore assumptions", async () => {
    const { program } = await extractProgram(EFFECTS_TSCONFIG, { repoRoot: repositoryRoot() })
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const tsIgnore = module?.assumptions.filter((a) => a.k === "tsIgnore") ?? []
    expect(tsIgnore).toHaveLength(1)
  })

  it("number-input assumptions are recorded once per function (default policy)", async () => {
    const { program } = await extractProgram(EFFECTS_TSCONFIG, { repoRoot: repositoryRoot() })
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const numberInputs = module?.assumptions.filter((a) => a.k === "numberInput") ?? []
    // Only priceOf has a `number` parameter in this fixture.
    expect(numberInputs).toHaveLength(1)
    expect(numberInputs.every((a) => a.note.includes("JS numbers"))).toBe(true)
  })

  it("the off policy disables number-input assumptions", async () => {
    const { program } = await extractProgram(EFFECTS_TSCONFIG, {
      repoRoot: repositoryRoot(),
      numberInputs: { mode: "off" },
    })
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const numberInputs = module?.assumptions.filter((a) => a.k === "numberInput") ?? []
    expect(numberInputs).toHaveLength(0)
  })
})
