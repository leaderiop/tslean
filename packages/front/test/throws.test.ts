import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { analyzeThrownTypes } from "../src/throws.ts"
import { LibraryRegistry } from "../src/registry/index.ts"
import type { TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { BOOM, callThrower, exprPositions, lit, meta, NUM, span, stmtPositions, syntheticProgram, THROWER } from "../../tsir/test/support/positions.ts"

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

  const span = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
  /** A program whose one function returns `call`. */
  const probeProgram = (call: unknown) => {
    const fn = {
      id: "v:input.ts#probe", name: "probe", exported: true, typeParams: [], params: [], result: { k: "num" }, throws: null,
      effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
      ownership: null, body: [{ k: "return", value: call }], span, specs: null,
    }
    return { modules: [{ path: "input.ts", functions: [fn], types: [], constants: [], externals: [], assumptions: [] }] }
  }
  const thrownBy = (program: unknown, registry: LibraryRegistry) => analyzeThrownTypes(program as never, registry).thrownByFn.get("v:input.ts#probe" as never)

  it("a package model's registry-entry throw surfaces as a named opaque error (the adapter-row path)", () => {
    // The mechanism, on a synthetic entry of a package model: no ES built-in throws through the registry
    // (the catalogue's call form decides, below), and no registered entry carries a `throws` today.
    const registry = new LibraryRegistry([
      { id: "pkg:probe/mod#throwsTypeError", kind: "fn", status: "modelled", throws: "TypeError" },
    ])
    const call = { k: "libCall", model: "pkg:probe/mod#throwsTypeError", form: null, receiver: null, args: [], type: { k: "num" }, span }
    expect(thrownBy(probeProgram(call), registry)).toEqual([{ k: "opaque", origin: { k: "lib", name: "es/TypeError" } }])
  })

  it("an ES libCall with a modelled form never throws; one no form models contributes the unknown thrown type", () => {
    const registry = new LibraryRegistry([])
    const array = { k: "array", elem: { k: "num" }, readonly: false }
    const receiver = { k: "var", ref: "l:probe_xs", type: array, span }
    const flat = { k: "libCall", model: "lib:es/Array#prototype.flat", form: "Array.flat", receiver, args: [], type: array, span }
    expect(thrownBy(probeProgram(flat), registry)).toEqual([])
    // `flat` over a receiver that is not an array value: the facade form rejects it, no form is selected.
    const odd = { k: "libCall", model: "lib:es/Array#prototype.flat", form: null, receiver: { ...receiver, type: { k: "num" } }, args: [], type: array, span }
    expect(thrownBy(probeProgram(odd), registry)).toEqual([{ k: "opaque", origin: { k: "lib", name: "unknown" } }])
    // An ES model the registry (a stale probe entry) says throws is NOT consulted: the catalogue decides.
    const stale = new LibraryRegistry([{ id: "lib:es/Array#prototype.flat", kind: "method", status: "modelled", throws: "TypeError" }])
    expect(thrownBy(probeProgram(flat), stale)).toEqual([])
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

/** T-P0-50: a call through a function VALUE (a parameter, a function-typed
 * constant) and a function handed to a library model as a value can throw in
 * JavaScript. `types.ts` maps every function type with `throws: null`, so the
 * thrown-type analysis counts them itself: an unknown value when the body is
 * not known, the function's own thrown type for a same-program function. */
describe("thrown types through function values (T-P0-50)", () => {
  const UNKNOWN = { k: "opaque", origin: { k: "lib", name: "unknown" } }
  const FN: TsirType = { k: "fn", params: [NUM], result: NUM, throws: null }
  const ARR: TsirType = { k: "array", elem: NUM, readonly: false }
  const xs: TsirExpr = { k: "var", ref: "l:caller_xs" as never, type: ARR, span }
  const mapOf = (callback: TsirExpr): TsirExpr => ({ k: "libCall", model: "lib:es/Array#prototype.map" as never, form: "Array.map" as never, receiver: xs, args: [callback], type: ARR, span })
  const fnVar = (ref: string): TsirExpr => ({ k: "var", ref: ref as never, type: FN, span })
  const callOf = (callee: string): TsirExpr => ({ k: "call", callee: callee as never, args: [lit(1)], ...meta })
  const lambda = (body: TsirExpr): TsirExpr => ({ k: "lambda", params: [], body, captures: [], type: FN, span })
  const bindLambda = (id: string, body: TsirExpr, mutable = false): TsirStmt => ({ k: "let", id: id as never, name: id, type: FN, mutable, init: lambda(body) })

  /** The thrown union of `caller` in a program with `thrower` (throws "boom") and `quiet` (throws nothing). */
  const thrownOf = (body: readonly TsirStmt[]) => {
    const program = syntheticProgram([
      { name: "thrower", body: [{ k: "throw", value: { k: "lit", value: "boom", type: BOOM, span } }] },
      { name: "quiet", body: [{ k: "return", value: lit(0) }] },
      { name: "caller", params: [{ name: "f", type: FN }, { name: "xs", type: ARR }], body },
    ])
    return analyzeThrownTypes(program, new LibraryRegistry([])).thrownByFn.get("v:input.ts#caller" as never)
  }

  const unknownShapes: ReadonlyArray<readonly [string, TsirExpr]> = [
    ["a call through a parameter", callOf("l:caller_f")],
    ["a call through a function-typed constant", callOf("v:input.ts#pick")],
    ["a parameter handed to a library model", mapOf(fnVar("l:caller_f"))],
    ["a function-typed constant handed to a library model", mapOf(fnVar("v:input.ts#pick"))],
    ["a function-typed field handed to a library model", mapOf({ k: "field", obj: fnVar("l:caller_o"), name: "h", optionalChain: false, type: FN, span })],
  ]
  for (const [shape, probe] of unknownShapes) {
    it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))(`${shape} throws unknown in statement position %s`, (_name, mk) => {
      expect(thrownOf([mk(probe)])).toContainEqual(UNKNOWN)
    })
    it.each(exprPositions.map(([name, mk]) => [name, mk] as const))(`${shape} throws unknown in expression position %s`, (_name, mk) => {
      expect(thrownOf([{ k: "expr", expr: mk(probe) }])).toContainEqual(UNKNOWN)
    })
  }

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("a throwing function handed to a library model throws its type in statement position %s", (_name, mk) => {
    expect(thrownOf([mk(mapOf(fnVar(THROWER)))])).toContainEqual(BOOM)
  })
  it.each(exprPositions.map(([name, mk]) => [name, mk] as const))("a throwing function handed to a library model throws its type in expression position %s", (_name, mk) => {
    expect(thrownOf([{ k: "expr", expr: mk(mapOf(fnVar(THROWER))) }])).toContainEqual(BOOM)
  })

  it("exact unions: a throwing function handed to a model throws its own type only; a parameter call the unknown only", () => {
    expect(thrownOf([{ k: "return", value: mapOf(fnVar(THROWER)) }])).toEqual([BOOM])
    expect(thrownOf([{ k: "return", value: callOf("l:caller_f") }])).toEqual([UNKNOWN])
  })

  it("a catch over a call through a parameter is refused TSL-E239", () => {
    const program = syntheticProgram([{ name: "guarded", params: [{ name: "f", type: FN }], body: [{ k: "try", body: [{ k: "return", value: callOf("l:guarded_f") }], catchBinding: null, handler: [{ k: "return", value: lit(0) }], finalizer: null }] }])
    expect(analyzeThrownTypes(program, new LibraryRegistry([])).violations.map((v) => v.code)).toEqual(["TSL-E239"])
  })

  it("controls: a once-bound lambda local, a lambda literal and a non-throwing function add nothing", () => {
    expect(thrownOf([bindLambda("l:caller_g", lit(1)), { k: "return", value: callOf("l:caller_g") }])).toEqual([])
    expect(thrownOf([bindLambda("l:caller_g", lit(1)), { k: "return", value: mapOf(fnVar("l:caller_g")) }])).toEqual([])
    expect(thrownOf([{ k: "return", value: mapOf(lambda(lit(1))) }])).toEqual([])
    expect(thrownOf([{ k: "return", value: mapOf(fnVar("v:input.ts#quiet")) }])).toEqual([])
    expect(thrownOf([{ k: "return", value: callOf("v:input.ts#quiet") }])).toEqual([])
    // A non-function operand is not a function value.
    expect(thrownOf([{ k: "return", value: mapOf(lit(1)) }])).toEqual([])
  })

  it("a lambda local's own throw is counted once, through its body; a reassignable one is a value of unknown body", () => {
    expect(thrownOf([bindLambda("l:caller_g", callThrower), { k: "return", value: callOf("l:caller_g") }])).toEqual([BOOM])
    expect(thrownOf([bindLambda("l:caller_g", lit(1), true), { k: "return", value: callOf("l:caller_g") }])).toEqual([UNKNOWN])
  })
})
