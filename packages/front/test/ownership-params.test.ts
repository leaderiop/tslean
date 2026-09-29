import { describe, expect, it } from "vitest"
import type { DeclId, TsirProgram } from "@ts-lean/tsir"
import type { TsirExpr, TsirStmt } from "@ts-lean/tsir"
import { analyzeParamOwnership, type ParamOwnershipOptions } from "../src/ownership/params.ts"
import { extractProgram } from "../src/extract.ts"
import { blockHosts, exprPositions, stmtPositions, syntheticProgram } from "./support/tsir-positions.ts"

/** Hand-authored TSIR for the whole-program ownership questions. The
 * extraction-side path (analyzeLocalMutation) marks `mutatesParams`; here
 * the effect summaries carry the marks directly. */

const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM = { k: "num" } as never
const BOX = { k: "ref", decl: "t:input.ts#Box" } as never

const spanAt = (start: number) => ({ file: "input.ts", start, end: start + 1, line: 1, column: start })

const varE = (ref: string, start: number) =>
  ({ k: "var", ref, type: NUM, span: spanAt(start) }) as never
const litE = (value: number, start: number) =>
  ({ k: "lit", value, type: NUM, span: spanAt(start) }) as never
const objE = (start: number) =>
  ({ k: "object", decl: "t:input.ts#Box", fields: [], type: BOX, span: spanAt(start) }) as never

function callE(callee: string, args: readonly never[], start: number): never {
  return { k: "call", callee, args, type: NUM, span: spanAt(start) } as never
}

interface FnSpec {
  readonly name: string
  readonly params: readonly string[]
  readonly mutated: readonly string[]
  readonly exported?: boolean
  readonly throws?: boolean
  readonly body: readonly unknown[]
}

function buildProgram(fns: readonly FnSpec[]): TsirProgram {
  return {
    modules: [
      {
        schemaVersion: "tsir/0",
        path: "input.ts",
        types: [],
        functions: fns.map((spec) => ({
          id: `v:input.ts#${spec.name}`,
          name: spec.name,
          exported: spec.exported ?? false,
          typeParams: [],
          params: spec.params.map((p) => ({ id: `l:${spec.name}_${p}`, name: p, type: BOX })),
          result: NUM,
          throws: spec.throws === true ? BOX : null,
          effects: {
            throws: spec.throws === true,
            mutatesParams: spec.mutated.map((p) => `l:${spec.name}_${p}`),
            mutatesCaptures: false,
            async: false,
            libEffects: [],
          },
          ownership: null,
          body: spec.body as never,
          span: SPAN,
          specs: null,
        })),
        constants: [],
        externals: [],
        assumptions: [],
        diagnostics: [],
        project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "7.0.2" },
        dependencies: {},
        contentHash: "test",
      },
    ],
  } as unknown as TsirProgram
}

