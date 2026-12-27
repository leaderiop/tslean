import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { extractProgram, refineMutationEffects, refineThrowEffects } from "../src/extract.ts"
import { effectSummary } from "../src/lower/module.ts"
import { NUM, exprPositions, lit, meta, span, stmtPositions, syntheticProgram } from "../../tsir/test/support/positions.ts"
import { extractCached } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const EFFECTS_TSCONFIG = "packages/front/test/fixtures/effects/tsconfig.json"

async function extractEffectsFixture() {
  return extractCached(EFFECTS_TSCONFIG, repositoryRoot())
}

describe("effect summary propagation (T-P0-10)", () => {
  it("a direct throw marks the function throwing", async () => {
    const { program } = await extractCached(EFFECTS_TSCONFIG, repositoryRoot())
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const thrower = module?.functions.find((f) => f.name === "thrower")
    expect(thrower?.effects.throws).toBe(true)
  })

  it("throws propagates from callee to caller through the fixpoint", async () => {
    const { program } = await extractCached(EFFECTS_TSCONFIG, repositoryRoot())
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const caller = module?.functions.find((f) => f.name === "caller")
    expect(caller?.effects.throws).toBe(true)
  })

  it("a function that never throws and calls nothing stays pure", async () => {
    const { program } = await extractCached(EFFECTS_TSCONFIG, repositoryRoot())
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const independent = module?.functions.find((f) => f.name === "independent")
    expect(independent?.effects.throws).toBe(false)
  })

  // `console.log` has no result the model can hold, so extraction refuses its callers (T-P6-89): the lowered program is read.
  it("calls to opaque package/lib functions are conservatively throwing", async () => {
    const { program } = await extractCached(EFFECTS_TSCONFIG, repositoryRoot(), { reportOwnershipOnly: true })
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const logIt = module?.functions.find((f) => f.name === "logIt")
    expect(logIt?.effects.throws).toBe(true)
  })

  it("externals are registered once per opaque callee", async () => {
    const { program } = await extractCached(EFFECTS_TSCONFIG, repositoryRoot(), { reportOwnershipOnly: true })
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const consoleExternals = module?.externals.filter((e) => /console/i.test(e.id)) ?? []
    expect(consoleExternals.length).toBe(1)
    expect(consoleExternals[0]?.origin.k).toBe("lib")
  })
})

