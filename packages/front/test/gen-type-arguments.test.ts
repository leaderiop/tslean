import { describe, expect, it } from "vitest"
import { BUILTIN_FLOW_FACTS } from "@ts-lean/tsir/builtins"
import { NO_LIBRARY_FACTS, constantFlows, functionFlows, programFlowContext, programFlows } from "@ts-lean/tsir"
import type { DeclFlows, FlowSite, TsirExpr, TsirFunction, TsirModule, TsirProgram, TsirStmt, TsirType } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { extractProgram as extractKeeping, refuseAfterLowering, type DeclarationOutcome } from "../src/lower/module.ts"
import { ownershipFindings } from "../src/ownership/integrate.ts"
import { libraryRegistry } from "../src/registry/index.ts"

/** T-FLOW-18 (C01.14, D-02): the success type an author writes on an `Effect.gen` call (`Effect.gen<never, Len>`), or a
 * generator's declared return type, is a flow position: the value a block `return`s lands at the block's success channel
 * `A`. The enumeration (`packages/tsir/src/flows.ts`, the one home) gives the `return` inside a `genBlock` that target;
 * R-Exact (`ownership/exact.ts`) reads it like any other site, so `return xs` (`xs: ReadonlyArray<number>`) into a `Len`
 * is refused TSL-E305 instead of passing unseen. The error and requirement channels are not data positions: a yielded
 * effect's channels must embed into the block's (TSL-E405, `lowerYieldStar`).
 *
 * The rows are lowered (the TEST-ONLY `keepEffectComputations` option they pass has no effect since T-P5-03b removed the
 * TSL-E400 gate) and the exactness analysis is run over the lowered program (`ownershipFindings`, what `extractProgram`
 * of `extract.ts` runs); the last test runs the production pipeline itself. */

const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/gen-type-arguments"
const REL = `${DIR}/input.ts`
const id = (name: string): string => `v:${REL}#${name}`

interface Rows {
  readonly program: TsirProgram
  readonly module: TsirModule
  readonly outcomes: readonly DeclarationOutcome[]
  /** The declarations exactness refuses (R-Exact, TSL-E305), with every message. */
  readonly exactness: (name: string) => readonly string[]
  readonly status: (name: string) => string | undefined
  readonly codes: (name: string) => readonly string[]
  readonly flows: (name: string) => DeclFlows
  readonly fn: (name: string) => TsirFunction
}

let cached: Promise<Rows> | undefined
function rows(): Promise<Rows> {
  cached ??= (async () => {
    const result = await extractKeeping(`${DIR}/tsconfig.json`, { repoRoot: REPO, keepEffectComputations: true })
    const findings = ownershipFindings(result.program, { registry: await libraryRegistry })
    const module = result.program.modules.find((m) => m.path === REL) as TsirModule
    const all = programFlows(result.program, BUILTIN_FLOW_FACTS)
    return {
      program: result.program,
      module,
      outcomes: result.outcomes,
      exactness: (name) => findings.exactness.filter((f) => f.decl === id(name)).map((f) => f.message),
      status: (name) => result.outcomes.find((o) => o.decl === id(name))?.status,
      codes: (name) => result.outcomes.find((o) => o.decl === id(name))?.codes ?? [],
      flows: (name) => all.get(id(name)) as DeclFlows,
      fn: (name) => module.functions.find((f) => f.id === id(name)) as TsirFunction,
    }
  })()
  return cached
}

/** The sites whose value lands in the success channel of a block: the `result` rule, below the `genBlock` of the lambda that
 * is the argument of the `Effect.gen` call (the call's own result site, at the enclosing function's result, is not one). */
const resultSites = (flows: DeclFlows): FlowSite[] => flows.sites.filter((s) => s.rule === "result" && s.path.includes(".args[0].body[0].body["))
const NUM_OR_DECL = (to: TsirType): string => (to.k === "ref" ? to.decl.slice(to.decl.lastIndexOf("#") + 1) : to.k)

/** The rows whose block returns an array where a `Len` record is declared: refused, never accepted. */
const REFUSED: readonly (readonly [string, number])[] = [
  ["hole", 1],
  ["declaredReturn", 1],
  ["nested", 1],
  ["opaqueIntoRecord", 1],
  ["branches", 2],
]

/** The rows whose declared type is the value's own, a widening of it, or the checker's inference: no finding. */
const ACCEPTED = ["matching", "widening", "narrowing", "control", "inferred", "sameRecord", "recordIntoLen", "excessField", "requirementSubset", "requirementSame", "errorWiden"]

