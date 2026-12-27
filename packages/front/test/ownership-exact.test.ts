import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { analyzeExactness, listExactConstantReflection, missingOnWidening, nonRecordFlow } from "../src/ownership/exact.ts"
import { BUILTIN_FLOW_FACTS } from "@ts-lean/tsir/builtins"
import { extractProgram, type ExtractResult } from "../src/extract.ts"
import { REALM_ASSUMPTIONS } from "../src/ownership/realm.ts"
import { blockHosts, exprPositions, fieldPositions, stmtPositions, syntheticProgram, meta, lit } from "../../tsir/test/support/positions.ts"
import { flowRules, walkStmts, type TsirExpr, type TsirProgram, type TsirStmt, type TsirType, type TsirTypeDecl } from "@ts-lean/tsir"
import { Data, Schema } from "effect"
import { extractCached } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const EXACT_TSCONFIG = "packages/front/test/fixtures/ownership-exact/tsconfig.json"

/** The fixture as lowered, before the ownership passes refuse anything (the
 * test-only `reportOwnershipOnly`): R-Exact is enforced since T-P3-11, and these
 * tests analyze the functions it refuses. */
async function analyzed(options?: Parameters<typeof analyzeExactness>[1]) {
  const { program } = await extractCached(EXACT_TSCONFIG, repositoryRoot(), { reportOwnershipOnly: true })
  return { program, analysis: analyzeExactness(program, options) }
}

/** The fixture through the default (enforcing) extraction. */
const enforcedResult = (): Promise<ExtractResult> => extractCached(EXACT_TSCONFIG, repositoryRoot())

function fnId(program: Awaited<ReturnType<typeof analyzed>>["program"], name: string): `v:${string}#${string}` {
  const fn = program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
  if (fn === undefined) throw new Error(`fixture function ${name} not extracted`)
  return fn.id
}

describe("exactness analysis (T-P3-04)", () => {
  it("accepts reflection on literal-built values and their aliases", async () => {
    const { program, analysis } = await analyzed()
    const literal = fnId(program, "keysOfLiteral")
    expect(analysis.violations.filter((v) => v.decl === literal)).toEqual([])
    expect(analysis.exactLocalsByFn.get(literal)).toContain("l:p")

    // An alias of an exact value carries the origin.
    const alias = fnId(program, "keysOfAlias")
    expect(analysis.violations.filter((v) => v.decl === alias)).toEqual([])
    expect(analysis.exactLocalsByFn.get(alias)).toContain("l:alias")
  })

  it("accepts spread construction over an exact base and reflects on the result", async () => {
    const { program, analysis } = await analyzed()
    const spread = fnId(program, "keysOfSpread")
    expect(analysis.violations.filter((v) => v.decl === spread)).toEqual([])
    expect(analysis.exactLocalsByFn.get(spread)).toContain("l:shifted")
  })

  it("lowers a real Object.keys(p) to an extCall that keeps its operand in args and no receiver (T-BLT-17)", async () => {
    // The shape `lowerOpaqueCall` produces is what `facts.reflects.operand: "arg0"` reads: `args[0]` only.
    const { program, analysis } = await analyzed()
    const param = fnId(program, "keysOfParam")
    const fn = program.modules.flatMap((m) => m.functions).find((f) => f.id === param)!
    const keys: TsirExpr[] = []
    walkStmts(fn.body, { expr: (e: TsirExpr) => { if (e.k === "extCall" && e.ext.endsWith("ObjectConstructor#keys")) keys.push(e) } } as never)
    expect(keys.length).toBe(1)
    const call = keys[0] as Extract<TsirExpr, { k: "extCall" }>
    expect(call.args.length).toBe(1)
    expect((call as { receiver?: unknown }).receiver ?? null).toBeNull()
    expect(analysis.violations.filter((v) => v.decl === param).map((v) => v.code)).toEqual(["TSL-E305"])
  })

  it("refuses reflection on a parameter with TSL-E305", async () => {
    // Structural typing lets a subtype with extra fields flow into the
    // parameter: its runtime key set is not provably the static type.
    const { program, analysis } = await analyzed()
    const param = fnId(program, "keysOfParam")
    expect(analysis.violations.map((v) => [v.decl === param, v.code])).toContainEqual([
      true,
      "TSL-E305",
    ])
  })

  it("admits the first-position spread over a parameter under realm assumption 6 (T-P3-11)", async () => {
    // `{ ...p, x: 3 }` copies p's own enumerable keys; under assumption 6
    // those include every declared field, so the model's copy agrees on every
    // key the result type names (spec 007 §6). A reliance, not a finding.
    const { program, analysis } = await analyzed()
    const spread = fnId(program, "spreadOfParam")
    expect(analysis.violations.filter((v) => v.decl === spread)).toEqual([])
    expect(analysis.reliances.filter((r) => r.decl === spread).map((r) => r.note)).toEqual([
      expect.stringContaining(`relies on realm assumption 6 (${REALM_ASSUMPTIONS[5]})`),
    ])
  })

  it("checks every source of a multi-spread literal (T-P0-25)", async () => {
    const { program, analysis } = await analyzed()
    const merge = fnId(program, "keysOfMerge")
    expect(analysis.violations.filter((v) => v.decl === merge)).toEqual([])
    expect(analysis.exactLocalsByFn.get(merge)).toContain("l:merged")
    const params = fnId(program, "mergeOfParams")
    const refs = analysis.violations.filter((v) => v.decl === params && v.code === "TSL-E305")
    expect(refs.length).toBeGreaterThan(0)
  })

  it("refuses JSON.stringify on a parameter with TSL-E305", async () => {
    const { program, analysis } = await analyzed()
    const stringify = fnId(program, "stringifyParam")
    expect(analysis.violations.map((v) => [v.decl === stringify, v.code])).toContainEqual([
      true,
      "TSL-E305",
    ])
  })

  it("accepts reflection on the result of a same-program function that returns only literals (T-P3-08)", async () => {
    // `makePoint` returns `{ x: p.x, y: p.y }` on every path: a fresh exact
    // value (the v0 analysis treated every call result as unknown).
    const { program, analysis } = await analyzed()
    const call = fnId(program, "keysOfCallResult")
    expect(analysis.violations.filter((v) => v.decl === call)).toEqual([])
    expect(analysis.exactLocalsByFn.get(call)).toContain("l:copy")
  })

  it("accepts a declared exact boundary as an ASSUMED exactness, not a refusal", async () => {
    // The analysis option the `//@ exact p` scanner fills (T-P3-11).
    const { program } = await extractCached(EXACT_TSCONFIG, repositoryRoot(), { reportOwnershipOnly: true })
    const exact = fnId(program, "keysOfExactParam")
    const analysis = analyzeExactness(program, {
      exactParamNames: new Map([[exact, ["p"]]]),
    })
    expect(analysis.violations.filter((v) => v.decl === exact)).toEqual([])
    const assumed = analysis.assumptions.filter((a) => a.decl === exact)
    expect(assumed.length).toBe(1)
    expect(assumed[0]?.note).toContain("ASSUMED exact")
  })

  it("classifies exactness deterministically", async () => {
    const first = await analyzed()
    // A real second extraction: the shared one would be compared with itself.
    const { program } = await extractProgram(EXACT_TSCONFIG, { repoRoot: repositoryRoot(), reportOwnershipOnly: true })
    const second = { program, analysis: analyzeExactness(program) }
    // The entries: the text of a `Map` is `{}`, whatever it holds.
    expect(first.analysis.exactLocalsByFn.size).toBeGreaterThan(0)
    expect(JSON.stringify([...first.analysis.exactLocalsByFn])).toBe(
      JSON.stringify([...second.analysis.exactLocalsByFn]),
    )
    expect(JSON.stringify(first.analysis.violations)).toBe(
      JSON.stringify(second.analysis.violations),
    )
  })
})

/** Well-typed synthetic programs (T-FLOW-04). Exactness now reads `programFlows`, which THROWS on an ill-typed body
 * (an unknown local, a record slot the type lacks): the position tables place one probe in every field with
 * `num`-typed siblings, so a program that hosts them declares the locals and records they name. */
