import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, derivingInstance, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { leanTerm } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-185: an object literal at a string-keyed plain object (`Record<string, V>`, an index signature) is the map of its
 * entries, in the own-key order of JavaScript, and a literal the checker types by itself (below `satisfies`, `as const`, a
 * type parameter) stays a record. Every row runs the fixture function in Node (this process imports the fixture) and becomes
 * a `#guard` on the emitted Lean, in the real compiler. */

const DIR = "packages/translate/test/fixtures/literal-at-a-record"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

/** Positive, zero and negative: each branch of the fixture's conditionals. */
const NS = [2, 0, -1]
const FNS = [
  "lit", "constKey", "empty", "order", "signature", "alias", "shorthand", "proto", "variant", "wider", "nils", "nulls", "both", "nested", "lists",
  "optional", "optionalOne", "nullable", "satisfied", "cast", "castNested", "castAngle", "field", "fieldEmpty", "optionalField", "element", "elementEmpty", "elementOne",
  "tuple", "pairs", "branches", "sameBranches", "readTable", "argument", "annotated", "assigned", "throwsInOrder", "lambda", "lambdaBlock", "unknowns",
  "fns", "inVariant", "inVariantDeep", "deep", "optionalHolder", "optionalList", "nestedCond", "viaFunction",
  "listInRecord", "branchInRecord", "functionInRecord", "aliasOfOption", "annotatedBelow",
  "lambdaKeys", "lambdaEmpty", "lambdaReturns", "lambdaFunction", "lambdaNil", "lambdaNilFirst", "lambdaDefault", "lambdaRest", "lambdaFewer", "lambdaHolder", "lambdaArgument", "lambdaInRecord", "lambdaNested", "lambdaAnnotated",
  "keptList", "keptBranch", "keptSpread", "keptSpreadList", "keptFunction", "keptSatisfies", "keptNested", "keptConst", "keptLambda", "keptBlock", "keptGeneric", "keptGenericNested", "closed",
]
const HOLDER = { id: 7, m: { z: 1 } }

const ROWS: readonly Row[] = [
  ...FNS.flatMap((fn) => NS.map((n) => ({ fn, args: [n] }))),
  ...["emptyAlone", "defaulted"].map((fn) => ({ fn, args: [] })),
  ...["k", "x"].map((k) => ({ fn: "readUnion", args: [k] })),
  ...[undefined, { k: 4 }].map((o) => ({ fn: "keptOr", args: [2, o] })),
  ...["added", "negated"].map((fn) => ({ fn, args: [] })),
  ...["nullish", "nullishLit", "orLit"].flatMap((fn) => [undefined, { z: 1, a: 2 }].map((o) => ({ fn, args: [o] }))),
  ...NS.map((n) => ({ fn: "lambdaBeside", args: [n, { z: 1 }] })),
  { fn: "mappedAnnotated", args: [[3, 1]] },
  { fn: "spreadList", args: [[{ z: 1 }], 2] },
  { fn: "spreadInList", args: [HOLDER, 2] },
  { fn: "spreadHolder", args: [HOLDER, 2] },
  { fn: "spreadHolderEmpty", args: [HOLDER] },
  { fn: "spreadOther", args: [{ ...HOLDER, z: 5 }, 2] },
]

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
  readonly names: LeanNames
}

/** The Lean term of a value at a TSIR type. */
const term = (v: unknown, type: TsirType, e: Emitted): string => leanTerm(v, type, e.mod)

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, text: moduleText(mod).join("\n"), names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

