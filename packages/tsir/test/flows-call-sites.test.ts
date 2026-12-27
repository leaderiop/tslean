import { describe, expect, it } from "vitest"

import { functionFlows, givenArguments, NO_LIBRARY_FACTS, programFlowContext, programFlows, typeTable } from "../src/index.ts"
import type { DeclFlows, ProgramFlowContext, TsirExpr, TsirFunction, TsirModule, TsirProgram, TsirStmt, TsirType, TsirTypeDecl } from "../src/index.ts"
import { BOOM, NUM, lit, local, meta, span } from "./support/positions.ts"

/* T-FLOW-15 (C01.11, D-02): the flow walk types the parameters of a call of a local or a constant from the `fn` the value
 * holds, however the declared type wraps it. TSIR records the DECLARED type; TypeScript lets an optional function be called
 * only once narrowed, so `Option<fn>` (any alias depth) contributes the `fn` arm's parameters and the `none` arm is no flow.
 * A walk never throws on a callee the front produces; it still throws on a callee no front can produce (pinned below, with
 * the front-side proof that TypeScript rejects such a call before lowering). */

const REC: TsirType = { k: "ref", decl: "t:r" as never }
const ALIAS = (n: string): TsirType => ({ k: "ref", decl: `t:${n}` as never })
const optionOf = (some: TsirType, none: "undef" | "null" | "both" = "undef"): TsirType => ({ k: "option", some, none })
const fnType = (params: TsirType[], result: TsirType = NUM): TsirType => ({ k: "fn", params, result, throws: null })
const FN_REC_NUM = fnType([REC, NUM])

const decls: readonly TsirTypeDecl[] = [
  { k: "record", id: "t:r" as never, name: "r", fields: [{ name: "n", type: NUM, optional: false }], exact: true },
  { k: "alias", id: "t:Fn" as never, name: "Fn", target: FN_REC_NUM },
  { k: "alias", id: "t:OptFn" as never, name: "OptFn", target: optionOf(ALIAS("Fn")) },
  { k: "alias", id: "t:AliasOfOpt" as never, name: "AliasOfOpt", target: ALIAS("OptFn") },
  { k: "alias", id: "t:Cyc" as never, name: "Cyc", target: ALIAS("Cyc") },
]
const context: ProgramFlowContext = { types: typeTable(decls), signature: () => undefined }

const varOf = (id: string, type: TsirType): TsirExpr => ({ k: "var", ref: local(id), type, span })
const callOf = (callee: string, args: TsirExpr[]): TsirExpr => ({ k: "call", callee: callee as never, args, ...meta })
const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value })

/** `function probe(g: <gType>, r: r, n: num): num { return g(r, n) }` */
function callOfParameter(gType: TsirType, body?: (call: TsirExpr) => readonly TsirStmt[]): { fn: TsirFunction; call: TsirExpr; r: TsirExpr; n: TsirExpr } {
  const r = varOf("r", REC)
  const n = varOf("n", NUM)
  const call = callOf("l:g", [r, n])
  const fn: TsirFunction = {
    id: "v:input.ts#probe" as never,
    name: "probe",
    exported: true,
    typeParams: [],
    params: [
      { id: local("g"), name: "g", type: gType },
      { id: local("r"), name: "r", type: REC },
      { id: local("n"), name: "n", type: NUM },
    ],
    result: NUM,
    throws: BOOM,
    effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
    ownership: null,
    body: body === undefined ? [ret(call)] : body(call),
    span,
    specs: null,
  }
  return { fn, call, r, n }
}

/** The declared type each argument of the call lands in, by site. */
const landed = (flows: DeclFlows, args: readonly TsirExpr[]): (TsirType | null)[] =>
  args.map((a) => flows.sites.find((s) => s.value === a && s.rule === "parameter")?.to ?? null)