const NUMBER: TsirType = { k: "num" }
const NUMBERS: TsirType = { k: "array", elem: NUMBER, readonly: false }
const refTo = (decl: string): TsirType => ({ k: "ref", decl } as never)
const recordDecl = (id: string, fields: ReadonlyArray<readonly [string, TsirType]>): TsirTypeDecl =>
  ({ k: "record", id, name: id.split(/[#:]/).pop(), fields: fields.map(([name, type]) => ({ name, type, optional: false })), exact: true }) as never

/** `Rec` (the default parameter type of `syntheticProgram`) and `r` (the record the position builders write fields of). */
const hostRecords = (slot: TsirType = NUMBER): readonly TsirTypeDecl[] => [
  recordDecl("t:input.ts#Rec", [["a", NUMBER], ["f", NUMBER], ["n", NUMBER]]),
  recordDecl("t:r", [["a", NUMBER], ["n", slot]]),
]

function withTypes(program: TsirProgram, types: readonly TsirTypeDecl[]): TsirProgram {
  const [module] = program.modules
  return { ...program, modules: [{ ...module!, types: [...module!.types, ...types] }] } as never
}

/** The position builders type every node `num`: an array literal gets `arrayType`, a spread construction
 * `recordType`, a node in `overrides` its own type. The probe keeps its identity. */
function retyped<T>(node: T, probe: unknown, types: { readonly array: TsirType; readonly record: TsirType; readonly overrides?: Readonly<Record<string, TsirType>> }): T {
  if (node === probe || node === null || typeof node !== "object") return node
  if (Array.isArray(node)) return node.map((x) => retyped(x, probe, types)) as never
  const o = node as Record<string, unknown>
  const out = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, retyped(v, probe, types)])) as Record<string, unknown>
  if (o.k === "array" && "items" in o) out.type = types.array
  if ((o.k === "spreadMerge" || o.k === "spreadUpdate") && "type" in o) out.type = types.record
  const override = typeof o.k === "string" ? types.overrides?.[o.k] : undefined
  if (override !== undefined && "type" in o) out.type = override
  if (override !== undefined && o.k === "assumeCast") out.to = override
  return out as never
}

/** The locals the position builders name: `l:v` (a place root) and `l:f` (a called function value). */
const preludeFor = (vType: TsirType, fType: TsirType = { k: "fn", params: [NUMBER, NUMBER], result: NUMBER, throws: null }): readonly never[] =>
  [
    { k: "let", id: "l:v", name: "v", type: vType, mutable: true, init: null },
    { k: "let", id: "l:f", name: "f", type: fType, mutable: false, init: null },
  ] as never

/** The type of `l:v` each statement position needs (its places index into it). */
const V_TYPE_OF: Readonly<Record<string, TsirType>> = {
  "assign.target.index": NUMBERS,
  "assign.target.field.base": { k: "array", elem: refTo("t:r"), readonly: false },
  "assign.target.index.base": { k: "array", elem: NUMBERS, readonly: false },
}

/** T-P0-38: the reflective read is found in EVERY TSIR position (the old walk
 * skipped `{ name, value }` field records and condition positions). */
describe("exactness walk reaches every position (T-P0-38)", () => {
  const X = "l:f_x"
  const keysOfX: TsirExpr = {
    k: "extCall", ext: "x:es/ObjectConstructor#keys" as never,
    args: [{ k: "var", ref: X as never, ...meta }], ...meta,
  }
  const violationsOf = (body: Parameters<typeof syntheticProgram>[0][number]["body"], vType: TsirType = NUMBER): readonly string[] =>
    analyzeExactness(withTypes(syntheticProgram([{ name: "f", params: [{ name: "x" }], body: [...preludeFor(vType), ...retyped(body, keysOfX, { array: NUMBERS, record: refTo("t:r") })] }]), hostRecords())).violations.map((v) => v.code)

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("statement position %s", (name, mk) => {
    expect(violationsOf([mk(keysOfX)], V_TYPE_OF[name])).toEqual(["TSL-E305"])
  })

  it.each(exprPositions.map(([name, mk]) => [name, mk] as const))("expression position %s (under an if condition)", (_name, mk) => {
    expect(violationsOf([{ k: "if", cond: mk(keysOfX), then: [], else: [] }])).toContain("TSL-E305")
  })

  it("reads `arg0` from args[0] only: a receiver with no argument reflects nothing (T-BLT-17)", () => {
    const receiverOnly = { ...keysOfX, args: [], receiver: { k: "var", ref: X as never, ...meta } } as unknown as TsirExpr
    expect(violationsOf([{ k: "expr", expr: receiverOnly } as never])).toEqual([])
    expect(violationsOf([{ k: "expr", expr: keysOfX } as never])).toEqual(["TSL-E305"])
  })

  it("a non-exact reassignment inside every block position taints the local", () => {
    // `let a = {}` is exact; `a = x` in a nested block makes it inexact
    // everywhere, so `Object.keys(a)` afterwards is refused.
    const A = "l:f_a"
    const varA: TsirExpr = { k: "var", ref: A as never, ...meta }
    const keysOfA: TsirExpr = { k: "extCall", ext: "x:es/ObjectConstructor#keys" as never, args: [varA], ...meta }
    const objA: TsirExpr = { k: "object", decl: "t:input.ts#Rec" as never, fields: [], ...meta }
    const reassign = { k: "assign", target: { k: "local", local: A }, value: { k: "var", ref: X, ...meta } } as never
    for (const [name, host] of blockHosts) {
      const body = [
        { k: "let", id: A, name: "a", type: { k: "num" }, mutable: true, init: objA } as never,
        host(reassign),
        { k: "expr", expr: keysOfA } as never,
      ]
      expect(violationsOf(body), name).toEqual(["TSL-E305"])
    }
  })

  it("keeps an exact local exact in every position (no false refusal)", () => {
    const P = "l:f_p"
    const keysOfP: TsirExpr = { k: "extCall", ext: "x:es/ObjectConstructor#keys" as never, args: [{ k: "var", ref: P as never, ...meta }], ...meta }
    const letP = { k: "let", id: P, name: "p", type: refTo("t:input.ts#Rec"), mutable: false, init: { k: "object", decl: "t:input.ts#Rec", fields: [{ name: "a", value: lit(1) }], ...meta, type: refTo("t:input.ts#Rec") } } as never
    for (const [name, mk] of stmtPositions) expect(violationsOf([letP, mk(keysOfP)], V_TYPE_OF[name]), name).toEqual([])
  })

  it("source-level probes (the reviewer's four, plus the other positions) each report TSL-E305", async () => {
    const { program, analysis } = await analyzed()
    const refused = new Set(analysis.violations.filter((v) => v.code === "TSL-E305").map((v) => v.decl))
    for (const name of [
      "posPlain", "posInField", "posInIf", "posInWhileCond", "posInForCond", "posInSpreadField",
      "posInArray", "posInCond", "posInLambda", "posInSwitch", "posInForOf",
    ]) {
      expect(refused.has(fnId(program, name)), name).toBe(true)
    }
    for (const name of ["posExactInField", "posExactInIf"]) {
      expect(refused.has(fnId(program, name)), name).toBe(false)
    }
  })
})

/** T-P3-08: the spread VALUE decides (precision), which also closes the hole
 * of an unknown origin that mentions no local (`{ ...SHARED }`,
 * `Object.keys(pick())`: the T-P3-04 analysis only looked at locals). */
describe("exactness precision and holes (T-P3-08)", () => {
  const codesOf = (analysis: ReturnType<typeof analyzeExactness>, decl: string): readonly string[] =>
    analysis.violations.filter((v) => v.decl === decl).map((v) => v.code)

  it.each(["spreadOfFreshHelper", "spreadOfCondLiterals", "spreadOfCondBase", "stringifyDeepLiteral", "keysOfLiteral", "keysOfSpread", "keysOfMerge", "keysOfAlias"])(
    "accepts %s (every value it reflects over is literal-built)",
    async (name) => {
      const { program, analysis } = await analyzed()
      expect(codesOf(analysis, fnId(program, name))).toEqual([])
      expect(analysis.reliances.filter((r) => r.decl === fnId(program, name))).toEqual([])
    },
  )

  it.each(["spreadOfPassThrough"])(
    "admits %s under realm assumption 6: a first-position spread of a declared record, whatever its origin (T-P3-11)",
    async (name) => {
      const { program, analysis } = await analyzed()
      expect(codesOf(analysis, fnId(program, name))).toEqual([])
      expect(analysis.reliances.filter((r) => r.decl === fnId(program, name))).toHaveLength(1)
    },
  )

  // T-P6-24: the module constant `SHARED` (an object literal no code writes) is an exact origin, so its spread needs no
  // realm assumption and a helper returning it (`pickShared`) has an exact result. A field read of a constant
  // (`HOLDER.inner`) still mentions no local and stays an unknown origin.
  it.each(["spreadOfModuleConst", "keysOfUnknownCall"])("accepts %s: the module constant it reaches is exact, no reliance (T-P6-24)", async (name) => {
    const { program, analysis } = await analyzed()
    expect(codesOf(analysis, fnId(program, name))).toEqual([])
    expect(analysis.reliances.filter((r) => r.decl === fnId(program, name))).toEqual([])
  })

  it.each([
    "spreadNotFirstOfPassThrough",
    "keysOfConstField",
  ])("refuses %s with TSL-E305", async (name) => {
    const { program, analysis } = await analyzed()
    expect(codesOf(analysis, fnId(program, name))).toEqual(["TSL-E305"])
  })

  it("blames the spread value, not a local mentioned inside its base", async () => {
    const { program, analysis } = await analyzed()
    const [finding] = analysis.violations.filter((v) => v.decl === fnId(program, "spreadNotFirstOfPassThrough"))
    expect(finding?.message).toContain("passThrough")
    expect(finding?.message).not.toContain("l:p ")
    expect(finding?.message).toContain("not in first position")
  })

  it("a helper that returns a parameter is not exact, one that returns literals on every path is", async () => {
    const { program, analysis } = await analyzed()
    expect(analysis.exactResults).toContain(fnId(program, "fieldsKey"))
    expect(analysis.exactResults).toContain(fnId(program, "makePoint"))
    expect(analysis.exactResults).not.toContain(fnId(program, "passThrough"))
    // T-P6-24: it returns the exact module constant `SHARED`.
    expect(analysis.exactResults).toContain(fnId(program, "pickShared"))
  })

  it("recursion does not make a result exact by itself: the greatest fixpoint keeps only literal paths", () => {
    const self = { k: "call", callee: "v:input.ts#f", args: [], ...meta } as unknown as TsirExpr
    const literal = { k: "object", decl: "t:input.ts#Rec", fields: [], ...meta } as unknown as TsirExpr
    const param = { k: "var", ref: "l:f_x", ...meta } as unknown as TsirExpr
    const exactOf = (ret: TsirExpr) =>
      analyzeExactness(syntheticProgram([{ name: "f", params: [{ name: "x" }], body: [
        { k: "if", cond: { k: "var", ref: "l:f_x", ...meta }, then: [{ k: "return", value: self } as never], else: [{ k: "return", value: ret } as never] } as never,
      ] }])).exactResults
    expect(exactOf(literal)).toContain("v:input.ts#f")
    expect(exactOf(param)).toEqual([])
  })
})

/** T-P3-08, second slice: the holes of the T-P3-04 analysis that do not depend
 * on the value/local distinction. */
describe("exactness depth, widening and own-key readers (T-P3-08)", () => {
  const codesOf = (analysis: ReturnType<typeof analyzeExactness>, decl: string): readonly string[] =>
    analysis.violations.filter((v) => v.decl === decl).map((v) => v.code)

  it.each([
    // JSON.stringify serializes every nested own key: a literal local holding a parameter.
    "stringifyHolder",
    // A local declared at a wider type than its value (`const narrow: Point = wide`).
    "keysOfWidenedAlias",
    // Every reader of own keys, not only keys/values/entries.
    "ownNamesOfParam",
    "assignFromParam",
    // Flow: a rebinding later in the loop reaches the read on the next iteration,
    "keysBeforeLoopRebind",
    // also through an alias re-taken each iteration.
    "keysOfAliasBeforeLoopRebind",
  ])("refuses %s with TSL-E305", async (name) => {
    const { program, analysis } = await analyzed()
    expect(codesOf(analysis, fnId(program, name))).toEqual(["TSL-E305"])
  })

  it("a local written by a mutating call is no longer exact (Object.assign(o, x) adds x's keys)", () => {
    const O = "l:f_o"
    const varO = { k: "var", ref: O, ...meta } as unknown as TsirExpr
    const body = [
      { k: "let", id: O, name: "o", type: { k: "num" }, mutable: false, init: { k: "object", decl: "t:input.ts#Rec", fields: [], ...meta } } as never,
      { k: "expr", expr: { k: "extCall", ext: "x:es/ObjectConstructor#assign", args: [varO, { k: "var", ref: "l:f_x", ...meta }], ...meta } } as never,
      { k: "expr", expr: { k: "extCall", ext: "x:es/ObjectConstructor#keys", args: [varO], ...meta } } as never,
    ]
    const analysis = analyzeExactness(syntheticProgram([{ name: "f", params: [{ name: "x" }], body }]))
    // Two findings: the assign reads x's own keys, and Object.keys reads o.
    expect(analysis.violations.map((v) => v.code)).toEqual(["TSL-E305", "TSL-E305"])
    expect(analysis.exactLocalsByFn.get("v:input.ts#f")).not.toContain(O)
  })

  it("an interior write of a non-exact value makes the local not deeply exact (stringify), a declared key keeps it shallowly exact", () => {
    const O = "l:f_o"
    // A record-typed reference (the synthetic `meta` type is `num`, a primitive has no keys).
    const varO = { k: "var", ref: O, ...meta, type: { k: "ref", decl: "t:input.ts#Rec" } } as unknown as TsirExpr
    const body = (reader: TsirExpr) => [
      { k: "let", id: O, name: "o", type: refTo("t:input.ts#Rec"), mutable: true, init: { k: "object", decl: "t:input.ts#Rec", fields: [], ...meta, type: refTo("t:input.ts#Rec") } } as never,
      { k: "assign", target: { k: "field", base: { k: "local", local: O }, name: "f" }, value: { k: "var", ref: "l:f_x", ...meta } } as never,
      { k: "expr", expr: reader } as never,
    ]
    const stringify = { k: "extCall", ext: "x:es/JSON#stringify", args: [varO], ...meta } as unknown as TsirExpr
    const keys = { k: "extCall", ext: "x:es/ObjectConstructor#keys", args: [varO], ...meta } as unknown as TsirExpr
    const codes = (reader: TsirExpr) => analyzeExactness(withTypes(syntheticProgram([{ name: "f", params: [{ name: "x" }], body: body(reader) }]), hostRecords())).violations.map((v) => v.code)
    expect(codes(stringify)).toEqual(["TSL-E305"])
    expect(codes(keys)).toEqual([])
  })
})

/** T-P3-11 (H-12 option b): R-Exact is enforced; a first-position spread over a
 * non-exact value of a declared record is admitted under realm assumption 6
 * ("declared properties are own, enumerable data properties") with a located
 * reliance; everything else R-Exact finds refuses its declaration. */
describe("realm assumption 6 and enforced R-Exact (T-P3-11)", () => {
  const REL = "packages/front/test/fixtures/ownership-exact/input.ts"
  const outcomeOf = (result: ExtractResult, name: string) => {
    const found = result.outcomes.find((o) => o.decl === `v:${REL}#${name}`)
    return { status: found?.status, codes: found?.codes.map(String) }
  }

  // T-P6-24: `A6_CONSTANT` spreads `BASE_RULE` and `spreadOfModuleConst` spreads `SHARED`, module constants that are
  // exact origins now (object literals no code writes): extracted with no reliance on the assumption.
  it.each(["A6_CONSTANT", "spreadOfModuleConst"])("%s is extracted with no reliance on a:realm.6: its spread source is an exact module constant (T-P6-24)", async (name) => {
    const result = await enforcedResult()
    expect(outcomeOf(result, name)).toEqual({ status: "extracted", codes: [] })
    expect(result.realmReliances.filter((r) => r.decl === `v:${REL}#${name}`)).toEqual([])
  })

  it.each(["a6Update", "a6InCallback", "a6Widened", "a6Merge", "spreadOfParam", "spreadOfPassThrough", "a6ErrorViewOverridden"])(
    "%s is extracted with exactly one located reliance on a:realm.6",
    async (name) => {
      const result = await enforcedResult()
      expect(outcomeOf(result, name)).toEqual({ status: "extracted", codes: [] })
      const reliances = result.realmReliances.filter((r) => r.decl === `v:${REL}#${name}`)
      expect(reliances.map((r) => r.id)).toEqual([`a:realm.6.${name}.1`])
      expect(reliances[0]?.span.file).toBe(REL)
      expect(reliances[0]?.note).toContain("first-position spread")
      const module = result.program.modules.find((m) => m.path === REL)
      expect(module?.assumptions.find((a) => a.id === `a:realm.6.${name}.1`)).toEqual({ id: `a:realm.6.${name}.1`, k: "realm", span: reliances[0]?.span, note: reliances[0]?.note })
    },
  )

  it("a caller of a relying function relies on it too (a6Through → a6Update)", async () => {
    const result = await enforcedResult()
    expect(outcomeOf(result, "a6Through")).toEqual({ status: "extracted", codes: [] })
    const [through] = result.realmReliances.filter((r) => r.decl === `v:${REL}#a6Through`)
    expect(through?.note).toContain(`through v:${REL}#a6Update`)
  })

  it.each([
    ["a6NotFirst", "not in first position"],
    ["a6NotFirstMerge", "not in first position"],
    ["a6SecondSpread", "not in first position"],
    ["mergeOfParams", "not in first position"],
    ["a6Uncovered", "the result field `note` is neither declared by Rule nor set after the spread"],
    ["a6WidenedLater", "widening of a spreadUpdate expression to NotedRule reads `note`"],
    ["widenedParam", "widening of l:r to NotedRule reads `note`"],
    ["castWidened", "widening of l:r to NotedRule reads `note`"],
    ["castWidenedOption", "widening of l:r to NotedRule | undefined reads `note`"],
    ["spreadNarrowedWidened", "widening of l:r to NotedRule reads `note`"],
    ["spreadNarrowedNested", "widening of l:h to NotedHolder reads `r.note`"],
    ["spreadNarrowedArray", "widening of l:xs to NotedRule[] reads `[].note`"],
    ["spreadNarrowedKeys", "reflective operation on the result of v:packages/front/test/fixtures/ownership-exact/input.ts#spreadNarrowedResult"],
    ["a6ErrorView", "the result field `message` is copied from ErrorView, whose value may be an instance of an Error-derived data class"],
  ])("%s is refused with TSL-E305 (%s)", async (name, why) => {
    const result = await enforcedResult()
    expect(outcomeOf(result, name)).toEqual({ status: "refused", codes: ["TSL-E305"] })
    expect(result.exactnessFindings.filter((f) => f.decl === `v:${REL}#${name}`).map((f) => f.message).join("\n")).toContain(why)
    expect(result.realmReliances.map((r) => r.decl)).not.toContain(`v:${REL}#${name}`)
  })

  it.each(["a6KeysOfResult", "a6KeysOfLocal", "a6ValuesOfResult", "a6OwnNamesOfResult", "a6StringifyResult", "a6AssignFromResult", "a6SpreadResultAgain"])(
    "reflection over the admitted spread's result is refused: %s (TSL-E305)",
    async (name) => {
      const result = await enforcedResult()
      expect(outcomeOf(result, name)).toEqual({ status: "refused", codes: ["TSL-E305"] })
    },
  )

  it("Object.entries over the result: the entries are fixed tuples (T-CHK-06), so the lowering no longer refuses their type and the exactness analysis refuses the read itself (TSL-E305)", async () => {
    const result = await enforcedResult()
    expect(outcomeOf(result, "a6EntriesOfResult")).toEqual({ status: "refused", codes: ["TSL-E305"] })
    // The same read in TSIR: an `Object.entries` of a first-position spread of a parameter.
    const rule = { k: "ref", decl: "t:input.ts#Rec" } as const
    const param = { k: "var", ref: "l:f_x", ...meta, type: rule } as unknown as TsirExpr
    const spread = { k: "spreadUpdate", base: param, fields: [], ...meta, type: rule } as unknown as TsirExpr
    const entries = { k: "extCall", ext: "x:es/ObjectConstructor#entries", args: [spread], ...meta } as unknown as TsirExpr
    const program = syntheticProgram([{ name: "f", params: [{ name: "x" }], body: [{ k: "expr", expr: entries } as never] }])
    ;(program.modules[0]!.types as unknown as object[]).push({ k: "record", id: "t:input.ts#Rec", name: "Rec", fields: [{ name: "a", type: { k: "num" }, optional: false }], exact: true })
    const analysis = analyzeExactness(program)
    expect(analysis.violations.map((v) => v.code)).toEqual(["TSL-E305"])
    expect(analysis.reliances.map((r) => r.decl)).toEqual(["v:input.ts#f"])
  })

  it("for…in and the `in` operator over the result are refused at the lowering (TSL-E233, TSL-E201)", async () => {
    const result = await enforcedResult()
    expect(outcomeOf(result, "a6ForIn")).toEqual({ status: "refused", codes: ["TSL-E233"] })
    expect(outcomeOf(result, "a6In")).toEqual({ status: "refused", codes: ["TSL-E201"] })
  })

  it("the reliances are deterministic and sorted by declaration then position", async () => {
    const first = await enforcedResult()
    const second = await extractProgram(EXACT_TSCONFIG, { repoRoot: repositoryRoot() })
    expect(JSON.stringify(second.realmReliances)).toBe(JSON.stringify(first.realmReliances))
    const keys = first.realmReliances.map((r) => `${r.decl}\u0000${String(r.span.start).padStart(8, "0")}`)
    expect(keys).toEqual([...keys].sort())
  })
})

/** The `//@ exact <param>` annotation (T-P3-11): a declared exact boundary,
 * recorded as an ASSUMED boundary on the module. */
describe("`//@ exact` annotations (T-P3-11)", () => {
  const dirs: string[] = []
  afterAll(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
  })
  const project = (source: string): string => {
    const dir = mkdtempSync(join(tmpdir(), "tslean-exact-"))
    dirs.push(dir)
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./**/*.ts"] }))
    writeFileSync(join(dir, "index.ts"), source)
    return dir
  }

  it("the fixture's `//@ exact p` gives keysOfExactParam a located, ASSUMED boundary", async () => {
    // The parameter has two keys, whose order the model does not have, so a full extraction then refuses the read (T-P6-293).
    const result = await enforcedResult()
    expect(result.outcomes.find((o) => o.decl.endsWith("#keysOfExactParam"))?.codes.map(String)).toEqual(["TSL-E214"])
    const module = (await extractCached(EXACT_TSCONFIG, repositoryRoot(), { reportOwnershipOnly: true })).program.modules.find((m) => m.path.endsWith("ownership-exact/input.ts"))
    const boundary = module?.assumptions.find((a) => a.id === "a:exact.keysOfExactParam.p")
    expect(boundary).toMatchObject({ k: "exact", span: { line: 60, column: 11 } })
    expect(boundary?.note).toContain("ASSUMED")
    // Without the annotation the same read is refused (keysOfParam).
    expect(result.outcomes.find((o) => o.decl.endsWith("#keysOfParam"))?.codes.map(String)).toEqual(["TSL-E305"])
  })

  it("an `//@ exact` naming no parameter is TSL-E262 and declares nothing; a malformed one is TSL-E260", async () => {
    const dir = project([
      "export interface P { readonly a: number }",
      "//@ exact q",
      "export const keys = (p: P): ReadonlyArray<string> => Object.keys(p)",
      "//@ exact p q",
      "export const keys2 = (p: P): ReadonlyArray<string> => Object.keys(p)",
      "//@ exact p",
      "//@ ensures __result.length >= 0",
      "export const keys3 = (p: P): ReadonlyArray<string> => Object.keys(p)",
      "",
    ].join("\n"))
    const result = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    const diagnostics = result.program.diagnostics.filter((d) => /^TSL-E26[0-3]$/.test(d.code)).map((d) => `${d.code} ${d.span.line}:${d.span.column}`)
    // Both functions are then refused (TSL-E305), so their blocks are also
    // "not above an extracted function" (TSL-E261), as for any `//@` block.
    expect(diagnostics).toEqual(["TSL-E262 2:11", "TSL-E261 2:1", "TSL-E260 4:1", "TSL-E261 4:1"])
    const status = (name: string) => result.outcomes.find((o) => o.decl.endsWith(`#${name}`))
    expect(status("keys")).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(status("keys2")).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    // `exact` and `ensures` in one block: both attach.
    expect(status("keys3")).toMatchObject({ status: "extracted" })
    const fn = result.program.modules.flatMap((m) => m.functions).find((f) => f.name === "keys3")
    expect(fn?.specs?.ensures).toHaveLength(1)
    expect(result.program.modules[0]?.assumptions.map((a) => a.id)).toContain("a:exact.keys3.p")
  }, 60_000)

  it("an `//@ exact` above a declaration that is refused anyway is TSL-E261, like any spec annotation", async () => {
    const dir = project(["export interface P { readonly a: number }", "//@ exact p", "export const keys = (p: P): boolean => \"a\" in p", ""].join("\n"))
    const result = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    expect(result.program.diagnostics.filter((d) => /^TSL-E26[0-3]$/.test(d.code)).map((d) => d.code)).toEqual(["TSL-E261"])
    expect(result.program.modules[0]?.assumptions.map((a) => a.id)).not.toContain("a:exact.keys.p")
  }, 60_000)
})

