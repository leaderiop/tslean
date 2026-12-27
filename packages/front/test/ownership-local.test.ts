import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { WRITERS, writerOf, type Writer } from "./support/writers.ts"
import { analyzeLocalMutation } from "../src/ownership/local.ts"
import { extractProgram } from "../src/extract.ts"
import { extractCached } from "./support/extract-cache.ts"
import type { Place, TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { blockHosts, exprPositions, meta, span, stmtPositions, syntheticProgram, lit } from "../../tsir/test/support/positions.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const OWNERSHIP_TSCONFIG = "packages/front/test/fixtures/ownership-local/tsconfig.json"

/** The fixture is lowered with `keepReceiverMutation`: these tests analyse the IR the
 * ownership passes will see once T-P3-08 wires them, and that IR contains the
 * receiver-mutating calls (`out.push(x)`, `m.set(k, v)`) the lowering refuses
 * for emission since T-P0-47 (TSL-E313). The assertions are unchanged. */
async function extractOwnershipFixture() {
  return extractCached(OWNERSHIP_TSCONFIG, repositoryRoot(), { keepReceiverMutation: true, reportOwnershipOnly: true })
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
    ({ k: "libCall", model: model as never, form: null, receiver, args, ...meta }) as TsirExpr
  const codesOf = (body: readonly TsirStmt[]): readonly string[] => analyzeLocalMutation(syntheticProgram([{ name: "f", body }])).violations.map((v) => v.code)

  const RETAINING = [
    // T-P0-49: the upsert members store their value argument (the old name list missed them).
    "x:es/Map#prototype.getOrInsert",
    "x:es/Map#prototype.getOrInsertComputed",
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

/** T-P0-49: the analysis reads the ONE writes fact of the catalogue
 * (`@ts-lean/tsir/builtins`, T-BLT-02): every writer row, instance or static, is
 * attributed to the operand it writes (the receiver, or a static's first
 * argument), for the live-iteration rule (E306), the escape rule (E300) and the
 * pending-parameter marks. The old last-segment name set (13 names, owner-blind)
 * missed `getOrInsert*`, the typed-array / Date / DataView / buffer writers and
 * every static, and treated a receiver-mutating call as no mutation at all. */
describe("every catalogue writer is attributed to its operand (T-P0-49)", () => {
  const ARR: TsirType = { k: "array", elem: { k: "num" }, readonly: false }
  const varOf = (id: string): TsirExpr => ({ k: "var", ref: id as never, type: ARR, span })
  const XS = "l:f_xs"
  const OTHER = "l:f_other"
  const arrayLet = (id: string): TsirStmt => ({ k: "let", id: id as never, name: id, type: ARR, mutable: false, init: { k: "array", items: [], type: ARR, span } })
  const idOf = (entry: Writer): string => entry.id
  /** A call of `entry` whose written operand is `operand`, as an ext call or a library call. */
  const callOn = (entry: Writer, operand: TsirExpr, kind: "extCall" | "libCall" = "extCall"): TsirExpr => {
    const id = idOf(entry)
    const args = entry.operand === "firstArg" ? [operand, lit(1)] : [lit(1)]
    if (kind === "libCall") return { k: "libCall", model: id.replace(/^x:/, "lib:") as never, form: null, receiver: entry.operand === "receiver" ? operand : null, args, ...meta }
    return { k: "extCall", ext: id as never, ...(entry.operand === "receiver" ? { receiver: operand } : {}), args, ...meta } as TsirExpr
  }
  const forOfXs = (inner: readonly TsirStmt[]): TsirStmt => ({ k: "forOf", binding: "l:f_y" as never, iterable: varOf(XS), body: inner, label: null })
  const codesOf = (body: readonly TsirStmt[], params: ReadonlyArray<{ name: string }> = []): readonly string[] =>
    analyzeLocalMutation(syntheticProgram([{ name: "f", params, body }])).violations.map((v) => v.code)
  const direct = WRITERS.filter((entry) => !entry.indirect)
  const label = (entry: Writer): string => idOf(entry)

  it("the local analysis keeps no member list of its own", () => {
    const source = readFileSync(new URL("../src/ownership/local.ts", import.meta.url), "utf8")
    expect(source).not.toMatch(/MUTATING_METHODS|RETAINING_METHODS/)
    expect(source).toMatch(/from "@ts-lean\/tsir\/builtins"/)
  })

  it.each(WRITERS.map((entry) => [label(entry), entry] as const))("%s on the iterated array inside its for-of is TSL-E306", (_label, entry) => {
    expect(codesOf([arrayLet(XS), forOfXs([{ k: "expr", expr: callOn(entry, varOf(XS)) }])])).toContain("TSL-E306")
    expect(codesOf([arrayLet(XS), forOfXs([{ k: "expr", expr: callOn(entry, varOf(XS), "libCall") }])])).toContain("TSL-E306")
  })

  it.each(direct.map((entry) => [label(entry), entry] as const))("control: %s on ANOTHER local inside the for-of is not a live-iteration mutation", (_label, entry) => {
    expect(codesOf([arrayLet(XS), arrayLet(OTHER), forOfXs([{ k: "expr", expr: callOn(entry, varOf(OTHER)) }])])).not.toContain("TSL-E306")
  })

  it("an indirect invocation cannot be attributed: TSL-E306 whatever it is called on", () => {
    for (const entry of WRITERS.filter((e) => e.indirect)) {
      expect(codesOf([arrayLet(XS), arrayLet(OTHER), forOfXs([{ k: "expr", expr: callOn(entry, varOf(OTHER)) }])]), label(entry)).toContain("TSL-E306")
    }
  })

  // `xs` escapes into a record before the call writes it: TSL-E300 (spec 007 §3 R-Escape).
  const escapeXs: TsirStmt = { k: "expr", expr: { k: "object", decl: "t:input.ts#Rec" as never, fields: [{ name: "inner", value: varOf(XS) }], type: { k: "ref", decl: "t:input.ts#Rec" as never }, span } }
  it.each(direct.map((entry) => [label(entry), entry] as const))("%s writing a local after it escaped is TSL-E300", (_label, entry) => {
    expect(codesOf([arrayLet(XS), escapeXs, { k: "expr", expr: callOn(entry, varOf(XS)) }])).toContain("TSL-E300")
  })

  it.each(direct.map((entry) => [label(entry), entry] as const))("%s writing a name bound to another value is TSL-E300", (_label, entry) => {
    const alias: TsirStmt = { k: "let", id: "l:f_alias" as never, name: "alias", type: ARR, mutable: false, init: varOf(XS) }
    expect(codesOf([arrayLet(XS), alias, { k: "expr", expr: callOn(entry, varOf("l:f_alias")) }])).toContain("TSL-E300")
  })

  it.each(direct.filter((e) => e.operand === "receiver").map((entry) => [label(entry), entry] as const))("control: %s on an owned, unescaped local builder is accepted", (_label, entry) => {
    expect(codesOf([arrayLet(XS), { k: "expr", expr: callOn(entry, varOf(XS)) }, { k: "return", value: varOf(XS) }])).toEqual([])
  })

  it.each(direct.map((entry) => [label(entry), entry] as const))("%s writing a parameter marks it pending", (_label, entry) => {
    const analysis = analyzeLocalMutation(syntheticProgram([{ name: "f", params: [{ name: "p" }], body: [{ k: "expr", expr: callOn(entry, varOf("l:f_p")) }] }]))
    expect(analysis.pendingParams.get("v:input.ts#f" as never)).toEqual(["l:f_p"])
  })

  // A writer that returns its operand aliases it through the result (`const y = xs.sort()`).
  const writeXs: TsirStmt = { k: "assign", target: { k: "index", base: { k: "local", local: XS as never }, index: lit(0) }, value: lit(9) }
  it.each(direct.filter((e) => e.returnsOperand && e.operand === "receiver").map((entry) => [label(entry), entry] as const))("%s returns its operand: binding the result aliases it, a later write is TSL-E300", (_label, entry) => {
    const call = { ...callOn(entry, varOf(XS)), type: ARR } as TsirExpr
    const bindY: TsirStmt = { k: "let", id: "l:f_y" as never, name: "y", type: ARR, mutable: false, init: call }
    expect(codesOf([arrayLet(XS), bindY, writeXs, { k: "return", value: varOf("l:f_y") }])).toEqual(["TSL-E300"])
    // Control: the statement drops the result, nothing aliases `xs`.
    expect(codesOf([arrayLet(XS), { k: "expr", expr: call }, writeXs, { k: "return", value: varOf(XS) }])).toEqual([])
  })

  it("control: a writer whose result is not its operand (`push` returns a length) aliases nothing", () => {
    const push = callOn(writerOf("Array", "push"), varOf(XS))
    const bindN: TsirStmt = { k: "let", id: "l:f_n" as never, name: "n", type: { k: "num" }, mutable: false, init: push }
    expect(codesOf([arrayLet(XS), bindN, writeXs, { k: "return", value: varOf(XS) }])).toEqual([])
  })

  it("a value written after its escape by several sites is one finding", () => {
    const push = callOn(writerOf("Array", "push"), varOf(XS))
    expect(codesOf([arrayLet(XS), escapeXs, { k: "expr", expr: push }, writeXs, { k: "expr", expr: push }])).toEqual(["TSL-E300"])
  })

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("a mutating call in statement position %s writes its operand (TSL-E300 after escape)", (_name, mk) => {
    const push = callOn(writerOf("Array", "push"), varOf(XS))
    expect(codesOf([arrayLet(XS), escapeXs, mk(push)])).toContain("TSL-E300")
  })

  it.each(exprPositions.map(([name, mk]) => [name, mk] as const))("a mutating call in expression position %s writes its operand (TSL-E300 after escape)", (_name, mk) => {
    const assign = callOn(writerOf("Reflect", "set"), varOf(XS))
    expect(codesOf([arrayLet(XS), escapeXs, { k: "expr", expr: mk(assign) }])).toContain("TSL-E300")
  })
})

/** T-P0-42: a write BELOW a root's own slots reaches a value the root holds by
 * reference; when another name (or code outside the function) holds that value
 * too, JavaScript shows the write through both (spec 007 §2, R-Escape). */
describe("mutation through a container that holds another name's value (T-P0-42)", () => {
  it.each(["viaWrap", "viaReassign", "viaUnknown"])("%s is TSL-E300", async (name) => {
    const { program, analysis } = await analyzed()
    expect(fnResult(program, analysis, name).violations.map((v) => v.code)).toEqual(["TSL-E300"])
  })

  it.each(["freshInner", "slotStore", "primitiveContainer"])("control: %s is accepted", async (name) => {
    const { program, analysis } = await analyzed()
    expect(fnResult(program, analysis, name).violations).toEqual([])
  })

  const REF: TsirType = { k: "ref", decl: "t:input.ts#Rec" as never }
  const ARR: TsirType = { k: "array", elem: REF, readonly: false }
  const varOf = (id: string, type: TsirType = REF): TsirExpr => ({ k: "var", ref: id as never, type, span })
  const obj = (fields: ReadonlyArray<{ name: string; value: TsirExpr }> = []): TsirExpr => ({ k: "object", decl: "t:input.ts#Rec" as never, fields, type: REF, span })
  const letOf = (id: string, init: TsirExpr, type: TsirType = REF): TsirStmt => ({ k: "let", id: id as never, name: id, type, mutable: true, init })
  const ITEM = "l:f_item"
  const W = "l:f_w"
  const place = (...names: string[]): Place => names.reduce<Place>((base, name) => ({ k: "field", base, name }), { k: "local", local: W as never })
  const deepWrite: TsirStmt = { k: "assign", target: place("inner", "n"), value: lit(5) }
  const slotWrite: TsirStmt = { k: "assign", target: place("inner"), value: obj() }
  const codesOf = (body: readonly TsirStmt[]): readonly string[] => analyzeLocalMutation(syntheticProgram([{ name: "f", body }])).violations.map((v) => v.code)
  const push = (receiver: TsirExpr, arg: TsirExpr): TsirExpr => ({ k: "extCall", ext: "x:es/Array#prototype.push" as never, receiver, args: [arg], ...meta })
  const fieldOf = (o: TsirExpr, name: string, type: TsirType = REF): TsirExpr => ({ k: "field", obj: o, name, optionalChain: false, type, span })

  it("a store into the container by initializer, place store, reassignment or retaining call, then a deep write: TSL-E300", () => {
    expect(codesOf([letOf(ITEM, obj()), letOf(W, obj([{ name: "inner", value: varOf(ITEM) }])), deepWrite])).toEqual(["TSL-E300"])
    expect(codesOf([letOf(ITEM, obj()), letOf(W, obj()), { k: "assign", target: place("inner"), value: varOf(ITEM) }, deepWrite])).toContain("TSL-E300")
    expect(codesOf([letOf(ITEM, obj()), letOf(W, obj()), { k: "assign", target: { k: "local", local: W as never }, value: obj([{ name: "inner", value: varOf(ITEM) }]) }, deepWrite])).toEqual(["TSL-E300"])
    const arr = "l:f_arr"
    const arrDeep: TsirStmt = { k: "assign", target: { k: "field", base: { k: "index", base: { k: "local", local: arr as never }, index: lit(0) }, name: "n" }, value: lit(5) }
    expect(codesOf([letOf(ITEM, obj()), letOf(arr, { k: "array", items: [], type: ARR, span }, ARR), { k: "expr", expr: push(varOf(arr, ARR), varOf(ITEM)) }, arrDeep])).toContain("TSL-E300")
  })

  it("a mutating call below the root's slots is a deep write; on the root's own slots it is not", () => {
    const withItem = [letOf(ITEM, obj()), letOf(W, obj([{ name: "inner", value: varOf(ITEM) }]))]
    expect(codesOf([...withItem, { k: "expr", expr: push(fieldOf(varOf(W), "inner", ARR), lit(1)) }])).toEqual(["TSL-E300"])
    expect(codesOf([...withItem, { k: "expr", expr: push(varOf(W, ARR), lit(1)) }, { k: "return", value: varOf(W) }])).toEqual([])
  })

  it("contents of unknown origin: a call result, a module constant", () => {
    const call: TsirExpr = { k: "call", callee: "v:input.ts#make" as never, args: [], type: REF, span }
    expect(codesOf([letOf(W, obj([{ name: "inner", value: call }])), deepWrite])).toEqual(["TSL-E300"])
    expect(codesOf([letOf(W, obj([{ name: "inner", value: varOf("v:input.ts#SHARED") }])), deepWrite])).toEqual(["TSL-E300"])
  })

  it("controls: fresh contents, a slot store, primitive contents, a self reference", () => {
    expect(codesOf([letOf(W, obj([{ name: "inner", value: obj() }])), deepWrite])).toEqual([])
    expect(codesOf([letOf(ITEM, obj()), letOf(W, obj([{ name: "inner", value: varOf(ITEM) }])), slotWrite])).toEqual([])
    expect(codesOf([letOf(ITEM, obj()), letOf(W, obj([{ name: "n", value: fieldOf(varOf(ITEM), "n", { k: "num" }) }])), deepWrite])).toEqual([])
  })

  it("a reassignment to a non-allocation makes the local not allocated", () => {
    const rebind: TsirStmt = { k: "assign", target: { k: "local", local: W as never }, value: varOf("l:f_p") }
    const write: TsirStmt = { k: "assign", target: place("n"), value: lit(1) }
    expect(analyzeLocalMutation(syntheticProgram([{ name: "f", params: [{ name: "p" }], body: [letOf(W, obj()), rebind, write] }])).violations.map((v) => v.code)).toEqual(["TSL-E300"])
    const fresh: TsirStmt = { k: "assign", target: { k: "local", local: W as never }, value: obj() }
    expect(codesOf([letOf(W, obj()), fresh, write])).toEqual([])
  })

  it.each(blockHosts.map(([name, host]) => [name, host] as const))("the deep write in block position %s is TSL-E300", (_name, host) => {
    expect(codesOf([letOf(ITEM, obj()), letOf(W, obj([{ name: "inner", value: varOf(ITEM) }])), host(deepWrite)])).toContain("TSL-E300")
  })

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("a deep mutating call in statement position %s is TSL-E300", (_name, mk) => {
    expect(codesOf([letOf(ITEM, obj()), letOf(W, obj([{ name: "inner", value: varOf(ITEM) }])), mk(push(fieldOf(varOf(W), "inner", ARR), lit(1)))])).toContain("TSL-E300")
  })

  it.each(exprPositions.map(([name, mk]) => [name, mk] as const))("a deep mutating call in expression position %s is TSL-E300", (_name, mk) => {
    expect(codesOf([letOf(ITEM, obj()), letOf(W, obj([{ name: "inner", value: varOf(ITEM) }])), { k: "expr", expr: mk(push(fieldOf(varOf(W), "inner", ARR), lit(1))) }])).toContain("TSL-E300")
  })

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("a retaining store into the container in statement position %s is seen", (_name, mk) => {
    const arr = "l:f_arr"
    const arrDeep: TsirStmt = { k: "assign", target: { k: "field", base: { k: "index", base: { k: "local", local: arr as never }, index: lit(0) }, name: "n" }, value: lit(5) }
    expect(codesOf([letOf(ITEM, obj()), letOf(arr, { k: "array", items: [], type: ARR, span }, ARR), mk(push(varOf(arr, ARR), varOf(ITEM))), arrDeep])).toContain("TSL-E300")
  })
})

/** A mutating call whose operand has no local root writes whatever flows into
 * the operand (`pick(item).push(1)`; T-P0-49 residual, closed with T-P0-43). */
describe("a mutating call through a call result", () => {
  const REF: TsirType = { k: "ref", decl: "t:input.ts#Rec" as never }
  const ARR: TsirType = { k: "array", elem: { k: "num" }, readonly: false }
  const item = (id: string): TsirExpr => ({ k: "var", ref: id as never, type: REF, span })
  const pickOf = (arg: TsirExpr): TsirExpr => ({ k: "call", callee: "v:input.ts#pick" as never, args: [arg], type: ARR, span })
  const pushOn = (operand: TsirExpr): TsirStmt => ({ k: "expr", expr: { k: "extCall", ext: "x:es/Array#prototype.push" as never, receiver: operand, args: [lit(1)], ...meta } })
  const letItem: TsirStmt = { k: "let", id: "l:f_item" as never, name: "item", type: REF, mutable: false, init: { k: "object", decl: "t:input.ts#Rec" as never, fields: [], type: REF, span } }

  it("writes the local that flows into it (TSL-E300: it escaped into the call) and marks a parameter pending", () => {
    expect(analyzeLocalMutation(syntheticProgram([{ name: "f", body: [letItem, pushOn(pickOf(item("l:f_item")))] }])).violations.map((v) => v.code)).toEqual(["TSL-E300"])
    const analysis = analyzeLocalMutation(syntheticProgram([{ name: "f", params: [{ name: "p" }], body: [pushOn(pickOf(item("l:f_p")))] }]))
    expect(analysis.pendingParams.get("v:input.ts#f" as never)).toEqual(["l:f_p"])
  })

  it("control: a fresh temporary operand writes nothing that another name holds", () => {
    const fresh: TsirExpr = { k: "array", items: [], type: ARR, span }
    expect(analyzeLocalMutation(syntheticProgram([{ name: "f", body: [letItem, pushOn(fresh)] }])).violations).toEqual([])
    // The corpus shape (`fixtures/apps/visible-fields.ts` `unionFields`): `[...new Set([...a, ...b])].sort()`.
    const spreadOf = (id: string): TsirExpr => ({ k: "array", items: [{ k: "spread", value: { k: "var", ref: id as never, type: ARR, span } }], type: ARR, span })
    const sortFresh: TsirStmt = { k: "return", value: { k: "extCall", ext: "x:es/Array#prototype.sort" as never, receiver: spreadOf("l:f_a"), args: [], type: ARR, span } }
    const analysis = analyzeLocalMutation(syntheticProgram([{ name: "f", params: [{ name: "a", type: ARR }], body: [sortFresh] }]))
    expect(analysis.violations).toEqual([])
    expect(analysis.pendingParams.size).toBe(0)
  })
})

/** Reviewer amendment to T-P0-43: a write through a function value's own
 * parameter writes the value the function is called with (an element of the
 * host's receiver, the receiver itself, anything a function value is handed),
 * which the caller still holds; the model passes the callback a value. Node:
 * `const inner = []; [inner].forEach((a) => { a.push(9) }); inner.length` is 1. */
describe("mutation through a function value's parameter (reviewer amendment to T-P0-43)", () => {
  const ARR: TsirType = { k: "array", elem: { k: "num" }, readonly: false }
  const ARR2: TsirType = { k: "array", elem: ARR, readonly: false }
  const v = (id: string, type: TsirType = ARR): TsirExpr => ({ k: "var", ref: id as never, type, span })
  const letInner: TsirStmt = { k: "let", id: "l:f_inner" as never, name: "inner", type: ARR, mutable: false, init: { k: "array", items: [], type: ARR, span } }
  const letAa: TsirStmt = { k: "let", id: "l:f_aa" as never, name: "aa", type: ARR2, mutable: false, init: { k: "array", items: [{ k: "item", value: v("l:f_inner") }] as never, type: ARR2, span } }
  const lambda = (body: readonly TsirStmt[]): TsirExpr =>
    ({ k: "lambda", params: [{ id: "l:f_a", name: "a", type: ARR }], body, captures: [], type: { k: "fn", params: [ARR], result: { k: "void" }, throws: null }, span }) as never
  const pushA: TsirStmt = { k: "expr", expr: { k: "extCall", ext: "x:es/Array#prototype.push" as never, receiver: v("l:f_a"), args: [lit(9)], ...meta } }
  const writeA: TsirStmt = { k: "assign", target: { k: "index", base: { k: "local", local: "l:f_a" as never }, index: lit(0) } as never, value: lit(9) }
  const assignA: TsirStmt = { k: "expr", expr: { k: "extCall", ext: "x:es/ObjectConstructor#assign" as never, args: [v("l:f_a"), { k: "array", items: [], type: ARR, span }], ...meta } }
  const forEach = (cb: TsirExpr): TsirStmt => ({ k: "expr", expr: { k: "extCall", ext: "x:es/Array#prototype.forEach" as never, receiver: v("l:f_aa", ARR2), args: [cb], ...meta } })
  const codes = (body: readonly TsirStmt[]): readonly string[] => analyzeLocalMutation(syntheticProgram([{ name: "f", body }])).violations.map((x) => x.code)

  it.each([["a mutating call", pushA], ["an element write", writeA], ["a static writing its first argument", assignA]] as const)("%s through a callback's parameter: TSL-E300", (_name, write) => {
    expect(codes([letInner, letAa, forEach(lambda([write]))])).toEqual(["TSL-E300"])
  })

  it("a function value not passed directly (called later with a local): TSL-E300", () => {
    const letF: TsirStmt = { k: "let", id: "l:f_g" as never, name: "g", type: { k: "fn", params: [ARR], result: { k: "void" }, throws: null }, mutable: false, init: lambda([pushA]) }
    const callG: TsirStmt = { k: "expr", expr: { k: "call", callee: "l:f_g" as never, args: [v("l:f_inner")], ...meta } }
    expect(codes([letInner, letF, callG])).toContain("TSL-E300")
  })

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("the write in statement position %s of the callback body: TSL-E300", (_name, mk) => {
    const inner = pushA.k === "expr" ? pushA.expr : lit(0)
    expect(codes([letInner, letAa, forEach(lambda([mk(inner)]))])).toContain("TSL-E300")
  })

  it("controls: a callback that only reads its parameter", () => {
    const readA: TsirStmt = { k: "expr", expr: { k: "field", obj: v("l:f_a"), name: "length", optionalChain: false, ...meta } as never }
    expect(codes([letInner, letAa, forEach(lambda([readA]))])).toEqual([])
  })
})

/** T-P0-44: an escape has a position. Spec 007 R-Escape refuses a mutation
 * that some escape of the root can PRECEDE: source order, plus the back-edge of
 * a repeated region (a loop's condition, body and update, a function value's
 * body) for a value that is not allocated afresh inside that region. A function
 * value's body runs at an unknown time after its creation. `return x` moves `x`
 * out, and a finalizer still runs after the move. */
describe("order-sensitive escape (T-P0-44)", () => {
  it.each(["buildThenPush", "freshPerIteration", "writeThenRebind", "deepWriteThenShare"])("%s: the escape follows the write, accepted", async (name) => {
    const { program, analysis } = await analyzed()
    expect(fnResult(program, analysis, name).violations).toEqual([])
  })

  it("a parameter mutated THEN stored is pending, not TSL-E300", async () => {
    const { program, analysis } = await analyzed()
    const result = fnResult(program, analysis, "paramMutatedThenStored")
    expect(result.violations).toEqual([])
    expect(result.pending).toEqual(["l:o", "l:result"])
  })

  it.each([
    ["bumpAll", ["l:xs"]],
    ["bumpGrid", ["l:grid"]],
  ] as const)("%s: an element write through a for-of binding is the parameter's interior, pending (decided with T-P3-05)", async (name, pending) => {
    const { program, analysis } = await analyzed()
    const result = fnResult(program, analysis, name)
    expect(result.violations).toEqual([])
    expect(result.pending).toEqual(pending)
    expect(result.ownership?.borrowedLocals).not.toContain(pending[0])
  })

  it.each(["writeThenPushInLoop", "elementPushedThenBumped", "elementBumpedThenPushed", "elementsPublishedThenBumped"])(
    "%s is TSL-E300",
    async (name) => {
      const { program, analysis } = await analyzed()
      expect(fnResult(program, analysis, name).violations.map((v) => v.code)).toEqual(["TSL-E300"])
    },
  )

  const REF: TsirType = { k: "ref", decl: "t:input.ts#Rec" as never }
  const ARR: TsirType = { k: "array", elem: REF, readonly: false }
  const FN: TsirType = { k: "fn", params: [], result: { k: "void" }, throws: null }
  const v = (id: string, type: TsirType = REF): TsirExpr => ({ k: "var", ref: id as never, type, span })
  const obj = (fields: ReadonlyArray<{ name: string; value: TsirExpr }> = []): TsirExpr => ({ k: "object", decl: "t:input.ts#Rec" as never, fields, type: REF, span })
  const O = "l:f_o"
  const BAG = "l:f_bag"
  const letO: TsirStmt = { k: "let", id: O as never, name: "o", type: REF, mutable: false, init: obj() }
  const letBag: TsirStmt = { k: "let", id: BAG as never, name: "bag", type: ARR, mutable: false, init: { k: "array", items: [], type: ARR, span } }
  const writeO: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: O as never }, name: "n" }, value: lit(1) }
  const pushTo = (receiver: string, arg: TsirExpr): TsirStmt => ({ k: "expr", expr: { k: "extCall", ext: "x:es/Array#prototype.push" as never, receiver: v(receiver, ARR), args: [arg], ...meta } })
  const pushO = pushTo(BAG, v(O))
  const whileLoop = (body: readonly TsirStmt[]): TsirStmt => ({ k: "loop", kind: "while", init: [], cond: lit(1), update: [], body, label: null })
  const lambdaStmt = (body: readonly TsirStmt[], captures: readonly string[]): TsirStmt => ({ k: "expr", expr: { k: "lambda", params: [], body, captures: captures as never, type: FN, span } })
  const codesOf = (body: readonly TsirStmt[], params: ReadonlyArray<{ name: string; type?: TsirType }> = []): readonly string[] =>
    analyzeLocalMutation(syntheticProgram([{ name: "f", params, body }])).violations.map((x) => x.code)

  it("source order: the write before the publication is accepted, after it refused", () => {
    expect(codesOf([letO, letBag, writeO, pushO, { k: "return", value: v(BAG, ARR) }])).toEqual([])
    expect(codesOf([letO, letBag, pushO, writeO, { k: "return", value: v(BAG, ARR) }])).toEqual(["TSL-E300"])
  })

  it.each([
    ["the body", (s: readonly TsirStmt[]): TsirStmt => whileLoop(s)],
    ["a for-of body", (s: readonly TsirStmt[]): TsirStmt => ({ k: "forOf", binding: "l:f_x" as never, iterable: v("l:f_xs", ARR), body: s, label: null })],
    ["a do-while body", (s: readonly TsirStmt[]): TsirStmt => ({ k: "loop", kind: "doWhile", init: [], cond: lit(1), update: [], body: s, label: null })],
  ] as const)("a loop back-edge in %s: the write runs after the previous iteration's publication", (_name, loop) => {
    expect(codesOf([letO, letBag, loop([writeO, pushO])], [{ name: "xs", type: ARR }])).toEqual(["TSL-E300"])
    // Allocation inside the body resets: every iteration writes a fresh value.
    expect(codesOf([letBag, loop([letO, writeO, pushO])], [{ name: "xs", type: ARR }])).toEqual([])
  })

  it("the loop's update and condition are in the repeated region; its init is not", () => {
    const forLoop = (init: readonly TsirStmt[], update: readonly TsirStmt[], body: readonly TsirStmt[]): TsirStmt => ({ k: "loop", kind: "for", init, cond: lit(1), update, body, label: null })
    expect(codesOf([letO, letBag, forLoop([], [pushO], [writeO])])).toEqual(["TSL-E300"])
    expect(codesOf([letO, letBag, forLoop([writeO], [], [pushO])])).toEqual([])
    const condPush: TsirStmt = { k: "loop", kind: "while", init: [], cond: { k: "eq", strict: true, negate: false, l: lit(1), r: (pushO as { expr: TsirExpr }).expr, ...meta }, update: [], body: [writeO], label: null }
    expect(codesOf([letO, letBag, condPush])).toEqual(["TSL-E300"])
  })

  it("a function value's body runs at an unknown time after its creation", () => {
    // The write inside the body can follow an escape that comes later in source order.
    expect(codesOf([letO, letBag, lambdaStmt([writeO], [O]), pushO])).toEqual(["TSL-E300"])
    // Even with an incomplete capture list (defence in depth).
    expect(codesOf([letO, letBag, lambdaStmt([writeO], []), pushO])).toEqual(["TSL-E300"])
    // An escape inside the body can precede any write after the creation...
    expect(codesOf([letO, letBag, lambdaStmt([pushO], []), writeO])).toEqual(["TSL-E300"])
    // ... but not a write before the creation.
    const track: TsirStmt = { k: "expr", expr: { k: "extCall", ext: "x:pkg/Telemetry#track" as never, args: [v(O)], ...meta } }
    expect(codesOf([letO, writeO, lambdaStmt([track], [O])])).toEqual([])
    expect(codesOf([letO, lambdaStmt([track], [O]), writeO])).toEqual(["TSL-E300"])
    // A value allocated inside the body is fresh on every call.
    expect(codesOf([lambdaStmt([letO, writeO, track], [])])).toEqual([])
    expect(codesOf([lambdaStmt([letO, track, writeO], [])])).toEqual(["TSL-E300"])
    // A write to a captured container in the body follows the capture.
    expect(codesOf([letBag, lambdaStmt([letO, pushO], [BAG])])).toEqual(["TSL-E300"])
  })

  it("a rebinding or a container store orders like an escape", () => {
    const P = "l:f_p"
    const rebind: TsirStmt = { k: "assign", target: { k: "local", local: O as never }, value: v(P) }
    expect(codesOf([letO, writeO, rebind], [{ name: "p" }])).toEqual([])
    expect(codesOf([letO, rebind, writeO], [{ name: "p" }])).toEqual(["TSL-E300"])
    expect(codesOf([letO, whileLoop([writeO, rebind])], [{ name: "p" }])).toEqual(["TSL-E300"])
    const W = "l:f_w"
    const letW: TsirStmt = { k: "let", id: W as never, name: "w", type: REF, mutable: false, init: obj([{ name: "inner", value: obj() }]) }
    const deep: TsirStmt = { k: "assign", target: { k: "field", base: { k: "field", base: { k: "local", local: W as never }, name: "inner" }, name: "n" }, value: lit(5) }
    const share: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: W as never }, name: "inner" }, value: v(P) }
    expect(codesOf([letW, deep, share], [{ name: "p" }])).toEqual([])
    expect(codesOf([letW, share, deep], [{ name: "p" }])).toEqual(["TSL-E300"])
    expect(codesOf([letW, whileLoop([deep, share])], [{ name: "p" }])).toEqual(["TSL-E300"])
  })

  it("a writer that returns its operand aliases it when it returns, not before its own write", () => {
    const XS = "l:f_xs"
    const NUMS: TsirType = { k: "array", elem: { k: "num" }, readonly: false }
    const letXs: TsirStmt = { k: "let", id: XS as never, name: "xs", type: NUMS, mutable: false, init: { k: "array", items: [], type: NUMS, span } }
    const sort: TsirExpr = { k: "extCall", ext: "x:es/Array#prototype.sort" as never, receiver: v(XS, NUMS), args: [], type: NUMS, span }
    const bindY: TsirStmt = { k: "let", id: "l:f_y" as never, name: "y", type: NUMS, mutable: false, init: sort }
    expect(codesOf([letXs, bindY, { k: "return", value: v("l:f_y", NUMS) }])).toEqual([])
    const writeXs: TsirStmt = { k: "assign", target: { k: "index", base: { k: "local", local: XS as never }, index: lit(0) }, value: lit(9) }
    expect(codesOf([letXs, bindY, writeXs, { k: "return", value: v("l:f_y", NUMS) }])).toEqual(["TSL-E300"])
  })

  it("an element published through a for-of binding is the iterated root's escape", () => {
    const XS = "l:f_xs"
    const letXs: TsirStmt = { k: "let", id: XS as never, name: "xs", type: ARR, mutable: false, init: { k: "array", items: [{ k: "item", value: obj() }], type: ARR, span } }
    const publish: TsirStmt = { k: "forOf", binding: "l:f_it" as never, iterable: v(XS, ARR), body: [pushTo(BAG, v("l:f_it"))], label: null }
    const deepXs: TsirStmt = { k: "assign", target: { k: "field", base: { k: "index", base: { k: "local", local: XS as never }, index: lit(0) }, name: "n" }, value: lit(1) }
    expect(codesOf([letBag, letXs, publish, deepXs])).toEqual(["TSL-E300"])
    expect(codesOf([letBag, letXs, deepXs, publish, { k: "return", value: v(BAG, ARR) }])).toEqual([])
    // Iterating a copy or a view publishes the same elements.
    const copy: TsirExpr = { k: "extCall", ext: "x:es/Array#prototype.slice" as never, receiver: v(XS, ARR), args: [], type: ARR, span }
    const viaCopy: TsirStmt = { k: "forOf", binding: "l:f_it" as never, iterable: copy, body: [pushTo(BAG, v("l:f_it"))], label: null }
    expect(codesOf([letBag, letXs, viaCopy, deepXs])).toEqual(["TSL-E300"])
    // A parameter whose element a callee publishes is retained by the callee.
    const keeper = { name: "keep", params: [{ name: "xs", type: ARR }, { name: "bag", type: ARR }], body: [{ k: "forOf", binding: "l:keep_it" as never, iterable: v("l:keep_xs", ARR), body: [pushTo("l:keep_bag", v("l:keep_it"))], label: null }] as TsirStmt[] }
    const caller = { name: "f", body: [letBag, letXs, { k: "expr", expr: { k: "call", callee: "v:input.ts#keep" as never, args: [v(XS, ARR), v(BAG, ARR)], ...meta } } as TsirStmt, deepXs] }
    expect(analyzeLocalMutation(syntheticProgram([keeper, caller])).violations.filter((x) => x.decl === "v:input.ts#f").map((x) => x.code)).toEqual(["TSL-E300"])
  })

  it("an element write through a binding of a non-local iterable, or of a local array holding one value twice, stays TSL-E300", () => {
    const write = (binding: string): TsirStmt => ({ k: "assign", target: { k: "field", base: { k: "local", local: binding as never }, name: "n" }, value: lit(1) })
    const call: TsirExpr = { k: "call", callee: "v:input.ts#make" as never, args: [], type: ARR, span }
    expect(codesOf([{ k: "forOf", binding: "l:f_it" as never, iterable: call, body: [write("l:f_it")], label: null }])).toEqual(["TSL-E300"])
    // A local array whose elements may be one value (T-P0-63 accepts one of fresh elements, its D2).
    const letXs: TsirStmt = { k: "let", id: "l:f_xs" as never, name: "xs", type: ARR, mutable: false, init: { k: "array", items: [{ k: "item", value: obj() }], type: ARR, span } }
    const twice: TsirStmt = { k: "expr", expr: { k: "extCall", ext: "x:es/Array#prototype.push" as never, receiver: v("l:f_xs", ARR), args: [{ k: "index", arr: v("l:f_xs", ARR), index: lit(0), type: REF, span }], ...meta } }
    expect(codesOf([letXs, twice, { k: "forOf", binding: "l:f_it" as never, iterable: v("l:f_xs", ARR), body: [write("l:f_it")], label: null }])).toEqual(["TSL-E300"])
    // A binding rebound inside the body no longer names the element.
    const rebound: TsirStmt = { k: "assign", target: { k: "local", local: "l:f_it" as never }, value: v("l:f_q") }
    const analysis = analyzeLocalMutation(syntheticProgram([{ name: "f", params: [{ name: "xs", type: ARR }, { name: "q" }], body: [{ k: "forOf", binding: "l:f_it" as never, iterable: v("l:f_xs", ARR), body: [rebound, write("l:f_it")], label: null }] }]))
    expect(analysis.violations.map((x) => x.code)).toEqual(["TSL-E300"])
  })

  it("an element write through a binding of a parameter's field is the parameter's, pending", () => {
    const P = "l:f_p"
    const items: TsirExpr = { k: "field", obj: v(P), name: "items", optionalChain: false, type: ARR, span }
    const write: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: "l:f_it" as never }, name: "n" }, value: lit(1) }
    const analysis = analyzeLocalMutation(syntheticProgram([{ name: "f", params: [{ name: "p" }], body: [{ k: "forOf", binding: "l:f_it" as never, iterable: items, body: [write], label: null }] }]))
    expect(analysis.violations).toEqual([])
    expect(analysis.pendingParams.get("v:input.ts#f" as never)).toEqual([P])
  })

  it("a finalizer runs after the move: TSL-E300 inside it, not after the try", () => {
    const tryFinally = (body: readonly TsirStmt[], finalizer: readonly TsirStmt[]): TsirStmt => ({ k: "try", body, catchBinding: null, handler: null, finalizer })
    const ret: TsirStmt = { k: "return", value: v(O) }
    expect(codesOf([letO, tryFinally([ret], [writeO])])).toEqual(["TSL-E300"])
    expect(codesOf([letO, { k: "try", body: [], catchBinding: null, handler: [ret], finalizer: [writeO] }])).toEqual(["TSL-E300"])
    // A return inside a function value does not run the enclosing finalizer.
    expect(codesOf([letO, tryFinally([{ k: "expr", expr: { k: "lambda", params: [], body: [{ k: "return", value: obj() }], captures: [], type: FN, span } }], [writeO]), ret])).toEqual([])
    // A parameter moved out and written by the finalizer: refused, and pending (never borrowed).
    const writeP: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: "l:f_p" as never }, name: "n" }, value: lit(1) }
    const moved = analyzeLocalMutation(syntheticProgram([{ name: "f", params: [{ name: "p" }], body: [tryFinally([{ k: "return", value: v("l:f_p") }], [writeP])] }]))
    expect(moved.violations.map((x) => x.code)).toEqual(["TSL-E300"])
    expect(moved.pendingParams.get("v:input.ts#f" as never)).toEqual(["l:f_p"])
    expect(moved.ownershipByFn.get("v:input.ts#f" as never)?.borrowedLocals).toEqual([])
    // Without a finalizer nothing runs after the return.
    expect(codesOf([letO, { k: "if", cond: lit(1), then: [ret], else: [] }, writeO, ret])).toEqual([])
  })

  it("a write through a catch binding writes the thrown value: TSL-E300", () => {
    const E = "l:f_e"
    const writeE: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: E as never }, name: "n" }, value: lit(1) }
    expect(codesOf([letO, { k: "try", body: [{ k: "throw", value: v(O) }], catchBinding: E as never, handler: [writeE], finalizer: null }, { k: "return", value: v(O) }])).toEqual(["TSL-E300"])
  })
})