describe("param ownership analysis (T-P3-05)", () => {
  it("accepts a function whose every call site passes a fresh allocation", () => {
    const pid = "l:touch_b"
    const program = buildProgram([
      {
        name: "touch",
        params: ["b"],
        mutated: ["b"],
        body: [
          { k: "assign", target: { k: "local", local: pid }, value: objE(10), span: spanAt(5) },
        ],
      },
      {
        name: "caller",
        params: ["x"],
        mutated: [],
        body: [{ k: "expr", expr: callE("v:input.ts#touch", [objE(30)], 25) }],
      },
    ])
    const analysis = analyzeParamOwnership(program)
    expect(analysis.violations).toEqual([])
    expect(analysis.backwardFns.get("v:input.ts#touch")).toEqual([pid])
  })

  it("accepts a last-use argument and refuses a reused one", () => {
    const bid = "l:bump_b"
    const program = buildProgram([
      {
        name: "bump",
        params: ["b"],
        mutated: ["b"],
        body: [
          { k: "assign", target: { k: "local", local: bid }, value: objE(10), span: spanAt(5) },
        ],
      },
      {
        name: "lastUseCaller",
        params: ["x"],
        mutated: [],
        body: [
          { k: "let", id: "l:lastUseCaller_b", name: "b", type: NUM, mutable: false, init: objE(80), span: spanAt(75) },
          { k: "expr", expr: callE("v:input.ts#bump", [varE("l:lastUseCaller_b", 100)], 90) },
        ],
      },
    ])
    const ok = analyzeParamOwnership(program)
    expect(ok.violations).toEqual([])
    expect(ok.backwardFns.get("v:input.ts#bump")).toEqual([bid])

    // The same local is used AGAIN after the call: the call is not its
    // last use, so the argument is not uniquely owned.
    const reused = buildProgram([
      {
        name: "bump",
        params: ["b"],
        mutated: ["b"],
        body: [
          { k: "assign", target: { k: "local", local: "l:bump_b" }, value: objE(10), span: spanAt(5) },
        ],
      },
      {
        name: "reuseCaller",
        params: ["x"],
        mutated: [],
        body: [
          { k: "let", id: "l:reuseCaller_b", name: "b", type: NUM, mutable: false, init: objE(80), span: spanAt(75) },
          { k: "expr", expr: callE("v:input.ts#bump", [varE("l:reuseCaller_b", 100)], 90) },
          { k: "expr", expr: callE("v:input.ts#bump", [varE("l:reuseCaller_b", 200)], 190) },
        ],
      },
    ])
    const refused = analyzeParamOwnership(reused)
    expect(refused.violations.map((v) => v.code)).toContain("TSL-E301")
    expect(refused.backwardFns.has("v:input.ts#bump")).toBe(false)
  })

  it("refuses an exported function with unknown callers unless the owns boundary is declared", () => {
    const exported = buildProgram([
      {
        name: "exportedMutator",
        params: ["b"],
        mutated: ["b"],
        exported: true,
        body: [
          { k: "assign", target: { k: "local", local: "l:exportedMutator_b" }, value: objE(10), span: spanAt(5) },
        ],
      },
    ])
    const refused = analyzeParamOwnership(exported)
    expect(refused.violations.map((v) => v.code)).toEqual(["TSL-E301"])
    expect(refused.backwardFns.size).toBe(0)

    // The `//@ owns b` boundary: ASSUMED contract, recorded.
    const fid = "v:input.ts#exportedMutator"
    const options: ParamOwnershipOptions = { ownsParamNames: new Map([[fid, ["b"]]]) }
    const assumed = analyzeParamOwnership(exported, options)
    expect(assumed.violations).toEqual([])
    expect(assumed.backwardFns.get(fid)).toEqual(["l:exportedMutator_b"])
    expect(assumed.assumedContracts.length).toBe(0) // no call sites to annotate
  })

  it("refuses throw-after-mutation with TSL-E307", () => {
    const program = buildProgram([
      {
        name: "flaky",
        params: ["b"],
        mutated: ["b"],
        throws: true,
        body: [
          // b = { fresh } at 5; `throw` at 50 — after the mutation.
          { k: "assign", target: { k: "local", local: "l:flaky_b" }, value: objE(10), span: spanAt(5) },
          { k: "throw", value: litE(1, 50), span: spanAt(45) },
        ],
      },
      {
        name: "caller",
        params: ["x"],
        mutated: [],
        body: [{ k: "expr", expr: callE("v:input.ts#flaky", [objE(80)], 70) }],
      },
    ])
    const analysis = analyzeParamOwnership(program)
    expect(analysis.violations.map((v) => v.code)).toEqual(["TSL-E307"])
    expect(analysis.backwardFns.size).toBe(0)
  })

  it("accepts throwing before the first mutation", () => {
    const program = buildProgram([
      {
        name: "guardFirst",
        params: ["b"],
        mutated: ["b"],
        throws: true,
        body: [
          // `throw` at 5 — BEFORE the mutation at 50.
          { k: "throw", value: litE(1, 5), span: spanAt(5) },
          { k: "assign", target: { k: "local", local: "l:guardFirst_b" }, value: objE(60), span: spanAt(50) },
        ],
      },
      {
        name: "caller",
        params: ["x"],
        mutated: [],
        body: [{ k: "expr", expr: callE("v:input.ts#guardFirst", [objE(90)], 80) }],
      },
    ])
    const analysis = analyzeParamOwnership(program)
    expect(analysis.violations).toEqual([])
    expect(analysis.backwardFns.get("v:input.ts#guardFirst")).toEqual(["l:guardFirst_b"])
  })

  it("is deterministic across runs", () => {
    const program = buildProgram([
      {
        name: "touch",
        params: ["b"],
        mutated: ["b"],
        body: [{ k: "assign", target: { k: "local", local: "l:touch_b" }, value: objE(10), span: spanAt(5) }],
      },
      {
        name: "caller",
        params: ["x"],
        mutated: [],
        body: [{ k: "expr", expr: callE("v:input.ts#touch", [objE(40)], 30) }],
      },
    ])
    const first = analyzeParamOwnership(program)
    const second = analyzeParamOwnership(program)
    expect(JSON.stringify(first)).toBe(JSON.stringify(second))
  })
})

