import { describe, expect, it } from "vitest"

import { BUILTIN_FLOW_FACTS } from "../src/builtins/flow-facts.ts"
import { functionFlows, NO_LIBRARY_FACTS, programFlowContext, typeTable } from "../src/index.ts"
import type { TsirExpr, TsirFunction, TsirModule, TsirType, TsirTypeDecl } from "../src/index.ts"
import { NUM, lit, local, meta, span } from "./support/positions.ts"

/* T-P6-342: where an argument of a row of `Effect` lands (EL-COMP-005 §6.1): the channel that the row stores it on, or the type the row
 * calls its function at, with the computation that the value of the parameter comes from. */

const ref = (name: string): TsirType => ({ k: "ref", decl: `t:${name}` as never })
const REC = ref("r")
const OWN = ref("own")
const NEVER: TsirType = { k: "lib", model: "lib:ts/never#type" as never, args: [] }
const effect = (A: TsirType, E: TsirType = NEVER): TsirType => ({ k: "lib", model: "pkg:effect/Effect#Effect" as never, args: [A, E, NEVER] })
const fnType = (params: readonly TsirType[], result: TsirType): TsirType => ({ k: "fn", params: [...params], result, throws: null })
const record = (id: string, tag?: string) => ({ k: "record", id: `t:${id}` as never, name: id, fields: [...(tag === undefined ? [] : [{ name: "_tag", type: { k: "lit", value: tag } as TsirType, optional: false }]), { name: "n", type: NUM, optional: false }], exact: true }) as TsirTypeDecl

const types = typeTable([
  record("r"), record("own"), record("a", "A"), record("c", "C"),
  { k: "union", id: "t:u" as never, name: "u", tagField: "_tag", variants: [{ tag: "A", record: "t:a" as never }, { tag: "C", record: "t:c" as never }] } as TsirTypeDecl,
  { k: "union", id: "t:kinds" as never, name: "kinds", tagField: "kind", variants: [{ tag: "A", record: "t:a" as never }, { tag: "C", record: "t:c" as never }] } as TsirTypeDecl,
  { k: "alias", id: "t:Run" as never, name: "Run", target: effect(REC, ref("u")) } as TsirTypeDecl,
  { k: "alias", id: "t:Call" as never, name: "Call", target: fnType([OWN], OWN) } as TsirTypeDecl,
])
const context = programFlowContext([{ path: "input.ts", types: [], functions: [], constants: [], externals: [], assumptions: [] } as unknown as TsirModule], types)

const at = (type: TsirType, name = "x"): TsirExpr => ({ k: "var", ref: local(name), type, span }) as TsirExpr
const text = (value: string): TsirExpr => ({ ...lit(0), value, type: { k: "lit", value } }) as TsirExpr

/** Where the arguments of the row land: its type and the channel of the first argument that it is handed from, or `"opaque"`. */
function landed(row: string, args: readonly TsirExpr[], type: TsirType): readonly unknown[] {
  const value = { k: "libCall", model: `pkg:effect/Effect#${row}`, form: null, receiver: null, args, ...meta, type } as unknown as TsirExpr
  const fn = { id: "v:input.ts#probe", name: "probe", exported: true, typeParams: [], params: [], result: type, throws: null, body: [{ k: "return", value }], span, specs: null } as unknown as TsirFunction
  const both = [BUILTIN_FLOW_FACTS, NO_LIBRARY_FACTS].map((facts) => {
    const flows = functionFlows(fn, context, facts)
    return args.map((arg, index) => {
      const site = flows.sites.find((s) => s.value === arg)
      if (site === undefined) return flows.opaque.some((s) => s.value === arg && s.index === index) ? "opaque" : "nowhere"
      expect(site).toMatchObject({ rule: "parameter", path: `body[0].value.args[${index}]`, checkOnly: false })
      if (site.handed === undefined) return site.to
      expect(site.handed.of).toBe(args[0])
      return [site.to, site.handed.channel]
    })
  })
  // The type is the program's own: a consumer without library facts sees the same sites.
  expect(both[1]).toEqual(both[0])
  return both[0]!
}

describe("the arguments of a row of Effect (T-P6-342)", () => {
  const f = fnType([OWN], OWN)
  const g = fnType([OWN], effect(OWN))
  const u = effect(NUM, ref("u"))
  const rows: readonly (readonly [string, string, readonly TsirExpr[], TsirType, readonly unknown[]])[] = [
    ["succeed: the success", "succeed", [at(OWN)], effect(REC), [REC]],
    ["fail: the failure", "fail", [at(OWN)], effect(NEVER, REC), [REC]],
    ["through an alias of the computation", "succeed", [at(OWN)], ref("Run"), [REC]],
    ["a second argument is unknown", "succeed", [at(OWN), at(OWN, "y")], effect(REC), [REC, "opaque"]],
    ["sync: called with nothing, for the success", "sync", [at(fnType([], OWN))], effect(REC), [fnType([], REC)]],
    ["map: the success before it, for the success", "map", [at(effect(REC, NUM)), at(f, "f")], effect(NUM), ["opaque", [fnType([REC], NUM), "success"]]],
    ["a function by the alias of its type", "map", [at(effect(REC)), at(ref("Call"), "f")], effect(NUM), ["opaque", [fnType([REC], NUM), "success"]]],
    ["flatMap: what the function gives is a computation of its own", "flatMap", [at(effect(REC, NUM)), at(g, "f")], effect(NUM), ["opaque", [fnType([REC], effect(OWN)), "success"]]],
    ["catch: the failure", "catch", [at(effect(NUM, REC)), at(g, "f")], effect(NUM), ["opaque", [fnType([REC], effect(OWN)), "failure"]]],
    ["catchTag: the variant", "catchTag", [at(u), text("C"), at(g, "f")], u, ["opaque", "opaque", [fnType([ref("c")], effect(OWN)), "failure"]]],
    ["catchTag: no such variant", "catchTag", [at(u), text("D"), at(g, "f")], u, ["opaque", "opaque", "opaque"]],
    ["catchTag: no text", "catchTag", [at(u), at(REC, "t"), at(g, "f")], u, ["opaque", "opaque", "opaque"]],
    ["catchTag: a union told apart by another field", "catchTag", [at(effect(NUM, ref("kinds"))), text("C"), at(g, "f")], u, ["opaque", "opaque", "opaque"]],
    ["a computation that is none", "map", [at(REC), at(f, "f")], effect(NUM), ["opaque", "opaque"]],
    ["a function that is none", "map", [at(effect(REC)), at(REC, "f")], effect(NUM), ["opaque", "opaque"]],
    ["a result that is no computation", "succeed", [at(OWN)], REC, ["opaque"]],
    ["the rows that take computations only", "result", [at(effect(REC))], effect(NUM), ["opaque"]],
  ]
  it.each(rows)("%s", (_, row, args, type, expected) => {
    expect(landed(row, args, type)).toEqual(expected)
  })
})