/** Found while making escape order-sensitive (T-P0-44): values a local HOLDS
 * reach other names without the local itself being stored — through a kept
 * built-in result (`xs.find(p)`, `xs.slice()`), a callback's parameter, a part of
 * a call result, or two slots of the local holding one value (`w.b = w.a`,
 * `fill`, `copyWithin`). A write below the local's slots is then seen by the
 * other holder (Node: `const xs = [{ n: 0 }]; const e = xs.find(() => true);
 * xs[0].n = 5; e.n` is 5). A write into the local's own slots is not. */
describe("interior aliases of a held value (T-P0-44)", () => {
  const REF: TsirType = { k: "ref", decl: "t:input.ts#Rec" as never }
  const ARR: TsirType = { k: "array", elem: REF, readonly: false }
  const FN: TsirType = { k: "fn", params: [REF], result: { k: "void" }, throws: null }
  const v = (id: string, type: TsirType = REF): TsirExpr => ({ k: "var", ref: id as never, type, span })
  const obj = (fields: ReadonlyArray<{ name: string; value: TsirExpr }> = []): TsirExpr => ({ k: "object", decl: "t:input.ts#Rec" as never, fields, type: REF, span })
  const XS = "l:f_xs"
  const BAG = "l:f_bag"
  const letXs: TsirStmt = { k: "let", id: XS as never, name: "xs", type: ARR, mutable: false, init: { k: "array", items: [{ k: "item", value: obj() }, { k: "item", value: obj() }], type: ARR, span } }
  const letOf = (id: string, init: TsirExpr, type: TsirType = REF): TsirStmt => ({ k: "let", id: id as never, name: id, type, mutable: false, init })
  const ext = (id: string, receiver: TsirExpr, args: readonly TsirExpr[], type: TsirType = REF): TsirExpr => ({ k: "extCall", ext: id as never, receiver, args, type, span }) as TsirExpr
  const deepXs: TsirStmt = { k: "assign", target: { k: "field", base: { k: "index", base: { k: "local", local: XS as never }, index: lit(0) }, name: "n" }, value: lit(5) }
  const slotXs: TsirStmt = { k: "assign", target: { k: "index", base: { k: "local", local: XS as never }, index: lit(0) }, value: obj() }
  const ret = (id: string, type: TsirType = REF): TsirStmt => ({ k: "return", value: v(id, type) })
  const codesOf = (body: readonly TsirStmt[]): readonly string[] =>
    analyzeLocalMutation(syntheticProgram([{ name: "f", params: [{ name: "bag", type: ARR }], body }])).violations.map((x) => x.code)
  const pushBag = (value: TsirExpr): TsirStmt => ({ k: "expr", expr: ext("x:es/Array#prototype.push", v(BAG, ARR), [value], { k: "num" }) })
  const truthy: TsirExpr = { k: "lambda", params: [{ id: "l:f_x" as never, name: "x", type: REF }], body: lit(1), captures: [], type: FN, span }

  it("a kept built-in result that may hold the receiver's values: a later deep write is TSL-E300", () => {
    const e = "l:f_e"
    expect(codesOf([letXs, letOf(e, ext("x:es/Array#prototype.find", v(XS, ARR), [truthy])), deepXs, ret(e)])).toEqual(["TSL-E300"])
    const ys = "l:f_ys"
    expect(codesOf([letXs, letOf(ys, ext("x:es/Array#prototype.slice", v(XS, ARR), [], ARR), ARR), deepXs, ret(ys, ARR)])).toEqual(["TSL-E300"])
    // Controls: the write is into the receiver's own slots, or comes first, or the result is dropped.
    expect(codesOf([letXs, letOf(ys, ext("x:es/Array#prototype.slice", v(XS, ARR), [], ARR), ARR), slotXs, ret(ys, ARR)])).toEqual([])
    expect(codesOf([letXs, deepXs, letOf(ys, ext("x:es/Array#prototype.slice", v(XS, ARR), [], ARR), ARR), ret(ys, ARR)])).toEqual([])
    expect(codesOf([letXs, { k: "expr", expr: ext("x:es/Array#prototype.slice", v(XS, ARR), [], ARR) }, deepXs, ret(XS, ARR)])).toEqual([])
  })

  it("a part of a call result is kept with whatever the result may alias", () => {
    const first: TsirExpr = { k: "index", arr: ext("x:es/Array#prototype.slice", v(XS, ARR), [], ARR), index: lit(0), type: REF, span }
    expect(codesOf([letXs, letOf("l:f_e", first), deepXs, ret("l:f_e")])).toEqual(["TSL-E300"])
    const pick: TsirExpr = { k: "field", obj: { k: "call", callee: "v:input.ts#pick" as never, args: [v(XS, ARR)], type: REF, span }, name: "inner", optionalChain: false, type: REF, span }
    expect(codesOf([letXs, letOf("l:f_e", pick), deepXs, ret("l:f_e")])).toEqual(["TSL-E300"])
  })

  it("a callback's parameter names the receiver's values: its escape is theirs", () => {
    const keep: TsirExpr = { k: "lambda", params: [{ id: "l:f_x" as never, name: "x", type: REF }], body: [pushBag(v("l:f_x"))], captures: [BAG as never], type: FN, span }
    const forEach = (cb: TsirExpr): TsirStmt => ({ k: "expr", expr: ext("x:es/Array#prototype.forEach", v(XS, ARR), [cb], { k: "void" }) })
    expect(codesOf([letXs, forEach(keep), deepXs, ret(XS, ARR)])).toEqual(["TSL-E300"])
    // A function value that is not a literal may keep any of them.
    expect(codesOf([letXs, forEach(v("v:input.ts#keep", FN)), deepXs, ret(XS, ARR)])).toEqual(["TSL-E300"])
    // Controls: a callback that keeps nothing; a write into the receiver's own slots.
    expect(codesOf([letXs, forEach(truthy), deepXs, ret(XS, ARR)])).toEqual([])
    expect(codesOf([letXs, forEach(keep), slotXs, ret(XS, ARR)])).toEqual([])
  })

  it("two slots holding one value: a self store, fill, copyWithin", () => {
    const W = "l:f_w"
    const letW = letOf(W, obj([{ name: "a", value: obj() }, { name: "b", value: obj() }]))
    const aOfW: TsirExpr = { k: "field", obj: v(W), name: "a", optionalChain: false, type: REF, span }
    const selfStore: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: W as never }, name: "b" }, value: aOfW }
    const deepW: TsirStmt = { k: "assign", target: { k: "field", base: { k: "field", base: { k: "local", local: W as never }, name: "a" }, name: "n" }, value: lit(5) }
    expect(codesOf([letW, selfStore, deepW, ret(W)])).toEqual(["TSL-E300"])
    expect(codesOf([letXs, { k: "expr", expr: ext("x:es/Array#prototype.push", v(XS, ARR), [{ k: "index", arr: v(XS, ARR), index: lit(0), type: REF, span }], { k: "num" }) }, deepXs, ret(XS, ARR)])).toEqual(["TSL-E300"])
    expect(codesOf([letXs, { k: "expr", expr: ext("x:es/Array#prototype.fill", v(XS, ARR), [obj()], ARR) }, deepXs, ret(XS, ARR)])).toEqual(["TSL-E300"])
    expect(codesOf([letXs, { k: "expr", expr: ext("x:es/Array#prototype.copyWithin", v(XS, ARR), [lit(0), lit(1)], ARR) }, deepXs, ret(XS, ARR)])).toEqual(["TSL-E300"])
    // Controls: the deep write comes first; a fresh value into one slot.
    expect(codesOf([letW, deepW, selfStore, ret(W)])).toEqual([])
    expect(codesOf([letXs, { k: "expr", expr: ext("x:es/Array#prototype.push", v(XS, ARR), [obj()], { k: "num" }) }, deepXs, ret(XS, ARR)])).toEqual([])
  })

  // Reviewer of T-P0-44: an iterator (`xs.values()`, `m.keys()`, `s.entries()`)
  // is a LIVE view of its receiver's storage, not a copy of its values. Node:
  // `const xs = [1, 2]; const it = xs.values(); xs[0] = 9; [...it]` is [9, 2];
  // `const m = new Map([["a", 1]]); for (const k of m.keys()) m.set(k + "x", 1)`
  // visits the new keys (the model iterates a snapshot).
  it("a kept live view observes a write into the receiver's own slots: TSL-E300", () => {
    const it = "l:f_it"
    const view = (member: string, receiver: string = XS, type: TsirType = ARR): TsirExpr => ext(`x:es/Array#prototype.${member}`, v(receiver, type), [], { k: "ref", decl: "t:es#ArrayIterator" as never })
    for (const member of ["values", "keys", "entries"]) {
      expect(codesOf([letXs, letOf(it, view(member)), slotXs, ret(it)]), member).toEqual(["TSL-E300"])
    }
    const M = "l:f_m"
    const MAP: TsirType = { k: "map", key: { k: "str" }, value: REF } as TsirType
    const letM = letOf(M, { k: "libCall", model: "lib:es/Map#constructor" as never, form: "Map.new", receiver: null, args: [], type: MAP, span } as TsirExpr, MAP)
    const setM: TsirStmt = { k: "expr", expr: ext("x:es/Map#prototype.set", v(M, MAP), [lit(1), obj()], MAP) }
    expect(codesOf([letM, letOf(it, ext("x:es/Map#prototype.keys", v(M, MAP), [], REF)), setM, ret(it)])).toEqual(["TSL-E300"])
    // `valueOf` returns an object receiver itself.
    expect(codesOf([letXs, letOf(it, ext("x:es/Array#prototype.valueOf", v(XS, ARR), [], ARR), ARR), slotXs, ret(it, ARR)])).toEqual(["TSL-E300"])
    // Controls: a copy is not live; a write before the view.
    expect(codesOf([letXs, letOf(it, ext("x:es/Array#prototype.slice", v(XS, ARR), [], ARR), ARR), slotXs, ret(it, ARR)])).toEqual([])
    expect(codesOf([letXs, slotXs, letOf(it, view("values")), ret(it)])).toEqual([])
  })

  // Reviewer of T-P0-44: a parameter rebound to another name's value no longer
  // names the caller's argument. Node: `const f = (o, p) => { o = p; o.n = 1 };
  // const a = { n: 0 }; f({ n: 5 }, a); a.n` is 1, while the backward function
  // would update the fresh first argument (pending `o`) and leave `a` alone.
  it("a write through a parameter rebound to another value: TSL-E300, directly or through a for-of binding", () => {
    const O = "l:f_o"
    const P = "l:f_p"
    const rebindO: TsirStmt = { k: "assign", target: { k: "local", local: O as never }, value: v(P) }
    const writeO: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: O as never }, name: "n" }, value: lit(1) }
    const run = (body: readonly TsirStmt[], params: ReadonlyArray<{ name: string; type?: TsirType }>) => analyzeLocalMutation(syntheticProgram([{ name: "f", params, body }]))
    expect(run([rebindO, writeO], [{ name: "o" }, { name: "p" }]).violations.map((x) => x.code)).toEqual(["TSL-E300"])
    const rebindXs: TsirStmt = { k: "assign", target: { k: "local", local: "l:f_xs" as never }, value: v("l:f_ys", ARR) }
    const bump: TsirStmt = { k: "forOf", binding: "l:f_it" as never, iterable: v("l:f_xs", ARR), body: [{ k: "assign", target: { k: "field", base: { k: "local", local: "l:f_it" as never }, name: "n" }, value: lit(1) }], label: null }
    expect(run([rebindXs, bump], [{ name: "xs", type: ARR }, { name: "ys", type: ARR }]).violations.map((x) => x.code)).toEqual(["TSL-E300"])
    // Controls: the rebinding follows the write; a rebinding in a loop precedes the next pass.
    const after = run([writeO, rebindO], [{ name: "o" }, { name: "p" }])
    expect(after.violations).toEqual([])
    expect(after.pendingParams.get("v:input.ts#f" as never)).toEqual([O])
    expect(run([{ k: "loop", kind: "while", init: [], cond: lit(1), update: [], body: [writeO, rebindO], label: null }], [{ name: "o" }, { name: "p" }]).violations.map((x) => x.code)).toEqual(["TSL-E300"])
  })

  /** T-P3-16: a whole-parameter reassignment to an ALLOCATION is a rebinding too. After it the parameter names the
   * fresh value, so a write no longer reaches the caller's argument, or reaches only the part the rebuild kept while a
   * backward function would hand back the whole rebuilt value (Node: `function reset(p) { p = { n: 0 }; p.n = 1 }`,
   * `const a = { n: 5 }; reset(a); a.n` is 5). Refused, and the parameter is not pending for that write. */
  it("a write through a parameter reassigned to an allocation: TSL-E300, and the parameter is not pending (T-P3-16)", () => {
    const P = "l:f_p"
    const INNER: TsirType = { k: "ref", decl: "t:input.ts#Inner" as never }
    const asP = (value: TsirExpr): TsirStmt => ({ k: "assign", target: { k: "local", local: P as never }, value })
    const writeP: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: P as never }, name: "n" }, value: lit(1) }
    const writeInner: TsirStmt = { k: "assign", target: { k: "field", base: { k: "field", base: { k: "local", local: P as never }, name: "inner" }, name: "n" }, value: lit(1) }
    const innerOfP: TsirExpr = { k: "field", obj: v(P), name: "inner", optionalChain: false, type: INNER, span }
    const run = (body: readonly TsirStmt[], params: ReadonlyArray<{ name: string; type?: TsirType }> = [{ name: "p" }]) => {
      const analysis = analyzeLocalMutation(syntheticProgram([{ name: "f", params, body }]))
      return { codes: analysis.violations.map((x) => x.code), pending: analysis.pendingParams.get("v:input.ts#f" as never) ?? [] }
    }
    const refused = { codes: ["TSL-E300"], pending: [] }
    // 1. `p = { n: 0 }; p.n = 1`: the write is to a fresh object, the caller's argument is untouched in JS.
    expect(run([asP(obj([{ name: "n", value: lit(0) }])), writeP])).toEqual(refused)
    // 2. a rebuild that keeps part of the argument: the deep write reaches the caller's `a.inner`, but the
    //    backward function would hand back the rebuilt object.
    expect(run([asP(obj([{ name: "inner", value: innerOfP }, { name: "tag", value: lit(0) }])), writeInner])).toEqual(refused)
    expect(run([asP(obj([{ name: "inner", value: innerOfP }])), writeInner])).toEqual(refused)
    expect(run([asP({ k: "spreadUpdate", base: v(P), fields: [], type: REF, span }), writeInner])).toEqual(refused)
    // 3. `p = []; p.push(1)` (a mutating built-in, kept at the analysis level as under `keepReceiverMutation`).
    const pushP: TsirStmt = { k: "expr", expr: ext("x:es/Array#prototype.push", v(P, ARR), [obj()], { k: "num" }) }
    expect(run([asP({ k: "array", items: [], type: ARR, span }), pushP], [{ name: "p", type: ARR }])).toEqual(refused)
    // 4. through a `for...of` binding over the parameter.
    const bump: TsirStmt = { k: "forOf", binding: "l:f_it" as never, iterable: v(P, ARR), body: [{ k: "assign", target: { k: "field", base: { k: "local", local: "l:f_it" as never }, name: "n" }, value: lit(1) }], label: null }
    expect(run([asP({ k: "array", items: [{ k: "item", value: obj() }], type: ARR, span }), bump], [{ name: "p", type: ARR }])).toEqual(refused)
    // Controls: the reassignment follows the write (accepted, pending); inside a loop it precedes the next pass;
    // in the other arm of an `if` it never precedes the write (T-P0-63 arm exclusivity).
    const fresh = asP(obj([{ name: "n", value: lit(0) }]))
    expect(run([writeP, fresh])).toEqual({ codes: [], pending: [P] })
    expect(run([{ k: "loop", kind: "while", init: [], cond: lit(1), update: [], body: [writeP, fresh], label: null }]).codes).toEqual(["TSL-E300"])
    expect(run([{ k: "if", cond: lit(1), then: [fresh], else: [writeP] }])).toEqual({ codes: [], pending: [P] })
    // Control: a `let` local reassigned to an allocation stays owned and writable (T-P0-44 / T-P0-63).
    const O = "l:f_o"
    const letO: TsirStmt = { k: "let", id: O as never, name: "o", type: REF, mutable: true, init: obj([{ name: "n", value: lit(0) }]) }
    const asO: TsirStmt = { k: "assign", target: { k: "local", local: O as never }, value: obj([{ name: "n", value: lit(2) }]) }
    const writeO: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: O as never }, name: "n" }, value: lit(1) }
    expect(run([letO, asO, writeO, ret(O)], [])).toEqual({ codes: [], pending: [] })
  })

  it("a for-of over a live view of a local is live iteration: TSL-E306 for a structural write of the receiver", () => {
    const loop = (iterable: TsirExpr, body: readonly TsirStmt[]): TsirStmt => ({ k: "forOf", binding: "l:f_x" as never, iterable, body, label: null })
    const values = ext("x:es/Array#prototype.values", v(XS, ARR), [], { k: "ref", decl: "t:es#ArrayIterator" as never })
    const pushXs: TsirStmt = { k: "expr", expr: ext("x:es/Array#prototype.push", v(XS, ARR), [obj()], { k: "num" }) }
    const analysis = (body: readonly TsirStmt[]) => analyzeLocalMutation(syntheticProgram([{ name: "f", params: [{ name: "bag", type: ARR }], body }])).violations.map((x) => x.code)
    expect(analysis([letXs, loop(values, [pushXs]), ret(XS, ARR)])).toContain("TSL-E306")
    expect(analysis([letXs, loop(values, [slotXs]), ret(XS, ARR)])).toContain("TSL-E306")
    // Control: the loop consumes the view; a write after the loop is not observed by it.
    expect(analysis([letXs, loop(values, []), pushXs, ret(XS, ARR)])).toEqual([])
  })
})