/** T-P0-38: call sites, later uses and throwing calls are found in EVERY TSIR
 * position (the old walk visited only `expr`/`return`/`let`/`assign`/`throw`
 * statements and skipped `{ name, value }` field records and conditions). */
describe("param ownership walk reaches every position (T-P0-38)", () => {
  const at = (start: number) => ({ file: "input.ts", start, end: start + 1, line: 1, column: start })
  const num = { k: "num" } as const
  const varX = (start: number): TsirExpr => ({ k: "var", ref: "l:caller_x" as never, type: num, span: at(start) })
  const touchCall = (arg: TsirExpr, start: number): TsirExpr => ({ k: "call", callee: "v:input.ts#touch" as never, args: [arg], type: num, span: at(start) })
  const boomCall = (start: number): TsirExpr => ({ k: "call", callee: "v:input.ts#boom" as never, args: [], type: num, span: at(start) })
  const touch = {
    name: "touch", exported: false, params: [{ name: "b" }], mutated: ["b"],
    body: [{ k: "assign", target: { k: "field", base: { k: "local", local: "l:touch_b" as never }, name: "f" }, value: { k: "lit", value: 1, type: num, span: at(5) } }] as TsirStmt[],
  }
  const later: TsirStmt = { k: "return", value: varX(100) }
  const codes = (program: ReturnType<typeof syntheticProgram>, decl: string): readonly string[] =>
    analyzeParamOwnership(program).violations.filter((v) => v.decl === decl).map((v) => v.code)

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("a call site in statement position %s is collected (non-owned argument -> TSL-E301)", (_name, mk) => {
    const program = syntheticProgram([touch, { name: "caller", exported: true, params: [{ name: "x" }], body: [mk(touchCall(varX(10), 9)), later] }])
    expect(codes(program, "v:input.ts#touch")).toContain("TSL-E301")
  })

  it.each(exprPositions.map(([name, mk]) => [name, mk] as const))("a call site in expression position %s is collected", (_name, mk) => {
    const program = syntheticProgram([touch, { name: "caller", exported: true, params: [{ name: "x" }], body: [{ k: "expr", expr: mk(touchCall(varX(10), 9)) }, later] }])
    expect(codes(program, "v:input.ts#touch")).toContain("TSL-E301")
  })

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("a LATER use of the argument in statement position %s defeats the last-use transfer", (_name, mk) => {
    // touch(x) hands x over only if it is the last reference: a read of x in a
    // condition / field / iterable after the call keeps it alive.
    const program = syntheticProgram([touch, { name: "caller", exported: true, params: [{ name: "x" }], body: [{ k: "expr", expr: touchCall(varX(10), 9) }, mk(varX(100))] }])
    expect(codes(program, "v:input.ts#touch")).toContain("TSL-E301")
  })

  it("control: with no later use the last-use transfer is accepted", () => {
    const program = syntheticProgram([touch, { name: "caller", exported: true, params: [{ name: "x" }], body: [{ k: "expr", expr: touchCall(varX(10), 9) }] }])
    expect(codes(program, "v:input.ts#touch")).toEqual([])
  })

  const mutating = (body: readonly TsirStmt[]) =>
    syntheticProgram([
      { name: "boom", exported: false, throws: true, body: [{ k: "throw", value: { k: "lit", value: 1, type: num, span: at(1) } }] },
      { name: "mut", exported: false, params: [{ name: "p" }], mutated: ["p"], body },
      { name: "caller", exported: true, params: [{ name: "q" }], body: [{ k: "expr", expr: { k: "call", callee: "v:input.ts#mut" as never, args: [{ k: "object", decl: "t:input.ts#Rec" as never, fields: [], type: num, span: at(200) }], type: num, span: at(199) } }] },
    ])
  const store: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: "l:mut_p" as never }, name: "f" }, value: { k: "lit", value: 1, type: num, span: at(20) } }

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("a throwing call in statement position %s AFTER the first mutation refuses with TSL-E307", (_name, mk) => {
    expect(codes(mutating([store, mk(boomCall(50))]), "v:input.ts#mut")).toEqual(["TSL-E307"])
  })

  it.each(exprPositions.map(([name, mk]) => [name, mk] as const))("a throwing call in expression position %s AFTER the first mutation refuses with TSL-E307", (_name, mk) => {
    expect(codes(mutating([store, { k: "expr", expr: mk(boomCall(50)) }]), "v:input.ts#mut")).toEqual(["TSL-E307"])
  })

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("a throwing call in statement position %s BEFORE the mutation is accepted", (_name, mk) => {
    expect(codes(mutating([mk(boomCall(5)), store]), "v:input.ts#mut")).toEqual([])
  })

  it("the mutation's own value is evaluated before the store: a throwing call in it is accepted", () => {
    const own: TsirStmt = { ...store, value: boomCall(30) } as TsirStmt
    expect(codes(mutating([own]), "v:input.ts#mut")).toEqual([])
  })

  it.each(blockHosts.map(([name, host]) => [name, host] as const))("a mutation in block position %s then a throw after it refuses with TSL-E307", (_name, host) => {
    const thrower: TsirStmt = { k: "throw", value: { k: "lit", value: 1, type: num, span: at(60) } }
    expect(codes(mutating([host(store), thrower]), "v:input.ts#mut")).toEqual(["TSL-E307"])
  })
})

