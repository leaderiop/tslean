import { describe, expect, it } from "vitest"
import type { DeclId, TsirProgram } from "@ts-lean/tsir"
import type { TsirExpr, TsirStmt } from "@ts-lean/tsir"
import { catalogueRows, type BuiltinRow } from "@ts-lean/tsir/builtins"
import { analyzeParamOwnership, type ParamOwnershipOptions } from "../src/ownership/params.ts"
import { NON_THROWING } from "./support/lib-members.ts"
import { LibraryRegistry, libraryRegistry } from "../src/registry/index.ts"
import { extractProgram } from "../src/extract.ts"
import { blockHosts, exprPositions, stmtPositions, syntheticProgram } from "../../tsir/test/support/positions.ts"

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

  it("a call after the mutation throws where the last of a chain calls a function value, in either order of the chain", () => {
    const pid = "l:touch_b"
    const names = Array.from({ length: 6 }, (_, i) => `f${i}`)
    const chain = names.map((name, i) => ({ name, params: ["g"], mutated: [], body: [{ k: "expr", expr: callE(i === 5 ? "l:f5_g" : `v:input.ts#f${i + 1}`, [], 60 + i) }] }))
    const touch = { name: "touch", params: ["b"], mutated: ["b"], body: [{ k: "assign", target: { k: "local", local: pid }, value: objE(10), span: spanAt(5) }, { k: "expr", expr: callE("v:input.ts#f0", [], 50) }] }
    const caller = { name: "caller", params: ["x"], mutated: [], body: [{ k: "expr", expr: callE("v:input.ts#touch", [objE(80)], 70) }] }
    for (const order of [chain, chain.toReversed()]) expect(analyzeParamOwnership(buildProgram([touch, caller, ...order])).violations.map((v) => v.code)).toEqual(["TSL-E307"])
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
    // The entries of the map: its JSON text is `{}`, whatever it holds.
    const text = (result: typeof first): string => JSON.stringify([[...result.backwardFns], result.violations, result.assumedContracts])
    expect(first.backwardFns.size + first.violations.length).toBeGreaterThan(0)
    expect(text(second)).toBe(text(first))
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
      { name: "caller", exported: true, params: [{ name: "q" }], body: [{ k: "expr", expr: { k: "call", callee: "v:input.ts#mut" as never, args: [{ k: "object", decl: "t:input.ts#Rec" as never, fields: [], type: { k: "ref", decl: "t:input.ts#Rec" as never }, span: at(200) }], type: num, span: at(199) } }] },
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
    const { program: extracted } = await extractProgram("packages/front/test/fixtures/ownership-local/tsconfig.json", { repoRoot: root, keepReceiverMutation: true, reportOwnershipOnly: true })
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

/** T-P0-41: the throw sites of R-ThrowPath are every call that can throw in
 * JavaScript after the first mutation: externals (unless a built-in read that
 * cannot throw on well-typed operands), library models whose registry entry
 * records `throws`, calls through function values, and function values handed
 * to built-ins; a callback's body is a repeated region. */
describe("throw sites: externals, library models, function values (T-P0-41)", () => {
  const at = (start: number) => ({ file: "input.ts", start, end: start + 1, line: 1, column: start })
  const num = { k: "num" } as const
  const fnType = { k: "fn", params: [], result: num, throws: null } as const
  const lit = (value: number, start: number): TsirExpr => ({ k: "lit", value, type: num, span: at(start) })
  const store: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: "l:mut_p" as never }, name: "f" }, value: lit(1, 20) }
  const ext = (id: string, start: number, args: readonly TsirExpr[] = [lit(1, start + 1)], receiver: TsirExpr | undefined = lit(0, start)): TsirExpr =>
    ({ k: "extCall", ext: id as never, ...(receiver === undefined ? {} : { receiver }), args, type: num, span: at(start) }) as TsirExpr
  const lib = (model: string, start: number, args: readonly TsirExpr[] = []): TsirExpr => ({ k: "libCall", model: model as never, form: null, receiver: lit(0, start), args, type: num, span: at(start) })
  const owned = new Map<DeclId, string[]>([["v:input.ts#mut" as DeclId, ["p"]]])
  const program = (body: readonly TsirStmt[]) =>
    syntheticProgram([
      { name: "boom", exported: false, throws: true, body: [{ k: "throw", value: lit(1, 1) }] },
      { name: "calm", exported: false, body: [{ k: "return", value: lit(1, 2) }] },
      { name: "mut", exported: true, params: [{ name: "p" }, { name: "g", type: fnType }], mutated: ["p"], body },
    ])
  const codes = (body: readonly TsirStmt[], registry?: LibraryRegistry): readonly string[] =>
    analyzeParamOwnership(program(body), registry === undefined ? { ownsParamNames: owned } : { ownsParamNames: owned, registry }).violations.map((v) => v.code)
  const expr = (e: TsirExpr): TsirStmt => ({ k: "expr", expr: e })
  const whileLoop = (body: readonly TsirStmt[]): TsirStmt => ({ k: "loop", kind: "while", init: [], cond: lit(1, 0), update: [], body, label: null })

  it("the probe's read (`String#indexOf`) is not a throw site; a package external is", () => {
    expect(codes([store, expr(ext("x:es/String#prototype.indexOf", 50))])).toEqual([])
    expect(codes([store, expr(ext("x:effect/Effect#runSync", 50))])).toEqual(["TSL-E307"])
    expect(codes([store, expr(ext("x:setTimeout", 50, [lit(1, 51)], undefined))])).toEqual(["TSL-E307"])
  })

  const idOf = (owner: string, member: string): string =>
    /Constructor$|^Math$|^JSON$/.test(owner) ? `x:es/${owner}#${member}` : `x:es/${owner}#prototype.${member}`
  // The members the catalogue says throw by themselves: a read (it writes nothing, keeps no argument)
  // whose throw rule is not `never`, called with an argument that does not rule the throw out (T-P6-322). Their classification against the TypeScript lib is
  // `builtins-lib.test.ts`'s job; here each one must be a throw site after the first mutation. A static
  // is spelled by its `*Constructor` interface (as the resolver names it) and the namespace objects bare.
  const NAMESPACE = new Set(["Math", "JSON", "Reflect", "Atomics"])
  const catalogueId = (row: BuiltinRow): string => {
    const { owner, member, placement } = row.ref
    if (placement === "instance") return `x:es/${owner}#prototype.${member}`
    if (NAMESPACE.has(owner)) return `x:es/${owner}#${member}`
    return `x:es/${owner}Constructor#${member}`
  }
  const throwing = catalogueRows()
    .filter((row) => row.facts.writes === null && !row.facts.retainsArgs && row.facts.throws.k !== "never")
    .map((row) => [row.ref.owner, row.ref.member, catalogueId(row)] as const)

  it("the catalogue names the throwing reads of the non-retaining owners", () => {
    expect(throwing.length).toBeGreaterThan(30)
  })

  it.each(throwing)("%s#%s after the first mutation is TSL-E307; before it, accepted", (_owner, _member, id) => {
    const any: TsirExpr = { k: "var", ref: "l:mut_a" as never, type: { k: "opaque", origin: { k: "lib", name: "unknown" } }, span: at(51) }
    // One argument of unknown type, three for a member whose further arguments decide (`localeCompare`, `String.raw`), or a
    // width that makes a text longer than the engine allows (`padEnd`).
    expect([[any], [any, any, any], [lit(2 ** 30, 51)]].map((args) => codes([store, expr(ext(id, 50, args))]))).toContainEqual(["TSL-E307"])
    expect(codes([expr(ext(id, 5, [any, any, any])), store])).toEqual([])
  })

  it("a conversion of a number without an argument, or with a literal in range, is not a throw site (T-P6-322)", () => {
    for (const id of ["toFixed", "toExponential", "toPrecision", "toString", "toLocaleString"].map((m) => `x:es/Number#prototype.${m}`)) expect(codes([store, expr(ext(id, 50, []))]), id).toEqual([])
    expect(codes([store, expr(ext("x:es/Number#prototype.toFixed", 50, [lit(2, 51)]))])).toEqual([])
    expect(codes([store, expr(ext("x:es/Number#prototype.toFixed", 50, [lit(101, 51)]))])).toEqual(["TSL-E307"])
  })

  it.each(Object.entries(NON_THROWING).flatMap(([owner, members]) => [...members].map((member) => [owner, member] as const)))("control: %s#%s after the first mutation is not a throw site", (owner, member) => {
    expect(codes([store, expr(ext(idOf(owner, member), 50))])).toEqual([])
  })

  it("reduce throws only without an initial value", () => {
    expect(codes([store, expr(ext("x:es/Array#prototype.reduce", 50, [lit(1, 51)]))])).toEqual(["TSL-E307"])
    expect(codes([store, expr(ext("x:es/Array#prototype.reduce", 50, [lit(1, 51), lit(0, 52)]))])).toEqual([])
  })

  it("a mutating built-in (a retaining owner member) is a throw site", () => {
    expect(codes([store, expr(ext("x:es/Array#prototype.push", 50))])).toEqual(["TSL-E307"])
  })

  it("a library model throws exactly when its registry entry records `throws`; no registry or an unknown model is a throw site", async () => {
    const registry = await libraryRegistry
    const silent = registry.entries().find((e) => e.kind !== "type" && e.throws === undefined)!
    const loud = registry.entries().find((e) => e.throws !== undefined)
    expect(codes([store, expr(lib(silent.id, 50))], registry)).toEqual([])
    if (loud !== undefined) expect(codes([store, expr(lib(loud.id, 50))], registry)).toEqual(["TSL-E307"])
    expect(codes([store, expr(lib("lib:es/Nowhere#prototype.m", 50))], registry)).toEqual(["TSL-E307"])
    expect(codes([store, expr(lib(silent.id, 50))])).toEqual(["TSL-E307"])
  })

  // T-P3-10: the `pkg:` branch of `externalMayThrow` (a `libCall` whose model is no ES built-in, so the
  // registry entry's `throws` decides). The real registry holds no throwing `pkg:` entry, so the test above
  // never reaches it with one (`if (loud !== undefined)`): a synthetic registry does (the `throws.test.ts`
  // pattern). Kills "ignore `throws`" (always false), "always a throw site" and the inverted test.
  it("a `pkg:` model is a throw site exactly when its registry entry records `throws` (synthetic registry)", () => {
    const registry = new LibraryRegistry([
      { id: "pkg:probe/mod#boom" as never, kind: "fn", status: "modelled", throws: "TypeError" },
      { id: "pkg:probe/mod#calm" as never, kind: "fn", status: "modelled" },
    ])
    expect(codes([store, expr(lib("pkg:probe/mod#boom", 50))], registry)).toEqual(["TSL-E307"])
    expect(codes([store, expr(lib("pkg:probe/mod#calm", 50))], registry)).toEqual([])
    // Before the first mutation neither is "after" it.
    expect(codes([expr(lib("pkg:probe/mod#boom", 5)), store], registry)).toEqual([])
    // A `pkg:` id the registry does not know, and the silent model with no registry at all, are throw sites.
    expect(codes([store, expr(lib("pkg:probe/mod#unknown", 50))], registry)).toEqual(["TSL-E307"])
    expect(codes([store, expr(lib("pkg:probe/mod#calm", 50))])).toEqual(["TSL-E307"])
  })

  // T-BLT-11: a modelled constructor is judged by its selected FORM, like every other ES `libCall`
  // (`libCallThrows`): no form of `Map` / `Set` records an error (ECMA-262 §24.1.1.1 / §24.2.1.1 on the
  // argument kinds the forms accept), so building one after the first mutation is no throw site. Node
  // agrees (the `ownership-params` fixture's `*AfterMut` constructors run to completion and keep the write).
  const CONSTRUCTOR_FORMS: ReadonlyArray<readonly [string, string]> = [
    ["lib:es/Map#constructor", "Map.new"],
    ["lib:es/Map#constructor", "Map.new:copy"],
    ["lib:es/Map#constructor", "Map.new:entries"],
    ["lib:es/Set#constructor", "Set.new"],
    ["lib:es/Set#constructor", "Set.new:array"],
    ["lib:es/Set#constructor", "Set.new:copy"],
  ]
  const construct = (model: string, form: string | null, start: number): TsirExpr =>
    ({ k: "libCall", model: model as never, form: form as never, receiver: null, args: [], type: num, span: at(start) }) as TsirExpr

  it.each(CONSTRUCTOR_FORMS)("%s of form %s after the first mutation is not a throw site (T-BLT-11; was TSL-E307)", async (model, form) => {
    const registry = await libraryRegistry
    expect(registry.get(model as never)?.status, model).toBe("modelled")
    expect(codes([store, expr(construct(model, form, 50))], registry)).toEqual([])
    expect(codes([expr(construct(model, form, 5)), store], registry)).toEqual([])
    // The loop back-edge: the constructor is in the repeated region, with the mutation.
    expect(codes([whileLoop([store, expr(construct(model, form, 50))])], registry)).toEqual([])
  })

  it("a constructor next to a real throw site is still refused; the form is what decides", async () => {
    const registry = await libraryRegistry
    for (const [model, form] of CONSTRUCTOR_FORMS) {
      expect(codes([store, expr(construct(model, form, 50)), expr(ext("x:es/JSON#parse", 60, [lit(1, 61)], undefined))], registry), form).toEqual(["TSL-E307"])
    }
    // A constructor call no form accepts (`form: null`) is a throw site, as is every ES libCall without a form...
    for (const model of ["lib:es/Map#constructor", "lib:es/Set#constructor", "lib:es/Date#constructor"]) {
      expect(codes([store, expr(construct(model, null, 50))], registry), model).toEqual(["TSL-E307"])
    }
    // ... a model the registry does not know, and the same call without a registry.
    expect(codes([store, expr(construct("lib:es/Nowhere#constructor", "Map.new", 50))], registry)).toEqual(["TSL-E307"])
    expect(codes([store, expr(construct("lib:es/Map#constructor", "Map.new", 50))])).toEqual(["TSL-E307"])
    // The opaque form of the same constructor (an `extCall`) keeps the row's `always`: nothing says which argument it got.
    expect(codes([store, expr(ext("x:es/Map#constructor", 50, [], undefined))], registry)).toEqual(["TSL-E307"])
    expect(codes([store, expr(ext("x:es/Set#constructor", 50, [lit(1, 51)], undefined))], registry)).toEqual(["TSL-E307"])
    // Control: a modelled ES method whose selected form throws nothing is not one.
    const arr = { k: "array", elem: num, readonly: false } as const
    const flat: TsirExpr = { k: "libCall", model: "lib:es/Array#prototype.flat" as never, form: "Array.flat", receiver: { k: "var", ref: "l:mut_p" as never, type: arr, span: at(50) }, args: [], type: arr, span: at(50) }
    expect(codes([store, expr(flat)], registry)).toEqual([])
  })

  it("a call through a function value (a parameter, a local) is a throw site", () => {
    expect(codes([store, expr({ k: "call", callee: "l:mut_g" as never, args: [], type: num, span: at(50) })])).toEqual(["TSL-E307"])
    expect(codes([expr({ k: "call", callee: "l:mut_g" as never, args: [], type: num, span: at(5) }), store])).toEqual([])
  })

  it("a function value handed to a non-throwing built-in: throwing / unknown refused, non-throwing and lambda literals accepted", () => {
    const map = (arg: TsirExpr): TsirExpr => ext("x:es/Array#prototype.map", 50, [arg])
    const fnRef = (ref: string): TsirExpr => ({ k: "var", ref: ref as never, type: fnType, span: at(51) })
    expect(codes([store, expr(map(fnRef("v:input.ts#boom")))])).toEqual(["TSL-E307"])
    expect(codes([store, expr(map(fnRef("l:mut_g")))])).toEqual(["TSL-E307"])
    expect(codes([store, expr(map(fnRef("v:input.ts#calm")))])).toEqual([])
    const safe: TsirExpr = { k: "lambda", params: [], body: lit(1, 52), captures: [], type: fnType, span: at(51) }
    expect(codes([store, expr(map(safe))])).toEqual([])
    const unsafe: TsirExpr = { k: "lambda", params: [], body: { k: "call", callee: "v:input.ts#boom" as never, args: [], type: num, span: at(52) }, captures: [], type: fnType, span: at(51) }
    expect(codes([store, expr(map(unsafe))])).toEqual(["TSL-E307"])
  })

  it("a callee that calls through a function value throws (the fixpoint closes the summaries)", () => {
    const viaValue = syntheticProgram([
      { name: "apply", exported: false, params: [{ name: "h", type: fnType }], body: [{ k: "return", value: { k: "call", callee: "l:apply_h" as never, args: [], type: num, span: at(3) } }] },
      { name: "mut", exported: true, params: [{ name: "p" }, { name: "g", type: fnType }], mutated: ["p"], body: [store, expr({ k: "call", callee: "v:input.ts#apply" as never, args: [{ k: "var", ref: "l:mut_g" as never, type: fnType, span: at(51) }], type: num, span: at(50) })] },
    ])
    expect(analyzeParamOwnership(viaValue, { ownsParamNames: owned }).violations.map((v) => v.code)).toEqual(["TSL-E307"])
  })

  it("a lambda body is a repeated region: a throw before the mutation inside it is TSL-E307", () => {
    const body = (inner: readonly TsirStmt[]): TsirExpr => ({ k: "lambda", params: [], body: inner, captures: [], type: fnType, span: at(10) })
    const forEach = (inner: readonly TsirStmt[]): TsirStmt => expr(ext("x:es/Array#prototype.forEach", 9, [body(inner)]))
    expect(codes([forEach([expr({ k: "call", callee: "v:input.ts#boom" as never, args: [], type: num, span: at(11) }), store])])).toEqual(["TSL-E307"])
    expect(codes([forEach([store])])).toEqual([])
  })

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("an external throw site in statement position %s after the mutation is TSL-E307", (_name, mk) => {
    expect(codes([store, mk(ext("x:es/JSON#parse", 50, [lit(1, 51)], undefined))])).toEqual(["TSL-E307"])
  })

  it.each(exprPositions.map(([name, mk]) => [name, mk] as const))("an external throw site in expression position %s after the mutation is TSL-E307", (_name, mk) => {
    expect(codes([store, expr(mk(ext("x:es/JSON#parse", 50, [lit(1, 51)], undefined)))])).toEqual(["TSL-E307"])
  })

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("the loop back-edge: an external throw site in statement position %s before the mutation in a loop body is TSL-E307", (_name, mk) => {
    expect(codes([whileLoop([mk(ext("x:es/JSON#parse", 5, [lit(1, 6)], undefined)), store])])).toEqual(["TSL-E307"])
  })

  // Reviewer amendment (T-P0-41): `join` / `toString` / `toSorted()` run ToString
  // on every element, i.e. an object element's own `toString` (a record may carry
  // a throwing function-valued `toString`): a throw site unless every element is
  // primitive. `Array.from` of an array-like `{ length: 2 ** 32 }` is a RangeError.
  it.each(
    ["Array", "ReadonlyArray"].flatMap((owner) =>
      catalogueRows()
        .filter((row) => row.ref.owner === "Array" && row.ref.placement === "instance" && ["join", "toString", "toSorted"].includes(row.ref.member))
        .map((row) => [owner, row.ref.member] as const),
    ),
  )(
    "%s#%s stringifies its elements: a throw site unless every element is primitive",
    (owner, member) => {
      const record = { k: "ref", decl: "t:input.ts#R" } as const
      const arrayOf = (elem: unknown): TsirExpr => ({ k: "var", ref: "l:mut_xs" as never, type: { k: "array", elem, readonly: false } as never, span: at(49) })
      const call = (elem: unknown, args: readonly TsirExpr[] = []): TsirStmt => expr(ext(`x:es/${owner}#prototype.${member}`, 50, args, arrayOf(elem)))
      expect(codes([store, call(record)])).toEqual(["TSL-E307"])
      expect(codes([store, call({ k: "array", elem: record, readonly: true })])).toEqual(["TSL-E307"])
      expect(codes([store, call({ k: "option", some: record, none: "undef" })])).toEqual(["TSL-E307"])
      expect(codes([store, expr(ext(`x:es/${owner}#prototype.${member}`, 50, [], lit(0, 49)))])).toEqual(["TSL-E307"])
      expect(codes([call(record), store])).toEqual([])
      for (const safe of [num, { k: "str" }, { k: "option", some: { k: "str" }, none: "undef" }, { k: "array", elem: num, readonly: true }, { k: "tuple", elems: [num, { k: "bool" }], readonly: false }]) {
        expect(codes([store, call(safe)])).toEqual([])
      }
      if (member === "toSorted") expect(codes([store, call(record, [{ k: "lambda", params: [], body: lit(0, 52), captures: [], type: { k: "fn", params: [], result: num, throws: null }, span: at(51) }])])).toEqual([])
    },
  )

  it("Array.from is a throw site (an array-like source of length 2 ** 32 is a RangeError)", () => {
    expect(codes([store, expr(ext("x:es/ArrayConstructor#from", 50, [lit(1, 51)], undefined))])).toEqual(["TSL-E307"])
    expect(codes([expr(ext("x:es/ArrayConstructor#from", 5, [lit(1, 6)], undefined)), store])).toEqual([])
  })

  // Node agrees with the verdicts above (T-BLT-11): each constructor after a mutation runs to completion and the
  // write survives (JavaScript keeps it); the control, which the front still refuses, throws and keeps it too.
  it("Node: a modelled constructor after the first mutation never throws, and the write is kept", async () => {
    const fixture = (await import("./fixtures/ownership-params/input.ts")) as unknown as Record<string, (...args: any[]) => unknown>
    const bag = () => ({ n: 0, items: [] as number[] })
    const run = (name: string, ...args: unknown[]): { result: unknown; n: number } => {
      const b = bag()
      const result = fixture[name]!(b, ...args)
      return { result, n: b.n }
    }
    expect(run("emptySetAfterMut")).toEqual({ result: 0, n: 1 })
    expect(run("emptyMapAfterMut")).toEqual({ result: 0, n: 1 })
    expect(run("setOfArrayAfterMut", [3, 1, 3])).toEqual({ result: 2, n: 1 })
    expect(run("setCopyAfterMut", new Set([1, 2]))).toEqual({ result: 2, n: 1 })
    expect(run("mapCopyAfterMut", new Map([["a", 1]]))).toEqual({ result: 1, n: 1 })
    expect(run("mapEntriesAfterMut", [["a", 1], ["a", 2]])).toEqual({ result: 1, n: 1 })
    expect(run("setInLoopAfterMut", [1, 2, 2])).toEqual({ result: 6, n: 2 })
    // The control: the `repeat` throws (RangeError) after the first write, which JavaScript keeps.
    const b = bag()
    expect(() => fixture.setThenRepeatAfterMut!(b, [1], "x", -1)).toThrow(RangeError)
    expect(b.n).toBe(1)
  })

  it("the extracted probes", async () => {
    const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
    const { program: extracted } = await extractProgram("packages/front/test/fixtures/ownership-params/tsconfig.json", { repoRoot: root, keepReceiverMutation: true, reportOwnershipOnly: true })
    const fns = extracted.modules.flatMap((m) => m.functions)
    const ownsAll = new Map<DeclId, string[]>(fns.map((f) => [f.id, ["b"]]))
    const analysis = analyzeParamOwnership(extracted, { ownsParamNames: ownsAll, registry: await libraryRegistry })
    const codesOf = (name: string) => {
      const fn = fns.find((f) => f.name === name)
      expect(fn, name).toBeDefined()
      return analysis.violations.filter((v) => v.decl === fn!.id).map((v) => v.code)
    }
    for (const name of ["repeatAfterMut", "fnValueAfterMut", "callbackValueAfterMut", "callbackRegion"]) expect(codesOf(name), name).toEqual(["TSL-E307"])
    for (const name of ["extAfterMut", "repeatBeforeMut", "pureReadsAfterMut", "safeCallbackAfterMut"]) expect(codesOf(name), name).toEqual([])
    // T-BLT-11: a modelled constructor after the first mutation is no throw site; next to a real one it is still refused.
    for (const name of ["emptySetAfterMut", "emptyMapAfterMut", "setOfArrayAfterMut", "setCopyAfterMut", "mapCopyAfterMut", "mapEntriesAfterMut", "setInLoopAfterMut"]) expect(codesOf(name), name).toEqual([])
    expect(codesOf("setThenRepeatAfterMut")).toEqual(["TSL-E307"])
  })
})

