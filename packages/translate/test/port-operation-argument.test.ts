import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { portGuard, presentOperations } from "./support/port-run.ts"
import type { Args, Call } from "./support/port-run.ts"
import { translateOne } from "./support/translate-one.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-240: an argument of a port operation (`port.op(x)`) lands at the parameter the operation declares. Each function of
 * `input.ts` is run in Node over a port that records what its operations are given, and in the real Lean compiler over a port that
 * answers the same only to the recorded arguments, read at the types of the operation. */

const DIR = "packages/translate/test/fixtures/port-operation-argument"
const REL = `${DIR}/input.ts`
const REFUSED = `${DIR}/refused.ts`

const a = { _tag: "A", v: 1 }
const c = { _tag: "C", v: 2 }
const x = { v: 3, z: 4 }
const CASES: readonly (readonly [string, Args])[] = [
  ["uniA", [a]], ["wideX", [x]], ["uniSame", [a]], ["uniSame", [c]], ["uniLiteral", [9]],
  ["uniBranch", [a, c, true]], ["uniBranch", [a, c, false]],
  ["maybeN", [0]], ["maybeNone", []], ["nullableN", [5]], ["nullableN", [null]],
  ["listX", [[]]], ["listX", [[x, { v: 7, z: 8 }]]], ["pairAX", [a, x]],
  ["givenFewer", [10]], ["givenNamed", [(b: { readonly v: number }) => b.v * 2]],
  ["optionalBoth", [a, 6]], ["optionalOmitted", [a]],
  ["allThree", [a, c]], ["allNone", []], ["afterTwo", [x, 6]], ["afterSum", [6]],
  ["betweenAll", [a, 6, x]], ["betweenOne", [a, 6]], ["betweenOmitted", [a]],
  ["laterN", [6]], ["nothing", []], ["methodA", [a]], ["used", [a]], ["flatMapped", [a]],
  ["optionalOperation", [a]], ["absentOperation", [a]], ["voidedN", [6]],
  ["namedAX", [a, x]], ["flags", [true, false]], ["flags", [true, true]],
  ["maybeFirst", [[]]], ["maybeFirst", [[6, 7]]],
  ["trailingOmitted", [6]], ["trailingGiven", [6]], ["emptyOmitted", []],
  ["inOrder", [1, 2]], ["inOrder", [0, 1]], ["inOrder", [1, 0]], ["inOrder", [0, 0]],
]

let modules: readonly TsirModule[]
let status: ReadonlyMap<string, { readonly status: string; readonly codes: readonly string[] }>
beforeAll(async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  modules = program.modules
  status = new Map(outcomes.map((o) => [o.decl, o]))
}, 600000)
const moduleAt = (path: string): TsirModule => modules.find((m) => m.path === path)!