/** The divergence H-12 found, run in Node: the model copies every DECLARED
 * field; JavaScript's spread copies OWN enumerable properties. They differ
 * exactly on an input outside realm assumption 6 (a declared field inherited,
 * not own), and agree on every input inside it, excess own keys included. */
/** The corpus modules themselves, run by Node (loaded by URL: the fixtures are
 * checked by their own tsconfig, not by the packages' one). */
type Leaf = { readonly _tag: "HasPermission"; readonly label: string }
type PolicyRule = { readonly condition: Leaf; readonly effect: "Allow" | "Deny" }
type Policy = Leaf | { readonly _tag: "Rules"; readonly rules: ReadonlyArray<PolicyRule>; readonly combining: string }
type PaymentState = { readonly charges: ReadonlyArray<{ paymentId: string; receipt: string }>; readonly payments: ReadonlyArray<{ paymentId: string; receipt: string }> }
const corpusModule = (name: string): Promise<Record<string, unknown>> => import(new URL(`../../../fixtures/apps/${name}.ts`, import.meta.url).href) as Promise<Record<string, unknown>>
const { simplify } = (await corpusModule("simplify-policy")) as { simplify: (p: Policy) => Policy }
const { withStoredReceipt } = (await corpusModule("payment-service")) as { withStoredReceipt: (s: PaymentState, id: string, r: string) => PaymentState }

describe("the Object.create witness is outside realm assumption 6 (H-12)", () => {
  const leaf: Leaf = { _tag: "HasPermission", label: "read" }
  /** Assumption 6 on one value: every declared field is an own, enumerable data property. */
  const satisfiesSix = (value: object, declared: readonly string[]): boolean =>
    declared.every((key) => {
      const d = Object.getOwnPropertyDescriptor(value, key)
      return d !== undefined && d.enumerable === true && "value" in d
    })

  it("simplify: an inherited `effect` is dropped by the spread (JavaScript), kept by the model; the input violates assumption 6", () => {
    const rule = Object.create({ effect: "Deny" }, { condition: { value: leaf, enumerable: true } }) as PolicyRule
    expect(rule.effect).toBe("Deny") // a well-typed PolicyRule: the field reads fine
    expect(satisfiesSix(rule, ["condition", "effect"])).toBe(false)
    const out = simplify({ _tag: "Rules", rules: [rule], combining: "FirstApplicable" })
    expect(out._tag === "Rules" ? out.rules[0]?.effect : "not rules").toBeUndefined()
  })

  it("simplify: on inputs inside assumption 6 JavaScript keeps every declared field, excess own keys included", () => {
    const plain: PolicyRule = { condition: leaf, effect: "Deny" }
    const excess = { condition: leaf, effect: "Allow", extra: 1 } as PolicyRule
    for (const rule of [plain, excess]) {
      expect(satisfiesSix(rule, ["condition", "effect"])).toBe(true)
      const out = simplify({ _tag: "Rules", rules: [rule], combining: "FirstApplicable" })
      expect(out._tag === "Rules" ? out.rules[0] : undefined).toMatchObject({ condition: leaf, effect: rule.effect })
    }
  })

  it("withStoredReceipt: an inherited `charges` is dropped by the spread; own `charges` is kept", () => {
    const charge = { paymentId: "p0", receipt: "R-0" }
    const inherited = Object.create({ charges: [charge] }, { payments: { value: [], enumerable: true } }) as PaymentState
    expect(satisfiesSix(inherited, ["charges", "payments"])).toBe(false)
    expect(withStoredReceipt(inherited, "p1", "R-1").charges).toBeUndefined()
    const own: PaymentState = { charges: [charge], payments: [] }
    expect(satisfiesSix(own, ["charges", "payments"])).toBe(true)
    expect(withStoredReceipt(own, "p1", "R-1").charges).toEqual([charge])
  })

  it("an Error-derived data class holds `message` own but NON-enumerable: a spread of its structural view drops it (review of T-P3-11)", () => {
    class Failure extends Schema.TaggedError<Failure>()("Failure", { message: Schema.String }) {}
    class Tagged extends Data.TaggedError("Tagged")<{ readonly message: string }> {}
    for (const failure of [new Failure({ message: "m" }), new Tagged({ message: "m" })]) {
      const view: { readonly _tag: string; readonly message: string } = failure
      expect(view.message).toBe("m") // the model's field read agrees
      expect(satisfiesSix(view, ["_tag", "message"])).toBe(false)
      expect(({ ...view }).message).toBeUndefined() // the model's spread would keep "m": a6ErrorView is refused
      expect(({ ...view, message: "m" }).message).toBe("m") // overridden after the spread: a6ErrorViewOverridden is admitted
    }
  })

  it("the widening the analysis now refuses: an excess own key surfaces as a declared optional field", () => {
    const rule = { condition: "c", effect: "e", note: "excess" } as { condition: string; effect: string }
    const widened: { condition: string; effect: string; note?: string } = rule
    // JavaScript reads the excess key; the translation rebuilt the record with `note := none`.
    expect(widened.note).toBe("excess")
  })
})

/** T-P3-14: the widening check visits every flow the translator converts a
 * record at — the retired black-box guard `widening-flows.test.ts` (T-FLOW-07) found
 * three it missed: an `as` cast / non-null assertion (`assumeCast`), a thrown
 * value (to the function's thrown type), and a `return` in a lambda whose type
 * is not a function type (its context inherits the enclosing result). */
describe("widening flows the translator converts (T-P3-14)", () => {
  const REL = "packages/front/test/fixtures/ownership-exact/input.ts"
  const SRC = { k: "ref", decl: "t:input.ts#Src" } as const
  const DST = { k: "ref", decl: "t:input.ts#Dst" } as const
  const types = [
    { k: "record", id: "t:input.ts#Src", name: "Src", fields: [{ name: "a", type: { k: "num" }, optional: false }], exact: false },
    { k: "record", id: "t:input.ts#Dst", name: "Dst", fields: [{ name: "a", type: { k: "num" }, optional: false }, { name: "note", type: { k: "str" }, optional: true }], exact: false },
  ]
  const probe = { k: "var", ref: "l:f_r", type: SRC, span: meta.span } as unknown as TsirExpr
  /** `f(r: Src)` returning and throwing `Dst`, with the given body. */
  const program = (body: readonly unknown[]) => {
    const base = syntheticProgram([{ name: "f", params: [{ name: "r", type: SRC }], throws: true, body: body as never }])
    const [module] = base.modules
    return { ...base, modules: [{ ...module!, types, functions: module!.functions.map((fn) => ({ ...fn, result: DST, throws: DST })) }] } as never
  }
  const widenings = (body: readonly unknown[]) => analyzeExactness(program(body)).violations.filter((v) => v.message.startsWith("widening of ")).map((v) => v.message)

  it("an `as` cast of a parameter to a record with an extra optional field is refused; of a fresh literal, extracted", async () => {
    const result = await enforcedResult()
    const outcome = result.outcomes.find((o) => o.decl === `v:${REL}#castOfLiteral`)
    expect(outcome?.status).toBe("extracted")
    const cast = { k: "assumeCast", arg: probe, to: DST, assumption: "a:cast.1", type: DST, span: meta.span }
    expect(widenings([{ k: "let", id: "l:n", name: "n", type: DST, mutable: false, init: cast }])).toEqual(["widening of l:f_r to Dst reads `note`, which the value's declared type does not have: an excess own key of the value would supply it (spec 007 R-Exact)"])
  })

  // T-FLOW-10: `flowExact` asks `identitySources(expr, { acrossRetyping: false })` which leaves a value is.
  const literal = { k: "object", decl: "t:input.ts#Src", fields: [{ name: "a", value: lit(1) }], type: SRC, span: meta.span } as unknown as TsirExpr
  const castOf = (arg: TsirExpr, to: TsirType = SRC) => ({ k: "assumeCast", arg, to, assumption: "a:cast.1", type: to, span: meta.span }) as unknown as TsirExpr
  const choose = (then: TsirExpr, other: TsirExpr) => ({ k: "cond", test: lit(1), then, else: other, type: SRC, span: meta.span }) as unknown as TsirExpr
  const either = (op: "or" | "and" | "nullish", l: TsirExpr, r: TsirExpr) => ({ k: "logic", op, l, r, type: SRC, span: meta.span }) as unknown as TsirExpr
  const intoDst = (value: TsirExpr) => widenings([{ k: "let", id: "l:n", name: "n", type: DST, mutable: false, init: value }])

  it("an as-cast literal is not exact at the cast type", () => {
    // `({ a: 1, note: "x" } as Src)` widened to `Dst`: the cast hides the excess key. Judged at its own static
    // type, never through the cast (R-Exact stops at a retyped source; T-P3-14 fix 1).
    const cast = castOf(literal)
    expect(intoDst(literal)).toEqual([])
    expect(intoDst(cast)).toHaveLength(1)
    expect(intoDst(cast)[0]).toContain("reads `note`")
    // The stop holds at every depth of the pass-through positions.
    expect(intoDst(choose(literal, cast))).toHaveLength(1)
    expect(intoDst(either("or", cast, literal))).toHaveLength(1)
    expect(intoDst(castOf(choose(literal, literal)))).toHaveLength(1)
  })

  it("a conditional or logical choice between exact values stays exact; one non-exact arm or operand refuses", () => {
    expect(intoDst(choose(literal, literal))).toEqual([])
    expect(intoDst(choose(choose(literal, literal), literal))).toEqual([])
    for (const op of ["or", "and", "nullish"] as const) {
      expect(intoDst(either(op, literal, literal))).toEqual([])
      expect(intoDst(either(op, literal, probe))).toHaveLength(1)
      expect(intoDst(either(op, probe, literal))).toHaveLength(1)
    }
    expect(intoDst(choose(literal, probe))).toHaveLength(1)
    expect(intoDst(choose(probe, literal))).toHaveLength(1)
    // The test of a conditional is read, not the value: an inexact test does not refuse.
    expect(intoDst({ ...choose(literal, literal), test: probe } as TsirExpr)).toEqual([])
  })

  it("every leaf of a conditional or logical choice is judged at the SAME target as the choice itself", () => {
    // The target decides the array-viewed-as-record refusal (T-P3-15) and the excess-key check of a spread: a leaf
    // judged without it would be looser than the leaf alone. A choice is exact iff every leaf alone is exact at the
    // target.
    const arrayLiteral = { k: "array", items: [], type: { k: "array", elem: { k: "num" }, readonly: false }, span: meta.span } as unknown as TsirExpr
    const spread = { k: "spreadUpdate", base: literal, fields: [], type: SRC, span: meta.span } as unknown as TsirExpr
    // A function's returns are judged at its declared result type (`DST`): the one place a target reaches `flowExact`.
    const exact = (value: TsirExpr) => analyzeExactness(program([{ k: "return", value }])).exactResults.length > 0
    const leaves: ReadonlyArray<readonly [string, TsirExpr]> = [["record literal", literal], ["array literal", arrayLiteral], ["spread", spread], ["parameter", probe]]
    // Anchor the premise: an array literal is refused alone only because the target is a record (T-P3-15).
    expect(leaves.map(([, leaf]) => exact(leaf))).toEqual([true, false, true, false])
    const wrappers: ReadonlyArray<readonly [string, (a: TsirExpr, b: TsirExpr) => TsirExpr]> = [
      ["cond", choose],
      ["or", (a, b) => either("or", a, b)],
      ["and", (a, b) => either("and", a, b)],
      ["nullish", (a, b) => either("nullish", a, b)],
      ["nested cond", (a, b) => choose(choose(a, literal), b)],
      ["nested logic in cond", (a, b) => choose(either("or", literal, a), b)],
    ]
    for (const [wrapper, wrap] of wrappers) {
      for (const [leftName, left] of leaves) {
        for (const [rightName, right] of leaves) {
          expect(exact(wrap(left, right)), `${wrapper}(${leftName}, ${rightName})`).toBe(exact(left) && exact(right))
        }
      }
    }
  })

  it("a returns-operand call is not followed: `Object.assign(literal, x)` is the literal with x's keys (the identity-source exclusion)", () => {
    // `identitySources` follows a returns-operand mutator (`retyped: false`), but exactness does not: the operand is
    // mutated in place, so its literal key set no longer describes the result.
    const assign = (target: TsirExpr, source: TsirExpr) => ({ k: "extCall", ext: "x:es/ObjectConstructor#assign", args: [target, source], type: SRC, span: meta.span }) as unknown as TsirExpr
    expect(intoDst(assign(literal, probe))).toHaveLength(1)
    expect(intoDst(choose(literal, assign(literal, probe)))).toHaveLength(1)
    expect(intoDst(either("or", assign(literal, probe), literal))).toHaveLength(1)
    expect(intoDst(castOf(assign(literal, probe)))).toHaveLength(1)
    const valueOf = { k: "libCall", model: "lib:es/Object#prototype.valueOf", receiver: literal, args: [], type: SRC, span: meta.span } as unknown as TsirExpr
    expect(intoDst(valueOf)).toHaveLength(1)
  })

  it("a thrown value flows into the function's thrown type, inside a lambda too", () => {
    expect(widenings([{ k: "throw", value: probe }])).toHaveLength(1)
    const lambda = { k: "lambda", params: [], body: [{ k: "throw", value: probe }], captures: [], type: { k: "fn", params: [], result: { k: "num" }, throws: null }, span: meta.span }
    expect(widenings([{ k: "expr", expr: lambda }])).toHaveLength(1)
  })

  it("a return in a lambda whose type is not a function type flows into the enclosing result", () => {
    const bare = { k: "lambda", params: [], body: [{ k: "return", value: probe }], captures: [], type: { k: "num" }, span: meta.span }
    expect(widenings([{ k: "expr", expr: bare }])).toHaveLength(1)
    // Its own function type wins when it has one (Src → Src: no widening).
    const typed = { ...bare, type: { k: "fn", params: [], result: SRC, throws: null } }
    expect(widenings([{ k: "expr", expr: typed }])).toEqual([])
  })

  it("a spread of an exact value is exact at its own type, not at a narrower one (review of T-P3-14)", async () => {
    const result = await enforcedResult()
    expect(result.outcomes.find((o) => o.decl === `v:${REL}#spreadSameType`)?.codes.map(String)).toEqual(["TSL-E214"]) // exact, so no TSL-E305; two keys have no order (T-P6-293)
    // Node: the spread copies `note`, which `Rule` does not declare, and the
    // widening reads it back.
    interface Rule { readonly condition: string; readonly effect: string }
    interface NotedRule extends Rule { readonly note?: string }
    const big: NotedRule = { condition: "c", effect: "e", note: "x" }
    const r: Rule = { ...big }
    const n: NotedRule = r
    expect(n.note).toBe("x")
    expect(Object.keys(r)).toEqual(["condition", "effect", "note"])
  })

  it("JavaScript reads the excess key through the cast (the model's rebuild would give `none`)", () => {
    interface Rule { readonly condition: string; readonly effect: string }
    interface NotedRule extends Rule { readonly note?: string }
    const rule: Rule = { condition: "c", effect: "e", note: "excess" } as Rule
    expect((rule as NotedRule).note).toBe("excess")
  })
})

