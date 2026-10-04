import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirProgram, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { analyzeExactness } from "../../front/src/ownership/exact.ts"
import { blockHosts, exprPositions, span, stmtPositions, syntheticProgram } from "../../tsir/test/support/positions.ts"
import { translate } from "../src/translation.ts"

/** T-P3-14: the R-Exact widening check (front `exact.ts`, which reads `programFlows` since T-FLOW-04) and
 * the translator's record conversions (`convert.ts#conversion`, applied once per flow site)
 * are two hand-kept lists of the same flow positions. A conversion rebuilds a
 * record field by field and gives a target field the source's declaration
 * lacks its absent value (`note := none`), while JavaScript reads the value's
 * EXCESS own key under that name (T-P3-11). So every position where the
 * translator emits that rebuild must be one the front-end refuses.
 *
 * The guard is black-box on both sides: one non-exact probe value of a record
 * type that lacks the optional `note` is placed in EVERY TSIR position (the
 * shared T-P0-33 tables, alone and nested under every block host and every
 * statement position), with the surrounding node typed at the record type that
 * has `note` (the "bare" variant keeps the tables' own types, so only an
 * INHERITED context — the function's result or thrown type — can convert).
 * The program is translated with the front-end check bypassed; wherever the
 * output rebuilds the probe with `note := none`, `analyzeExactness` must
 * report a widening finding (TSL-E305) for that declaration. A new conversion
 * site the front-end does not visit fails here. */

const SRC_ID = "t:input.ts#Src"
const DST_ID = "t:input.ts#Dst"
const BOX_ID = "t:input.ts#Box"
const OUTER_ID = "t:input.ts#Outer"
const OUTER_DST_ID = "t:input.ts#OuterDst"
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const ref = (decl: string): TsirType => ({ k: "ref", decl }) as TsirType
const record = (id: string, fields: ReadonlyArray<readonly [string, TsirType, boolean?]>): TsirTypeDecl =>
  ({ k: "record", id, name: id.slice(id.indexOf("#") + 1), fields: fields.map(([name, type, optional]) => ({ name, type, optional: optional === true })), exact: false }) as unknown as TsirTypeDecl

/** One probe shape: the probe's type and the widened context type. Records,
 * element-wise under arrays, under options, and a nested field — the
 * conversions `coerceValue` performs. */
interface Shape {
  readonly name: string
  readonly from: TsirType
  readonly to: TsirType
}
const SHAPES: readonly Shape[] = [
  { name: "record", from: ref(SRC_ID), to: ref(DST_ID) },
  { name: "array", from: { k: "array", elem: ref(SRC_ID), readonly: true } as TsirType, to: { k: "array", elem: ref(DST_ID), readonly: true } as TsirType },
  { name: "option", from: { k: "option", some: ref(SRC_ID), none: "undef" } as TsirType, to: { k: "option", some: ref(DST_ID), none: "undef" } as TsirType },
  { name: "into-option", from: ref(SRC_ID), to: { k: "option", some: ref(DST_ID), none: "undef" } as TsirType },
  { name: "nested", from: ref(OUTER_ID), to: ref(OUTER_DST_ID) },
]

const HOST = "v:input.ts#host"
const SINK = "v:input.ts#sink"
const SOURCE_CONST = "v:input.ts#SOURCE"
const HOST_CONST = "v:input.ts#HOSTED"
const PROBE_LOCAL = "l:host_probe"
/** The probe rendered by the translator: the parameter or the constant. */
const MARKER = "note := none"

const probeVar = (shape: Shape, refId: string): TsirExpr => ({ k: "var", ref: refId, type: shape.from, span }) as unknown as TsirExpr

/** The wrapper node typed so that its slot for the probe expects `to`. Only
 * the wrapper's ROOT is retyped; siblings keep the tables' own types. */
function retype(node: TsirExpr, to: TsirType): TsirExpr {
  const n = node as unknown as Record<string, unknown>
  switch (node.k) {
    case "lambda":
      return { ...n, type: { k: "fn", params: [], result: to, throws: null } } as unknown as TsirExpr
    case "array":
      return { ...n, type: { k: "array", elem: to, readonly: true } } as unknown as TsirExpr
    case "object":
      return { ...n, decl: BOX_ID, type: ref(BOX_ID) } as unknown as TsirExpr
    case "spreadUpdate":
    case "spreadMerge":
      return { ...n, type: ref(BOX_ID) } as unknown as TsirExpr
    case "assumeCast":
      return { ...n, to, type: to } as unknown as TsirExpr
    case "cond": {
      // Both branches are values of the conditional's type: a table filler (`lit`) beside the probe is another copy
      // of the probe (T-FLOW-05: a filler of another type has no conversion to `to` and refuses the declaration).
      const then = n.then as { readonly k: string }
      const other = n.else as { readonly k: string }
      return { ...n, then: then.k === "lit" ? { ...other } : then, else: other.k === "lit" ? { ...then } : other, type: to } as unknown as TsirExpr
    }
    case "call":
      // The tables call a local function value (`l:f`); a same-program callee
      // is a separate position below.
      return { ...n, type: to } as unknown as TsirExpr
    default:
      return { ...n, type: to } as unknown as TsirExpr
  }
}

