import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { MUTATING_MEMBERS, type MutatingMember } from "../src/mutating-members.ts"
import { analyzeLocalMutation } from "../src/ownership/local.ts"
import { extractProgram } from "../src/extract.ts"
import type { Place, TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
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
  return extractProgram(OWNERSHIP_TSCONFIG, { repoRoot: repositoryRoot(), keepReceiverMutation: true, reportOwnershipOnly: true })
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

/** T-P0-49: the analysis reads the ONE mutating-member table
 * (`mutating-members.ts`): every member of it, instance or static, is
 * attributed to the operand it writes (the receiver, or a static's first
 * argument), for the live-iteration rule (E306), the escape rule (E300) and the
 * pending-parameter marks. The old last-segment name set (13 names, owner-blind)
 * missed `getOrInsert*`, the typed-array / Date / DataView / buffer writers and
 * every static, and treated a receiver-mutating call as no mutation at all. */
describe("every mutating-table member is attributed to its operand (T-P0-49)", () => {
  const ARR: TsirType = { k: "array", elem: { k: "num" }, readonly: false }
  const varOf = (id: string): TsirExpr => ({ k: "var", ref: id as never, type: ARR, span })
  const XS = "l:f_xs"
  const OTHER = "l:f_other"
  const arrayLet = (id: string): TsirStmt => ({ k: "let", id: id as never, name: id, type: ARR, mutable: false, init: { k: "array", items: [], type: ARR, span } })
  const idOf = (entry: MutatingMember): string => `x:es/${entry.owner}#${entry.operand === "receiver" ? "prototype." : ""}${entry.member}`
  /** A call of `entry` whose written operand is `operand`, as an ext call or a library call. */
  const callOn = (entry: MutatingMember, operand: TsirExpr, kind: "extCall" | "libCall" = "extCall"): TsirExpr => {
    const id = idOf(entry)
    const args = entry.operand === "firstArg" ? [operand, lit(1)] : [lit(1)]
    if (kind === "libCall") return { k: "libCall", model: id.replace(/^x:/, "lib:") as never, receiver: entry.operand === "receiver" ? operand : null, args, ...meta }
    return { k: "extCall", ext: id as never, ...(entry.operand === "receiver" ? { receiver: operand } : {}), args, ...meta } as TsirExpr
  }
  const forOfXs = (inner: readonly TsirStmt[]): TsirStmt => ({ k: "forOf", binding: "l:f_y" as never, iterable: varOf(XS), body: inner, label: null })
  const codesOf = (body: readonly TsirStmt[], params: ReadonlyArray<{ name: string }> = []): readonly string[] =>
    analyzeLocalMutation(syntheticProgram([{ name: "f", params, body }])).violations.map((v) => v.code)
  const direct = MUTATING_MEMBERS.filter((entry) => entry.indirect !== true)
  const label = (entry: MutatingMember): string => idOf(entry)

  it("the local analysis keeps no member list of its own", () => {
    const source = readFileSync(new URL("../src/ownership/local.ts", import.meta.url), "utf8")
    expect(source).not.toMatch(/MUTATING_METHODS|RETAINING_METHODS/)
    expect(source).toMatch(/from "\.\.\/mutating-members\.ts"/)
  })

  it.each(MUTATING_MEMBERS.map((entry) => [label(entry), entry] as const))("%s on the iterated array inside its for-of is TSL-E306", (_label, entry) => {
    expect(codesOf([arrayLet(XS), forOfXs([{ k: "expr", expr: callOn(entry, varOf(XS)) }])])).toContain("TSL-E306")
    expect(codesOf([arrayLet(XS), forOfXs([{ k: "expr", expr: callOn(entry, varOf(XS), "libCall") }])])).toContain("TSL-E306")
  })

  it.each(direct.map((entry) => [label(entry), entry] as const))("control: %s on ANOTHER local inside the for-of is not a live-iteration mutation", (_label, entry) => {
    expect(codesOf([arrayLet(XS), arrayLet(OTHER), forOfXs([{ k: "expr", expr: callOn(entry, varOf(OTHER)) }])])).not.toContain("TSL-E306")
  })

  it("an indirect invocation cannot be attributed: TSL-E306 whatever it is called on", () => {
    for (const entry of MUTATING_MEMBERS.filter((e) => e.indirect === true)) {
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
    const push = callOn(MUTATING_MEMBERS.find((e) => e.owner === "Array" && e.member === "push")!, varOf(XS))
    const bindN: TsirStmt = { k: "let", id: "l:f_n" as never, name: "n", type: { k: "num" }, mutable: false, init: push }
    expect(codesOf([arrayLet(XS), bindN, writeXs, { k: "return", value: varOf(XS) }])).toEqual([])
  })

  it("a value written after its escape by several sites is one finding", () => {
    const push = callOn(MUTATING_MEMBERS.find((e) => e.owner === "Array" && e.member === "push")!, varOf(XS))
    expect(codesOf([arrayLet(XS), escapeXs, { k: "expr", expr: push }, writeXs, { k: "expr", expr: push }])).toEqual(["TSL-E300"])
  })

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("a mutating call in statement position %s writes its operand (TSL-E300 after escape)", (_name, mk) => {
    const push = callOn(MUTATING_MEMBERS.find((e) => e.member === "push")!, varOf(XS))
    expect(codesOf([arrayLet(XS), escapeXs, mk(push)])).toContain("TSL-E300")
  })

  it.each(exprPositions.map(([name, mk]) => [name, mk] as const))("a mutating call in expression position %s writes its operand (TSL-E300 after escape)", (_name, mk) => {
    const assign = callOn(MUTATING_MEMBERS.find((e) => e.owner === "Reflect" && e.member === "set")!, varOf(XS))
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