/** T-P3-15: a value whose runtime kind is not an object record, in a place
 * typed at a declared record (structural typing only asks for the properties
 * the record names). The T-P3-11 review's probes e01–e04 were extracted and
 * relied on realm assumption 6 for a spread that copies none of the record's
 * fields; the translation had no conversion (ill-typed Lean). Refused with
 * TSL-E305 at every flow position. */
describe("a non-record value flowing into a declared record type (T-P3-15)", () => {
  const REL = "packages/front/test/fixtures/ownership-exact/input.ts"
  const outcomeOf = (result: ExtractResult, name: string) => {
    const found = result.outcomes.find((o) => o.decl === `v:${REL}#${name}`)
    return { status: found?.status, codes: found?.codes.map(String) }
  }

  it.each([
    // The four review probes (e01–e04), then the other runtime kinds.
    ["nrArraySpread", "structural flow of l:xs into Len: the value there is an array, not an object record"],
    ["nrStringSpread", "structural flow of l:s into Len: the value there is a string"],
    ["nrMapSpread", "structural flow of l:m into Sized: the value there is a Map"],
    ["nrFunctionSpread", "structural flow of l:f into Named: the value there is a function"],
    ["nrSetSpread", "structural flow of l:s into Sized: the value there is a Set"],
    ["nrNumberSpread", "structural flow of l:n into Fixable: the value there is a number"],
    ["nrStringLiteral", "into Len: the value there is a string"],
    ["nrArrayLiteral", "structural flow of an array expression into Len: the value there is an array"],
    // Every flow position, without a spread.
    ["nrReadField", "structural flow of l:xs into Len"],
    ["nrReturn", "structural flow of l:xs into Len"],
    ["nrArgument", "structural flow of l:xs into Len"],
    ["nrAssign", "structural flow of l:xs into Len"],
    ["nrCond", "structural flow of l:xs into Len"],
    ["nrField", "into LenBox at `v`: the value there is an array"],
    ["nrOptionalField", "into OptLenBox at `v`: the value there is an array"],
    ["nrSpreadField", "into LenBox at `v`: the value there is an array"],
    ["nrArrayItem", "into Len[] at `[]`: the value there is an array"],
    ["nrCast", "structural flow of l:xs into Len"],
    ["nrOption", "structural flow of l:xs into Len | undefined"],
    ["nrLambdaReturn", "structural flow of l:xs into Len"],
    ["nrCallback", "structural flow of argument 1 of es/ReadonlyArray#prototype.map ((Len) => number) into its parameter type (number[], number, number[][]) => number at `(param 1)`: the value there is an array"],
    ["nrReduce", "structural flow of argument 1 of es/ReadonlyArray#prototype.reduce"],
    ["nrLocalCall", "structural flow of l:xs into Len"],
    ["nrFunctionValue", "structural flow of l:h into (number[]) => number at `(param 1)`: the value there is an array"],
    ["nrNested", "structural flow of l:a into LenBox at `v`: the value there is an array"],
    ["NR_CONSTANT", "structural flow of an array expression into Len"],
  ])("%s is refused with TSL-E305 (%s)", async (name, why) => {
    const result = await enforcedResult()
    expect(outcomeOf(result, name)).toEqual({ status: "refused", codes: ["TSL-E305"] })
    // An array method's callback is refused at the call by the lowering
    // (`lower/call-flows.ts`, the resolved signature), the rest by R-Exact.
    const messages = [
      ...result.exactnessFindings.filter((f) => f.decl === `v:${REL}#${name}`).map((f) => f.message),
      ...result.program.diagnostics.filter((d) => d.code === "TSL-E305" && d.span.file === REL).map((d) => d.message),
    ]
    expect(messages.join("\n")).toContain(why)
    // The spread no longer credits realm assumption 6 for a false premise.
    expect(result.realmReliances.map((r) => r.decl)).not.toContain(`v:${REL}#${name}`)
    // Located: the refusal diagnostic sits at the declaration.
    const diagnostic = result.program.diagnostics.find((d) => d.code === "TSL-E305" && d.message.includes(why) && d.span.file === REL)
    expect(diagnostic?.span.line).toBeGreaterThan(416)
  })

  it("a record flowing into a record is unchanged: extracted, the spread relying on realm assumption 6", async () => {
    const result = await enforcedResult()
    expect(outcomeOf(result, "lenOf")).toEqual({ status: "extracted", codes: [] })
    expect(outcomeOf(result, "nrRecordToRecord")).toEqual({ status: "extracted", codes: [] })
    expect(result.realmReliances.filter((r) => r.decl === `v:${REL}#nrRecordToRecord`).map((r) => r.id)).toEqual(["a:realm.6.nrRecordToRecord.1"])
    expect(result.exactnessFindings.filter((f) => f.decl.endsWith("#lenOf") || f.decl.endsWith("#nrRecordToRecord"))).toEqual([])
  })

  it("Node: the spread of an array, a string, a Map, a Set, a function or a number has none of the record's fields", () => {
    const len = (v: { readonly length: number }): unknown => ({ ...v }).length
    const size = (v: { readonly size: number }): unknown => ({ ...v }).size
    expect([1, 2].length).toBe(2)
    expect(len([1, 2])).toBeUndefined()
    expect("ab".length).toBe(2)
    expect(len("ab")).toBeUndefined()
    expect(size(new Map([["a", 1]]))).toBeUndefined()
    expect(size(new Set([1]))).toBeUndefined()
    const f = function named(x: number): number {
      return x
    }
    expect(f.name).toBe("named")
    expect(({ ...(f as { readonly name: string }) }).name).toBeUndefined()
    const fixable: { readonly toFixed: (d: number) => string } = 1.5
    expect(({ ...fixable }).toFixed).toBeUndefined()
    // Realm assumption 6 is false for each of these values on those fields:
    // not own (`size`, `toFixed`), or own but not enumerable (`length`, `name`).
    expect(Object.getOwnPropertyDescriptor([1, 2], "length")?.enumerable).toBe(false)
    expect(Object.getOwnPropertyDescriptor(f, "name")?.enumerable).toBe(false)
    expect(Object.getOwnPropertyDescriptor(new Map(), "size")).toBeUndefined()
  })

  /** Synthetic TSIR: the kinds and positions the fixture cannot reach. */
  const LEN = { k: "ref", decl: "t:input.ts#Len" } as const
  const lenDecl = { k: "record", id: "t:input.ts#Len", name: "Len", fields: [{ name: "length", type: { k: "num" }, optional: false }], exact: false }
  const structural = (paramType: unknown, body: (p: TsirExpr) => readonly unknown[]): string[] => {
    const probe = { k: "var", ref: "l:f_p", type: paramType, span: meta.span } as unknown as TsirExpr
    const program = syntheticProgram([{ name: "f", params: [{ name: "p", type: paramType as never }], body: body(probe) as never }])
    ;(program.modules[0]!.types as unknown as object[]).push(lenDecl)
    return analyzeExactness(program).violations.filter((v) => v.message.startsWith("structural flow of ")).map((v) => v.message)
  }
  const letLen = (init: TsirExpr, type: unknown = LEN) => [{ k: "let", id: "l:v", name: "v", type, mutable: false, init }]

  it.each([
    ["a tuple", { k: "tuple", elems: [{ k: "num" }], readonly: true }, "an array"],
    ["a library value", { k: "lib", model: "lib:es/Date#Date", args: [] }, "a library value (lib:es/Date#Date)"],
    ["an opaque value", { k: "opaque", origin: { k: "lib", name: "Date" } }, "an opaque value"],
    ["a bigint", { k: "bigint" }, "a bigint"],
    ["a boolean", { k: "bool" }, "a boolean"],
    ["a string literal", { k: "lit", value: "ab" }, "a string"],
  ])("%s into a record is refused", (_name, type, kind) => {
    expect(structural(type, (p) => letLen(p))).toEqual([expect.stringContaining(`the value there is ${kind}`)])
  })

  it("a tuple-typed flow is refused and the message names the tuple type, not `tuple`", () => {
    const into: unknown = { k: "tuple", elems: [LEN, { k: "str" }], readonly: true }
    const from: unknown = { k: "tuple", elems: [{ k: "num" }, { k: "str" }], readonly: true }
    expect(structural(from, (p) => letLen(p, into))).toEqual([
      expect.stringContaining("structural flow of l:f_p into readonly [Len, string] at `[]`: the value there is a number, not an object record"),
    ])
  })

  it("an option, a nil into an option of the record, and a record are not non-record flows", () => {
    expect(structural(LEN, (p) => letLen(p))).toEqual([])
    expect(structural({ k: "undef" }, (p) => letLen(p, { k: "option", some: LEN, none: "undef" }))).toEqual([])
    expect(structural({ k: "option", some: LEN, none: "undef" }, (p) => letLen(p, { k: "option", some: LEN, none: "undef" }))).toEqual([])
    // An option of an array into an option of the record is one.
    expect(structural({ k: "option", some: { k: "array", elem: { k: "num" }, readonly: true }, none: "undef" }, (p) => letLen(p, { k: "option", some: LEN, none: "undef" }))).toHaveLength(1)
  })

  it("`a || b` and `a ?? b` yield their left operand, `a && b` only a falsy one", () => {
    const arr = { k: "array", elem: { k: "num" }, readonly: true }
    const other = { k: "var", ref: "l:f_q", type: LEN, span: meta.span }
    const logic = (op: string) => (p: TsirExpr) => letLen({ k: "logic", op, l: p, r: other, type: LEN, span: meta.span } as unknown as TsirExpr)
    expect(structural(arr, logic("or"))).toHaveLength(1)
    expect(structural(arr, logic("nullish"))).toHaveLength(1)
    expect(structural(arr, logic("and"))).toEqual([])
  })

  it("a Map / Set forEach callback and a sort comparator receive the collection's values", () => {
    const fn = (params: readonly unknown[]) => ({ k: "fn", params, result: { k: "num" }, throws: null })
    const callback = (params: readonly unknown[]) => ({ k: "var", ref: "l:f_cb", type: fn(params), span: meta.span })
    const call = (model: string, receiverType: unknown, params: readonly unknown[]) => (p: TsirExpr) => [
      { k: "expr", expr: { k: "extCall", ext: model, receiver: { ...p, type: receiverType }, args: [callback(params)], type: { k: "void" }, span: meta.span } },
    ]
    const arr = { k: "array", elem: { k: "num" }, readonly: true }
    expect(structural(arr, call("x:es/Map#prototype.forEach", { k: "map", key: { k: "str" }, value: arr }, [LEN]))).toHaveLength(1)
    expect(structural(arr, call("x:es/Set#prototype.forEach", { k: "set", elem: arr }, [LEN]))).toHaveLength(1)
    // One finding per callback value: the comparator's first parameter is the first the check reaches.
    expect(structural(arr, call("x:es/Array#prototype.sort", { k: "array", elem: arr, readonly: false }, [LEN, LEN]))).toEqual([expect.stringContaining("at `(param 1)`: the value there is an array")])
    // The index parameter of an element callback is a number: a record there is a flow too.
    expect(structural(arr, call("x:es/Array#prototype.forEach", { k: "array", elem: LEN, readonly: true }, [LEN, LEN]))).toEqual([expect.stringContaining("at `(param 2)`: the value there is a number")])
  })
})

/** Review of T-P3-15: the translation builds an external's Lean signature from
 * the call site, so a non-record value handed to a library, external or
 * adapter call whose RESOLVED signature expects a record type-checked in Lean
 * (`Array.from(xss, (l: Len) => ({ ...l }))` credited assumption 6). The
 * lowering relates each argument to its instantiated parameter type
 * (`lower/call-flows.ts`) and refuses at the argument. */