function retypeStmt(statement: TsirStmt, to: TsirType): TsirStmt {
  // A function value (the lambda positions) is declared at its own type; every other initialiser lands at `to`.
  if (statement.k === "let") return { ...statement, type: statement.init !== null && statement.init.type.k === "fn" ? statement.init.type : to, mutable: true }
  return statement
}

type Variant = "typed" | "bare"

/** Expression positions, each builder placing the probe once. Adds the one
 * position the shared tables do not type: an argument of a same-program call. */
function exprBuilders(variant: Variant, to: TsirType): ReadonlyArray<readonly [string, (c: TsirExpr) => TsirExpr]> {
  const tables = exprPositions.map(([name, mk]) => [name, (c: TsirExpr) => (variant === "typed" ? retype(mk(c), to) : mk(c))] as const)
  return [...tables, ["call.same-program", (c: TsirExpr) => ({ k: "call", callee: SINK, args: [c], type: NUM, span }) as unknown as TsirExpr]]
}

type StmtBuilder = readonly [string, (c: TsirExpr) => TsirStmt]

function stmtBuilders(variant: Variant, to: TsirType): { readonly direct: readonly StmtBuilder[]; readonly nested: readonly StmtBuilder[] } {
  const direct = stmtPositions.map(([name, mk]) => [name, (c: TsirExpr) => (variant === "typed" ? retypeStmt(mk(c), to) : mk(c))] as const)
  // Every statement position again under every block host: a return or a
  // throw inside a nested block, a loop, a try, a lambda's statement body.
  const nested = blockHosts.flatMap(([host, wrap]) => direct.map(([name, mk]) => [`${host}>${name}`, (c: TsirExpr) => wrap(mk(c))] as const))
  return { direct, nested }
}

/** Every placement of the probe: statement positions (alone and under every
 * block host), expression positions (as an expression statement), and every
 * expression position inside every statement position. */
function placements(variant: Variant, shape: Shape): ReadonlyArray<readonly [string, (c: TsirExpr) => TsirStmt]> {
  const { direct, nested } = stmtBuilders(variant, shape.to)
  const exprs = exprBuilders(variant, shape.to)
  return [
    ...direct,
    ...nested,
    ...exprs.map(([name, mk]) => [name, (c: TsirExpr) => ({ k: "expr", expr: mk(c) }) as TsirStmt] as const),
    ...direct.flatMap(([s, mkS]) => exprs.map(([e, mkE]) => [`${s}/${e}`, (c: TsirExpr) => mkS(mkE(c))] as const)),
  ]
}

/** The probe program: `host(probe: from, d: to, f: (to) => num)` returning
 * and throwing `to`, whose body is one placement (after `let v: to = d`, the
 * local the tables assign); `sink(p: to)`; and module constants. */
function probeProgram(shape: Shape, statements: readonly TsirStmt[], constant?: TsirExpr): TsirProgram {
  // The tables call the local function value `l:f` (programFlows reads its type): bind it to the host's `f`.
  const body = statements.length === 0 ? statements : [{ k: "let", id: "l:f", name: "f", type: { k: "fn", params: [shape.to], result: NUM, throws: null }, mutable: false, init: { k: "var", ref: "l:host_f", type: { k: "fn", params: [shape.to], result: NUM, throws: null }, span } } as unknown as TsirStmt, ...statements]
  const base = syntheticProgram([
    { name: "host", params: [{ name: "probe", type: shape.from }, { name: "d", type: shape.to }, { name: "f", type: { k: "fn", params: [shape.to], result: NUM, throws: null } as TsirType }], throws: true, body },
    { name: "sink", params: [{ name: "p", type: shape.to }], body: [{ k: "return", value: { k: "lit", value: 0, type: NUM, span } } as TsirStmt] },
  ])
  const [module] = base.modules
  const functions = module!.functions.map((fn) => (fn.id === HOST ? ({ ...fn, result: shape.to, throws: shape.to } as TsirFunction) : fn))
  const types = [
    record(SRC_ID, [["a", NUM]]),
    record(DST_ID, [["a", NUM], ["note", STR, true]]),
    record(OUTER_ID, [["inner", ref(SRC_ID)]]),
    record(OUTER_DST_ID, [["inner", ref(DST_ID)]]),
    // `a`: the slot the tables' `props` builder also writes (programFlows rejects a field the record lacks).
    record(BOX_ID, [["n", shape.to], ["a", NUM]]),
  ]
  const constants = constant === undefined ? [] : [
    { id: SOURCE_CONST, name: "SOURCE", exported: true, type: shape.from, value: { k: "lit", value: 0, type: shape.from, span }, span },
    { id: HOST_CONST, name: "HOSTED", exported: true, type: shape.to, value: constant, span },
  ]
  return { ...base, modules: [{ ...module!, types, functions, constants }] } as unknown as TsirProgram
}