describe("the argument of a port operation (T-P6-240)", () => {
  it("is what Node passes, at the type the operation declares, in the real Lean compiler", { timeout: 900000 }, async () => {
    const mod = moduleAt(REL)
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>
    expect(new Set(CASES.map(([name]) => name))).toEqual(new Set(Object.keys(node).filter((name) => name !== "PortTag")))
    expect([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
    const emitted = moduleText(mod).join("\n")
    const port = { mod, emitted, node, tag: "PortTag", key: "t/Port", absent: ["absentOp"] }
    const seen = new Set<string>()
    const guard = (name: string, args: Args, change?: (call: Call) => Call): string => {
      const { text, calls } = portGuard(port, name, args, change)
      for (const { op } of calls) seen.add(op)
      return text
    }
    const head = [HEADER([mod]), emitted, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`]
    const outcome = await lean([...head, ...CASES.map(([name, args]) => guard(name, args))].join("\n"), { name: "PortArgument", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // Every operation is called.
    expect([...seen].sort()).toEqual([...presentOperations(port)].sort())
    // Control: the port answers only to the argument Node passed.
    const rejected = await lean([...head, guard("uniA", [a], (call) => ({ ...call, args: [c] }))].join("\n"), { name: "PortArgumentControl", runTimeoutMs: 600000 })
    expect(rejected.output).toContain("did not evaluate to `true`")
  })

  it("is refused at its function where it has no conversion, and the rest of the module elaborates", { timeout: 900000 }, async () => {
    const mod = moduleAt(REFUSED)
    for (const name of ["hidden", "hiddenInRest"]) expect(status.get(`v:${REFUSED}#${name}`), name).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    const refused = [...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted").map(([id, d]) => [id.split("#")[1], d])
    expect(refused).toEqual([
      ["tupleAsList", expect.objectContaining({ code: "TSL-E512", detail: expect.stringMatching(/^parameter at .*\.args\[0\]: \[num, num\] → num\[\] has no conversion$/) })],
      ["tupleInRest", expect.objectContaining({ code: "TSL-E512", detail: expect.stringMatching(/^element at .*\.args\[0\]\.items\[1\]: \[num, num\] → num\[\] has no conversion$/) })],
    ])
    const text = moduleText(mod).join("\n")
    expect(text).toContain("def converted ")
    const outcome = await lean([HEADER([mod]), text].join("\n"), { name: "PortArgumentRefused", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  // The checker refuses such a call, so it is written in TSIR.
  it("is refused where the call is none of the operation: a missing argument that is not optional, one too many, no function", () => {
    const span = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
    const n: TsirType = { k: "num" }
    const effect = { k: "lib", model: "pkg:effect/Effect#Effect", args: [n, { k: "lib", model: "lib:ts/never#type", args: [] }, { k: "lib", model: "lib:ts/never#type", args: [] }] } as unknown as TsirType
    const refusal = (params: readonly TsirType[] | undefined, given: number, alias = false): unknown => {
      const own: TsirType = params === undefined ? n : { k: "fn", params: [...params], result: effect, throws: null }
      const type: TsirType = alias ? ({ k: "ref", decl: "t:input.ts#Op" } as TsirType) : own
      const call = { k: "libCall", model: "pkg:effect/Context#Service.op", form: null, receiver: { k: "var", ref: "l:op", type, span }, args: Array.from({ length: given }, () => ({ k: "lit", value: 1, type: n, span })), type: effect, span }
      const lambda = { k: "lambda", params: [], captures: [], body: [{ k: "genBlock", lib: "pkg:effect/Effect#gen", body: [{ k: "return", value: { k: "yieldStar", arg: call, type: n, span } }] }], type: { k: "fn", params: [], result: effect, throws: null }, span }
      const { outcome } = translateOne({ expr: { k: "libCall", model: "pkg:effect/Effect#gen", form: null, receiver: null, args: [lambda], type: effect, span } as unknown as TsirExpr }, { params: { op: type }, types: [{ k: "alias", id: "t:input.ts#Op", name: "Op", target: own }, { k: "alias", id: "t:input.ts#Maybe", name: "Maybe", target: { k: "option", some: n, none: "undef" } }] as unknown as TsirTypeDecl[] })
      return outcome.status === "refused" ? `${outcome.code}: ${outcome.detail}` : outcome.status
    }
    expect(refusal([n], 1)).toBe("emitted")
    expect(refusal([n], 1, true)).toBe("emitted")
    expect(refusal([n, n], 1)).toBe("TSL-E500: the call of a port operation omits its parameter 2 of 2, which is not optional (a non-optional parameter has no absent value to pass)")
    expect(refusal([n, { k: "ref", decl: "t:input.ts#Maybe" } as TsirType], 1)).toBe("emitted")
    expect(refusal([n], 2)).toBe("TSL-E500: a port operation of 1 parameters called with 2 arguments has no emission (EL-COMP-011 §10)")
    expect(refusal(undefined, 1)).toBe("TSL-E500: a port operation whose value is no function has no emission (EL-COMP-011 §10)")
  })
})