describe("a non-record value handed to a library or external call expecting a record (T-P3-15 review)", () => {
  const REL = "packages/front/test/fixtures/ownership-exact/input.ts"
  const outcomeOf = (result: ExtractResult, name: string) => {
    const found = result.outcomes.find((o) => o.decl === `v:${REL}#${name}`)
    return { status: found?.status, codes: found?.codes.map(String) }
  }

  it.each([
    ["nrExtArrayFrom", 513, "structural flow of argument 1 of es/ArrayConstructor#from (number[][]) into its parameter type Len at `[]`: the value there is an array"],
    ["nrExtArrayOf", 516, "structural flow of argument 1 of es/ArrayConstructor#of (number[]) into its parameter type Len: the value there is an array"],
    ["nrExtFill", 517, "structural flow of argument 1 of es/Array#prototype.fill (number[]) into its parameter type Len: the value there is an array"],
    ["nrExtMapSet", 518, "structural flow of argument 2 of es/Map#prototype.set (number[]) into its parameter type Len: the value there is an array"],
    ["nrExtArrayFromElements", 520, "into its parameter type Len at `[]`: the value there is an array"],
    ["nrExtStringOf", 522, "into its parameter type Len: the value there is a string"],
    // Second review: the elements a string (its characters), a Map (its
    // `[key, value]` entries) or an array-like record (its index fields)
    // supplies to an iterable-like parameter; an index-signature parameter's
    // value type against the argument record's fields.
    ["nrExtFromString", 533, "structural flow of argument 1 of es/ArrayConstructor#from (string) into its parameter type Len at `[]`: the value there is a string"],
    ["nrExtFromStringCallback", 534, "structural flow of argument 1 of es/ArrayConstructor#from (string) into its parameter type Len at `[]`: the value there is a string"],
    ["nrExtFromMap", 535, "into its parameter type Len at `[]`: the value there is an array"],
    ["nrExtFromMapCallback", 536, "into its parameter type Len at `[]`: the value there is an array"],
    ["nrExtFromArrayLike", 538, "into its parameter type Len at `[]`: the value there is an array"],
    ["nrExtReplaceCallback", 545, "structural flow of argument 2 of es/String#prototype.replace ((Len) => string) into its parameter type Len at `(param 1)`: the value there is a string"],
    ["nrExtValues", 539, "into its parameter type Len at `nrValuesField`: the value there is an array"],
  ])("%s is refused with TSL-E305 at the argument (line %i)", async (name, line, why) => {
    const result = await enforcedResult()
    expect(outcomeOf(result, name)).toEqual({ status: "refused", codes: ["TSL-E305"] })
    const diagnostic = result.program.diagnostics.find((d) => d.code === "TSL-E305" && d.span.file === REL && d.span.line === line)
    expect(diagnostic?.message).toContain(why)
    expect(result.realmReliances.map((r) => r.decl)).not.toContain(`v:${REL}#${name}`)
  })

  it("nrExtPromise (line 519) is refused TSL-E407 before its argument is related: `Promise.resolve` is a scheduling operation of the async adapter (T-P5-05, EL-COMP-011 §11)", async () => {
    const result = await enforcedResult()
    expect(outcomeOf(result, "nrExtPromise")).toEqual({ status: "refused", codes: ["TSL-E407"] })
    const diagnostic = result.program.diagnostics.find((d) => d.code === "TSL-E407" && d.span.file === REL && d.span.line === 519)
    expect(diagnostic?.message).toContain("`Promise.resolve`")
  })

  it("nrExtSetConstructor (line 521) is refused TSL-E205 by kind: the array's element type is not the constructed Set's (T-BLT-24, C03.23)", async () => {
    const result = await enforcedResult()
    expect(outcomeOf(result, "nrExtSetConstructor")).toEqual({ status: "refused", codes: ["TSL-E205"] })
    const diagnostic = result.program.diagnostics.find((d) => d.code === "TSL-E205" && d.span.file === REL && d.span.line === 521)
    expect(diagnostic?.message).toContain("new Set: a mismatched element type: the array's element type differs from the constructed Set's")
  })

  it("an Effect adapter call: `Effect.succeed<Len>(xs)` is refused at the argument; a record is not a flow", async () => {
    const effect = await extractProgram("packages/front/test/fixtures/ownership-exact/effect/tsconfig.json", { repoRoot: repositoryRoot() })
    const rel = "packages/front/test/fixtures/ownership-exact/effect/input.ts"
    const status = (name: string) => effect.outcomes.find((o) => o.decl === `v:${rel}#${name}`)
    expect(status("nrEffectSucceed")).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(effect.program.diagnostics.find((d) => d.code === "TSL-E305")?.message).toContain("structural flow of argument 1 of Effect.succeed (number[]) into its parameter type Len: the value there is an array")
    // A record argument adds no E305. R-External accepts it too (T-P5-13): `Effect.succeed` captures its operand in the
    // Effect value it returns, which the model holds as well (EL-COMP-007 §9, *The Effect rows*).
    expect(status("effectRecordSucceed")).toMatchObject({ status: "extracted", codes: [] })
    expect(effect.program.diagnostics.filter((d) => d.code === "TSL-E305").map((d) => d.span.line).sort()).toEqual([8, 9])
    // `Effect.map`'s callback parameter type is not mapped whole (its call
    // signature is related instead, second review): the array handed to
    // `(l: Len)` is refused at the argument.
    expect(status("nrEffectMapCallback")).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(effect.program.diagnostics.find((d) => d.code === "TSL-E305" && d.span.line === 9)?.message).toContain("structural flow of argument 2 of Effect.map ((Len) => Len) into its parameter type Len at `(param 1)`: the value there is an array")
  }, 60_000)

  it("Object.fromEntries is refused at the non-record flow of its tuple entry (TSL-E305, T-CHK-06: the tuple type is mapped), structuredClone by an earlier rule (an ambient callee)", async () => {
    const result = await enforcedResult()
    expect(outcomeOf(result, "nrExtFromEntries")).toEqual({ status: "refused", codes: ["TSL-E305"] })
    expect(outcomeOf(result, "nrExtStructuredClone")).toEqual({ status: "refused", codes: ["TSL-E213"] })
  })

  it("Node: a string's characters, a Map's entries and an array-like's index values spread without `length`", () => {
    const lens = (ls: ReadonlyArray<{ readonly length: number }>): ReadonlyArray<unknown> => ls.map((l) => ({ ...l }).length)
    expect(lens(Array.from("ab"))).toEqual([undefined, undefined])
    expect(lens(Array.from(new Map([["a", 1]])))).toEqual([undefined])
    expect(lens(Array.from({ length: 1, 0: [1, 2] }))).toEqual([undefined])
    expect(lens(Object.values({ a: [1, 2] }))).toEqual([undefined])
  })

  it("records and non-record parameters through the same calls are unchanged", async () => {
    const result = await enforcedResult()
    for (const name of ["extRecordsFrom", "extRecordMapSet", "extNumberSet", "extStringFrom", "extRecordValues", "extStringReplace"]) expect(outcomeOf(result, name), name).toEqual({ status: "extracted", codes: [] })
    // The record callback's spread still relies on assumption 6, as any record spread does.
    expect(result.realmReliances.filter((r) => r.decl === `v:${REL}#extRecordsFrom`).map((r) => r.id)).toEqual(["a:realm.6.extRecordsFrom.1"])
  })

  it("`new Map(m)`: a mismatched element type is refused by the catalogue before the flow relation runs; the copy of a Map of the same types is extracted (T-BLT-08)", async () => {
    const result = await enforcedResult()
    // `ReadonlyMap<string, number[]>` into `Map<string, Len>`: the form's mismatched-element reason, a located TSL-E205.
    expect(outcomeOf(result, "nrExtMapFromMap")).toEqual({ status: "refused", codes: ["TSL-E205"] })
    const diagnostic = result.program.diagnostics.find((d) => d.code === "TSL-E205" && d.span.file === REL && d.span.line === 537)
    expect(diagnostic?.message).toContain("new Map: a mismatched element type")
    // `ReadonlyMap<string, Rule>` into `Map<string, Rule>` is the `Map.new:copy` form: the same value, extracted.
    expect(outcomeOf(result, "extRecordMapFromMap")).toEqual({ status: "extracted", codes: [] })
  })

  it("the parameter types mapped for the check leave no declaration behind", async () => {
    // `fill`'s parameter is the receiver literal's own inline record; a library
    // signature's inline types must not reach the module's type declarations.
    const result = await enforcedResult()
    const names = result.program.modules.flatMap((m) => m.types.map((t) => t.name))
    expect(new Set(names).size).toBe(names.length)
  })

  it("Node: the values these calls hold lose the record's field under a spread", () => {
    const len = (v: { readonly length: number }): unknown => ({ ...v }).length
    expect(Array.from([[1, 2]], (l: { readonly length: number }) => len(l))).toEqual([undefined])
    expect(Array.of<{ readonly length: number }>([1, 2]).map(len)).toEqual([undefined])
    expect([{ length: 1 }].fill([1, 2]).map(len)).toEqual([undefined])
    expect([...new Map<string, { readonly length: number }>().set("a", [1, 2]).values()].map(len)).toEqual([undefined])
  })
})


// ---------------------------------------------------------------------------
// T-FLOW-04: R-Exact reads `programFlows`, so both predicates run at EVERY flow site
// ---------------------------------------------------------------------------

/** The fixture with the declarations TSL-E313/TSL-E314 refuse kept: a field or index `assign` place is reachable in
 * TSIR only so (T-P3-05 will lift the refusal), and exactness must already be sound there (C01.9). */
let kept: Promise<{ readonly program: Awaited<ReturnType<typeof extractProgram>>["program"]; readonly analysis: ReturnType<typeof analyzeExactness> }> | undefined
const keptAnalysis = () =>
  (kept ??= extractProgram(EXACT_TSCONFIG, { repoRoot: repositoryRoot(), reportOwnershipOnly: true, keepReceiverMutation: true }).then(({ program }) => ({ program, analysis: analyzeExactness(program) })))

describe("R-Exact at every flow site: the source-level probes (T-FLOW-04, C01.9)", () => {
  const messagesOf = async (name: string): Promise<readonly string[]> => {
    const { program, analysis } = await keptAnalysis()
    return analysis.violations.filter((v) => v.decl === fnId(program, name)).map((v) => v.message)
  }

  it.each([
    ["fpFieldNonRecord", "structural flow of l:xs into Len: the value there is an array"],
    ["fpIndexNonRecord", "structural flow of l:xs into Len: the value there is an array"],
    ["fpNestedNonRecord", "structural flow of l:xs into Len: the value there is an array"],
    // The base place is a narrowed option (`if (first !== undefined) first.f = xs`): looked through, not a crash.
    ["fpOptionPlaceNonRecord", "structural flow of l:xs into Len: the value there is an array"],
  ])("%s: a non-record value assigned to a field or element place is refused (%s)", async (name, why) => {
    expect(await messagesOf(name)).toEqual([expect.stringContaining(why)])
  })

  it.each([
    ["fpFieldWiden", "widening of l:r to NotedRule reads `note`"],
    ["fpIndexWiden", "widening of l:r to NotedRule reads `note`"],
    ["fpAssignWiden", "widening of l:r to NotedRule reads `note`"],
    ["fpLogicWiden", "widening of l:r to NotedRule reads `note`"],
    ["fpVariantInject", "widening of l:r to Tag reads `note`"],
    ["fpItemWiden", "reads `[].note`"],
    ["fpOptionalSlotWiden", "reads `inner.note`"],
    ["fpMergePropsWiden", "reads `m.note`"],
  ])("%s: a widening at the position is refused (%s)", async (name, why) => {
    expect(await messagesOf(name)).toEqual([expect.stringContaining(why)])
  })

  it.each([
    "fpFieldLiteralControl",
    "fpIndexLiteralControl",
    "fpFieldWidenControl",
    "fpAssignExactControl",
    "fpVariantControl",
    "fpOptionPlaceControl",
  ])("%s: an exact value at the same position stays accepted", async (name) => {
    expect(await messagesOf(name)).toEqual([])
  })

  it("the production pipeline refuses the field and element places first (TSL-E314), so the probes above need the test-only option", async () => {
    const result = await enforcedResult()
    for (const name of ["fpFieldNonRecord", "fpIndexNonRecord", "fpNestedNonRecord", "fpFieldWiden", "fpIndexWiden", "fpOptionPlaceNonRecord"]) {
      expect(result.outcomes.find((o) => o.decl === `v:packages/front/test/fixtures/ownership-exact/input.ts#${name}`)).toMatchObject({ status: "refused", codes: ["TSL-E314"] })
    }
    // The places reachable today are refused by exactness itself.
    for (const name of ["fpAssignWiden", "fpLogicWiden", "fpVariantInject", "fpItemWiden", "fpOptionalSlotWiden", "fpMergePropsWiden"]) {
      expect(result.outcomes.find((o) => o.decl === `v:packages/front/test/fixtures/ownership-exact/input.ts#${name}`)).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    }
    for (const name of ["fpAssignExactControl", "fpVariantControl"]) {
      expect(result.outcomes.find((o) => o.decl === `v:packages/front/test/fixtures/ownership-exact/input.ts#${name}`)?.status).toBe("extracted")
    }
  })
})

/** The sweep: ONE non-exact probe in every `flow` field of `FIELD_ROLES` (through the T-FLOW-02 position tables), alone,
 * under every block host. At each, a probe whose type widens (`Src` into `Dst`) and a non-record probe (an array into a
 * record) are TSL-E305 findings; an exact local of the widening type is not. A new flow field has a position builder
 * (`flows-roles.test.ts`) and so enters this sweep: it fails until exactness reads the new site. */