/** T-P0-39: the throw-path rule is not span-ordered across a loop back-edge. */
describe("throw-path rule across loop back-edges (T-P0-39)", () => {
  const at = (start: number) => ({ file: "input.ts", start, end: start + 1, line: 1, column: start })
  const num = { k: "num" } as const
  const boomCall = (start: number): TsirExpr => ({ k: "call", callee: "v:input.ts#boom" as never, args: [], type: num, span: at(start) })
  const calmCall = (start: number): TsirExpr => ({ k: "call", callee: "v:input.ts#calm" as never, args: [], type: num, span: at(start) })
  const lit = (value: number, start: number): TsirExpr => ({ k: "lit", value, type: num, span: at(start) })
  const boomStmt: TsirStmt = { k: "expr", expr: boomCall(5) }
  const throwStmt: TsirStmt = { k: "throw", value: lit(1, 6) }
  const store: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: "l:mut_p" as never }, name: "f" }, value: lit(1, 20) }
  const owned = new Map<DeclId, string[]>([["v:input.ts#mut" as DeclId, ["p"]]])
  const program = (body: readonly TsirStmt[]) =>
    syntheticProgram([
      { name: "boom", exported: false, throws: true, body: [{ k: "throw", value: lit(1, 1) }] },
      { name: "calm", exported: false, body: [{ k: "return", value: lit(1, 2) }] },
      { name: "mut", exported: true, params: [{ name: "p" }], mutated: ["p"], body },
    ])
  // `//@ owns p` keeps TSL-E301 (unknown callers of an exported function) out of the way.
  const codes = (body: readonly TsirStmt[]): readonly string[] =>
    analyzeParamOwnership(program(body), { ownsParamNames: owned }).violations.map((v) => v.code)

  const whileLoop = (body: readonly TsirStmt[], cond: TsirExpr | null = lit(1, 3)): TsirStmt => ({ k: "loop", kind: "while", init: [], cond, update: [], body, label: null })
  const forLoop = (init: readonly TsirStmt[], cond: TsirExpr | null, update: readonly TsirStmt[], body: readonly TsirStmt[]): TsirStmt => ({ k: "loop", kind: "for", init, cond, update, body, label: null })
  const doWhile = (body: readonly TsirStmt[]): TsirStmt => ({ k: "loop", kind: "doWhile", init: [], cond: lit(1, 3), update: [], body, label: null })
  const forOf = (body: readonly TsirStmt[]): TsirStmt => ({ k: "forOf", binding: "l:mut_y" as never, iterable: lit(0, 4), body, label: null })

  it.each([
    ["while", (b: readonly TsirStmt[]) => whileLoop(b)],
    ["for", (b: readonly TsirStmt[]) => forLoop([], lit(1, 3), [], b)],
    ["do-while", doWhile],
    ["for-of", forOf],
  ] as const)("a throwing call BEFORE the mutation in a %s body is TSL-E307 (the c6 shape)", (_name, loop) => {
    expect(codes([loop([boomStmt, store])])).toEqual(["TSL-E307"])
  })

  it.each([
    ["while", (b: readonly TsirStmt[]) => whileLoop(b)],
    ["for", (b: readonly TsirStmt[]) => forLoop([], lit(1, 3), [], b)],
    ["do-while", doWhile],
    ["for-of", forOf],
  ] as const)("a throw statement BEFORE the mutation in a %s body is TSL-E307", (_name, loop) => {
    expect(codes([loop([throwStmt, store])])).toEqual(["TSL-E307"])
  })

  it("the order inside the body does not matter (mutation first is the sequential rule)", () => {
    expect(codes([whileLoop([store, boomStmt])])).toEqual(["TSL-E307"])
  })

  it("a throwing loop condition or update runs after the previous iteration's mutation", () => {
    expect(codes([whileLoop([store], boomCall(1))])).toEqual(["TSL-E307"])
    expect(codes([forLoop([], lit(1, 3), [{ k: "expr", expr: boomCall(1) }], [store])])).toEqual(["TSL-E307"])
    expect(codes([forLoop([], boomCall(1), [], [store])])).toEqual(["TSL-E307"])
  })

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("a throwing call in statement position %s before the mutation, inside a loop body, is TSL-E307", (_name, mk) => {
    expect(codes([whileLoop([mk(boomCall(5)), store])])).toEqual(["TSL-E307"])
  })

  it.each(exprPositions.map(([name, mk]) => [name, mk] as const))("a throwing call in expression position %s before the mutation, inside a loop body, is TSL-E307", (_name, mk) => {
    expect(codes([whileLoop([{ k: "expr", expr: mk(boomCall(5)) }, store])])).toEqual(["TSL-E307"])
  })

  it.each(blockHosts.map(([name, host]) => [name, host] as const))("a throw in block position %s and the mutation elsewhere in the same loop body is TSL-E307", (_name, host) => {
    expect(codes([whileLoop([host(boomStmt), store])])).toEqual(["TSL-E307"])
    expect(codes([whileLoop([boomStmt, host(store)])])).toEqual(["TSL-E307"])
  })

  it("the throw and the mutation may sit in different nested loops of the same cycle", () => {
    expect(codes([whileLoop([boomStmt, forOf([store])])])).toEqual(["TSL-E307"])
    expect(codes([whileLoop([forOf([boomStmt]), store])])).toEqual(["TSL-E307"])
  })

  it("a throw guarded by a condition that is never true is still refused (conservative)", () => {
    const guarded: TsirStmt = { k: "if", cond: { k: "lit", value: false, type: { k: "bool" }, span: at(4) }, then: [boomStmt], else: [] }
    expect(codes([whileLoop([guarded, store])])).toEqual(["TSL-E307"])
  })

  it("control: a throw before the loop, or in a once-only init / iterable, is accepted", () => {
    expect(codes([boomStmt, whileLoop([store])])).toEqual([])
    expect(codes([forLoop([boomStmt], lit(1, 3), [], [store])])).toEqual([])
    expect(codes([{ k: "forOf", binding: "l:mut_y" as never, iterable: boomCall(5), body: [store], label: null }])).toEqual([])
  })

  it("control: a loop that mutates and calls only non-throwing functions is accepted", () => {
    expect(codes([whileLoop([{ k: "expr", expr: calmCall(5) }, store])])).toEqual([])
    expect(codes([whileLoop([store])])).toEqual([])
  })

  it("control: a loop that throws and mutates only a non-parameter is accepted", () => {
    const local: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: "l:mut_other" as never }, name: "f" }, value: lit(1, 20) }
    expect(codes([whileLoop([boomStmt, local])])).toEqual([])
  })

  it("a throwing callee is identified by declaration id, not by name", () => {
    // `boom` in another module is not this module's `boom`: only its id counts.
    const twin = syntheticProgram([
      { name: "calm", exported: false, body: [{ k: "return", value: lit(1, 2) }] },
      { name: "mut", exported: true, params: [{ name: "p" }], mutated: ["p"], body: [whileLoop([{ k: "expr", expr: { k: "call", callee: "v:other.ts#boom" as never, args: [], type: num, span: at(5) } }, store])] },
    ])
    expect(analyzeParamOwnership(twin, { ownsParamNames: owned }).violations).toEqual([])
  })

  it("the extracted probes: c6 (for), for-of and while shapes are TSL-E307; the guard-before-loop and no-throw shapes are not", async () => {
    const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
    const { program: extracted } = await extractProgram("packages/front/test/fixtures/ownership-local/tsconfig.json", { repoRoot: root, keepReceiverMutation: true })
    const byName = (name: string) => extracted.modules.flatMap((m) => m.functions).find((f) => f.name === name)
    const ownsAll = new Map<DeclId, string[]>()
    for (const name of ["c6", "c6ForOf", "c6While", "guardBeforeLoop", "loopNoThrow"]) ownsAll.set(byName(name)!.id, ["b"])
    const analysis = analyzeParamOwnership(extracted, { ownsParamNames: ownsAll })
    const codesOf = (name: string) => analysis.violations.filter((v) => v.decl === byName(name)!.id).map((v) => v.code)
    expect(codesOf("c6")).toEqual(["TSL-E307"])
    expect(codesOf("c6ForOf")).toEqual(["TSL-E307"])
    expect(codesOf("c6While")).toEqual(["TSL-E307"])
    expect(codesOf("guardBeforeLoop")).toEqual([])
    expect(codesOf("loopNoThrow")).toEqual([])
  })
})