/** T-SRC-04: "locally allocated" is `isFreshStorage` (`value-sources.ts`), not a hand-listed set of node kinds. Each
 * shape below was refused with TSL-E300 only because the old allocation predicate did not list it (a conditional, a cast, a logical
 * expression, a fresh-container result of a library call, a returns-the-operand mutator over a fresh operand); each
 * fails on `main` and passes here. Extracted with `keepReceiverMutation` (production still refuses a receiver mutation
 * on a local at TSL-E313; the ownership passes are exercised on the IR they will see). */
describe("T-SRC-04 locally allocated is fresh storage (TSL-E300)", () => {
  const FRESH_SHAPES = "packages/front/test/fixtures/fresh-shapes/tsconfig.json"
  let cached: ReturnType<typeof extractProgram> | undefined
  const extractedFreshShapes = () => (cached ??= extractProgram(FRESH_SHAPES, { repoRoot: repositoryRoot(), keepReceiverMutation: true }))
  const outcomeOf = async (name: string) => (await extractedFreshShapes()).outcomes.find((o) => o.decl === `v:packages/front/test/fixtures/fresh-shapes/input.ts#${name}`)

  const ADMITTED: ReadonlyArray<readonly [string, string]> = [
    ["const t = c ? [] : []; t.push(1)", "condFresh"],
    ["const t = xs.slice(); t.push(1)", "sliceFresh"],
    ["const t = [1, 2] as number[]; t.push(3)", "castFresh"],
    ["const t = xs.slice() || [1]; t.push(2)", "logicFresh"],
    ["const t = a.concat(b); t.push(1)", "concatFresh"],
    ["const t = xs.map((x) => x + 1); t.push(1)", "mapFresh"],
    ["const t = [3, 1, 2].sort(); t.push(4)", "sortFresh"],
    ["t = c ? [] : [1]; t.push(2) (every reaching definition allocates)", "reassignFresh"],
    ["const o = { ...(t ? { a: 1 } : {}) }; t.push(1) (a `when` test is read, not stored)", "whenTestRead"],
  ]
  for (const [shape, name] of ADMITTED) {
    it(`admits ${shape} (T-SRC-04; was TSL-E300)`, async () => {
      expect(await outcomeOf(name), name).toMatchObject({ status: "extracted", codes: [] })
    })
  }

  it("the admitted locals are owned: the facts the translator reads", async () => {
    const { program } = await extractCached(FRESH_SHAPES, repositoryRoot(), { keepReceiverMutation: true, reportOwnershipOnly: true })
    const analysis = analyzeLocalMutation(program)
    for (const [, name] of ADMITTED) {
      const found = fnResult(program, analysis, name)
      expect(found.violations, name).toEqual([])
      expect(found.ownership?.ownedLocals.length, `${name} owns its local`).toBeGreaterThan(0)
    }
  })

  it("a closure is fresh storage but not an owned local: a function value has no slots a write reaches", async () => {
    const { program } = await extractCached(FRESH_SHAPES, repositoryRoot(), { keepReceiverMutation: true, reportOwnershipOnly: true })
    const found = fnResult(program, analyzeLocalMutation(program), "closureLocal")
    expect(found.violations).toEqual([])
    expect(found.ownership?.ownedLocals).toEqual([])
  })

  it("control: a literal stays accepted", async () => {
    expect(await outcomeOf("literalFresh")).toMatchObject({ status: "extracted" })
  })

  for (const [shape, name] of [
    ["const t = c ? xs : [0]; t.push(1): a conditional with a shared arm", "condShared"],
    ["const t = xs.sort(); t.push(1): sort returns its (shared) operand", "sortShared"],
    ["const t = xs as number[]; t.push(1): a cast of a shared value", "castShared"],
    ["t = c ? [0] : xs; t.push(2): a rebinding to a shared value", "reassignShared"],
    ["const t = items.slice(); t[0].n = 1: the copy holds its source's elements", "sliceElementWrite"],
    ["const o = [t ? t : t]; t.push(1): the branch VALUE of a conditional is kept", "condArmKept"],
    ["const e = o.a; o.a.n = 7: a field read hands out a value the root holds", "fieldReadAlias"],
  ] as const) {
    it(`keeps refusing ${shape} (T-SRC-04 negative control)`, async () => {
      const outcome = await outcomeOf(name)
      expect(outcome, name).toMatchObject({ status: "refused" })
      expect(outcome?.codes, name).toContain("TSL-E300")
    })
  }

  it("a conditional's test is read, its branch value is kept (synthetic: the lowering refuses a non-boolean test, TSL-E103)", () => {
    const NUMS: TsirType = { k: "array", elem: { k: "num" }, readonly: false }
    const xsId = "l:f_xs"
    const yId = "l:f_y"
    const literal: TsirExpr = { k: "array", items: [], type: NUMS, span }
    const letXs: TsirStmt = { k: "let", id: xsId as never, name: "xs", type: NUMS, mutable: false, init: literal }
    const xs: TsirExpr = { k: "var", ref: xsId as never, type: NUMS, span }
    const bindY = (value: TsirExpr): TsirStmt => ({ k: "let", id: yId as never, name: "y", type: NUMS, mutable: false, init: value })
    const push: TsirStmt = { k: "expr", expr: { k: "extCall", ext: "x:es/Array#prototype.push" as never, receiver: xs, args: [{ k: "lit", value: 1, type: { k: "num" }, span }], type: { k: "num" }, span } }
    const codes = (body: readonly TsirStmt[]) => analyzeLocalMutation(syntheticProgram([{ name: "f", body }])).violations.map((x) => x.code)
    const cond = (test: TsirExpr, then: TsirExpr, other: TsirExpr): TsirExpr => ({ k: "cond", test, then, else: other, type: NUMS, span })
    // `xs` is only TESTED: it is not stored in `y`, so it has not escaped when it is pushed to.
    expect(codes([letXs, bindY(cond(xs, literal, literal)), push])).toEqual([])
    // Control: `xs` is a BRANCH value, so `y` holds it and the push is refused.
    expect(codes([letXs, bindY(cond({ k: "lit", value: 1, type: { k: "bool" }, span } as never, xs, literal)), push])).toEqual(["TSL-E300"])
  })

  it("a returned-operand alias still reaches the root: the write through the alias is refused, not the fresh chain", async () => {
    const { program } = await extractCached(FRESH_SHAPES, repositoryRoot(), { keepReceiverMutation: true, reportOwnershipOnly: true })
    const analysis = analyzeLocalMutation(program)
    expect(fnResult(program, analysis, "sortShared").violations.map((x) => x.code)).toContain("TSL-E300")
    expect(fnResult(program, analysis, "sortFresh").violations).toEqual([])
  })
})