describe("R-Exact at every flow site: the per-field sweep (T-FLOW-04, D-02 Decision 8a)", () => {
  const SRC = refTo("t:input.ts#Src")
  const DST = refTo("t:input.ts#Dst")
  const STRING: TsirType = { k: "str" }
  const types: readonly TsirTypeDecl[] = [
    { k: "record", id: "t:input.ts#Src", name: "Src", fields: [{ name: "a", type: NUMBER, optional: false }], exact: false },
    { k: "record", id: "t:input.ts#Dst", name: "Dst", fields: [{ name: "a", type: NUMBER, optional: false }, { name: "note", type: STRING, optional: true }], exact: false },
    recordDecl("t:r", [["a", NUMBER], ["n", DST]]),
  ] as never
  const DSTS: TsirType = { k: "array", elem: DST, readonly: false }
  const flowPaths = fieldPositions.filter((p) => flowRules(p.role).length > 0).map((p) => p.path)

  const exprStmt = (expr: TsirExpr): TsirStmt => ({ k: "expr", expr })
  const lambdaStmt = (type: TsirType, inner: TsirStmt): TsirStmt =>
    exprStmt({ k: "lambda", params: [], body: [inner], captures: [], type, span: meta.span } as unknown as TsirExpr)
  const hosts: ReadonlyArray<readonly [string, (inner: TsirStmt) => TsirStmt]> = [
    ["function body", (s) => s],
    ...blockHosts.filter(([name]) => name !== "lambda.stmt-body"),
    ["fn-typed lambda block body", (s) => lambdaStmt({ k: "fn", params: [], result: DST, throws: null }, s)],
    ["non-fn lambda block body", (s) => lambdaStmt(NUMBER, s)],
  ]

  const arrayPaths = new Set(["item.spread.value", "expr.libCall.args", "expr.extCall.args"])
  const varOf = (ref: string, type: TsirType) => ({ k: "var", ref, type, span: meta.span }) as unknown as TsirExpr
  const dsReceiver = varOf("l:ds", DSTS)
  /** `concat`'s arguments: the catalogue facts type them at the result (an array) or its element. */
  const customBuilders: Readonly<Record<string, (c: TsirExpr) => TsirStmt>> = {
    "expr.libCall.args": (c) => exprStmt({ k: "libCall", model: "lib:es/ReadonlyArray#prototype.concat", receiver: dsReceiver, args: [c], type: DSTS, span: meta.span } as never),
    "expr.extCall.args": (c) => exprStmt({ k: "extCall", ext: "x:es/ReadonlyArray#prototype.concat", receiver: dsReceiver, args: [c], type: DSTS, span: meta.span } as never),
  }

  /** `f(p: probeType)` with result and thrown type `Dst`, the probe at `path` under `host`. */
  function program(path: string, host: (inner: TsirStmt) => TsirStmt, probe: TsirExpr, probeType: TsirType, extra: readonly unknown[] = []): TsirProgram {
    const position = fieldPositions.find((p) => p.path === path)
    if (position === undefined) throw new Error(`no builder for ${path}`)
    const custom = customBuilders[path]
    const built = custom !== undefined ? custom(probe) : retyped(position.build(probe), probe, { array: DSTS, record: refTo("t:r"), overrides: { let: DST, cond: DST, logic: DST, assumeCast: DST } })
    const inner = (position.result === "stmt" || custom !== undefined ? built : exprStmt(built as TsirExpr)) as TsirStmt
    const prelude = [
      { k: "let", id: "l:v", name: "v", type: DST, mutable: true, init: null },
      { k: "let", id: "l:ds", name: "ds", type: DSTS, mutable: false, init: null },
      { k: "let", id: "l:f", name: "f", type: { k: "fn", params: [NUMBER, DST], result: NUMBER, throws: null }, mutable: false, init: null },
      ...extra,
    ]
    const base = syntheticProgram([{ name: "f", params: [{ name: "p", type: probeType }], throws: true, body: [...prelude, host(inner)] as never }])
    const [module] = base.modules
    return { ...base, modules: [{ ...module!, types, functions: module!.functions.map((fn) => ({ ...fn, result: DST, throws: DST })) }] } as never
  }

  const probe = (type: TsirType): TsirExpr => varOf("l:f_p", type)
  const findings = (analysis: ReturnType<typeof analyzeExactness>, what: string): readonly string[] =>
    analysis.violations.filter((v) => v.message.includes(what)).map((v) => v.message)

  for (const path of flowPaths) {
    for (const [hostName, host] of hosts) {
      it(`${path} under ${hostName}: a widening and a non-record value are refused, an exact local is not`, () => {
        const widening = arrayPaths.has(path) ? ({ k: "array", elem: SRC, readonly: false } as TsirType) : SRC
        const refusedWidening = findings(analyzeExactness(program(path, host, probe(widening), widening)), "l:f_p")
        expect(refusedWidening, "widening").toEqual([expect.stringMatching(/^widening of l:f_p to .* reads `(\[\]\.)?note`/)])
        const refusedNonRecord = findings(analyzeExactness(program(path, host, probe(NUMBERS), NUMBERS)), "l:f_p")
        expect(refusedNonRecord, "non-record").toEqual([expect.stringMatching(/^structural flow of l:f_p into .*the value there is (an array|a number)/)])
        // The control: a local bound to a fresh literal has exactly its type's keys, so no excess key is read there.
        const literal = { k: "object", decl: "t:input.ts#Src", fields: [{ name: "a", value: lit(1) }], type: SRC, span: meta.span }
        const exact = arrayPaths.has(path)
          ? [{ k: "let", id: "l:f_q", name: "q", type: { k: "array", elem: SRC, readonly: false }, mutable: false, init: { k: "array", items: [{ k: "item", value: literal }], type: { k: "array", elem: SRC, readonly: false }, span: meta.span } }]
          : [{ k: "let", id: "l:f_q", name: "q", type: SRC, mutable: false, init: literal }]
        const control = arrayPaths.has(path) ? { k: "array", elem: SRC, readonly: false } as TsirType : SRC
        const accepted = analyzeExactness(program(path, host, varOf("l:f_q", control), widening, exact))
        expect(findings(accepted, "l:f_q"), "exact control").toEqual([])
      })
    }
  }

  it("covers every flow field of FIELD_ROLES, none of them an operand", () => {
    expect(flowPaths).toHaveLength(16)
    expect(flowPaths).not.toContain("expr.object.fields")
    expect(flowPaths).toContain("exprField.value")
    expect(flowPaths).toContain("stmt.assign.value")
  })

  it("a cast to ANOTHER type is checked twice: at its own type and at the cast type (castTo, check-only)", () => {
    const cast = (to: TsirType, type: TsirType) => ({ k: "assumeCast", arg: probe(SRC), to, assumption: "a:cast.1", type, span: meta.span }) as unknown as TsirExpr
    const run = (e: TsirExpr) => analyzeExactness(program("stmt.expr.expr", (s) => s, probe(SRC), SRC, [exprStmt(e)])).violations.map((v) => v.message)
    // `(p as Dst)`: the operand lands at the cast's type Src (its own, no conversion), and at Dst.
    expect(run(cast(DST, SRC))).toEqual([expect.stringContaining("widening of l:f_p to Dst reads `note`")])
    expect(run(cast(SRC, SRC))).toEqual([])
  })

  it("a module constant's initializer is a flow site too (declared)", () => {
    const base = program("stmt.expr.expr", (s) => s, probe(SRC), SRC)
    const [module] = base.modules
    const constants = [
      { id: "v:input.ts#SOURCE", name: "SOURCE", exported: true, type: SRC, value: { k: "lit", value: 0, type: SRC, span: meta.span }, span: meta.span },
      { id: "v:input.ts#HOSTED", name: "HOSTED", exported: true, type: DST, value: { k: "var", ref: "v:input.ts#SOURCE", type: SRC, span: meta.span }, span: meta.span },
    ]
    const result = analyzeExactness({ ...base, modules: [{ ...module!, constants }] } as never)
    expect(result.violations.filter((v) => v.decl === "v:input.ts#HOSTED").map((v) => v.message)).toEqual([expect.stringContaining("widening of v:input.ts#SOURCE to Dst reads `note`")])
  })

  it("the same message from two sites is reported once", () => {
    const twice = [exprStmt({ k: "cond", test: lit(1), then: probe(SRC), else: probe(SRC), type: DST, span: meta.span } as never)]
    const messages = analyzeExactness(program("stmt.expr.expr", (s) => s, probe(SRC), SRC, twice)).violations.map((v) => v.message)
    expect(messages.filter((m) => m.startsWith("widening of l:f_p to Dst"))).toHaveLength(1)
  })
})

describe("missingOnWidening: every conversion that fills a field with `none` (T-FLOW-04)", () => {
  const STR: TsirType = { k: "str" }
  const lit_ = (value: string): TsirType => ({ k: "lit", value })
  const rec = (id: string, fields: ReadonlyArray<readonly [string, TsirType, boolean?]>): TsirTypeDecl =>
    ({ k: "record", id, name: id, fields: fields.map(([name, type, optional]) => ({ name, type, optional: optional === true })), exact: false }) as never
  const decls = new Map<string, TsirTypeDecl>(
    (
      [
        rec("Src", [["a", NUMBER]]),
        rec("Dst", [["a", NUMBER], ["note", STR, true]]),
        rec("Strict", [["a", NUMBER], ["b", NUMBER]]),
        rec("HoldSrc", [["inner", refTo("Src")]]),
        rec("HoldDst", [["inner", refTo("Dst")]]),
        { k: "alias", id: "AliasDst", name: "AliasDst", target: refTo("Dst") },
        { k: "alias", id: "AliasSrc", name: "AliasSrc", target: refTo("Src") },
        { k: "alias", id: "AliasOfAlias", name: "AliasOfAlias", target: refTo("AliasDst") },
        // A union and its variant records (variant records do not hold the tag); a SEPARATELY declared record per tag.
        rec("VarA", [["note", STR, true]]),
        rec("VarB", [["other", NUMBER, true]]),
        { k: "union", id: "Tag", name: "Tag", tagField: "_tag", variants: [{ tag: "A", record: "VarA" }, { tag: "B", record: "VarB" }] },
        rec("RA", [["_tag", lit_("A")]]),
        rec("RB", [["_tag", lit_("B")], ["other", NUMBER]]),
        rec("RC", [["_tag", lit_("C")]]),
        rec("RPlain", [["_tag", STR]]),
        rec("OtherVarA", [["note", STR]]),
        { k: "union", id: "OtherTag", name: "OtherTag", tagField: "_tag", variants: [{ tag: "A", record: "OtherVarA" }] },
      ] as TsirTypeDecl[]
    ).map((d) => [d.id as string, d] as const),
  )
  const SRC = refTo("Src")
  const DST = refTo("Dst")
  const fn = (params: TsirType[], result: TsirType): TsirType => ({ k: "fn", params, result, throws: null })
  const array = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false })
  const option = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
  const miss = (from: TsirType, to: TsirType) => missingOnWidening(from, to, decls)

  it("records of different declarations: an absent optional field is the path, a present one is not", () => {
    expect(miss(SRC, DST)).toEqual({ path: "note", nested: false })
    expect(miss(DST, SRC)).toBeUndefined()
    expect(miss(SRC, SRC)).toBeUndefined()
    expect(miss(refTo("Strict"), SRC)).toBeUndefined()
  })

  it("nested fields, arrays element-wise and options", () => {
    expect(miss(refTo("HoldSrc"), refTo("HoldDst"))).toEqual({ path: "inner.note", nested: true })
    expect(miss(array(SRC), array(DST))).toEqual({ path: "[].note", nested: true })
    expect(miss(SRC, option(DST))).toEqual({ path: "note", nested: false })
    expect(miss(option(SRC), option(DST))).toEqual({ path: "note", nested: false })
    // A narrowed option lands in its payload (`r!`).
    expect(miss(option(SRC), DST)).toEqual({ path: "note", nested: false })
    expect(miss({ k: "undef" }, option(DST))).toBeUndefined()
  })

  it("tuples member by member, and into an array; a different arity relates nothing (T-FLOW-21)", () => {
    const tuple = (...elems: TsirType[]): TsirType => ({ k: "tuple", elems, readonly: true })
    expect(miss(tuple(SRC, SRC), tuple(DST, DST))).toEqual({ path: "[].note", nested: true })
    expect(miss(tuple(NUMBER, SRC), tuple(NUMBER, DST))).toEqual({ path: "[].note", nested: true })
    expect(miss(tuple(DST, SRC), tuple(DST, DST))).toEqual({ path: "[].note", nested: true })
    expect(miss(tuple(SRC, SRC), array(DST))).toEqual({ path: "[].note", nested: true })
    expect(miss(tuple(DST, DST), tuple(SRC, SRC))).toBeUndefined()
    expect(miss(tuple(DST, DST), array(SRC))).toBeUndefined()
    expect(miss(tuple(SRC), tuple(DST, DST))).toBeUndefined()
    expect(miss(tuple(SRC, SRC), tuple(SRC, SRC))).toBeUndefined()
  })

  it("aliases are resolved on both sides, to any depth", () => {
    expect(miss(SRC, refTo("AliasDst"))).toEqual({ path: "note", nested: false })
    expect(miss(SRC, refTo("AliasOfAlias"))).toEqual({ path: "note", nested: false })
    expect(miss(refTo("AliasDst"), DST)).toBeUndefined()
    expect(miss(refTo("AliasSrc"), DST)).toEqual({ path: "note", nested: false })
  })

  it("functions: parameters are contravariant, the result covariant", () => {
    // The target's caller passes a `Src`; the value reads a `Dst` parameter: `note` is filled with none.
    expect(miss(fn([DST], NUMBER), fn([SRC], NUMBER))).toEqual({ path: "(param 1).note", nested: true })
    expect(miss(fn([SRC], NUMBER), fn([DST], NUMBER))).toBeUndefined()
    // The value returns a `Src` where the target's caller reads a `Dst`.
    expect(miss(fn([], SRC), fn([], DST))).toEqual({ path: "(result).note", nested: true })
    expect(miss(fn([], DST), fn([], SRC))).toBeUndefined()
    // Second parameter, under an array result.
    expect(miss(fn([NUMBER, DST], array(DST)), fn([NUMBER, SRC], array(DST)))).toEqual({ path: "(param 2).note", nested: true })
    expect(miss(fn([NUMBER], array(SRC)), fn([NUMBER], array(DST)))).toEqual({ path: "(result).[].note", nested: true })
  })

  it("union targets: a record of ANOTHER declaration is rebuilt as the variant its discriminant names", () => {
    const tag = refTo("Tag")
    // RA → variant A (`note?` absent in RA): a path. RB → variant B (`other` present): none.
    expect(miss(refTo("RA"), tag)).toEqual({ path: "note", nested: false })
    expect(miss(refTo("RB"), tag)).toBeUndefined()
    // The variant record of THIS union is only wrapped in its constructor: nothing is rebuilt.
    expect(miss(refTo("VarA"), tag)).toBeUndefined()
    // A tag no variant has, a union into itself.
    expect(miss(refTo("RC"), tag)).toBeUndefined()
    expect(miss(tag, tag)).toBeUndefined()
    // No literal discriminant: every variant is a candidate.
    expect(miss(refTo("RPlain"), tag)).toEqual({ path: "note", nested: false })
    // Under options and arrays.
    expect(miss(refTo("RA"), option(tag))).toEqual({ path: "note", nested: false })
    expect(miss(array(refTo("RA")), array(tag))).toEqual({ path: "[].note", nested: true })
    // The variant of ANOTHER union: its tag is the constructor it has there.
    expect(miss(refTo("OtherVarA"), tag)).toBeUndefined()
    expect(miss(refTo("OtherTag"), tag)).toBeUndefined()
  })

  it("is bounded: a cyclic type terminates", () => {
    const cyc = new Map(decls)
    cyc.set("L", rec("L", [["next", refTo("L")]]))
    cyc.set("M", rec("M", [["next", refTo("M")], ["extra", STR, true]]))
    expect(() => missingOnWidening(refTo("L"), refTo("M"), cyc)).not.toThrow()
  })

  it("agrees with the non-record check on what a site is: a primitive into a record has no missing field, only the other predicate", () => {
    expect(miss(NUMBER, DST)).toBeUndefined()
    expect(nonRecordFlow(NUMBER, DST, decls)).toEqual({ path: "", kind: "a number" })
  })
})

