import { describe, expect, it } from "vitest"
import { analyzeExactness } from "../src/ownership/exact.ts"
import { extractProgram } from "../src/extract.ts"
import { blockHosts, exprPositions, stmtPositions, syntheticProgram, meta, lit } from "./support/tsir-positions.ts"
import type { TsirExpr } from "@ts-lean/tsir"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const EXACT_TSCONFIG = "packages/front/test/fixtures/ownership-exact/tsconfig.json"

async function analyzed(options?: Parameters<typeof analyzeExactness>[1]) {
  const { program } = await extractProgram(EXACT_TSCONFIG, { repoRoot: repositoryRoot() })
  return { program, analysis: analyzeExactness(program, options) }
}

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

  it("refuses the spread-over-parameter pitfall with TSL-E305", async () => {
    // `{ ...p, x: 3 }` reflects over p's runtime keys (spec 007 §6).
    const { program, analysis } = await analyzed()
    const spread = fnId(program, "spreadOfParam")
    expect(analysis.violations.map((v) => [v.decl === spread, v.code])).toContainEqual([
      true,
      "TSL-E305",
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
    // The `//@ exact p` annotation, passed via the analysis options until
    // the annotation scanner lands (T-P3-08).
    const { program } = await extractProgram(EXACT_TSCONFIG, { repoRoot: repositoryRoot() })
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
    const second = await analyzed()
    expect(JSON.stringify(first.analysis.exactLocalsByFn)).toBe(
      JSON.stringify(second.analysis.exactLocalsByFn),
    )
    expect(JSON.stringify(first.analysis.violations)).toBe(
      JSON.stringify(second.analysis.violations),
    )
  })
})

/** T-P0-38: the reflective read is found in EVERY TSIR position (the old walk
 * skipped `{ name, value }` field records and condition positions). */
describe("exactness walk reaches every position (T-P0-38)", () => {
  const X = "l:f_x"
  const keysOfX: TsirExpr = {
    k: "libCall", model: "lib:es/Object#keys" as never,
    receiver: { k: "var", ref: X as never, ...meta }, args: [], ...meta,
  }
  const violationsOf = (body: Parameters<typeof syntheticProgram>[0][number]["body"]): readonly string[] =>
    analyzeExactness(syntheticProgram([{ name: "f", params: [{ name: "x" }], body }])).violations.map((v) => v.code)

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("statement position %s", (_name, mk) => {
    expect(violationsOf([mk(keysOfX)])).toEqual(["TSL-E305"])
  })

  it.each(exprPositions.map(([name, mk]) => [name, mk] as const))("expression position %s (under an if condition)", (_name, mk) => {
    expect(violationsOf([{ k: "if", cond: mk(keysOfX), then: [], else: [] }])).toContain("TSL-E305")
  })

  it("a non-exact reassignment inside every block position taints the local", () => {
    // `let a = {}` is exact; `a = x` in a nested block makes it inexact
    // everywhere, so `Object.keys(a)` afterwards is refused.
    const A = "l:f_a"
    const varA: TsirExpr = { k: "var", ref: A as never, ...meta }
    const keysOfA: TsirExpr = { k: "libCall", model: "lib:es/Object#keys" as never, receiver: varA, args: [], ...meta }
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
    const keysOfP: TsirExpr = { k: "libCall", model: "lib:es/Object#keys" as never, receiver: { k: "var", ref: P as never, ...meta }, args: [], ...meta }
    const letP = { k: "let", id: P, name: "p", type: { k: "num" }, mutable: false, init: { k: "object", decl: "t:input.ts#Rec", fields: [{ name: "a", value: lit(1) }], ...meta } } as never
    for (const [name, mk] of stmtPositions) expect(violationsOf([letP, mk(keysOfP)]), name).toEqual([])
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
    },
  )

  it.each([
    "spreadOfPassThrough",
    "spreadOfModuleConst",
    "keysOfUnknownCall",
    "keysOfConstField",
  ])("refuses %s with TSL-E305", async (name) => {
    const { program, analysis } = await analyzed()
    expect(codesOf(analysis, fnId(program, name))).toEqual(["TSL-E305"])
  })

  it("blames the spread value, not a local mentioned inside its base", async () => {
    const { program, analysis } = await analyzed()
    const [finding] = analysis.violations.filter((v) => v.decl === fnId(program, "spreadOfPassThrough"))
    expect(finding?.message).toContain("passThrough")
    expect(finding?.message).not.toContain("l:p ")
  })

  it("a helper that returns a parameter is not exact, one that returns literals on every path is", async () => {
    const { program, analysis } = await analyzed()
    expect(analysis.exactResults).toContain(fnId(program, "fieldsKey"))
    expect(analysis.exactResults).toContain(fnId(program, "makePoint"))
    expect(analysis.exactResults).not.toContain(fnId(program, "passThrough"))
    expect(analysis.exactResults).not.toContain(fnId(program, "pickShared"))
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
      { k: "expr", expr: { k: "libCall", model: "lib:es/Object#keys", receiver: varO, args: [], ...meta } } as never,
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
      { k: "let", id: O, name: "o", type: { k: "num" }, mutable: true, init: { k: "object", decl: "t:input.ts#Rec", fields: [], ...meta } } as never,
      { k: "assign", target: { k: "field", base: { k: "local", local: O }, name: "f" }, value: { k: "var", ref: "l:f_x", ...meta } } as never,
      { k: "expr", expr: reader } as never,
    ]
    const stringify = { k: "extCall", ext: "x:es/JSON#stringify", args: [varO], ...meta } as unknown as TsirExpr
    const keys = { k: "libCall", model: "lib:es/Object#keys", receiver: varO, args: [], ...meta } as unknown as TsirExpr
    const codes = (reader: TsirExpr) => analyzeExactness(syntheticProgram([{ name: "f", params: [{ name: "x" }], body: body(reader) }])).violations.map((v) => v.code)
    expect(codes(stringify)).toEqual(["TSL-E305"])
    expect(codes(keys)).toEqual([])
  })
})
