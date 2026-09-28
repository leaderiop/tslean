import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const THROWS_TSCONFIG = "packages/front/test/fixtures/throws/tsconfig.json"

async function extractThrowsFixture() {
  return extractProgram(THROWS_TSCONFIG, { repoRoot: repositoryRoot() })
}

describe("thrown-type unions (T-P0-18)", () => {
  it("a single thrown literal type becomes the function's throws type", async () => {
    const { program } = await extractThrowsFixture()
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const single = module?.functions.find((f) => f.name === "singleThrow")
    expect(single?.throws).toEqual({ k: "lit", value: "boom" })
  })

  it("the callee's thrown type propagates to the caller through the fixpoint", async () => {
    const { program } = await extractThrowsFixture()
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const chain = module?.functions.find((f) => f.name === "chainThrower")
    expect(chain?.throws).toEqual({ k: "lit", value: "boom" })
  })

  it("opaque external callees contribute unknown to the thrown union", async () => {
    const { program } = await extractThrowsFixture()
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const externalCaller = module?.functions.find((f) => f.name === "externalCaller")
    expect(externalCaller?.throws).toEqual({ k: "opaque", origin: { k: "lib", name: "unknown" } })
  })

  it("a registry entry's built-in throw surfaces as a named opaque error", async () => {
    const { program } = await extractThrowsFixture()
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const reducer = module?.functions.find((f) => f.name === "reduceCaller")
    expect(reducer?.throws).toEqual({ k: "opaque", origin: { k: "lib", name: "es/TypeError" } })
  })

  it("a function throwing two distinct types is refused with TSL-E240", async () => {
    const { program } = await extractThrowsFixture()
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    expect(module?.functions.find((f) => f.name === "mixedThrower")).toBeUndefined()
    const e240 = program.diagnostics.find((d) => d.code === "TSL-E240")
    expect(e240?.message).toContain("mixedThrower")
  })

  it("a catch over a known thrown union is accepted", async () => {
    const { program } = await extractThrowsFixture()
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const known = module?.functions.find((f) => f.name === "knownCatch")
    expect(known).toBeDefined()
    expect(known?.throws).toEqual({ k: "lit", value: "boom" })
  })

  it("a catch over an unknown thrown union is refused with TSL-E239", async () => {
    const { program } = await extractThrowsFixture()
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    expect(module?.functions.find((f) => f.name === "swallower")).toBeUndefined()
    const e239 = program.diagnostics.find((d) => d.code === "TSL-E239")
    expect(e239?.message).toContain("swallower")
  })
})