/** T-P0-43: R-UniqueParam's last use is not enough: a reference created BEFORE
 * the call (an alias, a store, a capture, the callee's other parameter) is still
 * reachable and observes the mutation, while the backward function rebinds only
 * the argument name (spec 007 §4). */
describe("uniqueness of a last-use argument (T-P0-43)", () => {
  it("the extracted probes are TSL-E301; the controls are accepted", async () => {
    const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
    const { program: extracted } = await extractProgram("packages/front/test/fixtures/ownership-local/tsconfig.json", { repoRoot: root, keepReceiverMutation: true, reportOwnershipOnly: true })
    const fns = extracted.modules.flatMap((m) => m.functions)
    const analysis = analyzeParamOwnership(extracted)
    const touchId = fns.find((f) => f.name === "touch")!.id
    const touchReadId = fns.find((f) => f.name === "touchRead")!.id
    const messages = analysis.violations.filter((v) => v.decl === touchId || v.decl === touchReadId).map((v) => v.message)
    for (const caller of ["aliasBefore", "storedBefore", "wrappedBefore", "sameTwice", "partOfOther"]) {
      expect(messages.some((m) => m.includes(`call site in ${fns.find((f) => f.name === caller)!.id} `)), caller).toBe(true)
    }
    for (const caller of ["freshArg", "readBefore", "deadStoreAfter"]) {
      expect(messages.some((m) => m.includes(`call site in ${fns.find((f) => f.name === caller)!.id} `)), caller).toBe(false)
    }
    expect(analysis.backwardFns.has(touchId)).toBe(false)
  })

  const at = (start: number) => ({ file: "input.ts", start, end: start + 1, line: 1, column: start })
  const ref = { k: "ref", decl: "t:input.ts#Rec" } as const
  const arrT = { k: "array", elem: ref, readonly: false } as const
  const num = { k: "num" } as const
  const X = "l:caller_x"
  const x = (start: number): TsirExpr => ({ k: "var", ref: X as never, type: ref, span: at(start) })
  const obj = (start: number, fields: ReadonlyArray<{ name: string; value: TsirExpr }> = []): TsirExpr => ({ k: "object", decl: "t:input.ts#Rec" as never, fields, type: ref, span: at(start) })
  const letX: TsirStmt = { k: "let", id: X as never, name: "x", type: ref, mutable: false, init: obj(1) }
  const touchCall = (args: readonly TsirExpr[], start: number): TsirStmt => ({ k: "expr", expr: { k: "call", callee: "v:input.ts#touch" as never, args, type: num, span: at(start) } })
  const touch = { name: "touch", exported: false, params: [{ name: "b" }, { name: "c" }], mutated: ["b"], body: [{ k: "assign", target: { k: "field", base: { k: "local", local: "l:touch_b" as never }, name: "f" }, value: { k: "lit", value: 1, type: num, span: at(0) } }] as TsirStmt[] }
  const codes = (body: readonly TsirStmt[], params: ReadonlyArray<{ name: string }> = []): readonly string[] =>
    analyzeParamOwnership(syntheticProgram([touch, { name: "caller", exported: true, params, body }])).violations.filter((v) => v.decl === "v:input.ts#touch").map((v) => v.code)
  const push = (arg: TsirExpr, start: number): TsirExpr => ({ k: "extCall", ext: "x:es/Array#prototype.push" as never, receiver: { k: "var", ref: "l:caller_bag" as never, type: arrT, span: at(start) }, args: [arg], type: num, span: at(start) })
  const letBag: TsirStmt = { k: "let", id: "l:caller_bag" as never, name: "bag", type: arrT, mutable: false, init: { k: "array", items: [], type: arrT, span: at(2) } }

  it("controls: a fresh last use, a caller parameter's last use", () => {
    expect(codes([letX, touchCall([x(50), obj(52)], 49)])).toEqual([])
    expect(codes([touchCall([{ k: "var", ref: "l:caller_p" as never, type: ref, span: at(50) }, obj(52)], 49)], [{ name: "p" }])).toEqual([])
  })

  it("an alias, a store, a wrap, a capture before the call: TSL-E301", () => {
    expect(codes([letX, { k: "let", id: "l:caller_y" as never, name: "y", type: ref, mutable: false, init: x(10) }, touchCall([x(50), obj(52)], 49)])).toEqual(["TSL-E301"])
    expect(codes([letX, letBag, { k: "expr", expr: push(x(10), 9) }, touchCall([x(50), obj(52)], 49)])).toEqual(["TSL-E301"])
    expect(codes([letX, { k: "let", id: "l:caller_w" as never, name: "w", type: ref, mutable: false, init: obj(10, [{ name: "inner", value: x(11) }]) }, touchCall([x(50), obj(52)], 49)])).toEqual(["TSL-E301"])
    const lambda: TsirExpr = { k: "lambda", params: [], body: { k: "lit", value: 1, type: num, span: at(11) }, captures: [X as never], type: { k: "fn", params: [], result: num, throws: null }, span: at(10) }
    expect(codes([letX, { k: "let", id: "l:caller_g" as never, name: "g", type: ref, mutable: false, init: lambda }, touchCall([x(50), obj(52)], 49)])).toEqual(["TSL-E301"])
  })

  it("the same call passes the argument again, directly or inside another argument: TSL-E301", () => {
    expect(codes([letX, touchCall([x(50), x(51)], 49)])).toEqual(["TSL-E301"])
    expect(codes([letX, touchCall([x(50), obj(51, [{ name: "inner", value: x(52) }])], 49)])).toEqual(["TSL-E301"])
  })

  it("a local bound to a value allocated elsewhere: TSL-E301", () => {
    const bound: TsirStmt = { k: "let", id: X as never, name: "x", type: ref, mutable: false, init: { k: "field", obj: { k: "var", ref: "l:caller_p" as never, type: ref, span: at(1) }, name: "inner", optionalChain: false, type: ref, span: at(1) } }
    expect(codes([bound, touchCall([x(50), obj(52)], 49)], [{ name: "p" }])).toEqual(["TSL-E301"])
  })


  // Reviewer amendment: the argument itself is fresh and unaliased, but it HOLDS
  // a value another name holds (T-P0-42 contents): the callee may write below
  // its slots (`w.inner.n = 1`), which the other holder observes, while the
  // backward function rebinds only the argument. Node: `const x = { n: 0 };
  // const w = { inner: x }; touchW(w); x.n` is 1.
  it("an argument that holds, by reference, a value another name holds: TSL-E301; fresh contents accepted", () => {
    const W = "l:caller_w"
    const w = (start: number): TsirExpr => ({ k: "var", ref: W as never, type: ref, span: at(start) })
    const letW = (inner: TsirExpr): TsirStmt => ({ k: "let", id: W as never, name: "w", type: ref, mutable: false, init: obj(10, [{ name: "inner", value: inner }]) })
    expect(codes([letX, letW(x(11)), touchCall([w(50), obj(52)], 49)])).toEqual(["TSL-E301"])
    const moduleValue: TsirExpr = { k: "var", ref: "v:input.ts#SHARED" as never, type: ref, span: at(11) }
    expect(codes([letW(moduleValue), touchCall([w(50), obj(52)], 49)])).toEqual(["TSL-E301"])
    const storeInto: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: W as never }, name: "inner" }, value: x(20) }
    expect(codes([letX, letW(obj(11)), storeInto, touchCall([w(50), obj(52)], 49)])).toEqual(["TSL-E301"])
    expect(codes([letW(obj(11)), touchCall([w(50), obj(52)], 49)])).toEqual([])
  })

  // Reviewer of T-P0-44: the same holds for an argument that IS a fresh literal.
  // Node: `const a = { n: 0 }; touch({ inner: a }); a.n` is 1 when `touch` writes
  // `w.inner.n`, and `bumpAll([a])` (a write through a for-of binding over the
  // parameter, pending since T-P0-44) makes `a.n` 1; the backward function's
  // updated literal is dropped, so the model keeps 0.
  it("a fresh literal argument that holds a value another name holds: TSL-E301; fresh contents accepted", () => {
    expect(codes([letX, touchCall([obj(50, [{ name: "inner", value: x(51) }]), obj(52)], 49)])).toEqual(["TSL-E301"])
    const items = (values: readonly TsirExpr[]): TsirExpr => ({ k: "array", items: values.map((value) => ({ k: "item", value })), type: arrT, span: at(50) }) as TsirExpr
    expect(codes([letX, touchCall([items([x(51)]), obj(52)], 49)])).toEqual(["TSL-E301"])
    const moduleValue: TsirExpr = { k: "var", ref: "v:input.ts#SHARED" as never, type: ref, span: at(51) }
    expect(codes([touchCall([obj(50, [{ name: "inner", value: moduleValue }]), obj(52)], 49)])).toEqual(["TSL-E301"])
    // Controls: fresh contents; a primitive read of another name.
    expect(codes([touchCall([obj(50, [{ name: "inner", value: obj(51) }]), obj(52)], 49)])).toEqual([])
    const readN: TsirExpr = { k: "field", obj: x(51), name: "n", optionalChain: false, type: num, span: at(51) } as TsirExpr
    expect(codes([letX, touchCall([obj(50, [{ name: "n", value: readN }]), obj(52)], 49)])).toEqual([])
  })

  it.each(stmtPositions.map(([name, mk]) => [name, mk] as const))("a retaining store of the argument in statement position %s before the call: TSL-E301", (_name, mk) => {
    expect(codes([letX, letBag, mk(push(x(10), 9)), touchCall([x(50), obj(52)], 49)])).toEqual(["TSL-E301"])
  })

  it.each(exprPositions.map(([name, mk]) => [name, mk] as const))("a retaining store of the argument in expression position %s before the call: TSL-E301", (_name, mk) => {
    expect(codes([letX, letBag, { k: "expr", expr: mk(push(x(10), 9)) }, touchCall([x(50), obj(52)], 49)])).toEqual(["TSL-E301"])
  })
})

