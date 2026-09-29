import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { analyzeThrownTypes } from "../src/throws.ts"
import { LibraryRegistry } from "../src/registry/index.ts"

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

  it("a registry entry's built-in throw surfaces as a named opaque error", () => {
    // The mechanism, on a synthetic entry: no registered entry carries a `throws`
    // today (`reduce` used to, until only its initial-value form became a
    // libCall: that form never throws, T-P0-30).
    const registry = new LibraryRegistry([
      { id: "lib:es/Probe#throwsTypeError", kind: "fn", arity: 0, status: "modelled", throws: "TypeError" },
    ])
    const span = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
    const call = { k: "libCall", model: "lib:es/Probe#throwsTypeError", receiver: null, args: [], type: { k: "num" }, span }
    const fn = {
      id: "v:input.ts#probe", name: "probe", exported: true, typeParams: [], params: [], result: { k: "num" }, throws: null,
      effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
      ownership: null, body: [{ k: "return", value: call }], span, specs: null,
    }
    const program = { modules: [{ path: "input.ts", functions: [fn], types: [], constants: [], externals: [], assumptions: [] }] }
    const analysis = analyzeThrownTypes(program as never, registry)
    expect(analysis.thrownByFn.get("v:input.ts#probe" as never)).toEqual([{ k: "opaque", origin: { k: "lib", name: "es/TypeError" } }])
  })

  it("reduce with an initial value never throws; without one it is the opaque external (unknown thrown type)", async () => {
    const { program } = await extractThrowsFixture()
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    expect(module?.functions.find((f) => f.name === "reduceCaller")?.throws).toBeNull()
    expect(module?.functions.find((f) => f.name === "reduceNoInitCaller")?.throws).toEqual({ k: "opaque", origin: { k: "lib", name: "unknown" } })
  })

  it("a function throwing two distinct types is refused with TSL-E240", async () => {
    const { program } = await extractThrowsFixture()
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    expect(module?.functions.find((f) => f.name === "mixedThrower")).toBeUndefined()
    const e240 = program.diagnostics.find((d) => d.code === "TSL-E240" && d.message.includes("mixedThrower"))
    expect(e240).toBeDefined()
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
    const e239 = program.diagnostics.find((d) => d.code === "TSL-E239" && d.message.includes("swallower"))
    expect(e239).toBeDefined()
  })
})

describe("thrown-type walk is complete (T-P0-33)", () => {
  const RECORD_THROWN = (fns: readonly { name: string; throws: unknown }[], name: string) => fns.find((f) => f.name === name)?.throws
  const typed = [
    "atIfCond", "atWhileCond", "atForCond", "atForUpdate", "atAssignValue", "atSwitchScrutinee", "atForOfIterable", "atObjectField",
    "atArrayItem", "atLogicOperand", "atCondOperand", "atStrConcat", "atSpreadUpdate", "atReceiver", "atTypeTest", "atNonNull",
    "atLambdaExpr", "atIndexExpr",
  ]
  it.each(typed)("%s carries the callee's thrown type", async (name) => {
    const { program } = await extractThrowsFixture()
    const fns = program.modules.find((m) => m.path.endsWith("input.ts"))?.functions ?? []
    const boom = RECORD_THROWN(fns, "boomCode")
    expect(boom).toMatchObject({ k: "ref" })
    const got = RECORD_THROWN(fns, name)
    // atSwitchScrutinee/atForOfIterable/atReceiver call `boomList`, which throws a
    // record of its own: only the presence of a record thrown type matters here.
    expect(fns.some((f) => f.name === name), `${name} is extracted`).toBe(true)
    expect(got, `${name}.throws`).toMatchObject({ k: "ref" })
  })

  it.each(typed)("%s: the effect summary agrees with the typed thrown type", async (name) => {
    const { program } = await extractThrowsFixture()
    const fns = program.modules.find((m) => m.path.endsWith("input.ts"))?.functions ?? []
    // effects.ts used to skip untagged `{ name, value }` field records: a throwing
    // call in an object literal left `effects.throws` false while `throws` was set.
    expect(fns.find((f) => f.name === name)?.effects.throws, `${name}.effects.throws`).toBe(true)
  })

  it.each(["catchAtIfCond", "catchAtAssign", "catchNested"])("%s is refused TSL-E239", async (name) => {
    const { program } = await extractThrowsFixture()
    const fns = program.modules.find((m) => m.path.endsWith("input.ts"))?.functions ?? []
    expect(fns.find((f) => f.name === name)).toBeUndefined()
    expect(program.diagnostics.some((d) => d.code === "TSL-E239" && d.message.includes(name))).toBe(true)
  })

  it("a second thrown type reached from an if condition is refused TSL-E240", async () => {
    const { program } = await extractThrowsFixture()
    const fns = program.modules.find((m) => m.path.endsWith("input.ts"))?.functions ?? []
    expect(fns.find((f) => f.name === "mixedAtCond")).toBeUndefined()
    expect(program.diagnostics.some((d) => d.code === "TSL-E240" && d.message.includes("mixedAtCond"))).toBe(true)
  })
})