/** T-P0-40: every way `mutatesParams` can mark a parameter is a mutation SITE
 * of the throw-path rule (spec 007 §8); before, only an assignment rooted at
 * the parameter was, so `b.items.push(1); boom()` and `inner(b); boom()` were
 * accepted with the partial mutation dropped on the throw path. */
describe("throw-path rule over every mutation site (T-P0-40)", () => {
  const at = (start: number) => ({ file: "input.ts", start, end: start + 1, line: 1, column: start })
  const num = { k: "num" } as const
  const ref = { k: "ref", decl: "t:input.ts#Rec" } as const
  const lit = (value: number, start: number): TsirExpr => ({ k: "lit", value, type: num, span: at(start) })
  const boomCall = (start: number): TsirExpr => ({ k: "call", callee: "v:input.ts#boom" as never, args: [], type: num, span: at(start) })
  const pVar = (start: number): TsirExpr => ({ k: "var", ref: "l:mut_p" as never, type: ref, span: at(start) })
  const pushOnP = (start: number): TsirExpr => ({ k: "extCall", ext: "x:es/Array#prototype.push" as never, receiver: { k: "field", obj: pVar(start), name: "items", optionalChain: false, type: ref, span: at(start) }, args: [lit(1, start + 1)], type: num, span: at(start) })
  const callTo = (callee: string, start: number): TsirExpr => ({ k: "call", callee: `v:input.ts#${callee}` as never, args: [pVar(start + 1)], type: num, span: at(start) })
  const owned = new Map<DeclId, string[]>([["v:input.ts#mut" as DeclId, ["p"]]])
  const program = (body: readonly TsirStmt[]) =>
    syntheticProgram([
      { name: "boom", exported: false, throws: true, body: [{ k: "throw", value: lit(1, 1) }] },
      { name: "inner", exported: false, params: [{ name: "q" }], mutated: ["q"], body: [{ k: "assign", target: { k: "field", base: { k: "local", local: "l:inner_q" as never }, name: "f" }, value: lit(1, 2) }] },
      { name: "reader", exported: false, params: [{ name: "q" }], body: [{ k: "return", value: { k: "field", obj: { k: "var", ref: "l:reader_q" as never, type: ref, span: at(3) }, name: "f", optionalChain: false, type: num, span: at(3) } }] },
      { name: "mut", exported: true, params: [{ name: "p" }], mutated: ["p"], body },
    ])
  const codes = (body: readonly TsirStmt[]): readonly string[] =>
    analyzeParamOwnership(program(body), { ownsParamNames: owned }).violations.filter((v) => v.decl === "v:input.ts#mut").map((v) => v.code)
  const expr = (e: TsirExpr): TsirStmt => ({ k: "expr", expr: e })
  const whileLoop = (body: readonly TsirStmt[]): TsirStmt => ({ k: "loop", kind: "while", init: [], cond: lit(1, 0), update: [], body, label: null })

  it("a mutating-table call on the parameter, then a throw: TSL-E307; the throw first: accepted", () => {
    expect(codes([expr(pushOnP(20)), expr(boomCall(50))])).toEqual(["TSL-E307"])
    expect(codes([expr(boomCall(5)), expr(pushOnP(20))])).toEqual([])
  })

  it("a call to a callee that mutates the parameter, then a throw: TSL-E307; the throw first: accepted", () => {
    expect(codes([expr(callTo("inner", 20)), expr(boomCall(50))])).toEqual(["TSL-E307"])
    expect(codes([expr(boomCall(5)), expr(callTo("inner", 20))])).toEqual([])
  })

  it("a write through a local alias of the parameter, then a throw: TSL-E307", () => {
    const alias: TsirStmt = { k: "let", id: "l:mut_c" as never, name: "c", type: ref, mutable: false, init: pVar(10) }
    const write: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: "l:mut_c" as never }, name: "f" }, value: lit(1, 20) }
    expect(codes([alias, write, expr(boomCall(50))])).toEqual(["TSL-E307"])
    expect(codes([expr(boomCall(5)), alias, write])).toEqual([])
  })

  it("the loop back-edge: a throw before a mutating call or callee in the same loop body is TSL-E307", () => {
    expect(codes([whileLoop([expr(boomCall(5)), expr(pushOnP(20))])])).toEqual(["TSL-E307"])
    expect(codes([whileLoop([expr(boomCall(5)), expr(callTo("inner", 20))])])).toEqual(["TSL-E307"])
  })

  it("control: a read-only callee after the first mutation site is no mutation, a throw before it stays accepted", () => {
    const store: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: "l:mut_p" as never }, name: "f" }, value: lit(1, 20) }
    expect(codes([expr(boomCall(5)), store, expr(callTo("reader", 30))])).toEqual([])
    expect(codes([whileLoop([expr(boomCall(5)), expr(callTo("reader", 20))]), store])).toEqual([])
  })

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("a mutating call in statement position %s is a mutation site", (_name, mk) => {
    expect(codes([mk(pushOnP(20)), expr(boomCall(50))])).toEqual(["TSL-E307"])
  })

  it.each(exprPositions.map(([name, mk]) => [name, mk] as const))("a mutating call in expression position %s is a mutation site", (_name, mk) => {
    expect(codes([expr(mk(pushOnP(20))), expr(boomCall(50))])).toEqual(["TSL-E307"])
  })

  it.each(exprPositions.map(([name, mk]) => [name, mk] as const))("a mutating callee call in expression position %s is a mutation site", (_name, mk) => {
    expect(codes([expr(mk(callTo("inner", 20))), expr(boomCall(50))])).toEqual(["TSL-E307"])
  })
})