describe("trust annotator (TSL-S4)", () => {
  it("x as Foo yields exactly one cast assumption at the cast expression's span", async () => {
    const { program } = await extractCached(EFFECTS_TSCONFIG, repositoryRoot())
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const casts = module?.assumptions.filter((a) => a.k === "cast") ?? []
    expect(casts).toHaveLength(1)
    expect(casts[0]?.span.file.endsWith("input.ts")).toBe(true)
    expect(casts[0]?.note.length ?? 0).toBeGreaterThan(0)
  })

  it("any-typed parameters are recorded as any assumptions", async () => {
    const { program } = await extractCached(EFFECTS_TSCONFIG, repositoryRoot())
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const anyAssumptions = module?.assumptions.filter((a) => a.k === "any") ?? []
    expect(anyAssumptions.length).toBeGreaterThan(0)
  })

  it("@ts-ignore comments yield tsIgnore assumptions", async () => {
    const { program } = await extractCached(EFFECTS_TSCONFIG, repositoryRoot())
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const tsIgnore = module?.assumptions.filter((a) => a.k === "tsIgnore") ?? []
    expect(tsIgnore).toHaveLength(1)
  })

  it("a second extraction gives the same result, the assumptions included", async () => {
    // The tests of this file read one shared extraction, so only this one sees what an extraction leaves behind for the next.
    const first = await extractEffectsFixture()
    expect(first.program.modules.flatMap((m) => m.assumptions).length).toBeGreaterThan(0)
    expect(await extractProgram(EFFECTS_TSCONFIG, { repoRoot: repositoryRoot() })).toEqual(first)
  })

  it("number-input assumptions are recorded once per function (default policy)", async () => {
    const { program } = await extractCached(EFFECTS_TSCONFIG, repositoryRoot())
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

/** T-P0-40: `mutatesParams` is what every parameter-ownership pass starts from
 * (spec 007 §4 R-UniqueParam, §8 R-ThrowPath); a parameter mutated in a way the
 * summary misses is treated as borrowed. */
describe("parameter mutation summary (T-P0-40)", () => {
  const MUTATION_TSCONFIG = "packages/front/test/fixtures/effects/mutation/tsconfig.json"
  const extractMutation = () => extractCached(MUTATION_TSCONFIG, repositoryRoot(), { keepReceiverMutation: true, reportOwnershipOnly: true })
  const summaries = async (extraction = extractMutation()): Promise<Map<string, readonly string[]>> => {
    const { program } = await extraction
    return new Map(program.modules.flatMap((m) => m.functions.map((f) => [f.name, f.effects.mutatesParams] as const)))
  }

  it.each([
    ["pushParam", ["l:b"]],
    ["viaInner", ["l:b"]],
    ["viaViaInner", ["l:b"]],
    ["viaPart", ["l:b"]],
    ["assignInto", ["l:b"]],
    ["viaAlias", ["l:b"]],
    ["viaPartAlias", ["l:b"]],
    ["viaHeld", ["l:b"]],
    ["viaLoopBinding", ["l:b"]],
    ["viaCallback", ["l:b"]],
    ["ping", ["l:b"]],
    ["pong", ["l:b"]],
  ] as const)("%s mutates %j", async (name, expected) => {
    expect((await summaries()).get(name)).toEqual(expected)
  })

  it.each(["viaReader", "readPing", "readPong", "sortedCopy", "copyItems", "rebuilt", "reader"])("control: %s mutates nothing", async (name) => {
    expect((await summaries()).get(name)).toEqual([])
  })

  it("is deterministic across two extractions", async () => {
    const first = [...(await summaries())]
    // A real second extraction: the shared one would be compared with itself.
    const second = [...(await summaries(extractProgram(MUTATION_TSCONFIG, { repoRoot: repositoryRoot(), keepReceiverMutation: true, reportOwnershipOnly: true })))]
    expect(second).toEqual(first)
  })
})

/** T-P0-40: the summary sees a mutating call and a call to a mutating callee
 * in every statement and expression position of the total visitor. */
describe("parameter mutation in every TSIR position (T-P0-40)", () => {
  const P = "l:f_p"
  const REF: TsirType = { k: "ref", decl: "t:input.ts#Rec" as never }
  const pVar: TsirExpr = { k: "var", ref: P as never, type: REF, span }
  const push: TsirExpr = { k: "extCall", ext: "x:es/Array#prototype.push" as never, receiver: { k: "field", obj: pVar, name: "items", optionalChain: false, type: REF, span }, args: [lit(1)], ...meta }
  const assign: TsirExpr = { k: "extCall", ext: "x:es/ObjectConstructor#assign" as never, args: [pVar, lit(1)], ...meta }
  const callInner: TsirExpr = { k: "call", callee: "v:input.ts#inner" as never, args: [pVar], ...meta }
  const innerFn = { name: "inner", params: [{ name: "q" }], body: [{ k: "assign", target: { k: "field", base: { k: "local", local: "l:inner_q" as never }, name: "n" }, value: lit(1) }] as TsirStmt[] }
  const direct = (body: readonly TsirStmt[]) => effectSummary(body, [P as never]).mutatesParams
  const transitive = (body: readonly TsirStmt[]) => {
    const program = refineMutationEffects(syntheticProgram([innerFn, { name: "f", params: [{ name: "p" }], body }]))
    return program.modules[0]!.functions.find((f) => f.name === "f")!.effects.mutatesParams
  }

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("statement position %s", (_name, mk) => {
    expect(direct([mk(push)])).toEqual([P])
    expect(direct([mk(assign)])).toEqual([P])
    expect(transitive([mk(callInner)])).toEqual([P])
  })

  it.each(exprPositions.map(([name, mk]) => [name, mk] as const))("expression position %s", (_name, mk) => {
    expect(direct([{ k: "expr", expr: mk(push) }])).toEqual([P])
    expect(direct([{ k: "expr", expr: mk(assign) }])).toEqual([P])
    expect(transitive([{ k: "expr", expr: mk(callInner) }])).toEqual([P])
  })

  it("the parameters are named in the order they are declared, whichever is written first", () => {
    // `q` is written here, and `p` by the callee, which is found later.
    const write: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: "l:f_q" as never }, name: "n" }, value: lit(1) }
    const program = refineMutationEffects(syntheticProgram([{ name: "f", params: [{ name: "p" }, { name: "read" }, { name: "q" }], body: [write, { k: "expr", expr: callInner }] }, innerFn]))
    expect(program.modules[0]!.functions.find((f) => f.name === "f")!.effects.mutatesParams).toEqual(["l:f_p", "l:f_q"])
  })

  it("the thrown value may be a parameter: a write through the catch binding mutates it", () => {
    const write: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: "l:f_e" as never }, name: "n" }, value: lit(1) }
    expect(direct([{ k: "try", body: [], catchBinding: "l:f_e" as never, handler: [write], finalizer: null }])).toEqual([P])
  })

  it("a lambda not passed directly to a call may receive the parameter", () => {
    const write: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: "l:f_x" as never }, name: "n" }, value: lit(1) }
    const lambda: TsirExpr = { k: "lambda", params: [{ id: "l:f_x" as never, name: "x", type: REF }], body: [write], captures: [], type: { k: "fn", params: [], result: NUM, throws: null }, span }
    expect(direct([{ k: "let", id: "l:f_g" as never, name: "g", type: REF, mutable: false, init: lambda }])).toEqual([P])
  })

  it("controls: a read-only callee, a fresh operand and a primitive argument mutate nothing", () => {
    const readerFn = { name: "inner", params: [{ name: "q" }], body: [{ k: "return", value: { k: "field", obj: { k: "var", ref: "l:inner_q" as never, type: REF, span }, name: "n", optionalChain: false, ...meta } }] as TsirStmt[] }
    const program = refineMutationEffects(syntheticProgram([readerFn, { name: "f", params: [{ name: "p" }], body: [{ k: "expr", expr: callInner }] }]))
    expect(program.modules[0]!.functions.find((f) => f.name === "f")!.effects.mutatesParams).toEqual([])
    const freshSort: TsirExpr = { k: "extCall", ext: "x:es/Array#prototype.sort" as never, receiver: { k: "array", items: [{ k: "spread", value: pVar }], type: REF, span }, args: [], ...meta }
    expect(direct([{ k: "expr", expr: freshSort }])).toEqual([])
    const primitiveArg: TsirExpr = { k: "call", callee: "v:input.ts#inner" as never, args: [{ k: "field", obj: pVar, name: "n", optionalChain: false, ...meta }], ...meta }
    expect(transitive([{ k: "expr", expr: primitiveArg }])).toEqual([])
  })
})

