import { describe, expect, it } from "vitest"
import { analyzeLocalMutation } from "../src/ownership/local.ts"
import { extractProgram } from "../src/extract.ts"
import type { TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { blockHosts, exprPositions, meta, span, stmtPositions, syntheticProgram, lit } from "./support/tsir-positions.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const OWNERSHIP_TSCONFIG = "packages/front/test/fixtures/ownership-local/tsconfig.json"

/** The fixture is lowered with `keepReceiverMutation`: these tests analyse the IR the
 * ownership passes will see once T-P3-08 wires them, and that IR contains the
 * receiver-mutating calls (`out.push(x)`, `m.set(k, v)`) the lowering refuses
 * for emission since T-P0-47 (TSL-E313). The assertions are unchanged. */
async function extractOwnershipFixture() {
  return extractProgram(OWNERSHIP_TSCONFIG, { repoRoot: repositoryRoot(), keepReceiverMutation: true })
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

  // T-P0-39: a call's RESULT type says nothing about what the call keeps.
  it.each(["e2d", "unshiftEscape", "spliceEscape", "setEscape", "addEscape", "fillEscape", "pushInArithmetic", "pushInComparison", "viaKeep", "viaKeepTransitive", "paramStoredThenMutated"])(
    "refuses mutation after the value was handed to a retaining call (%s) with TSL-E300",
    async (name) => {
      const { program, analysis } = await analyzed()
      expect(fnResult(program, analysis, name).violations.map((v) => v.code)).toEqual(["TSL-E300"])
    },
  )

  it.each(["viaPeek", "pureReads"])("accepts a local passed only to callees / library reads that keep nothing (%s)", async (name) => {
    const { program, analysis } = await analyzed()
    const result = fnResult(program, analysis, name)
    expect(result.violations).toEqual([])
    expect(result.ownership?.ownedLocals.length).toBeGreaterThan(0)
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

/** T-P0-39: whether an argument escapes is decided per callee, in every TSIR
 * position, never from the type of the call's result (every wrapper of the
 * position tables is primitive-typed, which is exactly the hole). */
describe("escape into a primitive-typed call (T-P0-39)", () => {
  const ARR: TsirType = { k: "array", elem: { k: "num" }, readonly: false }
  const REF: TsirType = { k: "ref", decl: "t:input.ts#Rec" as never }
  const varOf = (id: string, type: TsirType): TsirExpr => ({ k: "var", ref: id as never, type, span })
  const O = "l:f_o"
  const A = "l:f_arr"
  const objLet: TsirStmt = { k: "let", id: O as never, name: "o", type: REF, mutable: false, init: { k: "object", decl: "t:input.ts#Rec" as never, fields: [], type: REF, span } }
  const arrLet: TsirStmt = { k: "let", id: A as never, name: "arr", type: ARR, mutable: false, init: { k: "array", items: [], type: ARR, span } }
  const writeO: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: O as never }, name: "v" }, value: lit(1) }
  const o = varOf(O, REF)
  const arr = varOf(A, ARR)
  const ext = (id: string, args: readonly TsirExpr[] = [o], receiver: TsirExpr | undefined = arr): TsirExpr =>
    ({ k: "extCall", ext: id as never, ...(receiver === undefined ? {} : { receiver }), args, ...meta }) as TsirExpr
  const lib = (model: string, args: readonly TsirExpr[], receiver: TsirExpr | null = null): TsirExpr =>
    ({ k: "libCall", model: model as never, receiver, args, ...meta }) as TsirExpr
  const codesOf = (body: readonly TsirStmt[]): readonly string[] => analyzeLocalMutation(syntheticProgram([{ name: "f", body }])).violations.map((v) => v.code)

  const RETAINING = [
    "x:es/Array#prototype.push",
    "x:es/Array#prototype.unshift",
    "x:es/Array#prototype.splice",
    "x:es/Array#prototype.fill",
    "x:es/ReadonlyArray#prototype.push",
    "x:es/Map#prototype.set",
    "x:es/Set#prototype.add",
    "x:es/ObjectConstructor#assign",
    "x:es/ObjectConstructor#defineProperty",
    "x:es/Reflect#set",
    "x:es/Function#prototype.call",
    "x:effect/Effect#runSync",
    "x:setTimeout",
  ]
  const KEEPING_NOTHING = [
    "x:es/Array#prototype.includes",
    "x:es/Array#prototype.indexOf",
    "x:es/Array#prototype.join",
    "x:es/String#prototype.startsWith",
    "x:es/String#prototype.indexOf",
    "x:es/Map#prototype.has",
    "x:es/Set#prototype.has",
    "x:es/Math#max",
    "x:es/NumberConstructor#isFinite",
    "x:es/NumberConstructor#isNaN",
    "x:es/JSON#stringify",
    "x:es/ObjectConstructor#keys",
    "x:es/ObjectConstructor#hasOwn",
    "x:es/ReadonlyArray#prototype.find",
    "x:es/ReadonlyArray#prototype.every",
    "x:es/Map#prototype.get",
  ]

  it.each(RETAINING)("%s hands its argument to a store: a later write is TSL-E300", (id) => {
    expect(codesOf([objLet, arrLet, { k: "expr", expr: ext(id) }, writeO])).toEqual(["TSL-E300"])
  })

  it.each(KEEPING_NOTHING)("control: %s keeps nothing: a later write is accepted", (id) => {
    expect(codesOf([objLet, arrLet, { k: "expr", expr: ext(id) }, writeO])).toEqual([])
  })

  it("a library call model follows the same rule", () => {
    expect(codesOf([objLet, arrLet, { k: "expr", expr: lib("lib:es/Array#prototype.push", [o], arr) }, writeO])).toEqual(["TSL-E300"])
    expect(codesOf([objLet, arrLet, { k: "expr", expr: lib("lib:es/Array#prototype.includes", [o], arr) }, writeO])).toEqual([])
    expect(codesOf([objLet, arrLet, { k: "expr", expr: lib("lib:es/Math#max", [{ k: "field", obj: o, name: "v", optionalChain: false, ...meta }]) }, writeO])).toEqual([])
    expect(codesOf([objLet, arrLet, { k: "expr", expr: lib("lib:unknown/Pkg#track", [o]) }, writeO])).toEqual(["TSL-E300"])
  })

  it("a call through a local function value is an unknown callee: its arguments escape", () => {
    const viaLocal: TsirExpr = { k: "call", callee: "l:f_cb" as never, args: [o], ...meta }
    expect(codesOf([objLet, { k: "expr", expr: viaLocal }, writeO])).toEqual(["TSL-E300"])
  })

  it("a primitive READ of a field chain escapes nothing", () => {
    const read: TsirExpr = { k: "field", obj: o, name: "v", optionalChain: false, ...meta }
    expect(codesOf([objLet, { k: "expr", expr: read }, writeO])).toEqual([])
  })

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("a retaining call in statement position %s escapes its argument", (_name, mk) => {
    expect(codesOf([objLet, arrLet, mk(ext("x:es/Array#prototype.push")), writeO])).toEqual(["TSL-E300"])
  })

  it.each(exprPositions.map(([name, mk]) => [name, mk] as const))("a retaining call in expression position %s escapes its argument", (_name, mk) => {
    expect(codesOf([objLet, arrLet, { k: "expr", expr: mk(ext("x:es/Array#prototype.push")) }, writeO])).toEqual(["TSL-E300"])
  })

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("control: a non-retaining call in statement position %s keeps the local mutable", (_name, mk) => {
    expect(codesOf([objLet, arrLet, mk(ext("x:es/Array#prototype.includes")), writeO])).toEqual([])
  })

  it.each(exprPositions.map(([name, mk]) => [name, mk] as const))("control: a non-retaining call in expression position %s keeps the local mutable", (_name, mk) => {
    expect(codesOf([objLet, arrLet, { k: "expr", expr: mk(ext("x:es/Array#prototype.includes")) }, writeO])).toEqual([])
  })

  it("a retaining call in the object of a NON-primitive field / index read still runs", () => {
    const push = ext("x:es/Array#prototype.push")
    const fieldOf = { k: "field", obj: push, name: "inner", optionalChain: false, type: REF, span } as TsirExpr
    const indexOf = { k: "index", arr: push, index: lit(0), type: REF, span } as TsirExpr
    const bind = (init: TsirExpr): TsirStmt => ({ k: "let", id: "l:f_x" as never, name: "x", type: REF, mutable: false, init })
    expect(codesOf([objLet, arrLet, bind(fieldOf), writeO])).toContain("TSL-E300")
    expect(codesOf([objLet, arrLet, bind(indexOf), writeO])).toContain("TSL-E300")
  })

  // User callees: retention comes from the callee's own escape facts, to a fixpoint.
  const callTo = (name: string, args: readonly TsirExpr[]): TsirStmt => ({ k: "expr", expr: { k: "call", callee: `v:input.ts#${name}` as never, args, ...meta } })
  const param = (fn: string, name: string, type: TsirType): TsirExpr => varOf(`l:${fn}_${name}`, type)
  const P2 = [{ name: "bag", type: ARR }, { name: "it", type: REF }]
  const violations = (fns: Parameters<typeof syntheticProgram>[0]) => analyzeLocalMutation(syntheticProgram(fns)).violations.map((v) => v.code)

  it("a mutually recursive pair retains the parameter when either side stores it", () => {
    const fns = [
      { name: "a", params: P2, body: [callTo("b", [param("a", "bag", ARR), param("a", "it", REF)])] },
      { name: "b", params: P2, body: [callTo("a", [param("b", "bag", ARR), param("b", "it", REF)]), { k: "expr", expr: ext("x:es/Array#prototype.push", [param("b", "it", REF)], param("b", "bag", ARR)) } as TsirStmt] },
      { name: "f", body: [objLet, arrLet, callTo("a", [arr, o]), writeO] },
    ]
    expect(violations(fns)).toEqual(["TSL-E300"])
  })

  it("a mutually recursive pair that only reads its parameter does not retain it", () => {
    const P1 = [{ name: "it", type: REF }]
    const fns = [
      { name: "a", params: P1, body: [callTo("b", [param("a", "it", REF)])] },
      { name: "b", params: P1, body: [callTo("a", [param("b", "it", REF)])] },
      { name: "f", body: [objLet, callTo("a", [o]), writeO] },
    ]
    expect(violations(fns)).toEqual([])
  })

  it("a callee that is not in the program keeps every argument", () => {
    expect(codesOf([objLet, callTo("missing", [o]), writeO])).toEqual(["TSL-E300"])
  })

  it("a parameter that escapes and is mutated in the same function is TSL-E300; mutated and moved out is not", () => {
    const P = [{ name: "o", type: REF }, { name: "bag", type: ARR }]
    const write: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: "l:f_o" as never }, name: "v" }, value: lit(1) }
    const store: TsirStmt = { k: "expr", expr: ext("x:es/Array#prototype.push", [param("f", "o", REF)], param("f", "bag", ARR)) }
    expect(analyzeLocalMutation(syntheticProgram([{ name: "f", params: P, body: [store, write] }])).violations.map((v) => v.code)).toEqual(["TSL-E300"])
    expect(analyzeLocalMutation(syntheticProgram([{ name: "f", params: P, body: [write, { k: "return", value: param("f", "o", REF) }] }])).violations).toEqual([])
  })
})
