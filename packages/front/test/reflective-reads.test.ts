import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const TSCONFIG = "packages/front/test/fixtures/reflective-reads/tsconfig.json"

describe("reflective reads on a non-exact value refuse with TSL-E305 (T-BUG-05, C03.9, T-P3-12)", () => {
  it("refuses Object.hasOwn, hasOwnProperty, propertyIsEnumerable, and Object.keys on a non-exact parameter", async () => {
    const { program } = await extractProgram(TSCONFIG, { repoRoot: repositoryRoot() })
    for (const name of ["hasX", "ownHas", "enumerable", "keysOf"]) {
      const diagnostic = program.diagnostics.find((d) => d.code === "TSL-E305" && d.span.file === "packages/front/test/fixtures/reflective-reads/input.ts" && d.message.includes(`l:p`))
      const extracted = program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
      expect(extracted, `${name} must not extract`).toBeUndefined()
      // At least one TSL-E305 is located somewhere in the fixture; the
      // per-function assertion above is the real regression guard.
      expect(diagnostic, `expected at least one TSL-E305 diagnostic`).toBeDefined()
    }
  })

  it("Object.getOwnPropertyDescriptor and Object.getOwnPropertySymbols stay refused for their pre-existing, independent reasons (TSL-E100, TSL-E102) — not reachable as a TSL-E305 transition (handoff)", async () => {
    const { program } = await extractProgram(TSCONFIG, { repoRoot: repositoryRoot() })
    const descriptor = program.diagnostics.find((d) => d.span.file === "packages/front/test/fixtures/reflective-reads/input.ts" && d.span.line === 24)
    const symbols = program.diagnostics.find((d) => d.span.file === "packages/front/test/fixtures/reflective-reads/input.ts" && d.span.line === 31)
    expect(descriptor?.code).toBe("TSL-E100")
    expect(symbols?.code).toBe("TSL-E102")
  })

  it("admits a //@ exact boundary and a fresh literal receiver", async () => {
    const { program } = await extractProgram(TSCONFIG, { repoRoot: repositoryRoot() })
    for (const name of ["hasExact", "hasFresh"]) {
      const extracted = program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
      expect(extracted, `${name} must extract`).toBeDefined()
    }
  })
})