describe("BUILTIN_FLOW_FACTS: the catalogue rows as the parameter types library arguments are called at (T-FLOW-04, T-FLOW-06)", () => {
  const STR: TsirType = { k: "str" }
  const Len: TsirType = refTo("Len")
  const array = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true })
  const fn = (params: TsirType[], result: TsirType): TsirType => ({ k: "fn", params, result, throws: null })
  const v = (id: string, type: TsirType): TsirExpr => ({ k: "var", ref: id, type, span: meta.span }) as unknown as TsirExpr
  const call = (member: string, receiver: TsirExpr | null, args: readonly TsirExpr[], type: TsirType, kind: "libCall" | "extCall" = "libCall", owner = "ReadonlyArray") =>
    ({ k: kind, ...(kind === "libCall" ? { model: `lib:es/${owner}#prototype.${member}` } : { ext: `x:es/${owner}#prototype.${member}` }), receiver, args, type, span: meta.span }) as unknown as Extract<TsirExpr, { k: "libCall" | "extCall" }>
  const typesOf = (c: Extract<TsirExpr, { k: "libCall" | "extCall" }>) => BUILTIN_FLOW_FACTS.parameterTypes(c)
  const self = array(Len)

  it.each(["map", "filter", "find", "findIndex", "findLast", "findLastIndex", "some", "every", "forEach", "flatMap"])("%s: the callback is called with (element, index, array)", (member) => {
    const callback = v("l:cb", fn([Len], STR))
    const result = member === "map" ? array(STR) : STR
    const [first] = typesOf(call(member, v("l:xs", self), [callback], result)) ?? []
    // `map`'s callback result lands in the result's element; any other keeps the callback's own result, so no result site arises.
    expect(first).toEqual(fn([Len, NUMBER, self], STR))
  })

  it("map into a non-array result keeps the callback's own result", () => {
    const callback = v("l:cb", fn([Len], NUMBER))
    expect(typesOf(call("map", v("l:xs", self), [callback], NUMBER))?.[0]).toEqual(fn([Len, NUMBER, self], NUMBER))
    expect(typesOf(call("map", v("l:xs", self), [callback], array(Len)))?.[0]).toEqual(fn([Len, NUMBER, self], Len))
  })

  it("sort and toSorted: the comparator is called with two elements", () => {
    const callback = v("l:cmp", fn([Len, Len], NUMBER))
    for (const member of ["sort", "toSorted"]) expect(typesOf(call(member, v("l:xs", self), [callback], self))?.[0]).toEqual(fn([Len, Len], NUMBER))
  })

  it.each(["reduce", "reduceRight"])("%s: the accumulator is the result, and so are the seed and the callback's result", (member) => {
    const callback = v("l:cb", fn([Len, Len], Len))
    const seed = v("l:seed", Len)
    expect(typesOf(call(member, v("l:xs", self), [callback, seed], Len))).toEqual([fn([Len, Len, NUMBER, self], Len), Len])
    // No seed argument, no seed site.
    expect(typesOf(call(member, v("l:xs", self), [callback], Len))).toEqual([fn([Len, Len, NUMBER, self], Len)])
  })

  it.each(["reduce", "reduceRight"])("%s: the callback's result flows into the accumulator even when it declares another type (reviewer: kills the fold-result mutant)", (member) => {
    // `h: (acc: Len, x: Len) => number[]` is accepted by TypeScript (an array has `length`), so the callback's own
    // result site is fine; only the calling type's result `Len` relates it to the accumulator.
    const callback = v("l:cb", fn([Len, Len], array(NUMBER)))
    expect(typesOf(call(member, v("l:xs", self), [callback], Len))).toEqual([fn([Len, Len, NUMBER, self], Len)])
  })

  it("concat: an array argument is the result, any other the result's element", () => {
    const result = array(Len)
    expect(typesOf(call("concat", v("l:xs", self), [v("l:ys", array(Len)), v("l:z", Len), v("l:t", { k: "tuple", elems: [Len], readonly: true })], result))).toEqual([result, Len, result])
    // A result that is no array gives a non-array argument no site.
    expect(typesOf(call("concat", v("l:xs", self), [v("l:z", Len)], Len))).toEqual([undefined])
  })

  it("Map and Set forEach callbacks receive (value, key, map) and (element, element, set)", () => {
    const callback = v("l:cb", fn([Len], NUMBER))
    const map: TsirType = { k: "map", key: STR, value: Len }
    const set: TsirType = { k: "set", elem: Len }
    expect(typesOf(call("forEach", v("l:m", map), [callback], { k: "void" }, "extCall", "Map"))?.[0]).toEqual(fn([Len, STR, map], NUMBER))
    expect(typesOf(call("forEach", v("l:s", set), [callback], { k: "void" }, "extCall", "Set"))?.[0]).toEqual(fn([Len, Len, set], NUMBER))
    // The owner decides (C03.4): the same ids read as an Array `forEach` over a Map or Set receiver relate nothing.
    expect(typesOf(call("forEach", v("l:m", map), [callback], { k: "void" }, "extCall"))?.[0]).toBeUndefined()
    expect(typesOf(call("forEach", v("l:s", set), [callback], { k: "void" }, "extCall"))?.[0]).toBeUndefined()
  })

  it("a tuple receiver with different element types has no callback type (opaque); equal ones do", () => {
    const callback = v("l:cb", fn([Len], NUMBER))
    const mixed: TsirType = { k: "tuple", elems: [Len, STR], readonly: true }
    const same: TsirType = { k: "tuple", elems: [Len, Len], readonly: true }
    expect(typesOf(call("forEach", v("l:t", mixed), [callback], { k: "void" }))?.[0]).toBeUndefined()
    expect(typesOf(call("forEach", v("l:t", same), [callback], { k: "void" }))?.[0]).toEqual(fn([Len, NUMBER, same], NUMBER))
  })

  it("every other member, argument and receiver is opaque; the catalogue row of the id decides, per owner (C03.4)", () => {
    const callback = v("l:cb", fn([Len], NUMBER))
    expect(typesOf(call("includes", v("l:xs", self), [v("l:z", Len)], { k: "bool" }))).toEqual([undefined])
    expect(typesOf(call("map", v("l:xs", self), [v("l:notFn", Len)], array(Len)))).toEqual([undefined])
    expect(typesOf(call("map", v("l:xs", self), [callback, v("l:thisArg", Len)], array(Len)))?.[1]).toBeUndefined()
    expect(typesOf(call("map", null, [callback], array(Len)))).toBeUndefined()
    expect(typesOf(call("map", v("l:s", STR), [callback], array(Len)))).toEqual([undefined])
    // A dotted id and an `x:` id give the same member.
    expect(typesOf(call("map", v("l:xs", self), [callback], array(Len), "extCall"))?.[0]).toEqual(fn([Len, NUMBER, self], Len))
  })
})

/** T-FLOW-21: a `flatMap` callback's result is `U | readonly U[]`, flattened one level; each arm is related to the call's
 * result element `U` (`BUILTIN_FLOW_FACTS`), so exactness sees a widening of an arm (`Rule` into `NotedRule`). */
describe("a flatMap callback result lands in the result element (T-FLOW-21)", () => {
  const REL = "packages/front/test/fixtures/ownership-exact/input.ts"
  const outcomeOf = (result: ExtractResult, name: string) => {
    const found = result.outcomes.find((o) => o.decl === `v:${REL}#${name}`)
    return { status: found?.status, codes: found?.codes.map(String) }
  }
  const WIDENS_ELEMENT = "reads `(result).note`, which the value's declared type does not have"
  const WIDENS_ARRAY = "reads `(result).[].note`, which the value's declared type does not have"

  it.each([
    // The three shapes of the finding.
    ["fmArray", "an array literal", WIDENS_ARRAY],
    ["fmOthers", "an array parameter", WIDENS_ARRAY],
    ["fmElement", "a non-array arm", WIDENS_ELEMENT],
    // The other shapes the arm can take.
    ["fmReadonly", "a readonly array", WIDENS_ARRAY],
    ["fmTuple", "a tuple", WIDENS_ARRAY],
    ["fmBlock", "a block body", WIDENS_ARRAY],
    ["fmAlias", "an alias of an array", WIDENS_ARRAY],
    ["fmNested", "a nested flatMap", WIDENS_ARRAY],
    ["fmOptionElement", "an option element", WIDENS_ELEMENT],
    ["fmOptionArray", "an option arm holding an array", WIDENS_ARRAY],
    ["fmTupleReceiver", "a tuple receiver", WIDENS_ARRAY],
    // A callback returning its parameter: an unknown origin (T-FLOW-30 keeps it refused).
    ["fmMapWiden", "map: the existing refusal", WIDENS_ELEMENT],
  ])("%s (%s) is refused with TSL-E305 at the flatMap callback", async (name, _shape, why) => {
    const result = await enforcedResult()
    expect(outcomeOf(result, name)).toEqual({ status: "refused", codes: ["TSL-E305"] })
    const found = result.exactnessFindings.filter((f) => f.decl === `v:${REL}#${name}`).map((f) => f.message).join("\n")
    expect(found).toContain("widening of a lambda expression to")
    expect(found).toContain(why)
  })

  it.each([
    ["fmTupleWiden", "a tuple into a tuple"],
    ["fmTupleToArray", "a tuple into an array"],
  ])("%s (%s): tuples are related member by member wherever they flow, a tuple having no translator conversion (TSL-E305)", async (name) => {
    const result = await enforcedResult()
    expect(outcomeOf(result, name)).toEqual({ status: "refused", codes: ["TSL-E305"] })
    expect(result.exactnessFindings.filter((f) => f.decl === `v:${REL}#${name}`).map((f) => f.message).join("\n")).toContain("widening of l:t to")
  })

  it.each([
    ["fmInferred", "an inferred call: the result element is the callback's own"],
    ["fmSame", "an explicit element equal to the arm's"],
    ["fmSameElement", "a non-array arm of the explicit element's type"],
    ["fmNumbers", "primitives"],
    ["fmNumberElement", "a primitive arm"],
    ["fmReadonlyControl", "a readonly array arm"],
    ["fmOptionControl", "an option element"],
    ["fmNestedControl", "a nested flatMap"],
  ])("%s (%s) is extracted and unchanged", async (name) => {
    const result = await enforcedResult()
    expect(outcomeOf(result, name)).toEqual({ status: "extracted", codes: [] })
    expect(result.exactnessFindings.filter((f) => f.decl === `v:${REL}#${name}`)).toEqual([])
  })

  it("a union result (`c ? r : [r]`) and an empty literal are refused at the lowering, as before (TSL-E103, TSL-E116): TSIR has no `U | U[]`", async () => {
    const result = await enforcedResult()
    expect(outcomeOf(result, "fmUnion")).toEqual({ status: "refused", codes: ["TSL-E103"] })
    expect(outcomeOf(result, "fmEmpty")).toEqual({ status: "refused", codes: ["TSL-E116"] })
    expect(outcomeOf(result, "fmEmptyControl")).toEqual({ status: "refused", codes: ["TSL-E116"] })
  })

  // T-FLOW-30 (C01.24, D-02 Decision 6): a lambda at a widening function site is judged by the values it RETURNS, each
  // at the lambda's OWN result type (the place the conversion to the calling type's result reads the missing field
  // from; for a flatMap array arm, every item of that array), in the deep reading only when the result's gap is nested,
  // never by the lambda expression itself (which is no allocation). The translation fills the absent `note` with `none`.
  it.each([
    ["fmMapExact", "map: an expression body returning a fresh literal"],
    ["fmExactNoted", "flatMap: an array literal of fresh literals (the array path)"],
    ["lrMapBlock", "map: a block body, every return a fresh literal"],
    ["lrMapChoice", "map: a conditional, both arms fresh literals"],
    ["lrFlatBlock", "flatMap: a block body returning an array literal"],
    // The gap is top-level (`(result).note`): the shallow reading, so the nested field read `h.r` (a `Rule` landing at
    // `Rule`) does not matter. The deep reading would refuse it as an unknown origin.
    ["lrMapNestedRead", "map: a top-level gap over a literal holding a nested field read of the same type"],
    // A flatMap arm whose own result is a declared reference, at the top or under an option: the translator reads the
    // calling type with the type table too, so the external is declared at the element (T-FLOW-31, C01.25; the Lean
    // rows are `packages/translate/test/lambda-result-exactness.test.ts`).
    ["lrFlatElement", "flatMap: a non-array arm typed at a declared reference (T-FLOW-31)"],
    ["lrFlatOptionElement", "flatMap: a non-array arm typed at an option of a declared reference (T-FLOW-31)"],
  ])("%s (%s) is extracted: every returned value is exact at the lambda's own result type (T-FLOW-30)", async (name) => {
    const result = await enforcedResult()
    expect(outcomeOf(result, name)).toEqual({ status: "extracted", codes: [] })
    expect(result.exactnessFindings.filter((f) => f.decl === `v:${REL}#${name}`)).toEqual([])
  })

  it.each([
    ["lrMapSpread", "a spread of the parameter into a wider record", WIDENS_ELEMENT],
    ["lrMapBlockMixed", "a block body whose LAST return is the parameter", WIDENS_ELEMENT],
    ["lrMapBlockMixedFirst", "a block body whose FIRST return is the parameter", WIDENS_ELEMENT],
    ["lrMapParamWiden", "exact returns, but a parameter that widens (`Rule` supplied into `NotedRule`): the caller's value", "reads `(param 1).note`"],
    ["lrMapChoiceMixed", "a conditional with one inexact arm", WIDENS_ELEMENT],
    ["lrMapCaptured", "a value read from a captured array", WIDENS_ELEMENT],
    ["lrMapLibrary", "a library call returning its operand", WIDENS_ELEMENT],
    ["lrFlatMixed", "flatMap: an array literal with one inexact item", WIDENS_ARRAY],
    ["lrMapNarrowed", "an exact NotedRule local returned through the lambda's own `Rule` result (judged there, not at the calling type's)", WIDENS_ELEMENT],
  ])("%s (%s) stays refused with TSL-E305 at the callback (T-FLOW-30)", async (name, _shape, why) => {
    const result = await enforcedResult()
    expect(outcomeOf(result, name)).toEqual({ status: "refused", codes: ["TSL-E305"] })
    const found = result.exactnessFindings.filter((f) => f.decl === `v:${REL}#${name}`).map((f) => f.message).join("\n")
    expect(found).toContain("widening of a lambda expression to")
    expect(found).toContain(why)
  })

  it("the refusal names the widened call's field and the calling type, not a second code", async () => {
    const result = await enforcedResult()
    const message = result.exactnessFindings.find((f) => f.decl === `v:${REL}#fmArray`)?.message ?? ""
    expect(message).toBe("widening of a lambda expression to (Rule, number, Rule[]) => NotedRule[] reads `(result).[].note`, which the value's declared type does not have: an excess own key of the value would supply it (spec 007 R-Exact)")
  })
})

/** T-P6-24 (spec 007 §6): a module constant whose value is an object literal, at its own type, with no `__proto__`
 * member, which no body of the program that writes objects mentions (directly or through what it mentions), is an
 * exact origin; `listExactConstantReflection` lists `Object.keys`/`values`/`entries` of it. */
