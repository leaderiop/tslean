import { describe, expect, it } from "vitest"
import { analyzeLocalMutation } from "../src/ownership/local.ts"
import { extractProgram } from "../src/extract.ts"
import type { TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { blockHosts, exprPositions, meta, span, stmtPositions, syntheticProgram, lit } from "./support/tsir-positions.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const OWNERSHIP_TSCONFIG = "packages/front/test/fixtures/ownership-local/tsconfig.json"

async function extractOwnershipFixture() {
  return extractProgram(OWNERSHIP_TSCONFIG, { repoRoot: repositoryRoot() })
}

async function analyzed() {
  const { program } = await extractOwnershipFixture()
  return { program, analysis: analyzeLocalMutation(program) }
}

function fnResult(
  program: Awaited<ReturnType<typeof extractOwnershipFixture>>["program"],
  analysis: ReturnType<typeof analyzeLocalMutation>,
  name: string,
) {
  const module = program.modules.find((m) => m.functions.some((f) => f.name === name))
  const fn = module?.functions.find((f) => f.name === name)
  if (fn === undefined) throw new Error(`fixture function ${name} not extracted`)
  return {
    ownership: analysis.ownershipByFn.get(fn.id),
    pending: analysis.pendingParams.get(fn.id),
    violations: analysis.violations.filter((v) => v.decl === fn.id),
  }
}

describe("local mutation analysis (T-P3-02)", () => {
  it("accepts the qadi-style local builders", async () => {
    // The group-by-head shape (fixtures/apps/group-by-head.ts): a locally
    // allocated array filled by index writes inside a for-of and moved out
    // as the root of the return. The move is not an escape (spec 007 §3).
    const { program, analysis } = await analyzed()
    const builder = fnResult(program, analysis, "buildTails")
    expect(builder.violations).toEqual([])
    expect(builder.ownership?.ownedLocals.length).toBeGreaterThan(0)

    // The role-names shape (fixtures/apps/iterative-role-names.ts): a
    // locally allocated record folded inside a for-of.
    const tally = fnResult(program, analysis, "tallyNames")
    expect(tally.violations).toEqual([])
    expect(tally.ownership?.ownedLocals.length).toBeGreaterThan(0)
  })

  it("refuses the index-write live-iteration case with TSL-E306", async () => {
    // spec 007 §7 (R-LiveIteration): `a[0] = y` inside `for (const y of a)`.
    const { program, analysis } = await analyzed()
    const live = fnResult(program, analysis, "liveIndexWrite")
    expect(live.violations.map((v) => v.code)).toEqual(["TSL-E306"])
  })

  it("refuses the push-form live-iteration case with TSL-E306", async () => {
    // The task pitfall: `arr.push(x)` inside `for (const y of arr)`. The
    // extCall carries its receiver (T-P0-23): the push's root is the
    // iterated array, so the loop is refused per spec 007 §7.
    const { program, analysis } = await analyzed()
    const push = fnResult(program, analysis, "pushInForOf")
    expect(push.violations.map((v) => v.code)).toEqual(["TSL-E306"])
  })

  it("attributes a receiver-mutating call to its receiver's root (T-P0-23)", async () => {
    const { program, analysis } = await analyzed()
    // Pushing into ANOTHER local while iterating `a` is not a live-iteration mutation.
    const other = fnResult(program, analysis, "pushOtherInForOf")
    expect(other.violations).toEqual([])
    expect(other.ownership?.ownedLocals.length).toBeGreaterThan(0)
    // A receiver with no local root cannot be attributed: the conservative refusal stays.
    const unattributable = fnResult(program, analysis, "pushCallResultInForOf")
    expect(unattributable.violations.map((v) => v.code)).toEqual(["TSL-E306"])
  })

  it("refuses mutation after a non-move escape with TSL-E300", async () => {
    const { program, analysis } = await analyzed()
    // `o` is stored into `bag` (another value) before `o.v = 1`.
    const escape = fnResult(program, analysis, "escapeThenMutate")
    expect(escape.violations.map((v) => v.code)).toEqual(["TSL-E300"])

    // `inner` is stored inside the returned record before its write.
    const wrap = fnResult(program, analysis, "wrapEscape")
    expect(wrap.violations.map((v) => v.code)).toEqual(["TSL-E300"])
  })

  it("refuses mutation through a name bound to another value with TSL-E300", async () => {
    // `alias` is bound to `src`; the storage belongs to `src`'s owner.
    const { program, analysis } = await analyzed()
    const alias = fnResult(program, analysis, "aliasMutate")
    expect(alias.violations.map((v) => v.code)).toEqual(["TSL-E300"])
  })

  it("marks parameter field mutation for T-P3-05 instead of refusing", async () => {
    const { program, analysis } = await analyzed()
    const param = fnResult(program, analysis, "paramMutation")
    expect(param.violations).toEqual([])
    expect(param.pending?.length).toBe(1)
    expect(param.pending?.[0]).toMatch(/^l:/)
    // The parameter is excluded from owned and from borrowed (it is
    // pending for T-P3-05's backward-function translation).
    expect(param.pending?.[0]).toBe("l:b")
    expect(param.ownership?.ownedLocals).not.toContain("l:b")
    expect(param.ownership?.borrowedLocals).not.toContain("l:b")
  })

  it("classifies ownership facts with disjoint lists", async () => {
    const { program, analysis } = await analyzed()
    for (const [decl, facts] of analysis.ownershipByFn) {
      void decl
      const seen = new Set([...facts.ownedLocals, ...facts.borrowedLocals, ...facts.escapingLocals])
      expect(seen.size).toBe(facts.ownedLocals.length + facts.borrowedLocals.length + facts.escapingLocals.length)
    }
  })
})

/** T-P0-38: the local-mutation walk reaches every TSIR position (the old
 * live-iteration scan skipped `{ name, value }` field records and every
 * condition; the statement walk never entered a `for` init/update or a
 * condition, and dropped `switch` discriminants and place indices). */
describe("local mutation walk reaches every position (T-P0-38)", () => {
  const ARR: TsirType = { k: "array", elem: { k: "num" }, readonly: false }
  const REF: TsirType = { k: "ref", decl: "t:input.ts#Rec" as never }
  const varOf = (id: string, type: TsirType): TsirExpr => ({ k: "var", ref: id as never, type, span })
  const XS = "l:f_xs"
  const arrayLet = (id: string): TsirStmt => ({ k: "let", id: id as never, name: id, type: ARR, mutable: false, init: { k: "array", items: [], type: ARR, span } })
  const analyze = (body: readonly TsirStmt[], params: ReadonlyArray<{ name: string }> = []) => {
    const program = syntheticProgram([{ name: "f", params, body }])
    const analysis = analyzeLocalMutation(program)
    return { analysis, decl: "v:input.ts#f", codes: analysis.violations.map((v) => v.code) }
  }

  const pushOnUnknown: TsirExpr = { k: "extCall", ext: "x:es/ReadonlyArray#prototype.push" as never, args: [], ...meta }
  const forOfXs = (inner: readonly TsirStmt[]): TsirStmt => ({ k: "forOf", binding: "l:f_y" as never, iterable: varOf(XS, ARR), body: inner, label: null })

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("an unattributable mutating call in statement position %s of a for-of body is TSL-E306", (_name, mk) => {
    expect(analyze([arrayLet(XS), forOfXs([mk(pushOnUnknown)])]).codes).toContain("TSL-E306")
  })

  it.each(exprPositions.map(([name, mk]) => [name, mk] as const))("an unattributable mutating call in expression position %s of a for-of body is TSL-E306", (_name, mk) => {
    expect(analyze([arrayLet(XS), forOfXs([{ k: "expr", expr: mk(pushOnUnknown) }])]).codes).toContain("TSL-E306")
  })

  const indexWrite: TsirStmt = { k: "assign", target: { k: "index", base: { k: "local", local: XS as never }, index: lit(0) }, value: lit(1) }
  it.each(blockHosts.map(([name, host]) => [name, host] as const))("a structural write to the iterated array in block position %s of a for-of body is TSL-E306", (_name, host) => {
    expect(analyze([arrayLet(XS), forOfXs([host(indexWrite)])]).codes).toContain("TSL-E306")
  })

  it.each(blockHosts.map(([name, host]) => [name, host] as const))("a parameter field write in block position %s is marked pending", (_name, host) => {
    const write: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: "l:f_p" as never }, name: "a" }, value: lit(1) }
    const { analysis, decl } = analyze([host(write)], [{ name: "p" }])
    expect(analysis.pendingParams.get(decl as never)).toEqual(["l:f_p"])
    expect(analysis.violations).toEqual([])
  })

  // `o` is allocated locally, stored into a fresh record in the probed position
  // (it escapes), and written after: TSL-E300 iff the walk saw the store.
  const O = "l:f_o"
  const objLet: TsirStmt = { k: "let", id: O as never, name: "o", type: REF, mutable: false, init: { k: "object", decl: "t:input.ts#Rec" as never, fields: [], type: REF, span } }
  const storeO: TsirExpr = { k: "object", decl: "t:input.ts#Rec" as never, fields: [{ name: "inner", value: varOf(O, REF) }], type: REF, span }
  const writeO: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: O as never }, name: "v" }, value: lit(1) }

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("an escape in statement position %s makes a later write TSL-E300", (_name, mk) => {
    expect(analyze([objLet, mk(storeO), writeO]).codes).toEqual(["TSL-E300"])
  })

  it("control: without the escaping store the write is accepted", () => {
    expect(analyze([objLet, writeO]).codes).toEqual([])
  })

  it("an escape inside an object field of a returned record makes a later write TSL-E300", () => {
    expect(analyze([objLet, { k: "expr", expr: { k: "object", decl: "t:input.ts#Rec" as never, fields: [{ name: "f", value: storeO }], type: REF, span } }, writeO]).codes).toEqual(["TSL-E300"])
  })
})