/** T-P0-50: `effects.throws` (the translator's `isPureBody` reads it) counts a
 * function value where it is named, in every position of the total visitor,
 * as the typed `throws` does: a same-program function used as a value, a
 * constant that holds one. A call through a function-typed local is parametric. */
describe("effect summary through function values (T-P0-50)", () => {
  const FN: TsirType = { k: "fn", params: [NUM], result: NUM, throws: null }
  const ARR: TsirType = { k: "array", elem: NUM, readonly: false }
  const xs: TsirExpr = { k: "var", ref: "l:caller_xs" as never, type: ARR, span }
  const mapOf = (callback: TsirExpr): TsirExpr => ({ k: "libCall", model: "lib:es/Array#prototype.map" as never, form: "Array.map" as never, receiver: xs, args: [callback], type: ARR, span })
  const fnVar = (ref: string): TsirExpr => ({ k: "var", ref: ref as never, type: FN, span })
  const callOf = (callee: string, args: readonly TsirExpr[] = [lit(1)]): TsirExpr => ({ k: "call", callee: callee as never, args, ...meta })
  const lambda = (body: TsirExpr): TsirExpr => ({ k: "lambda", params: [], body, captures: [], type: FN, span })
  const constant = (name: string, value: TsirExpr) => ({ id: `v:input.ts#${name}`, name, exported: true, type: FN, value, span })

  /** `effects.throws` of `caller` and of `viaCaller` (which calls `caller`), next to `thrower` (throws), `quiet`
   * (does not), `apply` (calls its function parameter) and constants naming them. */
  const summary = (body: readonly TsirStmt[]) => {
    const program = syntheticProgram([
      { name: "thrower", body: [{ k: "throw", value: lit(7) }] },
      { name: "quiet", body: [{ k: "return", value: lit(0) }] },
      { name: "apply", params: [{ name: "g", type: FN }], body: [{ k: "return", value: callOf("l:apply_g") }] },
      { name: "caller", params: [{ name: "f", type: FN }, { name: "xs", type: ARR }], body },
      { name: "viaCaller", body: [{ k: "return", value: callOf("v:input.ts#caller") }] },
    ])
    ;(program.modules[0] as unknown as { constants: unknown[] }).constants = [constant("PICK", fnVar("v:input.ts#thrower")), constant("FINE", fnVar("v:input.ts#quiet"))]
    const fns = refineThrowEffects(program).modules[0]!.functions
    const of = (name: string) => fns.find((f) => f.name === name)!.effects.throws
    return { caller: of("caller"), transitive: of("viaCaller"), apply: of("apply") }
  }

  const throwingShapes: ReadonlyArray<readonly [string, TsirExpr]> = [
    ["a throwing function handed to a library model", mapOf(fnVar("v:input.ts#thrower"))],
    ["a throwing function handed to a same-program function", callOf("v:input.ts#apply", [fnVar("v:input.ts#thrower")])],
    ["a call through a constant naming a throwing function", callOf("v:input.ts#PICK")],
    ["a function value that names no declaration", callOf("v:input.ts#missing")],
  ]
  for (const [shape, probe] of throwingShapes) {
    it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))(`${shape} throws in statement position %s`, (_name, mk) => {
      expect(summary([mk(probe)])).toEqual({ caller: true, transitive: true, apply: false })
    })
    it.each(exprPositions.map(([name, mk]) => [name, mk] as const))(`${shape} throws in expression position %s`, (_name, mk) => {
      expect(summary([{ k: "expr", expr: mk(probe) }])).toEqual({ caller: true, transitive: true, apply: false })
    })
  }

  it("controls: parametric function values and non-throwing ones do not throw", () => {
    for (const value of [
      callOf("l:caller_f"),
      mapOf(fnVar("l:caller_f")),
      mapOf(lambda(lit(1))),
      mapOf(fnVar("v:input.ts#quiet")),
      callOf("v:input.ts#apply", [fnVar("v:input.ts#quiet")]),
      callOf("v:input.ts#FINE"),
      callOf("v:input.ts#quiet"),
    ] as TsirExpr[]) {
      expect(summary([{ k: "return", value }]), JSON.stringify(value).slice(0, 80)).toEqual({ caller: false, transitive: false, apply: false })
    }
  })
})