/** T-P0-63: the five loud over-refusals T-P0-44 left. Each `it` pairs the shape
 * it now accepts (red on the T-P0-44 code) with the unsound neighbour that must
 * stay TSL-E300. The neighbours were probed in Node (v24), the value each line
 * prints being the one the value-semantics model would get wrong:
 * - D1 `for (i of [0,1]) { if (i === 0) bag.push(o); else o.n = 1 }; bag[0].n` is 1 (a loop joins the arms);
 * - D2 `xs.push(xs[0]); for (it of xs) it.n += 1; xs[0].n` is 2; `const e = xs[0]; for (it of xs) it.n = 1; e.n` is 1;
 * - D3 `w.a = p; w.a.n = 1; p.n` is 1;
 * - D4 `out = [...out, out[0]]; out[0].n = 1; out[1].n` is 1;
 * - D5 `const e = o.a; o.a.n = 1; e.n` is 1; `o.self = o; const e = o.self; o.n = 1; e.n` is 1;
 *   `((p) => { const e = p.a; p.b.n = 1; return e.n })({ a: s, b: s })` is 1 (a parameter's slots may share). */
describe("ownership escape precision II (T-P0-63)", () => {
  const REF: TsirType = { k: "ref", decl: "t:input.ts#Rec" as never }
  const ARR: TsirType = { k: "array", elem: REF, readonly: false }
  const GRID: TsirType = { k: "array", elem: ARR, readonly: false }
  const v = (id: string, type: TsirType = REF): TsirExpr => ({ k: "var", ref: id as never, type, span })
  const obj = (fields: ReadonlyArray<{ name: string; value: TsirExpr }> = []): TsirExpr => ({ k: "object", decl: "t:input.ts#Rec" as never, fields, type: REF, span })
  const arr = (items: readonly TsirExpr[], type: TsirType = ARR, spread: readonly TsirExpr[] = []): TsirExpr => ({
    k: "array",
    items: [...spread.map((value) => ({ k: "spread" as const, value })), ...items.map((value) => ({ k: "item" as const, value }))],
    type,
    span,
  })
  const field = (of: TsirExpr, name: string): TsirExpr => ({ k: "field", obj: of, name, optionalChain: false, type: REF, span })
  const at = (of: TsirExpr, index = 0): TsirExpr => ({ k: "index", arr: of, index: lit(index), type: REF, span })
  const ext = (id: string, receiver: TsirExpr, args: readonly TsirExpr[], type: TsirType = { k: "num" }): TsirStmt => ({ k: "expr", expr: { k: "extCall", ext: id as never, receiver, args, type, span } as TsirExpr })
  const letOf = (id: string, init: TsirExpr, type: TsirType = REF): TsirStmt => ({ k: "let", id: id as never, name: id, type, mutable: true, init })
  const placeOf = (root: string, ...steps: ReadonlyArray<string | number>): Place =>
    steps.reduce<Place>((base, step) => (typeof step === "string" ? { k: "field", base, name: step } : { k: "index", base, index: lit(step) }) as Place, { k: "local", local: root as never } as Place)
  const assign = (target: Place, value: TsirExpr): TsirStmt => ({ k: "assign", target, value })
  const ret = (id: string, type: TsirType = REF): TsirStmt => ({ k: "return", value: v(id, type) })
  const ifElse = (then: readonly TsirStmt[], other: readonly TsirStmt[]): TsirStmt => ({ k: "if", cond: lit(1), then, else: other })
  const whileLoop = (body: readonly TsirStmt[]): TsirStmt => ({ k: "loop", kind: "while", init: [], cond: lit(1), update: [], body, label: null })
  const forOf = (binding: string, iterable: TsirExpr, body: readonly TsirStmt[]): TsirStmt => ({ k: "forOf", binding: binding as never, iterable, body, label: null })
  const O = "l:f_o"
  const W = "l:f_w"
  const E = "l:f_e"
  const XS = "l:f_xs"
  const OUT = "l:f_out"
  const BAG = "l:f_bag"
  const P = "l:f_p"
  const PARAMS = [{ name: "bag", type: ARR }, { name: "p" }]
  const codesOf = (body: readonly TsirStmt[], params: ReadonlyArray<{ name: string; type?: TsirType }> = PARAMS): readonly string[] =>
    analyzeLocalMutation(syntheticProgram([{ name: "f", params, body }])).violations.map((x) => x.code)
  const pushBag = (value: TsirExpr): TsirStmt => ext("x:es/Array#prototype.push", v(BAG, ARR), [value])
  const letO = letOf(O, obj([{ name: "a", value: obj() }, { name: "b", value: obj() }]))
  const writeO = assign(placeOf(O, "n"), lit(1))

  it.each([
    ["publishOrBump", []],
    ["publishOrBumpInLoop", ["TSL-E300"]],
    ["bumpLocal", []],
    ["bumpLocalTwice", ["TSL-E300"]],
    ["writeOtherField", []],
    ["writeReadField", ["TSL-E300"]],
    // Review F1: a store made through a binding fills an element of the iterated array.
    ["storeThenWriteViaBinding", ["TSL-E300"]],
    ["storeAndWriteViaBinding", ["TSL-E300"]],
    ["pushThenWriteViaBinding", ["TSL-E300"]],
    ["storeLocalTwiceViaBinding", ["TSL-E300"]],
    ["storeDeepViaBinding", ["TSL-E300"]],
    // Review F2: an element of `w.b` is below the field `b`, not below the binding's field.
    ["pushFieldThenWriteViaBinding", ["TSL-E300"]],
    // Review F3: the chain of a nested binding is walked to its end; F4: a call result stored through a binding.
    ["storeThenWriteViaNestedBinding", ["TSL-E300"]],
    ["storeCallThenWriteViaBinding", ["TSL-E300"]],
    // Review F5: a value with unknown contents and no local (a module constant, a call with no local argument).
    ["storeConstThenWriteViaBinding", ["TSL-E300"]],
    ["storeNullaryCallThenWriteViaBinding", ["TSL-E300"]],
  ] as const)("fixture %s, extracted from TypeScript: %j", async (name, codes) => {
    const { program, analysis } = await analyzed()
    expect(fnResult(program, analysis, name).violations.map((x) => x.code)).toEqual(codes)
  })

  it("D1: an escape in one arm of an if / switch does not precede a write in another arm", () => {
    expect(codesOf([letO, ifElse([pushBag(v(O))], [writeO]), ret(O)])).toEqual([])
    const switchOf = (cases: ReadonlyArray<readonly TsirStmt[]>, fallback: readonly TsirStmt[] | null): TsirStmt => ({
      k: "switch",
      scrutinee: lit(1),
      cases: cases.map((body, index) => ({ match: { k: "literal", values: [index] }, body, fallsThrough: false })),
      default: fallback,
    })
    expect(codesOf([letO, switchOf([[pushBag(v(O))], [writeO]], null), ret(O)])).toEqual([])
    expect(codesOf([letO, switchOf([[pushBag(v(O))]], [writeO]), ret(O)])).toEqual([])
    // Nested: the arms diverge at the outer branch.
    expect(codesOf([letO, ifElse([ifElse([pushBag(v(O))], [])], [ifElse([], [writeO])]), ret(O)])).toEqual([])
    // A rebinding and a container store in one arm are ordered the same way.
    expect(codesOf([letO, ifElse([assign(placeOf(O), v(P))], [writeO]), ret(O)])).toEqual([])
    expect(codesOf([letO, ifElse([assign(placeOf(O, "a"), v(P))], [assign(placeOf(O, "a", "n"), lit(1))]), ret(O)])).toEqual([])
    // Controls: a loop back-edge joins the arms; two sequential branches; an escape before the branch; one arm then after it.
    expect(codesOf([letO, whileLoop([ifElse([pushBag(v(O))], [writeO])]), ret(O)])).toEqual(["TSL-E300"])
    expect(codesOf([letO, ifElse([pushBag(v(O))], []), ifElse([], [writeO]), ret(O)])).toEqual(["TSL-E300"])
    expect(codesOf([letO, pushBag(v(O)), ifElse([], [writeO]), ret(O)])).toEqual(["TSL-E300"])
    expect(codesOf([letO, ifElse([pushBag(v(O))], []), writeO, ret(O)])).toEqual(["TSL-E300"])
    // A function value created before the branch runs its escape whenever it is called.
    const FN: TsirType = { k: "fn", params: [], result: { k: "void" }, throws: null }
    const keep: TsirStmt = { k: "expr", expr: { k: "lambda", params: [], body: [pushBag(v(O))], captures: [O as never], type: FN, span } }
    expect(codesOf([letO, keep, ifElse([], [writeO]), ret(O)])).toEqual(["TSL-E300"])
    // A local declared outside a function value whose body branches: two calls take both arms.
    const both: TsirStmt = { k: "expr", expr: { k: "lambda", params: [], body: [ifElse([pushBag(v(O))], [writeO])], captures: [O as never], type: FN, span } }
    expect(codesOf([letO, both, ret(O)])).toEqual(["TSL-E300"])
  })

  it("D2: an element write through a binding over a local array of fresh elements is accepted", () => {
    const letXs = letOf(XS, arr([obj(), obj()]), ARR)
    const bump = forOf("l:f_it", v(XS, ARR), [assign(placeOf("l:f_it", "n"), lit(1))])
    expect(codesOf([letXs, bump, ret(XS, ARR)])).toEqual([])
    // Nested bindings over a local grid; an element write through a call.
    const letG = letOf("l:f_g", arr([arr([obj()])], GRID), GRID)
    const cells = forOf("l:f_row", v("l:f_g", GRID), [forOf("l:f_c", v("l:f_row", ARR), [assign(placeOf("l:f_c", "n"), lit(1))])])
    expect(codesOf([letG, cells, ret("l:f_g", GRID)])).toEqual([])
    const rows = forOf("l:f_row", v("l:f_g", GRID), [ext("x:es/Array#prototype.push", v("l:f_row", ARR), [obj()])])
    expect(codesOf([letG, rows, ret("l:f_g", GRID)])).toEqual([])
    // A fresh element pushed in is still held only by `xs`.
    expect(codesOf([letXs, ext("x:es/Array#prototype.push", v(XS, ARR), [obj()]), bump, ret(XS, ARR)])).toEqual([])
    // Controls: a value stored twice (push of an element, fill, copyWithin, a self store, a named local stored).
    expect(codesOf([letXs, ext("x:es/Array#prototype.push", v(XS, ARR), [at(v(XS, ARR))]), bump, ret(XS, ARR)])).toEqual(["TSL-E300"])
    expect(codesOf([letXs, ext("x:es/Array#prototype.fill", v(XS, ARR), [obj()], ARR), bump, ret(XS, ARR)])).toEqual(["TSL-E300"])
    expect(codesOf([letXs, ext("x:es/Array#prototype.copyWithin", v(XS, ARR), [lit(0), lit(1)], ARR), bump, ret(XS, ARR)])).toEqual(["TSL-E300"])
    expect(codesOf([letXs, assign(placeOf(XS, 1), at(v(XS, ARR))), bump, ret(XS, ARR)])).toEqual(["TSL-E300"])
    expect(codesOf([letOf("l:f_a", obj()), letOf(XS, arr([v("l:f_a")]), ARR), bump, ret(XS, ARR)])).toEqual(["TSL-E300"])
    expect(codesOf([letXs, ext("x:es/Array#prototype.push", v(XS, ARR), [v(P)]), bump, ret(XS, ARR)])).toEqual(["TSL-E300"])
    // Controls: an element escaped before the write (a part read, the array, a published binding, a binding published in the same loop).
    expect(codesOf([letXs, letOf(E, at(v(XS, ARR))), bump, ret(E)])).toEqual(["TSL-E300"])
    expect(codesOf([letXs, pushBag(v(XS, ARR)), bump, ret(XS, ARR)])).toEqual(["TSL-E300"])
    expect(codesOf([letXs, forOf("l:f_y", v(XS, ARR), [pushBag(v("l:f_y"))]), bump, ret(XS, ARR)])).toEqual(["TSL-E300"])
    expect(codesOf([letXs, forOf("l:f_it", v(XS, ARR), [assign(placeOf("l:f_it", "n"), lit(1)), pushBag(v("l:f_it"))]), ret(XS, ARR)])).toEqual(["TSL-E300"])
    // Controls: an array bound elsewhere, rebound before the write, or a binding rebound in the body.
    expect(codesOf([letOf(XS, v(BAG, ARR), ARR), bump, ret(XS, ARR)])).toEqual(["TSL-E300"])
    expect(codesOf([letXs, assign(placeOf(XS), v(BAG, ARR)), bump, ret(XS, ARR)])).toEqual(["TSL-E300"])
    expect(codesOf([letXs, forOf("l:f_it", v(XS, ARR), [assign(placeOf("l:f_it"), v(P)), assign(placeOf("l:f_it", "n"), lit(1))]), ret(XS, ARR)])).toEqual(["TSL-E300"])
  })

  it("D2 controls (review F1, F2): a store made through a binding is a store into the iterated array", () => {
    const IT = "l:f_it"
    const letXs = letOf(XS, arr([obj([{ name: "a", value: obj([{ name: "k", value: obj() }]) }])]), ARR)
    const writeA = forOf(IT, v(XS, ARR), [assign(placeOf(IT, "a", "n"), lit(1))])
    // Node: each leaves the caller's `p.n` at 1 (or `xs[0].a.n` at 7 where value semantics gives 6).
    expect(codesOf([letXs, forOf(IT, v(XS, ARR), [assign(placeOf(IT, "a"), v(P))]), writeA, ret(XS, ARR)])).toEqual(["TSL-E300"])
    expect(codesOf([letXs, forOf(IT, v(XS, ARR), [assign(placeOf(IT, "a"), v(P)), assign(placeOf(IT, "a", "n"), lit(1))]), ret(XS, ARR)])).toEqual(["TSL-E300"])
    const letG = letOf("l:f_g", arr([arr([])], GRID), GRID)
    const pushRow = forOf("l:f_row", v("l:f_g", GRID), [ext("x:es/Array#prototype.push", v("l:f_row", ARR), [v(P)])])
    const cells = forOf("l:f_row", v("l:f_g", GRID), [forOf("l:f_c", v("l:f_row", ARR), [assign(placeOf("l:f_c", "n"), lit(1))])])
    expect(codesOf([letG, pushRow, cells, ret("l:f_g", GRID)])).toEqual(["TSL-E300"])
    const letFirst = letOf("l:f_first", obj())
    expect(codesOf([letXs, letFirst, forOf(IT, v(XS, ARR), [assign(placeOf(IT, "a"), v("l:f_first"))]), writeA, ret(XS, ARR)])).toEqual(["TSL-E300"])
    const writeK = forOf(IT, v(XS, ARR), [assign(placeOf(IT, "a", "k", "n"), lit(1))])
    expect(codesOf([letXs, forOf(IT, v(XS, ARR), [assign(placeOf(IT, "a", "k"), v(P))]), writeK, ret(XS, ARR)])).toEqual(["TSL-E300"])
    // A binding store of a part of the array itself puts one value in two slots. Refused here by the read
    // `xs[0].a`, an escape of `xs` that precedes every binding write (review round 2: it does not pin `selfStored`).
    expect(codesOf([letXs, forOf(IT, v(XS, ARR), [assign(placeOf(IT, "a"), field(at(v(XS, ARR)), "a"))]), writeA, ret(XS, ARR)])).toEqual(["TSL-E300"])
    // F2: a store under `w.b`, then a write through a binding over `w.b` that names a field of the element.
    const letW = letOf(W, obj([{ name: "a", value: arr([obj()]) }, { name: "b", value: arr([obj([{ name: "a", value: obj() }])]) }]))
    const writeViaB = forOf(IT, field(v(W), "b"), [assign(placeOf(IT, "a", "n"), lit(1))])
    expect(codesOf([letW, ext("x:es/Array#prototype.push", field(v(W), "b"), [v(P)]), writeViaB, ret(W)])).toEqual(["TSL-E300"])
    // A store through a binding over `w.b` is under `b`, not under the binding's field `a` (Node: `p.n` is 1).
    // The store itself is refused too (a later pass of its loop writes below the elements, which hold `p`;
    // loud, as on main); `q`, stored under `a`, gives it another message, so the write's own finding counts.
    const storeViaB = forOf(IT, field(v(W), "b"), [assign(placeOf(IT, "a"), v(P))])
    const pushQ = ext("x:es/Array#prototype.push", field(v(W), "a"), [v("l:f_q")])
    const writeB = assign(placeOf(W, "b", 0, "a", "n"), lit(1))
    expect(codesOf([letW, letOf("l:f_q", obj()), pushQ, storeViaB, writeB, ret(W)])).toEqual(["TSL-E300", "TSL-E300"])
    // F3: a store through a nested binding (two chain steps), then a write through the same chain (Node: `p.n` is 1).
    const letBoxGrid = letOf("l:f_g", arr([arr([obj([{ name: "a", value: obj() }])])], GRID), GRID)
    const nested = (stmt: TsirStmt): TsirStmt => forOf("l:f_row", v("l:f_g", GRID), [forOf("l:f_c", v("l:f_row", ARR), [stmt])])
    const storeC = nested(assign(placeOf("l:f_c", "a"), v(P)))
    const writeC = nested(assign(placeOf("l:f_c", "a", "n"), lit(1)))
    expect(codesOf([letBoxGrid, storeC, writeC, ret("l:f_g", GRID)])).toEqual(["TSL-E300"])
    // F4: a call result (unknown contents) stored through a binding, then a deep write (Node: the caller's `ps[0].n` is 1).
    const pickBag: TsirExpr = { k: "call", callee: "v:input.ts#firstOr" as never, args: [v(BAG, ARR)], type: REF, span }
    expect(codesOf([letXs, forOf(IT, v(XS, ARR), [assign(placeOf(IT, "a"), pickBag)]), writeA, ret(XS, ARR)])).toEqual(["TSL-E300"])
    // F5: a value with unknown contents and NO local (a module constant; a call with no local argument) stored
    // through a binding, then a deep write (Node: the constant's `n` is 1).
    const mkShared: TsirExpr = { k: "call", callee: "v:input.ts#mkShared" as never, args: [], type: REF, span }
    expect(codesOf([letXs, forOf(IT, v(XS, ARR), [assign(placeOf(IT, "a"), v("v:input.ts#sharedItem"))]), writeA, ret(XS, ARR)])).toEqual(["TSL-E300"])
    expect(codesOf([letXs, forOf(IT, v(XS, ARR), [assign(placeOf(IT, "a"), mkShared)]), writeA, ret(XS, ARR)])).toEqual(["TSL-E300"])
    // The accepted neighbours: a fresh value stored through the binding (one step and two); nothing stored.
    expect(codesOf([letXs, forOf(IT, v(XS, ARR), [assign(placeOf(IT, "a"), obj())]), writeA, ret(XS, ARR)])).toEqual([])
    expect(codesOf([letBoxGrid, nested(assign(placeOf("l:f_c", "a"), obj())), writeC, ret("l:f_g", GRID)])).toEqual([])
    expect(codesOf([letXs, writeA, ret(XS, ARR)])).toEqual([])
    expect(codesOf([letW, writeViaB, ret(W)])).toEqual([])
  })

  it("D3: a shared value stored in one field does not refuse a deep write below another field", () => {
    expect(codesOf([letO, assign(placeOf(O, "a"), v(P)), assign(placeOf(O, "b", "n"), lit(1)), ret(O)])).toEqual([])
    expect(codesOf([letOf(O, obj([{ name: "a", value: v(P) }, { name: "b", value: obj() }])), assign(placeOf(O, "b", "n"), lit(1)), ret(O)])).toEqual([])
    expect(codesOf([letO, assign(placeOf(O, "a", "k"), v(P)), assign(placeOf(O, "b", "n"), lit(1)), ret(O)])).toEqual([])
    const letL = letOf(O, obj([{ name: "a", value: arr([]) }, { name: "b", value: obj() }]))
    expect(codesOf([letL, ext("x:es/Array#prototype.push", field(v(O), "a"), [v(P)]), assign(placeOf(O, "b", "n"), lit(1)), ret(O)])).toEqual([])
    // A reassignment to a literal is per field too.
    expect(codesOf([letO, assign(placeOf(O), obj([{ name: "a", value: v(P) }, { name: "b", value: obj() }])), assign(placeOf(O, "b", "n"), lit(1)), ret(O)])).toEqual([])
    // Controls: the same field, deeper below it, an element slot, a self store (either side), a whole-value store.
    expect(codesOf([letO, assign(placeOf(O, "a"), v(P)), assign(placeOf(O, "a", "n"), lit(1)), ret(O)])).toEqual(["TSL-E300"])
    expect(codesOf([letO, assign(placeOf(O, "a"), v(P)), assign(placeOf(O, "a", "k", "n"), lit(1)), ret(O)])).toEqual(["TSL-E300"])
    expect(codesOf([letL, ext("x:es/Array#prototype.push", field(v(O), "a"), [v(P)]), ext("x:es/Array#prototype.push", field(field(v(O), "a"), "k"), [obj()]), ret(O)])).not.toEqual([])
    const letXs = letOf(XS, arr([obj(), obj()]), ARR)
    expect(codesOf([letXs, assign(placeOf(XS, 0), v(P)), assign(placeOf(XS, 1, "n"), lit(1)), ret(XS, ARR)])).toEqual(["TSL-E300"])
    expect(codesOf([letO, assign(placeOf(O, "b"), field(v(O), "a")), assign(placeOf(O, "a", "n"), lit(1)), ret(O)])).toEqual(["TSL-E300"])
    expect(codesOf([letO, assign(placeOf(O, "b"), field(v(O), "a")), assign(placeOf(O, "b", "n"), lit(1)), ret(O)])).toEqual(["TSL-E300"])
    const assignB: TsirStmt = { k: "expr", expr: { k: "extCall", ext: "x:es/Object#assign" as never, args: [v(O), obj([{ name: "b", value: v(P) }])], type: REF, span } as TsirExpr }
    expect(codesOf([letO, assignB, assign(placeOf(O, "b", "n"), lit(1)), ret(O)])).toEqual(["TSL-E300"])
  })

  it("D4: a self-copying rebuild holds the old elements once: a later deep write is accepted", () => {
    const letOut = letOf(OUT, arr([obj()]), ARR)
    const deep = assign(placeOf(OUT, 0, "n"), lit(1))
    expect(codesOf([letOut, assign(placeOf(OUT), arr([obj()], ARR, [v(OUT, ARR)])), deep, ret(OUT, ARR)])).toEqual([])
    expect(codesOf([letOut, whileLoop([assign(placeOf(OUT), arr([obj()], ARR, [v(OUT, ARR)]))]), deep, ret(OUT, ARR)])).toEqual([])
    const rebuildO: TsirExpr = { k: "spreadUpdate", base: v(O), fields: [{ name: "b", value: obj() }], type: REF, span } as TsirExpr
    expect(codesOf([letO, assign(placeOf(O), rebuildO), assign(placeOf(O, "a", "n"), lit(1)), ret(O)])).toEqual([])
    // Controls: an element of the old value copied again, the old value spread twice, a shared value added, a part spread.
    expect(codesOf([letOut, assign(placeOf(OUT), arr([at(v(OUT, ARR))], ARR, [v(OUT, ARR)])), deep, ret(OUT, ARR)])).toEqual(["TSL-E300"])
    expect(codesOf([letOut, assign(placeOf(OUT), arr([], ARR, [v(OUT, ARR), v(OUT, ARR)])), deep, ret(OUT, ARR)])).toEqual(["TSL-E300"])
    expect(codesOf([letOut, assign(placeOf(OUT), arr([v(P)], ARR, [v(OUT, ARR)])), deep, ret(OUT, ARR)])).toEqual(["TSL-E300"])
    const twice: TsirExpr = { k: "spreadUpdate", base: v(O), fields: [{ name: "b", value: field(v(O), "a") }], type: REF, span } as TsirExpr
    expect(codesOf([letO, assign(placeOf(O), twice), assign(placeOf(O, "a", "n"), lit(1)), ret(O)])).toEqual(["TSL-E300"])
    // The old value escaped before the rebuild: its elements are still reachable from the other holder.
    expect(codesOf([letOut, pushBag(v(OUT, ARR)), assign(placeOf(OUT), arr([obj()], ARR, [v(OUT, ARR)])), deep, ret(OUT, ARR)])).toEqual(["TSL-E300"])
    // A copy into ANOTHER name shares the elements.
    expect(codesOf([letOut, letOf(XS, arr([obj()], ARR, [v(OUT, ARR)]), ARR), deep, ret(XS, ARR)])).toEqual(["TSL-E300"])
  })

  it("D5: `const e = o.a` escapes what o.a reaches, not o", () => {
    expect(codesOf([letO, letOf(E, field(v(O), "a")), assign(placeOf(O, "b", "n"), lit(1)), ret(E)])).toEqual([])
    expect(codesOf([letO, letOf(E, field(v(O), "a")), assign(placeOf(O, "a"), obj()), assign(placeOf(O, "c"), lit(1)), ret(E)])).toEqual([])
    expect(codesOf([letO, pushBag(field(v(O), "a")), assign(placeOf(O, "b", "n"), lit(1)), ret(O)])).toEqual([])
    const letXs = letOf(XS, arr([obj(), obj()]), ARR)
    expect(codesOf([letXs, letOf(E, at(v(XS, ARR))), ext("x:es/Array#prototype.push", v(XS, ARR), [obj()]), assign(placeOf(XS, 0), obj()), ret(E)])).toEqual([])
    // Controls: the same field below; deeper below it; any element of an array; a call write below the field.
    expect(codesOf([letO, letOf(E, field(v(O), "a")), assign(placeOf(O, "a", "n"), lit(1)), ret(E)])).toEqual(["TSL-E300"])
    expect(codesOf([letO, letOf(E, field(field(v(O), "a"), "k")), assign(placeOf(O, "a", "n"), lit(1)), ret(E)])).toEqual(["TSL-E300"])
    expect(codesOf([letXs, letOf(E, at(v(XS, ARR))), assign(placeOf(XS, 1, "n"), lit(1)), ret(E)])).toEqual(["TSL-E300"])
    const letL = letOf(O, obj([{ name: "a", value: arr([]) }]))
    expect(codesOf([letL, letOf(E, field(v(O), "a"), ARR), ext("x:es/Array#prototype.push", field(v(O), "a"), [obj()]), ret(E, ARR)])).toEqual(["TSL-E300"])
    // Controls: a value that may hold itself (a self store), and a parameter, whose slots may be one value.
    expect(codesOf([letO, assign(placeOf(O, "self"), v(O)), letOf(E, field(v(O), "self")), writeO, ret(E)])).toEqual(["TSL-E300"])
    const writeP = assign(placeOf(P, "b", "n"), lit(1))
    expect(codesOf([letOf(E, field(v(P), "a")), writeP, ret(E)])).toEqual(["TSL-E300"])
    // The whole value escapes as before.
    expect(codesOf([letO, letOf(E, v(O)), assign(placeOf(O, "b", "n"), lit(1)), ret(E)])).toEqual(["TSL-E300"])
  })
})