describe("the success type an author declares on an Effect.gen block is a flow position (T-FLOW-18)", () => {
  it("the hole: `Effect.gen<never, Len>(function* () { return xs })` is refused TSL-E305 naming the value and the declared type", async () => {
    const r = await rows()
    // The declaration lowers (TSL-E400 is the production gate, off here) ...
    expect(r.status("hole")).toBe("extracted")
    // ... and exactness reports the array landing at the declared record.
    const found = r.exactness("hole")
    expect(found).toHaveLength(1)
    expect(found[0]).toContain("structural flow of l:xs into Len")
    expect(found[0]).toContain("the value there is an array, not an object record")
  })

  it.each(REFUSED)("%s: the array is refused at the declared record (%i finding message(s) from the block's returns)", async (name) => {
    const r = await rows()
    const found = r.exactness(name)
    expect(found.length, name).toBeGreaterThan(0)
    for (const message of found) expect(message, name).toMatch(/^structural flow of .* into Len: the value there is an array, not an object record/)
  })

  it("the refusal is a located TSL-E305 diagnostic and removes the declaration, through the production refusal path", async () => {
    // A fresh extraction: the refusal mutates the program and its outcomes.
    const result = await extractKeeping(`${DIR}/tsconfig.json`, { repoRoot: REPO, keepEffectComputations: true })
    const outcomes = [...result.outcomes]
    const holeLine = (result.program.modules.find((m) => m.path === REL) as TsirModule).functions.find((f) => f.id === id("hole"))?.span.line
    expect(holeLine).toBeGreaterThan(0)
    const findings = ownershipFindings(result.program, { registry: await libraryRegistry })
    refuseAfterLowering(result.program, outcomes, findings.refusals)
    for (const [name] of REFUSED) {
      expect(outcomes.find((o) => o.decl === id(name)), name).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    }
    const mine = result.program.diagnostics.filter((d) => d.code === "TSL-E305" && d.span.file === REL)
    expect(mine.length).toBeGreaterThanOrEqual(REFUSED.length)
    for (const d of mine) {
      expect(d.span.line, d.message).toBeGreaterThan(0)
      expect(d.message).toContain("structural flow of")
    }
    // located at the declaration that holds the block (the position every ownership refusal carries)
    const hole = result.program.diagnostics.find((d) => d.code === "TSL-E305" && d.message.includes("l:xs into Len") && d.span.line === holeLine)
    expect(hole).toBeDefined()
  })

  it.each(ACCEPTED)("%s is extracted and exactness reports nothing", async (name) => {
    const r = await rows()
    expect({ name, status: r.status(name), codes: r.codes(name), found: r.exactness(name) }).toEqual({ name, status: "extracted", codes: [], found: [] })
  })

  it("the control: the same block with a compatible declared type (the value's own record) is accepted", async () => {
    const r = await rows()
    expect(r.exactness("control")).toEqual([])
    expect(r.exactness("recordIntoLen")).toEqual([])
    expect(r.exactness("hole")).toHaveLength(1)
  })

  it("a block without explicit type arguments keeps inference: the return lands at the checker's own success type", async () => {
    const r = await rows()
    const sites = resultSites(r.flows("inferred"))
    expect(sites).toHaveLength(1)
    expect(sites[0]?.to).toMatchObject({ k: "array" })
    expect(r.exactness("inferred")).toEqual([])
  })

  it("the enumeration puts the block's return at the success channel A: one site per return, at the declared type", async () => {
    const r = await rows()
    const hole = resultSites(r.flows("hole"))
    expect(hole).toHaveLength(1)
    expect(NUM_OR_DECL((hole[0] as FlowSite).to)).toBe("Len")
    expect((hole[0] as FlowSite).path).toBe("body[0].value.args[0].body[0].body[0].value")
    // matching A: the number, not the Effect.
    expect(resultSites(r.flows("matching")).map((s) => s.to.k)).toEqual(["num"])
    // widening: the declared ReadonlyArray<number>.
    expect(resultSites(r.flows("widening")).map((s) => s.to.k)).toEqual(["array"])
    // two returns, two sites (neither doubled).
    expect(resultSites(r.flows("branches"))).toHaveLength(2)
    // a nested block: each block's return is enumerated once (the inner at Len, the outer at number).
    const nested = resultSites(r.flows("nested")).map((s) => NUM_OR_DECL(s.to)).sort()
    expect(nested).toEqual(["Len", "num"])
  })

  it("a record with an extra optional field returned at a narrower declared record is converted at the conversion point: the site's target is the declared record", async () => {
    const r = await rows()
    const sites = resultSites(r.flows("excessField"))
    expect(sites).toHaveLength(1)
    const site = sites[0] as FlowSite
    expect(NUM_OR_DECL(site.to)).toBe("Rule")
    // `targetOf` is what the translator's conversion point reads: the same target, so the value is converted there, as for a call argument.
    expect(r.flows("excessField").targetOf(site.value)).toBe(site.to)
    // An ordinary function with a declared result is accepted the same way (the relation is the one site relation).
    expect(r.exactness("excessField")).toEqual([])
  })

  it("an opaque return is reported once: the call's result lands at the declared record through ONE site", async () => {
    const r = await rows()
    const sites = resultSites(r.flows("opaqueIntoRecord"))
    expect(sites).toHaveLength(1)
    expect(sites[0]?.value.k).toBe("libCall")
    expect(r.exactness("opaqueIntoRecord")).toHaveLength(1)
    expect(r.flows("opaqueReturn")).toBeDefined()
    expect(r.exactness("opaqueReturn")).toEqual([])
  })

  it("the error channel: a yielded failure that is not never or a sub-union of the declared `E` is refused TSL-E405 at lowering", async () => {
    const r = await rows()
    expect(r.status("errorShape")).toBe("refused")
    expect(r.codes("errorShape")).toEqual(["TSL-E405"])
    // the declaration never reaches the exactness analysis
    expect(r.fn("errorShape")).toBeUndefined()
  })

  it("the requirement channel: a yielded port that is not one of the declared `R` is refused TSL-E405 (TypeScript accepts it as a structural subtype)", async () => {
    const result = await extractKeeping(`${DIR}/tsconfig.json`, { repoRoot: REPO, keepEffectComputations: true })
    expect(result.outcomes.find((o) => o.decl === id("requirementMismatch"))).toMatchObject({ status: "refused", codes: ["TSL-E405"] })
    // a yielded block that needs two ports where the declared one names one: the requirement record is no projection of it (every service must be there)
    expect(result.outcomes.find((o) => o.decl === id("requirementTooMany"))).toMatchObject({ status: "refused", codes: ["TSL-E405"] })
    expect(result.program.diagnostics.some((d) => d.code === "TSL-E405" && d.message.includes("the yielded effect's requirements are not a subset of the Effect.gen block's"))).toBe(true)
  })

  it("the requirement channel: yields that are a subset of (or equal to) the declared `R` embed and are accepted", async () => {
    const r = await rows()
    for (const name of ["requirementSubset", "requirementSame"]) expect({ name, status: r.status(name), found: r.exactness(name) }).toEqual({ name, status: "extracted", found: [] })
  })

  it("the production pipeline withholds no gen row (T-P5-03b removed TSL-E400): the flow check decides them, never bypassed", async () => {
    const result = await extractProgram(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    expect(result.outcomes.find((o) => o.decl === id("hole"))).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    for (const name of ["matching", "widening", "control", "inferred"]) {
      expect(result.outcomes.find((o) => o.decl === id(name)), name).toMatchObject({ status: "extracted", codes: [] })
    }
    expect(result.outcomes.filter((o) => o.codes.includes("TSL-E400" as never))).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// The enumeration on hand-built TSIR (the block context itself)
// ---------------------------------------------------------------------------

const span = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const EFFECT = (a: TsirType, e: TsirType = { k: "lib", model: "lib:ts/never#type" as never, args: [] }, r: TsirType = { k: "lib", model: "lib:ts/never#type" as never, args: [] }): TsirType =>
  ({ k: "lib", model: "pkg:effect/Effect#Effect" as never, args: [a, e, r] }) as unknown as TsirType
const lit = (value: number | string): TsirExpr => ({ k: "lit", value, type: typeof value === "number" ? NUM : STR, span }) as unknown as TsirExpr

function fnOf(result: TsirType, body: readonly TsirStmt[], throws: TsirType | null = null): TsirFunction {
  return {
    id: "v:input.ts#probe" as never,
    name: "probe",
    exported: true,
    typeParams: [],
    params: [],
    result,
    throws,
    effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
    ownership: null,
    body,
    span,
    specs: null,
  } as unknown as TsirFunction
}

const lambdaOver = (effect: TsirType, inner: readonly TsirStmt[]): TsirExpr =>
  ({ k: "lambda", params: [], body: [{ k: "genBlock", lib: "pkg:effect/Effect#gen" as never, body: inner }], captures: [], type: { k: "fn", params: [], result: effect, throws: null }, span }) as unknown as TsirExpr

describe("the block context of the enumeration", () => {
  const flowsOf = (f: TsirFunction): DeclFlows => functionFlows(f, programFlowContext([]), NO_LIBRARY_FACTS)

  it("a return inside a genBlock lands at the success channel of the lambda's Effect result, not at the Effect", () => {
    const value = lit(1)
    const flows = flowsOf(fnOf(EFFECT(NUM), [{ k: "expr", expr: lambdaOver(EFFECT(STR), [{ k: "return", value }]) } as TsirStmt]))
    const at = flows.sites.filter((s) => s.value === value)
    expect(at).toHaveLength(1)
    expect(at[0]?.to).toEqual(STR)
    expect(at[0]?.rule).toBe("result")
  })

  it("a genBlock that is not the body of an Effect-typed result keeps the surrounding result", () => {
    const value = lit(1)
    const flows = flowsOf(fnOf(NUM, [{ k: "genBlock", lib: "pkg:effect/Effect#gen" as never, body: [{ k: "return", value }] } as TsirStmt]))
    expect(flows.sites.filter((s) => s.value === value).map((s) => s.to)).toEqual([NUM])
  })

  it("only the Effect type (model `pkg:effect/Effect#Effect`, three arguments) names a success channel: any other result keeps the surrounding one", () => {
    const other = { k: "lib", model: "pkg:effect/Layer#Layer", args: [STR, STR, STR] } as unknown as TsirType
    const sibling = { k: "lib", model: "pkg:effect/Effect#Exit", args: [STR, STR, STR] } as unknown as TsirType
    const short = { k: "lib", model: "pkg:effect/Effect#Effect", args: [STR] } as unknown as TsirType
    for (const result of [other, sibling, short]) {
      const value = lit(1)
      const flows = flowsOf(fnOf(result, [{ k: "genBlock", lib: "pkg:effect/Effect#gen" as never, body: [{ k: "return", value }] } as TsirStmt]))
      expect(flows.sites.filter((s) => s.value === value).map((s) => s.to)).toEqual([result])
    }
  })

  it("an Effect type behind an alias names the success channel as well (the result is resolved before it is read)", () => {
    const alias = { k: "alias", id: "t:input.ts#Eff", name: "Eff", target: EFFECT(STR) }
    const mod = { path: "input.ts", functions: [], constants: [], types: [alias] } as unknown as TsirModule
    const ref = { k: "ref", decl: "t:input.ts#Eff" } as unknown as TsirType
    const value = lit("x")
    const f = fnOf(ref, [{ k: "genBlock", lib: "pkg:effect/Effect#gen" as never, body: [{ k: "return", value }] } as TsirStmt])
    const flows = functionFlows(f, programFlowContext([mod]), NO_LIBRARY_FACTS)
    expect(flows.sites.filter((s) => s.value === value).map((s) => s.to)).toEqual([STR])
  })

  it("a genBlock with no enclosing result (a module constant) keeps the empty context and enumerates no result site", () => {
    const value = lit(1)
    const constant = { id: "v:input.ts#k", name: "k", exported: true, type: NUM, value: { k: "lambda", params: [], body: [{ k: "genBlock", lib: "pkg:effect/Effect#gen", body: [{ k: "return", value }] }], captures: [], type: { k: "var" }, span }, span } as unknown as Parameters<typeof constantFlows>[0]
    const flows = constantFlows(constant, programFlowContext([]), NO_LIBRARY_FACTS)
    expect(flows.sites.filter((s) => s.rule === "result")).toEqual([])
  })

  it("a lambda inside a block sets its own result again; the block's channel does not leak into it", () => {
    const value = lit("x")
    const callback = { k: "lambda", params: [], body: [{ k: "return", value }], captures: [], type: { k: "fn", params: [], result: STR, throws: null }, span } as unknown as TsirExpr
    const flows = flowsOf(fnOf(EFFECT(NUM), [{ k: "expr", expr: lambdaOver(EFFECT(NUM), [{ k: "expr", expr: callback } as TsirStmt]) } as TsirStmt]))
    expect(flows.sites.filter((s) => s.value === value).map((s) => s.to)).toEqual([STR])
  })

  it("the thrown type stays the enclosing function's inside a block", () => {
    const value = lit("boom")
    const boom: TsirType = { k: "lit", value: "boom" } as unknown as TsirType
    const flows = flowsOf(fnOf(EFFECT(NUM), [{ k: "expr", expr: lambdaOver(EFFECT(NUM), [{ k: "throw", value } as TsirStmt]) } as TsirStmt], boom))
    expect(flows.sites.filter((s) => s.value === value).map((s) => [s.rule, s.to])).toEqual([["thrown", boom]])
  })
})
