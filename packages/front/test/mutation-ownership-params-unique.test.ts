// T-P2-133: R-UniqueParam (spec 007 §4, TSL-E301; ownership/params.ts) and the collection half of R-Identity (spec 007
// §5, TSL-E304; ownership/integrate.ts) on hand-built TSIR, for the shapes no source fixture reaches: a call site that
// passes no argument for a mutated parameter, and a `Set` element or `Map` key that is not primitive. `ownershipFindings` reports each
// finding once, whatever pass repeats it.
import { describe, expect, it } from "vitest"

import type { TsirProgram, TsirType } from "@ts-lean/tsir"
import { identityKeyViolations, ownershipFindings } from "../src/ownership/integrate.ts"
import { analyzeParamOwnership } from "../src/ownership/params.ts"

const NUM: TsirType = { k: "num" }
const BOX: TsirType = { k: "ref", decl: "t:input.ts#Box" as never }
const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const spanAt = (start: number) => ({ file: "input.ts", start, end: start + 1, line: 1, column: start })

const objE = (start: number) => ({ k: "object", decl: "t:input.ts#Box", fields: [], type: BOX, span: spanAt(start) })
const callE = (callee: string, args: readonly unknown[], start: number) => ({ k: "call", callee, args, type: NUM, span: spanAt(start) })

interface FnSpec {
  readonly name: string
  readonly params: readonly { readonly name: string; readonly type?: TsirType }[]
  readonly mutated?: readonly string[]
  readonly body: readonly unknown[]
}

function buildProgram(fns: readonly FnSpec[]): TsirProgram {
  return {
    modules: [
      {
        path: "input.ts",
        types: [{ k: "record", id: "t:input.ts#Box", name: "Box", fields: [{ name: "n", type: NUM, optional: false, readonly: false }], exact: true }],
        functions: fns.map((spec) => ({
          id: `v:input.ts#${spec.name}`,
          name: spec.name,
          exported: false,
          typeParams: [],
          params: spec.params.map((p) => ({ id: `l:${spec.name}_${p.name}`, name: p.name, type: p.type ?? BOX })),
          result: NUM,
          throws: null,
          effects: { throws: false, mutatesParams: (spec.mutated ?? []).map((p) => `l:${spec.name}_${p}`), mutatesCaptures: false, async: false, libEffects: [] },
          ownership: null,
          body: spec.body,
          span: SPAN,
          specs: null,
        })),
        constants: [],
        externals: [],
        assumptions: [],
      },
    ],
    diagnostics: [],
  } as unknown as TsirProgram
}

/** `touch(b)` writes its parameter. */
const TOUCH: FnSpec = {
  name: "touch",
  params: [{ name: "b" }],
  mutated: ["b"],
  body: [{ k: "assign", target: { k: "local", local: "l:touch_b" }, value: objE(6), span: spanAt(5) }],
}

const NO_ARGUMENT = "call site in v:input.ts#caller passes no argument for mutated parameter l:touch_b"

describe("R-UniqueParam call sites (TSL-E301)", () => {
  it("refuses a call site that passes no argument for a mutated parameter, once per site", () => {
    const program = buildProgram([TOUCH, { name: "caller", params: [], body: [{ k: "expr", expr: callE("v:input.ts#touch", [], 20) }, { k: "expr", expr: callE("v:input.ts#touch", [], 40) }] }])
    const analysis = analyzeParamOwnership(program)
    expect(analysis.violations).toEqual([
      { decl: "v:input.ts#touch", code: "TSL-E301", message: NO_ARGUMENT },
      { decl: "v:input.ts#touch", code: "TSL-E301", message: NO_ARGUMENT },
    ])
    expect(analysis.backwardFns.has("v:input.ts#touch" as never)).toBe(false)
    // The two sites say the same thing: the refusal is reported once.
    expect(ownershipFindings(program).refusals).toEqual([{ decl: "v:input.ts#touch", code: "TSL-E301", message: NO_ARGUMENT }])
  })
})

describe("R-Identity collections (TSL-E304)", () => {
  it("refuses a Set whose elements are compared by reference, naming the element type", () => {
    const withParam = (type: TsirType) => identityKeyViolations(buildProgram([{ name: "probe", params: [{ name: "s", type }], body: [] }])).map((v) => v.message)
    expect(withParam({ k: "set", elem: BOX })).toEqual(["a Set of t:input.ts#Box compares elements by reference (spec 007 R-Identity)"])
    expect(withParam({ k: "set", elem: { k: "array", elem: NUM, readonly: true } })).toEqual(["a Set of array compares elements by reference (spec 007 R-Identity)"])
    expect(withParam({ k: "set", elem: NUM })).toEqual([])
  })

  it("refuses a Map whose keys are compared by reference, naming the key type", () => {
    const withParam = (type: TsirType) => identityKeyViolations(buildProgram([{ name: "probe", params: [{ name: "m", type }], body: [] }])).map((v) => v.message)
    expect(withParam({ k: "map", key: BOX, value: NUM })).toEqual(["a Map keyed by t:input.ts#Box compares keys by reference (spec 007 R-Identity)"])
    expect(withParam({ k: "map", key: { k: "array", elem: NUM, readonly: true }, value: NUM })).toEqual(["a Map keyed by array compares keys by reference (spec 007 R-Identity)"])
    expect(withParam({ k: "map", key: NUM, value: NUM })).toEqual([])
  })
})
