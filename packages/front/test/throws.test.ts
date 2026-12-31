import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { extractCached } from "./support/extract-cache.ts"
import { analyzeThrownTypes, applyThrownTypes } from "../src/throws.ts"
import { LibraryRegistry } from "../src/registry/index.ts"
import type { TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { BOOM, exprPositions, lit, meta, NUM, span, stmtPositions, syntheticProgram, THROWER } from "../../tsir/test/support/positions.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const THROWS_TSCONFIG = "packages/front/test/fixtures/throws/tsconfig.json"

async function extractThrowsFixture() {
  return extractCached(THROWS_TSCONFIG, repositoryRoot())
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
    // Extraction refuses a caller of `console.log` (T-P6-89: nothing fixes its result), so the unrefused program is read.
    const { program } = await extractProgram(THROWS_TSCONFIG, { repoRoot: repositoryRoot(), reportOwnershipOnly: true })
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

  it("the error constructors are one thrown type; building the error throws nothing; a built-in's own SyntaxError stays its own type (T-P6-17)", () => {
    const registry = new LibraryRegistry([])
    const ERROR = { k: "opaque", origin: { k: "lib", name: "es/Error" } }
    const build = (owner: string) => ({ k: "libCall", model: `lib:es/${owner}#constructor`, form: "Error.new", receiver: null, args: [{ k: "lit", value: "m", type: { k: "lit", value: "m" }, span }], type: ERROR, span })
    const throwing = (values: readonly unknown[], returned: unknown = { k: "lit", value: 0, type: { k: "num" }, span }) => {
      const program = probeProgram(returned) as { modules: { functions: { body: unknown[] }[] }[] }
      program.modules[0]!.functions[0]!.body = [...values.map((value) => ({ k: "throw", value })), ...program.modules[0]!.functions[0]!.body]
      return program
    }
    // Building an error value (no `throw`) contributes no thrown type: the form never throws.
    expect(thrownBy(probeProgram(build("TypeError")), registry)).toEqual([])
    expect(thrownBy(throwing([build("TypeError"), build("Error"), build("URIError")]), registry)).toEqual([ERROR])
    const parse = { k: "libCall", model: "lib:es/JSON#parse", form: "JSON.parse", receiver: null, args: [{ k: "lit", value: "1", type: { k: "str" }, span }], type: { k: "num" }, span }
    expect(thrownBy(throwing([build("SyntaxError")], parse), registry)).toEqual([ERROR, { k: "opaque", origin: { k: "lib", name: "es/SyntaxError" } }])
  })

  it("TSL-E240 names each distinct thrown type, in first-seen order (T-P6-17)", () => {
    const types: readonly unknown[] = [
      { k: "opaque", origin: { k: "lib", name: "es/Error" } },
      { k: "opaque", origin: { k: "lib", name: "unknown" } },
      { k: "opaque", origin: { k: "lib", name: "es/SyntaxError" } },
      { k: "lit", value: "boom" },
      { k: "ref", decl: "t:input.ts#Failure" },
      { k: "num" },
    ]
    const program = probeProgram({ k: "lit", value: 0, type: { k: "num" }, span })
    const analysis = { thrownByFn: new Map([["v:input.ts#probe", types]]), violations: [] }
    const { refused } = applyThrownTypes(program as never, analysis as never)
    expect(refused.map((r) => r.code)).toEqual(["TSL-E240"])
    expect(refused[0]!.message).toBe(
      "probe throws 6 distinct types (an error built by `new Error(...)` or a NativeError; an unknown value (a call that the model does not hold may throw anything); " +
        "the built-in's own SyntaxError; the literal \"boom\"; a Failure value; a num value) — v0 requires a single thrown type (no throw sum is modelled; the Error constructors are one type)",
    )
  })

  it("a package model's registry-entry throw surfaces as a named opaque error (the adapter-row path)", () => {
    // The mechanism, on a synthetic entry of a package model: no ES built-in throws through the registry
    // (the catalogue's call form decides, below), and no registered entry carries a `throws` today.
    const registry = new LibraryRegistry([
      { id: "pkg:probe/mod#throwsTypeError", kind: "fn", status: "modelled", throws: "TypeError" },
    ])
    const call = { k: "libCall", model: "pkg:probe/mod#throwsTypeError", form: null, receiver: null, args: [], type: { k: "num" }, span }
    expect(thrownBy(probeProgram(call), registry)).toEqual([{ k: "opaque", origin: { k: "lib", name: "es/TypeError" } }])
    expect(thrownBy(probeProgram({ ...call, model: "pkg:probe/mod#quiet" }), registry)).toEqual([])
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

  it("reduce with an initial value never throws; without one it throws the TypeError of an empty array", async () => {
    const { program } = await extractThrowsFixture()
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    expect(module?.functions.find((f) => f.name === "reduceCaller")?.throws).toBeNull()
    expect(module?.functions.find((f) => f.name === "reduceNoInitCaller")?.throws).toEqual({ k: "opaque", origin: { k: "lib", name: "es/TypeError" } })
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

/** T-P0-50: a function VALUE can throw in JavaScript, and `types.ts` maps every
 * function type with `throws: null`, so the thrown-type analysis counts a
 * function value where it is NAMED: a same-program function used as a value
 * (`xs.map(check)`, `apply(check, x)`), a constant that holds one (read or
 * called), a lambda literal (its body, in place). A call through a
 * function-typed local (a parameter) is parametric: the supplier counted it,
 * and the translator types it under the caller's own `ε`. */
describe("thrown types through function values (T-P0-50)", () => {
  const UNKNOWN = { k: "opaque", origin: { k: "lib", name: "unknown" } }
  const FN: TsirType = { k: "fn", params: [NUM], result: NUM, throws: null }
  const ARR: TsirType = { k: "array", elem: NUM, readonly: false }
  const REC: TsirType = { k: "ref", decl: "t:input.ts#Holder" as never }
  const xs: TsirExpr = { k: "var", ref: "l:caller_xs" as never, type: ARR, span }
  const mapOf = (callback: TsirExpr): TsirExpr => ({ k: "libCall", model: "lib:es/Array#prototype.map" as never, form: "Array.map" as never, receiver: xs, args: [callback], type: ARR, span })
  const fnVar = (ref: string): TsirExpr => ({ k: "var", ref: ref as never, type: FN, span })
  const callOf = (callee: string, args: readonly TsirExpr[] = [lit(1)]): TsirExpr => ({ k: "call", callee: callee as never, args, ...meta })
  const lambda = (body: TsirExpr): TsirExpr => ({ k: "lambda", params: [], body, captures: [], type: FN, span })
  const holder = (run: TsirExpr): TsirExpr => ({ k: "object", decl: "t:input.ts#Holder" as never, fields: [{ name: "run", value: run }], type: REC, span })
  const constant = (name: string, type: TsirType, value: TsirExpr) => ({ id: `v:input.ts#${name}`, name, exported: true, type, value, span })

  /** The thrown unions of a program with `thrower` (throws "boom"), `quiet` (throws nothing), `apply` (calls its
   * function parameter), constants naming them, and `caller` (the body under test). */
  const analyze = (body: readonly TsirStmt[]) => {
    const program = syntheticProgram([
      { name: "thrower", body: [{ k: "throw", value: { k: "lit", value: "boom", type: BOOM, span } }] },
      { name: "quiet", body: [{ k: "return", value: lit(0) }] },
      { name: "apply", params: [{ name: "g", type: FN }], body: [{ k: "return", value: callOf("l:apply_g") }] },
      { name: "caller", params: [{ name: "f", type: FN }, { name: "xs", type: ARR }, { name: "o", type: REC }], body },
    ])
    ;(program.modules[0] as unknown as { constants: unknown[] }).constants = [
      constant("PICK", FN, fnVar(THROWER)),
      constant("CHAIN", FN, fnVar("v:input.ts#PICK")),
      constant("BOX", REC, holder(fnVar(THROWER))),
      constant("FINE", FN, fnVar("v:input.ts#quiet")),
      constant("N", NUM, callOf(THROWER)),
    ]
    return analyzeThrownTypes(program, new LibraryRegistry([]))
  }
  const thrownOf = (body: readonly TsirStmt[]) => analyze(body).thrownByFn.get("v:input.ts#caller" as never)

  const throwingShapes: ReadonlyArray<readonly [string, TsirExpr]> = [
    ["a throwing function handed to a library model", mapOf(fnVar(THROWER))],
    ["a throwing function handed to a same-program function", callOf("v:input.ts#apply", [fnVar(THROWER)])],
    ["a throwing function stored in a record", holder(fnVar(THROWER))],
    ["a call through a constant naming a throwing function", callOf("v:input.ts#PICK")],
    ["a call through a chain of constants", callOf("v:input.ts#CHAIN")],
    ["a constant naming a throwing function handed to a library model", mapOf(fnVar("v:input.ts#PICK"))],
    ["a read of a record constant holding a throwing function", { k: "var", ref: "v:input.ts#BOX" as never, type: REC, span }],
  ]
  for (const [shape, probe] of throwingShapes) {
    it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))(`${shape} throws its type in statement position %s`, (_name, mk) => {
      expect(thrownOf([mk(probe)])).toContainEqual(BOOM)
    })
    it.each(exprPositions.map(([name, mk]) => [name, mk] as const))(`${shape} throws its type in expression position %s`, (_name, mk) => {
      expect(thrownOf([{ k: "expr", expr: mk(probe) }])).toContainEqual(BOOM)
    })
  }

  it("exact unions: the named function's own type, and the unknown for a function value that names no declaration", () => {
    expect(thrownOf([{ k: "return", value: mapOf(fnVar(THROWER)) }])).toEqual([BOOM])
    expect(thrownOf([{ k: "return", value: callOf("v:input.ts#apply", [fnVar(THROWER)]) }])).toEqual([BOOM])
    expect(thrownOf([{ k: "return", value: callOf("v:input.ts#PICK") }])).toEqual([BOOM])
    expect(thrownOf([{ k: "return", value: callOf("v:input.ts#missing") }])).toEqual([UNKNOWN])
    expect(thrownOf([{ k: "return", value: mapOf(fnVar("v:input.ts#missing")) }])).toEqual([UNKNOWN])
  })

  it("controls: parametric function values, non-throwing ones and a primitive constant add nothing", () => {
    for (const value of [
      callOf("l:caller_f"),
      mapOf(fnVar("l:caller_f")),
      mapOf({ k: "field", obj: { k: "var", ref: "l:caller_o" as never, type: REC, span }, name: "run", optionalChain: false, type: FN, span }),
      mapOf(lambda(lit(1))),
      mapOf(fnVar("v:input.ts#quiet")),
      callOf("v:input.ts#apply", [fnVar("v:input.ts#quiet")]),
      callOf("v:input.ts#FINE"),
      // A primitive constant holds no function: its initialiser's throw is not the reader's.
      { k: "var", ref: "v:input.ts#N" as never, type: NUM, span },
      // A function's own call is the call edge, not a value use.
      callOf("v:input.ts#quiet"),
    ] as TsirExpr[]) {
      expect(thrownOf([{ k: "return", value }]), JSON.stringify(value).slice(0, 80)).toEqual([])
    }
    // The function that calls its parameter is parametric itself.
    expect(analyze([]).thrownByFn.get("v:input.ts#apply" as never)).toEqual([])
  })

  it("a catch over a function value: parametric is accepted, a constant naming a thrower is a known union", () => {
    const tryOver = (value: TsirExpr): TsirStmt => ({ k: "try", body: [{ k: "return", value }], catchBinding: null, handler: [{ k: "return", value: lit(0) }], finalizer: null })
    expect(analyze([tryOver(callOf("l:caller_f"))]).violations).toEqual([])
    const known = analyze([tryOver(callOf("v:input.ts#PICK"))])
    expect(known.violations).toEqual([])
    expect(known.thrownByFn.get("v:input.ts#caller" as never)).toEqual([BOOM])
    expect(analyze([tryOver(callOf("v:input.ts#missing"))]).violations.map((v) => v.code)).toEqual(["TSL-E239"])
  })
})
