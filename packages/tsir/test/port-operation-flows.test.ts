import { describe, expect, it } from "vitest"

import { BUILTIN_FLOW_FACTS } from "../src/builtins/flow-facts.ts"
import { functionFlows, NO_LIBRARY_FACTS, programFlowContext, typeTable } from "../src/index.ts"
import type { DeclFlows, LibraryFlowFacts, TsirExpr, TsirFunction, TsirModule, TsirType, TsirTypeDecl } from "../src/index.ts"
import { NUM, lit, local, meta, span } from "./support/positions.ts"

/* T-P6-240: a port operation `port.op(x)` is a call of a function value of the program, its `receiver`: an argument lands at the
 * parameter of the type that value has. The front-end packs those from a rest parameter on into one list, as in every
 * call (T-P6-249): it lands at the rest parameter, and what it is made of at the list. */

const OP = "pkg:effect/Context#Service.op"
const STR: TsirType = { k: "str" }
const ref = (name: string): TsirType => ({ k: "ref", decl: `t:${name}` as never })
const REC = ref("r")
const list = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true })
const fnType = (params: readonly TsirType[], rest = false): TsirType => ({ k: "fn", params: [...params], result: NUM, throws: null, ...(rest ? { rest: true } : {}) })

const types = typeTable([
  { k: "record", id: "t:r" as never, name: "r", fields: [{ name: "n", type: NUM, optional: false }], exact: true },
  { k: "alias", id: "t:Op" as never, name: "Op", target: fnType([REC, NUM]) },
  { k: "alias", id: "t:Op2" as never, name: "Op2", target: ref("Op") },
] satisfies readonly TsirTypeDecl[])
const context = programFlowContext([{ path: "input.ts", types: [], functions: [], constants: [], externals: [], assumptions: [] } as unknown as TsirModule], types)

/** `return op(…args)`, `op` of type `operation` (`null`: no receiver). */
function flowsOf(operation: TsirType | null, count: number, facts: LibraryFlowFacts, call: { readonly k: "libCall"; readonly model: string } | { readonly k: "extCall"; readonly ext: string } = { k: "libCall", model: OP }, args: readonly TsirExpr[] = Array.from({ length: count }, () => lit(1))): { readonly flows: DeclFlows; readonly args: readonly TsirExpr[] } {
  const receiver = operation === null ? null : ({ k: "var", ref: local("op"), type: operation, span } as TsirExpr)
  const value = { ...call, ...(call.k === "libCall" ? { form: null } : {}), receiver, args, ...meta } as unknown as TsirExpr
  const fn = { id: "v:input.ts#probe", name: "probe", exported: true, typeParams: [], params: [{ id: local("op"), name: "op", type: operation ?? NUM }], result: NUM, throws: null, body: [{ k: "return", value }], span, specs: null } as unknown as TsirFunction
  return { flows: functionFlows(fn, context, facts), args }
}

/** Where each argument lands: a type, or `"opaque"`. */
const landed = ({ flows, args }: ReturnType<typeof flowsOf>): readonly unknown[] =>
  args.map((arg, index) => {
    const site = flows.sites.find((s) => s.value === arg)
    const opaque = flows.opaque.find((s) => s.value === arg)
    expect([site, opaque].filter((s) => s !== undefined)).toHaveLength(1)
    if (site === undefined) {
      expect(opaque).toMatchObject({ index, path: `body[0].value.args[${index}]` })
      return "opaque"
    }
    expect(site).toMatchObject({ rule: "parameter", path: `body[0].value.args[${index}]`, checkOnly: false })
    expect(flows.targetOf(arg)).toEqual(site.to)
    return site.to
  })

describe("the arguments of a port operation (T-P6-240)", () => {
  const rows: readonly (readonly [string, TsirType | null, number, readonly unknown[]])[] = [
    ["each argument lands at its parameter", fnType([REC, STR]), 2, [REC, STR]],
    ["through the aliases of the operation's type", ref("Op2"), 2, [REC, NUM]],
    ["an omitted argument has no site", fnType([REC, STR]), 1, [REC]],
    ["the list of a rest parameter lands at the parameter", fnType([REC, list(STR)], true), 2, [REC, list(STR)]],
    ["a rest parameter alone", fnType([list(REC)], true), 1, [list(REC)]],
    ["nothing is known past the list of a rest parameter", fnType([list(REC)], true), 2, [list(REC), "opaque"]],
    ["a last parameter that is a list and no rest one takes a list", fnType([REC, list(STR)]), 2, [REC, list(STR)]],
    ["past the end of the signature nothing is known", fnType([REC]), 2, [REC, "opaque"]],
    ["an operation that is no function", REC, 1, ["opaque"]],
    ["no operation", null, 1, ["opaque"]],
  ]
  for (const [name, operation, count, expected] of rows) {
    it(name, () => {
      expect(landed(flowsOf(operation, count, BUILTIN_FLOW_FACTS))).toEqual(expected)
      // The type is the program's own: a consumer without library facts sees the same sites.
      expect(landed(flowsOf(operation, count, NO_LIBRARY_FACTS))).toEqual(expected)
    })
  }

  it("the items and the spreads of the list a rest parameter takes land at the list", () => {
    const [item, spread] = [lit(1), { k: "var", ref: local("op"), type: list(REC), span } as TsirExpr]
    const packed: TsirExpr = { k: "array", items: [{ k: "item", value: item }, { k: "spread", value: spread }], type: list(REC), span }
    const { flows } = flowsOf(fnType([list(REC)], true), 1, NO_LIBRARY_FACTS, undefined, [packed])
    expect([packed, item, spread].map((part) => flows.targetOf(part))).toEqual([list(REC), REC, list(REC)])
  })

  it("is asked of the operation alone: any other library or external call with a function receiver keeps its facts", () => {
    const facts: LibraryFlowFacts = { parameterTypes: () => [STR] }
    expect(landed(flowsOf(fnType([REC]), 1, facts))).toEqual([REC])
    // A fact never stands in for the operation's own type.
    expect(landed(flowsOf(fnType([]), 1, facts))).toEqual(["opaque"])
    expect(landed(flowsOf(REC, 1, facts))).toEqual(["opaque"])
    expect(landed(flowsOf(null, 1, facts))).toEqual(["opaque"])
    for (const call of [{ k: "libCall", model: "pkg:effect/Effect#succeed" }, { k: "extCall", ext: OP }] as const) {
      expect(landed(flowsOf(fnType([REC]), 1, facts, call))).toEqual([STR])
      expect(landed(flowsOf(fnType([REC]), 1, NO_LIBRARY_FACTS, call))).toEqual(["opaque"])
    }
  })
})