const LET_V: TsirStmt = { k: "let", id: "l:v", name: "v", type: NUM, mutable: true, init: null } as unknown as TsirStmt
/** `let v: to = d`: the local the position tables assign. */
const letVOf = (shape: Shape): TsirStmt => ({ ...LET_V, type: shape.to, init: { k: "var", ref: "l:host_d", type: shape.to, span } }) as unknown as TsirStmt

/** Whether the translation rebuilds the probe with the missing field absent.
 * A translator exception or refusal emits no Lean for the position: nothing
 * to guard there. */
function rebuilds(program: TsirProgram): boolean {
  let files: readonly string[]
  try {
    files = Object.values(translate(program.modules).files)
  } catch {
    return false
  }
  return files.some((content) => content.includes(MARKER))
}

const wideningRefused = (program: TsirProgram, decl: string): boolean =>
  analyzeExactness(program).violations.some((v) => v.decl === decl && v.code === "TSL-E305" && v.message.startsWith("widening of "))

interface Outcome {
  readonly converted: string[]
  readonly unguarded: string[]
}

const sweeps = new Map<string, Outcome>()
function sweep(variant: Variant, shape: Shape): Outcome {
  const key = `${variant}:${shape.name}`
  const done = sweeps.get(key)
  if (done !== undefined) return done
  const out: Outcome = { converted: [], unguarded: [] }
  const letV = letVOf(shape)
  for (const [name, place] of placements(variant, shape)) {
    const program = probeProgram(shape, [letV, place(probeVar(shape, PROBE_LOCAL))])
    if (!rebuilds(program)) continue
    out.converted.push(name)
    if (!wideningRefused(program, HOST)) out.unguarded.push(name)
  }
  // A module constant: the probe is another constant (an unknown origin).
  for (const [name, mk] of exprBuilders(variant, shape.to)) {
    const program = probeProgram(shape, [], mk(probeVar(shape, SOURCE_CONST)))
    if (!rebuilds(program)) continue
    out.converted.push(`const:${name}`)
    if (!wideningRefused(program, HOST_CONST)) out.unguarded.push(`const:${name}`)
  }
  // The constant's value itself, at the constant's declared type.
  const direct = probeProgram(shape, [], probeVar(shape, SOURCE_CONST))
  if (rebuilds(direct)) {
    out.converted.push("const")
    if (!wideningRefused(direct, HOST_CONST)) out.unguarded.push("const")
  }
  sweeps.set(key, out)
  return out
}

describe("every record conversion the translator emits is a flow the R-Exact widening check visits (T-P3-14)", () => {
  const cases = SHAPES.flatMap((shape) => (["typed", "bare"] as const).map((variant) => [variant, shape.name, shape] as const))

  it.each(cases)("%s positions, %s probe: no unguarded conversion", (variant, _name, shape) => {
    const { unguarded } = sweep(variant, shape)
    expect(unguarded).toEqual([])
  })

  it("the sweep is not vacuous: each known conversion site is reached and rebuilds the probe", () => {
    const record = SHAPES[0]!
    const typed = sweep("typed", record).converted
    // The conversion sites: the nine `coerceTo` calls of T-P3-14, and (since T-FLOW-05 made `convert.ts` apply the
    // target of EVERY flow site) the whole-local assignment and the `spreadMerge` props field, which the old calls
    // left to Lean's unification. The sweep above requires the front-end to refuse each one.
    // (A conversion inside a discarded expression statement is not emitted,
    // so an expression position is reached under a `let`.)
    const known = ["let.init", "return", "throw", "call.same-program", "let.init/cond", "let.init/cond.then", "let.init/object", "let.init/lambda", "let.init/lambda.stmt-body", "let.init/assumeCast", "const:cond", "assign.value", "let.init/spreadMerge.props"]
    for (const site of known) expect(typed).toContain(site)
    // An inherited context converts too: a return inside a lambda whose type
    // is not a function type takes the enclosing function's result.
    expect(sweep("bare", record).converted).toContain("let.init/lambda.stmt-body")
    for (const shape of SHAPES) expect(sweep("typed", shape).converted).toContain("let.init")
  })
})