describe("exact module constants (T-P6-24)", () => {
  const TABLE = "t:input.ts#Table"
  const M = "v:input.ts#M"
  const tableType = refTo(TABLE)
  const table = recordDecl(TABLE, [["b", NUMBER], ["2", NUMBER], ["a", NUMBER]])
  const varM: TsirExpr = { k: "var", ref: M as never, ...meta, type: tableType }
  const literal = (fields: readonly string[] = ["b", "2", "a"]): TsirExpr =>
    ({ k: "object", decl: TABLE, fields: fields.map((name, i) => ({ name, value: lit(i) })), ...meta, type: tableType }) as never
  const reflect = (ext: string, arg: TsirExpr = varM, type: TsirType = { k: "array", elem: { k: "str" }, readonly: false }): TsirExpr =>
    ({ k: "extCall", ext, args: [arg], ...meta, type }) as never
  const KEYS = "x:es/ObjectConstructor#keys"
  const ASSIGN = "x:es/ObjectConstructor#assign"
  const keysM = reflect(KEYS)

  /** A program with the reader `r` (returns `reader`), the constant `M` (value `value`, type `type`), and the extra functions. */
  const program = (reader: TsirExpr, value: TsirExpr = literal(), extra: Parameters<typeof syntheticProgram>[0] = [], type: TsirType = tableType): TsirProgram => {
    const base = withTypes(syntheticProgram([{ name: "r", body: [{ k: "return", value: reader } as never] }, ...extra]), [...hostRecords(), table])
    const [module] = base.modules
    const constant = { id: M, name: "M", exported: false, type, value, span: meta.span }
    return { ...base, modules: [{ ...module!, constants: [constant] }] } as never
  }
  const codes = (p: TsirProgram): readonly string[] => analyzeExactness(p).violations.filter((v) => v.decl === "v:input.ts#r").map((v) => v.code)

  it("Object.keys of an unwritten object-literal constant is exact", () => {
    expect(codes(program(keysM))).toEqual([])
  })

  it("a constant built otherwise (a spread construction, an alias of another constant) is not", () => {
    const spread = { k: "spreadMerge", sources: [{ k: "props", fields: [{ name: "b", value: lit(1) }, { name: "2", value: lit(2) }, { name: "a", value: lit(3) }] }], ...meta, type: tableType } as never
    expect(codes(program(keysM, spread))).toEqual(["TSL-E305"])
    expect(codes(program(keysM, { k: "var", ref: "v:input.ts#Other", ...meta, type: tableType } as never))).toEqual(["TSL-E305"])
  })

  it("a `__proto__` member, or a constant declared at another type than its literal's, is not", () => {
    const PROTO = "t:input.ts#Proto"
    const protoType = refTo(PROTO)
    const protoValue = { k: "object", decl: PROTO, fields: [{ name: "b", value: lit(1) }, { name: "__proto__", value: lit(2) }], ...meta, type: protoType } as never
    const protoProgram = program(reflect(KEYS, { ...varM, type: protoType }), protoValue, [], protoType)
    const withProto = { ...protoProgram, modules: [{ ...protoProgram.modules[0]!, types: [...protoProgram.modules[0]!.types, recordDecl(PROTO, [["b", NUMBER], ["__proto__", NUMBER]])] }] } as TsirProgram
    expect(codes(withProto)).toEqual(["TSL-E305"])
    // The same program with an ordinary name in its place is exact: the name alone decides.
    const plain = JSON.parse(JSON.stringify(withProto).replaceAll('"__proto__"', '"own"')) as TsirProgram
    expect(codes(plain)).toEqual([])
    expect(codes(program(keysM, literal(), [], refTo("t:input.ts#Rec")))).toEqual(["TSL-E305"])
  })

  it("a constant a writer mentions is not: directly, or through a function that returns it", () => {
    const writes = (target: TsirExpr): TsirStmt => ({ k: "expr", expr: { k: "extCall", ext: ASSIGN, args: [target, { k: "var", ref: "l:w_x", ...meta }], ...meta } } as never)
    expect(codes(program(keysM, literal(), [{ name: "w", params: [{ name: "x" }], body: [writes(varM)] }]))).toEqual(["TSL-E305"])
    const getter = { name: "g", body: [{ k: "return", value: varM } as never] }
    const viaGetter = { name: "w", params: [{ name: "x" }], body: [writes({ k: "call", callee: "v:input.ts#g", args: [], ...meta, type: tableType } as never)] }
    expect(codes(program(keysM, literal(), [getter, viaGetter]))).toEqual(["TSL-E305"])
    // A writer that never mentions it leaves it exact.
    expect(codes(program(keysM, literal(), [{ name: "w", params: [{ name: "x" }], body: [writes({ k: "var", ref: "l:w_x", ...meta } as never)] }]))).toEqual([])
  })

  it("a constant initializer that writes it (a write call, a call of a parameter-mutating function) makes it not exact; one that writes a fresh object does not", () => {
    const withConstant = (p: TsirProgram, value: TsirExpr): TsirProgram =>
      ({ ...p, modules: [{ ...p.modules[0]!, constants: [...p.modules[0]!.constants, { id: "v:input.ts#K", name: "K", exported: false, type: tableType, value, span: meta.span }] }] }) as never
    const assign = (target: TsirExpr): TsirExpr => ({ k: "extCall", ext: ASSIGN, args: [target, literal()], ...meta, type: tableType } as never)
    expect(codes(withConstant(program(keysM), assign(varM)))).toEqual(["TSL-E305"])
    // `Object.assign({ … }, M)` writes the fresh target and only reads M.
    expect(codes(withConstant(program(keysM), { ...(assign(literal()) as object), args: [literal(), varM] } as never))).toEqual([])
    // `mut` mutates its parameter (effects.mutatesParams): a call of it with M writes M.
    const mut = { name: "mut", params: [{ name: "p", type: tableType }], mutated: ["p"], body: [{ k: "return", value: lit(0) } as never] }
    const callMut: TsirExpr = { k: "call", callee: "v:input.ts#mut" as never, args: [varM], ...meta }
    expect(codes(withConstant(program(keysM, literal(), [mut]), callMut))).toEqual(["TSL-E305"])
    // The same call of a function that writes nothing leaves M exact.
    expect(codes(withConstant(program(keysM, literal(), [{ ...mut, mutated: [] }]), callMut))).toEqual([])
  })

  it("the deep reading (JSON.stringify) needs every nested value deeply exact: a nested call is not", () => {
    const stringify = reflect("x:es/JSON#stringify", varM, { k: "str" })
    expect(codes(program(stringify))).toEqual([])
    const nestedCall = { ...(literal() as object), fields: [{ name: "b", value: { k: "call", callee: "v:input.ts#h", args: [], ...meta, type: tableType } }, { name: "2", value: lit(2) }, { name: "a", value: lit(3) }] } as never
    expect(codes(program(stringify, nestedCall, [{ name: "h", body: [{ k: "return", value: literal() } as never] }]))).toEqual(["TSL-E305"])
    expect(codes(program(keysM, nestedCall, [{ name: "h", body: [{ k: "return", value: literal() } as never] }]))).toEqual([])
  })

  it("listExactConstantReflection lists keys / values / entries in own-key order and drops the unused external", () => {
    const strs: TsirType = { k: "array", elem: { k: "str" }, readonly: false }
    const entry: TsirType = { k: "tuple", elems: [{ k: "str" }, NUMBER], readonly: false }
    const read = (name: string) => ({ k: "field", obj: { ...varM }, name, optionalChain: false, ...meta, type: NUMBER })
    const cases: readonly [TsirExpr, unknown][] = [
      [reflect(KEYS, varM, strs), ["2", "b", "a"].map((key) => ({ k: "lit", value: key, type: { k: "lit", value: key }, span: meta.span }))],
      [reflect("x:es/ObjectConstructor#values", varM, NUMBERS), ["2", "b", "a"].map(read)],
      [reflect("x:es/ObjectConstructor#entries", varM, { k: "array", elem: entry, readonly: false }), ["2", "b", "a"].map((key) => ({ k: "array", items: [{ k: "item", value: { k: "lit", value: key, type: { k: "lit", value: key }, span: meta.span } }, { k: "item", value: read(key) }], type: entry, span: meta.span }))],
    ]
    for (const [reader, items] of cases) {
      const p = program(reader)
      const ext = (reader as { ext: string }).ext
      ;(p.modules[0] as unknown as { externals: unknown[] }).externals = [{ id: ext }]
      listExactConstantReflection(p)
      const body = p.modules[0]!.functions.find((f) => f.name === "r")!.body
      expect((body[0] as { value: unknown }).value).toEqual({ k: "array", items: (items as unknown[]).map((value) => ({ k: "item", value })), type: (reader as { type: unknown }).type, span: meta.span })
      expect(p.modules[0]!.externals).toEqual([])
    }
  })

  it("listExactConstantReflection leaves a read of a written constant, or one whose result type it would have to convert, alone", () => {
    const written = program(keysM, literal(), [{ name: "w", params: [{ name: "x" }], body: [{ k: "expr", expr: { k: "extCall", ext: ASSIGN, args: [varM, { k: "var", ref: "l:w_x", ...meta }], ...meta } } as never] }])
    listExactConstantReflection(written)
    expect((written.modules[0]!.functions.find((f) => f.name === "r")!.body[0] as { value: TsirExpr }).value.k).toBe("extCall")
    const OPTION: TsirType = { k: "option", some: NUMBER, none: "undef" }
    for (const [ext, type] of [
      ["x:es/ObjectConstructor#values", { k: "array", elem: OPTION, readonly: false }],
      ["x:es/ObjectConstructor#entries", { k: "array", elem: { k: "tuple", elems: [{ k: "str" }, OPTION], readonly: false }, readonly: false }],
      // a list the lowering would not build at its element type
      ["x:es/ObjectConstructor#keys", NUMBERS],
      // another reflective read of `Object` is no list
      ["x:es/ObjectConstructor#getOwnPropertyNames", { k: "array", elem: { k: "str" }, readonly: false }],
    ] as const) {
      const widened = program(reflect(ext, varM, type as TsirType))
      listExactConstantReflection(widened)
      expect((widened.modules[0]!.functions.find((f) => f.name === "r")!.body[0] as { value: TsirExpr }).value.k, ext).toBe("extCall")
    }
  })
})

/** A constant of a type is no field of its record, and every value of the type has it (EL-COMP-018, T-P6-279). */
describe("the key of a constant that a record leaves out", () => {
  const extractedSource = async (text: string) => {
    const dir = mkdtempSync(join(tmpdir(), "tslean-exact-"))
    try {
      writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, exactOptionalPropertyTypes: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./**/*.ts"] }))
      writeFileSync(join(dir, "index.ts"), text)
      const { outcomes, program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
      return {
        program,
        codes: Object.fromEntries(outcomes.map((o) => [o.decl.slice(o.decl.indexOf("#") + 1), o.codes.map(String).join()])),
        messages: program.diagnostics.map((d) => d.message).join("\n"),
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
  const source = [
    'type A = { readonly k: "a"; readonly n: number }',
    'type More = { readonly k: "a"; readonly n: number; readonly z?: number }',
    "type N = { readonly n: number }",
    'const K: A = { k: "a", n: 1 }',
    "export const listed = Object.keys(K)",
    'export function alias(n: number): number { const a: A = { k: "a", n }; const x: N = a; return Object.keys(x).length }',
    'export function copy(n: number): number { const a: A = { k: "a", n }; const x: N = { ...a }; return Object.keys(x).length }',
    'export function nested(n: number): string { const a: { readonly h: A } = { h: { k: "a", n } }; const x: { readonly h: N } = a; return JSON.stringify(x) }',
    'export function nestedCopy(n: number): string { const a: { readonly h: A } = { h: { k: "a", n } }; const x: { readonly h: N } = { ...a }; return JSON.stringify(x) }',
    'export function list(n: number): string { const a: readonly A[] = [{ k: "a", n }]; const x: readonly N[] = a; return JSON.stringify(x) }',
    'export function own(n: number): number { const a: A = { k: "a", n }; return Object.keys(a).length }',
    'export function wider(n: number): number { const a: A = { k: "a", n }; const x: More = { ...a }; return Object.keys(x).length }',
    "export function copied(p: A): number { const x: { readonly k: string; readonly n: number } = { ...p }; return x.n + x.k.length }",
  ].join("\n")

  it("is one more key where the value lands at a record without it, and one of its keys everywhere else", async () => {
    const { codes, program } = await extractedSource(source)
    expect(codes).toMatchObject({
      // `k` is an excess key there, and Node lists it.
      ...{ alias: "TSL-E305", copy: "TSL-E305", nested: "TSL-E305", nestedCopy: "TSL-E305", list: "TSL-E305" },
      // The keys are known, and their order is not (T-P6-293).
      ...{ own: "TSL-E214", wider: "TSL-E214" },
      ...{ listed: "", copied: "" },
    })
    const listed = program.modules[0]!.constants.find((c) => c.name === "listed")!.value
    expect(listed.k === "array" ? listed.items.map((item) => (item.value.k === "lit" ? item.value.value : item.value.k)) : listed.k).toEqual(["k", "n"])
  })

  it("is related to the parameter of a declared function, and to what is claimed of a call's result, as a field is", async () => {
    const source = [
      "interface Len { readonly length: number }",
      "declare function items(x: ArrayLike<Len>): number",
      "declare function table(x: { readonly [k: string]: Len }): number",
      "declare function named(x: { readonly a?: Len; readonly [k: string]: unknown }): number",
      "interface Box<T> { readonly a: Len; readonly w: T }",
      "declare function boxed<T>(x: Box<T>): number",
      'type Item = { readonly 0: "xy"; readonly length: number }',
      'type Named = { readonly a: "xy" }',
      'type Boxed = { readonly a: "xy"; readonly w: number }',
      "export const toItems = (x: Item): number => items(x)",
      "export const toTable = (x: Named): number => table(x)",
      "export const toNamed = (x: Named): number => named(x)",
      "export const toBoxed = (x: Boxed): number => boxed(x)",
      'type A = { readonly k: "a"; readonly n: number }',
      'interface I { readonly k: "a"; readonly n: number }',
      "export const assigned = (n: number): number => { const t: A = { k: 'a', n }; const s: A = { k: 'a', n: 2 }; return Object.assign(t, s).n }",
      "export const found = (xs: readonly I[]): number => xs.findLast((x): x is { readonly k: 'a'; readonly n: number; readonly z: number } => x.n > 1) === undefined ? 1 : 2",
    ].join("\n")
    const { codes, messages } = await extractedSource(source)
    // Text where a record is declared, whichever way the parameter names its key.
    expect(codes).toMatchObject({ toItems: "TSL-E305", toTable: "TSL-E305", toNamed: "TSL-E305", toBoxed: "TSL-E305" })
    // The key is one of the result's, so the write is what is refused; a claim that keeps `k` adds a field only, so the order of the keys is.
    expect(codes).toMatchObject({ assigned: "TSL-E313", found: "TSL-E214" })
    expect(messages).toContain("which keys it has at run time nor their order")
    expect(messages).not.toContain("nothing checks the claim")
  })
})