/** The guards compare unions, and records that hold a map or a union, with a `BEq` derived here (for a record, on its shape). */
const COMPARED = ["Record_Holder", "Record_Opt", "Record_Lists", "Record_ShapeP", "Record_ShapeQ", "Union_U", "Union_Shape"]
const probe = (e: Emitted, guards: readonly string[]): string =>
  [HEADER([e.mod]), e.text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, "deriving instance BEq for TsLean.JsMap", derivingInstance("BEq", COMPARED, e.text), ...guards].join("\n")

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  // A function that throws has the error type `TslValue`, no parameter of it.
  const error = e.text.includes(`def ${row.fn} {ε : Type}`) ? " (ε := Empty)" : ""
  const call = `(${row.fn}${error} ${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
  const expected = node instanceof Thrown ? `.error _` : `.ok v`
  return `-- ${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")}) Node: ${node instanceof Thrown ? node.message : JSON.stringify(node)}\n#guard (match ${call}.run with | some (${expected}) => ${node instanceof Thrown ? "true" : `v == ${term(node, fn.result, e)}`} | _ => false)`
}

/** What the function threw in Node. */
class Thrown {
  readonly message: string
  constructor(message: string) {
    this.message = message
  }
}

function inNode(f: (...args: readonly unknown[]) => unknown, args: readonly unknown[]): unknown {
  try {
    return f(...args)
  } catch (error) {
    return new Thrown(String(error))
  }
}

describe("an object literal at a string-keyed plain object (T-P6-185)", () => {
  it("every row agrees with Node in the real Lean compiler, and every exported function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(Object.keys(exports).filter((name) => typeof exports[name] === "function")))
    // The headline facts are Node's: the array-index names first, ascending, and `["__proto__"]` an own key.
    expect(Object.keys(exports["order"]!(2) as object)).toEqual(["1", "2", "10", "b", "a", "01"])
    expect(Object.keys(exports["proto"]!(2) as object)).toEqual(["__proto__", "constructor", "toString"])
    const outcome = await lean(probe(e, ROWS.map((row) => guardFor(row, inNode(exports[row.fn]!, row.args), e))), { name: "LiteralAtARecordProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard with the entries in another order, a missing entry, or another value is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const wrong = [
      guardFor({ fn: "signature", args: [2] }, { a: 1, b: 2 }, e),
      guardFor({ fn: "nils", args: [2] }, { l: 2 }, e),
      guardFor({ fn: "lit", args: [2] }, { k: 3 }, e),
    ]
    const outcome = await lean(probe(e, wrong), { name: "LiteralAtARecordControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(wrong.length)
  })

  it("a table of functions, one of them taken by a key that a caller gives and called: the claims about the table and its reader rest on that read", async () => {
    const { outcomes, program } = await recorded(`${DIR}/tsconfig.any-code.json`)
    expect(Object.fromEntries(outcomes.map((o) => [o.decl.split("#")[1], o.codes]))).toEqual({ OPS: [], op: [] })
    expect(program.modules.flatMap(({ assumptions }) => assumptions.map(({ id }) => id)).filter((id) => id.startsWith("a:keyed-reads.")).sort()).toEqual(["a:keyed-reads.OPS.1", "a:keyed-reads.op.1"])
  })

  it("refused: a record value that is no literal, a member with no static key, and a value that may hold an unseen key", { timeout: 900000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    const translation = translate(program.modules)
    const id = (fn: string): string => `v:${DIR}/refused.ts#${fn}`
    for (const fn of ["value", "parameter", "mapped", "asConst", "asConstAngle", "functionValue"]) {
      expect(translation.declarations.get(id(fn)), fn).toMatchObject({ status: "refused", code: "TSL-E512", detail: expect.stringContaining("has no conversion") })
    }
    const codes = Object.fromEntries(["proto", "computed", "method", "spread", "excess", "excessInHolder", "spreadOther", "functionExcess"].map((fn) => [fn, outcomes.find((o) => o.decl === id(fn))?.codes]))
    expect(codes).toEqual({ proto: ["TSL-E214"], computed: ["TSL-E214"], method: ["TSL-E214"], spread: ["TSL-E305"], excess: ["TSL-E305"], excessInHolder: ["TSL-E305"], spreadOther: ["TSL-E305"], functionExcess: ["TSL-E305"] })
  })
})