/** T-P3-15: a value whose runtime kind is not an object record (here an
 * array) in a place typed at a declared record is refused by the front-end's
 * structural-flow check (`exact.ts`, spec 007 §6). The same
 * probe placement as the sweep above, with the probe an array and the slot
 * the record `Dst`: wherever the translator converts a RECORD probe (every
 * conversion site), the non-record probe must be refused — and at the two
 * flows the translator does not convert (a whole-local assignment, a
 * `spreadMerge` `props` field) too. */
describe("a non-record value at every record conversion site is refused (T-P3-15)", () => {
  const NON_RECORD: Shape = { name: "non-record", from: { k: "array", elem: NUM, readonly: true } as TsirType, to: ref(DST_ID) }
  const nonRecordRefused = (program: TsirProgram, decl: string): boolean =>
    analyzeExactness(program).violations.some((v) => v.decl === decl && v.code === "TSL-E305" && v.message.startsWith("structural flow of "))

  it.each(["typed", "bare"] as const)("%s positions: every placement the record probe converts at refuses the array probe", (variant) => {
    const converted = new Set(sweep(variant, SHAPES[0]!).converted)
    const reached: string[] = []
    const missed: string[] = []
    for (const [name, place] of placements(variant, NON_RECORD)) {
      if (!converted.has(name)) continue
      reached.push(name)
      if (!nonRecordRefused(probeProgram(NON_RECORD, [letVOf(NON_RECORD), place(probeVar(NON_RECORD, PROBE_LOCAL))]), HOST)) missed.push(name)
    }
    for (const [name, mk] of exprBuilders(variant, NON_RECORD.to)) {
      if (!converted.has(`const:${name}`)) continue
      reached.push(`const:${name}`)
      if (!nonRecordRefused(probeProgram(NON_RECORD, [], mk(probeVar(NON_RECORD, SOURCE_CONST))), HOST_CONST)) missed.push(`const:${name}`)
    }
    if (converted.has("const")) {
      reached.push("const")
      if (!nonRecordRefused(probeProgram(NON_RECORD, [], probeVar(NON_RECORD, SOURCE_CONST)), HOST_CONST)) missed.push("const")
    }
    expect(missed).toEqual([])
    expect(reached.length).toBe(converted.size)
  })

  it("the flows the translator does not convert are refused too: a whole-local assignment, a spreadMerge `props` field", () => {
    const at = new Map(placements("typed", NON_RECORD))
    for (const name of ["assign.value", "let.init/spreadMerge.props"]) {
      const place = at.get(name)
      expect(place, name).toBeDefined()
      expect(nonRecordRefused(probeProgram(NON_RECORD, [letVOf(NON_RECORD), place!(probeVar(NON_RECORD, PROBE_LOCAL))]), HOST), name).toBe(true)
    }
  })

  it("a record probe is not a non-record flow anywhere", () => {
    // The tables' sibling operands keep their own types (a number literal next
    // to a retyped `logic`), which the check may flag: the probe must add no
    // finding over the same placement holding `d`, a value of the slot's type.
    const findings = (program: TsirProgram): string[] =>
      analyzeExactness(program).violations.filter((v) => v.message.startsWith("structural flow of ")).map((v) => v.message.replaceAll(PROBE_LOCAL, "l:host_d"))
    // The flow enumeration (T-FLOW-04) rejects an ill-typed body: the tables' places write the field `n` of a
    // record the shape's types do not declare (`v[i].n = …`), which has no declared slot to relate. Those placements
    // cannot be hosted at these types; every other one is checked.
    const unhosted: string[] = []
    for (const shape of SHAPES) {
      for (const [name, place] of placements("typed", shape)) {
        let probe: string[]
        let baseline: string[]
        try {
          probe = findings(probeProgram(shape, [letVOf(shape), place(probeVar(shape, PROBE_LOCAL))]))
          baseline = findings(probeProgram(shape, [letVOf(shape), place({ k: "var", ref: "l:host_d", type: shape.to, span } as unknown as TsirExpr)]))
        } catch (error) {
          expect((error as Error).message, `${shape.name}:${name}`).toMatch(/internal error: (record slot n not found|index place)/)
          unhosted.push(`${shape.name}:${name}`)
          continue
        }
        expect(probe.filter((m) => !baseline.includes(m)), `${shape.name}:${name}`).toEqual([])
      }
    }
    expect(unhosted.every((n) => n.includes("assign.target")), unhosted.join(", ")).toBe(true)
  })
})