describe("a call of a local whose declared type wraps a function (T-FLOW-15)", () => {
  const cases: ReadonlyArray<readonly [string, TsirType]> = [
    ["fn", FN_REC_NUM],
    ["fn | undefined", optionOf(FN_REC_NUM)],
    ["fn | null", optionOf(FN_REC_NUM, "null")],
    ["alias of fn", ALIAS("Fn")],
    ["alias of fn | undefined", ALIAS("OptFn")],
    ["alias of an alias of fn | undefined", ALIAS("AliasOfOpt")],
    ["option of an alias of fn", optionOf(ALIAS("Fn"))],
  ]
  for (const [name, gType] of cases) {
    it(`${name}: the record argument lands at the first parameter, the number at the second`, () => {
      const { fn, r, n } = callOfParameter(gType)
      const flows = functionFlows(fn, context, NO_LIBRARY_FACTS)
      expect(landed(flows, [r, n])).toEqual([REC, NUM])
      expect(flows.opaque).toEqual([])
    })
  }

  it("a `let` local of an optional function type types the call the same way", () => {
    const { fn, r, n } = callOfParameter(NUM, (call) => [
      { k: "let", id: local("h"), name: "h", type: optionOf(FN_REC_NUM), mutable: false, init: null },
      ret({ ...call, callee: "l:h" } as TsirExpr),
    ])
    const flows = functionFlows(fn, context, NO_LIBRARY_FACTS)
    expect(landed(flows, [r, n])).toEqual([REC, NUM])
  })

  it("an argument beyond the callee's parameters is no flow", () => {
    const { fn, r, n } = callOfParameter(optionOf(fnType([REC])))
    const flows = functionFlows(fn, context, NO_LIBRARY_FACTS)
    expect(landed(flows, [r, n])).toEqual([REC, null])
  })

  it("the narrowed `none` arm is no flow position: no site is typed against the option", () => {
    const { fn } = callOfParameter(optionOf(FN_REC_NUM))
    const flows = functionFlows(fn, context, NO_LIBRARY_FACTS)
    expect(flows.sites.filter((s) => s.rule === "parameter").map((s) => s.to.k)).toEqual(["ref", "num"])
  })

  it("a local TSIR cannot type (an opaque or library value) has no declared parameters: no site, no throw", () => {
    for (const type of [{ k: "opaque", origin: { k: "lib", name: "unknown" } } as TsirType, optionOf({ k: "lib", model: "lib:es/Probe#m" as never, args: [] })]) {
      const { fn, r, n } = callOfParameter(type)
      const flows = functionFlows(fn, context, NO_LIBRARY_FACTS)
      expect(landed(flows, [r, n])).toEqual([null, null])
    }
  })

  it("a local that is no callable still throws an internal error: no front produces it (TypeScript rejects the call, see the sweep)", () => {
    for (const type of [NUM, optionOf(NUM), REC, ALIAS("Cyc"), { k: "array", elem: NUM, readonly: false } as TsirType]) {
      const { fn } = callOfParameter(type)
      expect(() => functionFlows(fn, context, NO_LIBRARY_FACTS)).toThrow(/ts-lean internal error: call of local l:g, which is not a function value/)
    }
  })

  it("a call of a local no declaration binds still throws an internal error", () => {
    const { fn } = callOfParameter(FN_REC_NUM, (call) => [ret({ ...call, callee: "l:nowhere" } as TsirExpr)])
    expect(() => functionFlows(fn, context, NO_LIBRARY_FACTS)).toThrow(/call of unknown local l:nowhere/)
  })
})

