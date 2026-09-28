import { describe, expect, it } from "vitest"
import type { TsirProgram } from "@ts-lean/tsir"
import { analyzeParamOwnership, type ParamOwnershipOptions } from "../src/ownership/params.ts"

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