/** T-SRC-04: R-UniqueParam's fresh case is `isUniquelyOwned` (`value-sources.ts`), not a hand-listed set of literals. A
 * constructor, a conditional and a cast of fresh values holding nothing another name reaches were refused only because
 * the old fresh-argument predicate did not list them; each admission fails on `main` and passes here. The call-site argument
 * `{ inner: a }` stays refused (55baac12), and so do the fresh values that now HOLD a shared one. */
describe("T-SRC-04 a uniquely owned argument (TSL-E301)", () => {
  const FRESH_SHAPES = "packages/front/test/fixtures/fresh-shapes/tsconfig.json"
  const FILE = "packages/front/test/fixtures/fresh-shapes/input.ts"
  const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
  let cached: ReturnType<typeof extractProgram> | undefined
  const extracted = () => (cached ??= extractProgram(FRESH_SHAPES, { repoRoot: root, keepReceiverMutation: true }))
  const outcomeOf = async (name: string) => (await extracted()).outcomes.find((o) => o.decl === `v:${FILE}#${name}`)

  const ADMITTED: ReadonlyArray<readonly [string, string, string]> = [
    ["touch(new Map())", "ctorArg", "touchCtor"],
    ["touch(c ? [0] : [1])", "condArg", "touchCond"],
    ["touch([1] as number[])", "castArg", "touchCast"],
    ["touch([3, 1].sort() || [0])", "logicArg", "touchLogic"],
    ["touch([3, 1].sort())", "sortArg", "touchSort"],
    ["touch(new Map().set(\"a\", 1))", "setArg", "touchSet"],
  ]
  for (const [shape, caller, callee] of ADMITTED) {
    it(`admits ${shape} (T-SRC-04; was TSL-E301)`, async () => {
      expect(await outcomeOf(caller), caller).toMatchObject({ status: "extracted", codes: [] })
      expect(await outcomeOf(callee), callee).toMatchObject({ status: "extracted", codes: [] })
    })
  }

  it("the admitted callees are backward functions: every call site passes a uniquely owned argument", async () => {
    const { program } = await extractProgram(FRESH_SHAPES, { repoRoot: root, keepReceiverMutation: true, reportOwnershipOnly: true })
    const analysis = analyzeParamOwnership(program)
    const id = (name: string) => program.modules.flatMap((m) => m.functions).find((f) => f.name === name)!.id
    for (const [, , callee] of ADMITTED) expect(analysis.backwardFns.has(id(callee)), callee).toBe(true)
  })

  it("control: a literal argument stays accepted", async () => {
    expect(await outcomeOf("literalArg")).toMatchObject({ status: "extracted" })
  })

  for (const [shape, caller, callee] of [
    ["touch({ inner: a }): fresh storage around a shared value (55baac12)", "wrapArg", "touchWrap"],
    ["touch(c ? xs : [0]): a conditional with a shared arm", "condSharedArg", "touchCondShared"],
    ["touch(xs as number[]): a cast of a shared value", "castSharedArg", "touchCastShared"],
    ["touch(xs.slice()): the copy holds its source's elements", "sliceHoldsArg", "touchSlice"],
    ["touch(new Map().set(k, a)): the fresh map holds the shared a", "mapSetHoldsArg", "touchMapSet"],
    ["touch([{ n: 0 }].fill(a)): fill stores the shared a", "fillHoldsArg", "touchFill"],
    ["touch([b].concat([a])): concat copies the shared a", "concatHoldsArg", "touchConcat"],
  ] as const) {
    it(`keeps refusing ${shape} (T-SRC-04 negative control)`, async () => {
      const callOutcome = await outcomeOf(callee)
      expect(callOutcome, callee).toMatchObject({ status: "refused" })
      expect(callOutcome?.codes, callee).toContain("TSL-E301")
      expect(await outcomeOf(caller), caller).toMatchObject({ status: "refused" })
    })
  }
})