describe("a call of a module constant whose declared type wraps a function (T-FLOW-15)", () => {
  const module = (constantType: TsirType): TsirModule => {
    const r = varOf("r", REC)
    const n = varOf("n", NUM)
    const caller: TsirFunction = {
      ...callOfParameter(NUM).fn,
      id: "v:input.ts#caller" as never,
      name: "caller",
      params: [
        { id: local("r"), name: "r", type: REC },
        { id: local("n"), name: "n", type: NUM },
      ],
      body: [ret(callOf("v:input.ts#G", [r, n]))],
    }
    return {
      path: "input.ts" as never,
      types: decls,
      functions: [caller],
      constants: [{ id: "v:input.ts#G" as never, name: "G", exported: false, type: constantType, value: { k: "lit", value: 0, ...meta }, span }],
      externals: [],
      assumptions: [],
    }
  }
  const program = (m: TsirModule): TsirProgram => ({ schemaVersion: 1, project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "0" }, dependencies: {}, modules: [m], diagnostics: [], contentHash: "0".repeat(64) }) as unknown as TsirProgram

  for (const [name, type] of [
    ["fn", FN_REC_NUM],
    ["fn | undefined", optionOf(FN_REC_NUM)],
    ["alias of fn | undefined", ALIAS("OptFn")],
  ] as const) {
    it(`${name}: the constant's signature is the fn arm's parameters`, () => {
      const m = module(type)
      expect(programFlowContext([m]).signature("v:input.ts#G")).toEqual([REC, NUM])
      const flows = programFlows(program(m), NO_LIBRARY_FACTS).get("v:input.ts#caller")!
      const call = (m.functions[0]!.body[0] as { value: Extract<TsirExpr, { k: "call" }> }).value
      expect(landed(flows, call.args)).toEqual([REC, NUM])
    })
  }

  it("a constant that is no function has no signature, and a call of it throws (no front produces it)", () => {
    const m = module(NUM)
    expect(programFlowContext([m]).signature("v:input.ts#G")).toBeUndefined()
    expect(() => programFlows(program(m), NO_LIBRARY_FACTS)).toThrow(/call of unknown function v:input.ts#G/)
  })

  // T-FLOW-17 (item (d) of the T-FLOW-15 review): a constant whose type TSIR cannot see into (`opaque`, `lib`) is a callee
  // like an opaque or library local (`parameter`, `UNKNOWN_LOCAL`): its arguments land at no site, not at an internal error.
  const OPAQUE: TsirType = { k: "opaque", origin: { k: "lib", name: "es/Function" } }
  const LIB: TsirType = { k: "lib", model: "lib:es/Map#constructor" as never, args: [] }
  for (const [name, type] of [
    ["opaque", OPAQUE],
    ["lib", LIB],
    ["opaque | undefined", optionOf(OPAQUE)],
    ["an alias of an opaque", ALIAS("OpaqueFn")],
  ] as const) {
    it(`${name}: the constant has an empty signature and its call lands the arguments at no site`, () => {
      const m = { ...module(type), types: [...decls, { k: "alias", id: "t:OpaqueFn" as never, name: "OpaqueFn", target: OPAQUE } as TsirTypeDecl] }
      expect(programFlowContext([m]).signature("v:input.ts#G")).toEqual([])
      const flows = programFlows(program(m), NO_LIBRARY_FACTS).get("v:input.ts#caller")!
      const call = (m.functions[0]!.body[0] as { value: Extract<TsirExpr, { k: "call" }> }).value
      expect(landed(flows, call.args)).toEqual([null, null])
    })
  }

  it("a callee that is neither a function nor an opaque value keeps the internal error (the unknown function, and the non-callable)", () => {
    // An id no declaration carries: still an internal error, whatever the other constants are.
    const m = module(OPAQUE)
    const stray = { ...m, functions: [{ ...m.functions[0]!, body: [ret(callOf("v:input.ts#Nowhere", [varOf("r", REC), varOf("n", NUM)]))] }] }
    expect(() => programFlows(program(stray), NO_LIBRARY_FACTS)).toThrow(/call of unknown function v:input.ts#Nowhere/)
  })
})

/* T-CHK-16 (C09.14, C09.22): positions of no known type are sites nothing converts or checks at, never an internal error.
 * Hand-built TSIR (a synthetic program, or an ill-typed one the loader reports as TSL-E001) can hold an index place into a
 * heterogeneous tuple at no in-range literal, or an array literal whose type is no array; a type-valid program holds
 * neither, so the walk answers with the opaque type (spec 005 §6.1, the `place` and `element` rows) instead of throwing. */

const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const OPAQUE_TARGET: TsirType = { k: "opaque", origin: { k: "lib", name: "unknown" } }

const probeFn = (params: ReadonlyArray<{ readonly name: string; readonly type: TsirType }>, body: readonly TsirStmt[]): TsirFunction => ({
  ...callOfParameter(NUM).fn,
  id: "v:input.ts#synthetic" as never,
  name: "synthetic",
  params: params.map((p) => ({ id: local(p.name), name: p.name, type: p.type })),
  body,
})

describe("an index place into a tuple at an index that is no in-range literal (T-CHK-16, C09.22)", () => {
  const TUPLE: TsirType = { k: "tuple", elems: [STR, BOOL], readonly: false }
  const HOMOGENEOUS: TsirType = { k: "tuple", elems: [NUM, NUM], readonly: false }
  const assignAt = (tuple: TsirType, index: TsirExpr, value: TsirExpr) =>
    functionFlows(
      probeFn([{ name: "t", type: tuple }, { name: "i", type: NUM }], [{ k: "assign", target: { k: "index", base: { k: "local", local: local("t") }, index }, value }]),
      context,
      NO_LIBRARY_FACTS,
    ).sites.filter((s) => s.rule === "place")

  it("a literal in range lands at the element's type", () => {
    expect(assignAt(TUPLE, lit(0), { k: "lit", value: "s", type: STR, span }).map((s) => s.to)).toEqual([STR])
    expect(assignAt(TUPLE, lit(1), { k: "lit", value: true, type: BOOL, span }).map((s) => s.to)).toEqual([BOOL])
  })

  it("a non-literal index into a heterogeneous tuple lands at the opaque type: no throw", () => {
    expect(assignAt(TUPLE, varOf("i", NUM), lit(1)).map((s) => s.to)).toEqual([OPAQUE_TARGET])
  })

  it("a literal one past the end, and a negative or fractional literal, land at the opaque type: no throw", () => {
    for (const index of [2, 7, -1, 0.5]) expect(assignAt(TUPLE, lit(index), lit(1)).map((s) => s.to)).toEqual([OPAQUE_TARGET])
  })

  it("a non-literal index into a homogeneous tuple still lands at the common element type", () => {
    expect(assignAt(HOMOGENEOUS, varOf("i", NUM), lit(1)).map((s) => s.to)).toEqual([NUM])
  })
})

describe("an array literal whose type is no array, or a tuple literal past its tuple type (T-CHK-16, C09.14)", () => {
  const walk = (type: TsirType, items: readonly { readonly k: "item" | "spread"; readonly value: TsirExpr }[]) => {
    const literal: TsirExpr = { k: "array", items, type, span } as unknown as TsirExpr
    return functionFlows(probeFn([{ name: "xs", type: { k: "array", elem: NUM, readonly: false } }], [{ k: "expr", expr: literal } as TsirStmt]), context, NO_LIBRARY_FACTS)
  }

  it("a literal typed at a string (an ill-typed library argument) has no element site: no throw", () => {
    for (const type of [STR, NUM, REC, OPAQUE_TARGET]) {
      const flows = walk(type, [{ k: "item", value: lit(1) }, { k: "spread", value: varOf("xs", { k: "array", elem: NUM, readonly: false }) }])
      expect(flows.sites.filter((s) => s.rule === "element")).toEqual([])
    }
  })

  it("an item past the end of a tuple type has no element site; the items inside it keep theirs", () => {
    const tuple: TsirType = { k: "tuple", elems: [NUM], readonly: true }
    const flows = walk(tuple, [{ k: "item", value: lit(1) }, { k: "item", value: lit(2) }])
    expect(flows.sites.filter((s) => s.rule === "element").map((s) => s.to)).toEqual([NUM])
  })

  it("an array literal of an array type lands every item at the element type, a spread at the array type", () => {
    const array: TsirType = { k: "array", elem: NUM, readonly: false }
    const flows = walk(array, [{ k: "item", value: lit(1) }, { k: "spread", value: varOf("xs", array) }])
    expect(flows.sites.filter((s) => s.rule === "element").map((s) => s.to)).toEqual([NUM, array])
  })
})

describe("the walk is linear in the width of a record (T-CHK-16)", () => {
  it("a literal of 150,000 fields of one record is walked in seconds, not as 150,000 scans of its slots", () => {
    const width = 150_000
    const fields = Array.from({ length: width }, (_, i) => ({ name: `k${i}`, type: NUM, optional: false }))
    const wide: TsirTypeDecl = { k: "record", id: "t:wide" as never, name: "wide", fields, exact: true }
    const wideContext: ProgramFlowContext = { types: typeTable([wide]), signature: () => undefined }
    const literal = { k: "object", decl: "t:wide", fields: fields.map((f, i) => ({ name: f.name, value: lit(i) })), type: { k: "ref", decl: "t:wide" }, span } as unknown as TsirExpr
    const started = Date.now()
    const flows = functionFlows(probeFn([], [{ k: "return", value: literal } as TsirStmt]), wideContext, NO_LIBRARY_FACTS)
    const elapsed = Date.now() - started
    expect(flows.sites.filter((s) => s.rule === "slot")).toHaveLength(width)
    expect(elapsed).toBeLessThan(10_000)
  })
})

/** T-P6-303: `f(1, 2)` of a rest signature holds its arguments in one list, which the front-end makes at the place of the call. */
describe("givenArguments: what JavaScript gives the callee", () => {
  const at = { ...span, start: 10, end: 30 }
  const within = { ...span, start: 12, end: 20 }
  const NUMS: TsirType = { k: "array", elem: NUM, readonly: true }
  const given = (k: "item" | "spread", value: TsirExpr): { k: "item" | "spread"; value: TsirExpr } => ({ k, value })
  const one: TsirExpr = { k: "lit", value: { k: "num", value: 1 }, type: NUM, span: within } as never
  const list = (items: readonly { k: "item" | "spread"; value: TsirExpr }[], where: typeof at): TsirExpr => ({ k: "array", items, type: NUMS, span: where }) as never
  const xs: TsirExpr = { k: "var", ref: local("xs"), type: NUMS, span: within }
  const call = (args: readonly TsirExpr[]): Extract<TsirExpr, { k: "call" }> => ({ ...callOf("l:g", [...args]), span: at }) as never
  const absent: TsirExpr = { k: "lit", value: { k: "num", value: 0 }, type: NUM, span: at } as never

  it.each([
    ["one for one", [one, one], 2, false],
    ["packed", [list([given("item", one), given("item", one)], at)], 2, true],
    ["packed after a fixed one", [one, list([given("item", one)], at)], 2, true],
    ["packed, none", [list([], at)], 0, true],
    ["an omitted one before the list", [absent, list([], at)], 0, true],
    ["a spread", [list([given("item", one), given("spread", xs)], at)], Infinity, true],
    ["a list that is written", [list([given("item", one), given("item", one)], within)], 1, false],
  ] as const)("%s", (_, args, count, packed) => {
    const { items, ...rest } = givenArguments(call(args))
    expect(rest).toEqual({ count, packed })
    if (count !== Infinity) expect(items).toHaveLength(count)
  })
})
