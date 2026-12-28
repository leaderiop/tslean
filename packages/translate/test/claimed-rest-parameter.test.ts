import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { translateOne } from "./support/translate-one.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-255: a function that takes a rest list and one that takes a list have one Lean type, and are called in another way. A type
 * predicate, a cast or the type of a constant may say the one of the other: a call gives its arguments to the function as it is declared
 * (`held-types.ts#passedTo`), and any other use of it at the type claimed is refused (`expr.ts#sameCalls`). Each module is elaborated by
 * the real compiler. */

const DIR = "packages/translate/test/fixtures/claimed-rest-parameter"
const INPUT = `${DIR}/input.ts`

const fixture = async (path: string): Promise<TsirModule> => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted").map((o) => o.decl)).toEqual([])
  return program.modules.find((m) => m.path === path) as TsirModule
}

const guard = (name: string, n: number, expected: number | "model failure"): string => {
  const arm = expected === "model failure" ? "some (.error (.model .unsupported)) => true" : `some (.ok v) => v == ${numberTerm(expected)}`
  return `#guard (match (${name} ${numberTerm(n)} : TsLean.JsResult TsLean.TslValue _).run with | ${arm} | _ => false)`
}

/** Claimed to be `undefined`, which is false for 3: the function that is there is checked, never called in the way of the place. */
const NIL_CLAIMS = ["nilPassed", "nilNamed"]

describe("a function claimed to take its arguments in another way than it is declared (T-P6-255)", () => {
  it("is given the arguments of a call as it is declared: Node's value, in the real Lean compiler", { timeout: 900000 }, async () => {
    const mod = await fixture(INPUT)
    const node = (await import(pathToFileURL(join(REPO, INPUT)).href)) as Record<string, (n: number) => number>
    expect([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
    const guards = Object.keys(node).flatMap((name) => [0, 1, 2, 3].map((n) => guard(name, n, NIL_CLAIMS.includes(name) && n === 3 ? "model failure" : node[name]!(n))))
    const text = [HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(INPUT, DEFAULT_LEAN_ROOT)}`]
    const outcome = await lean([...text, ...guards].join("\n"), { name: "ClaimedRest", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // Control: the value of the packed list is not the answer.
    const rejected = await lean([...text, guard("listGiven", 2, 1)].join("\n"), { name: "ClaimedRestControl", runTimeoutMs: 600000 })
    expect(rejected.output).toContain("did not evaluate to `true`")
  })

  it("is refused at every other use, and the rest of the module elaborates", { timeout: 900000 }, async () => {
    const mod = await fixture(`${DIR}/refused.ts`)
    const { declarations } = translate([mod])
    const refused = new Map([...declarations].filter(([, d]) => d.status !== "emitted").map(([id, d]) => [id.split("#")[1]!, d]))
    expect([...refused.keys()].sort()).toEqual(mod.functions.filter((f) => f.exported && f.name !== "kept").map((f) => f.name).sort())
    const [CALL, OMITS, USE, LIBRARY, CONVERSION] = ["they have no place in the parameters it declares", "omits its parameter", "a function that a type predicate or a cast takes to a type", "a type predicate that narrows the elements", "has no conversion"]
    const MEMBER = "an intersection of its `A` member with a record the union does not hold"
    const details: Readonly<Record<string, string>> = {
      ...Object.fromEntries(["spread"].map((name) => [name, CALL])),
      ...Object.fromEntries(["none", "pairOne"].map((name) => [name, OMITS])),
      ...Object.fromEntries(["effectMapped", "effectRun", "effectReturned", "effects"].map((name) => [name, LIBRARY])),
      ...Object.fromEntries(["union", "unionMember", "unionRecord", "unionRecordPassed", "unionAdded"].map((name) => [name, MEMBER])),
      ...Object.fromEntries(["local", "option", "chained", "constant", "asserted", "closure", "pairTwo", "parameter", "cast"].map((name) => [name, CONVERSION])),
    }
    for (const [name, d] of refused) expect(d, name).toMatchObject({ code: details[name] === CONVERSION ? "TSL-E512" : "TSL-E500", detail: expect.stringContaining(details[name] ?? USE) })
    const outcome = await lean([HEADER([mod]), moduleText(mod).join("\n")].join("\n"), { name: "ClaimedRestRefused", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  // No type predicate the checker admits says these, so they are written in TSIR: a call has the span 10 to 20, and the list the
  // front-end makes of its trailing arguments has it too.
  it("takes the arguments of a call one by one, and packs them for the rest list the function is declared with", () => {
    const num: TsirType = { k: "num" }
    const list: TsirType = { k: "array", elem: num, readonly: true }
    const span = (start: number, end: number): TsirExpr["span"] => ({ file: "input.ts", start, end, line: 1, column: 1 }) as TsirExpr["span"]
    const lit = (value: number): TsirExpr => ({ k: "lit", value, type: num, span: span(12, 13) })
    const array = (at: TsirExpr["span"], ...items: readonly TsirExpr[]): TsirExpr => ({ k: "array", items: items.map((value) => ({ k: "item", value })), type: list, span: at })
    const spread = (at: TsirExpr["span"]): TsirExpr => ({ k: "array", items: [{ k: "spread", value: { k: "var", ref: "l:ys", type: list, span: span(12, 13) } }], type: list, span: at }) as unknown as TsirExpr
    const omitted = { k: "libConst", model: "lib:es/undefined#value", type: { k: "undef" }, span: span(10, 20) } as unknown as TsirExpr
    const call = (type: { readonly params: readonly TsirType[]; readonly rest?: true }, args: readonly TsirExpr[], at = span(10, 20)): string => {
      const { outcome, bodyLines } = translateOne({ expr: { k: "call", callee: "l:f", args, type: num, span: at } as unknown as TsirExpr }, { params: { f: { k: "fn", result: num, throws: null, ...type }, ys: list } })
      return outcome.status === "emitted" ? bodyLines.join("\n").replaceAll(/\(TsLean\.JsNum\.int (\d+)\)/g, "$1").replaceAll("TsLean.List.ofArray ", "") : outcome.detail
    }
    const [REST, AFTER, OPTIONAL] = [{ params: [list], rest: true }, { params: [num, list], rest: true }, { params: [{ k: "option", some: num, none: "undef" }, list], rest: true }] as const
    const NO_PLACE = "they have no place in the parameters it declares"
    const packed = span(10, 20)
    expect(call(REST, [lit(1), lit(2)])).toContain("← f ([1, 2])")
    expect(call(REST, [])).toContain("← f ([] :")
    expect(call(AFTER, [lit(1), lit(2), lit(3)])).toContain("← f 1 ([2, 3])")
    // Packed after another number of parameters.
    expect(call(AFTER, [array(packed, lit(1), lit(2))])).toContain("← f 1 ([2])")
    expect(call(REST, [lit(1), array(packed, lit(2))])).toContain("← f ([1, 2])")
    // A parameter the call omits is no argument, one it passes is.
    expect(call(REST, [omitted, array(packed)])).toContain("← f ([] :")
    expect(call(OPTIONAL, [omitted, array(packed)])).toContain("← f none ([] :")
    const none = { k: "libConst", model: "lib:es/undefined#value", type: { k: "undef" }, span: span(12, 21) } as unknown as TsirExpr
    expect(call({ params: [{ k: "array", elem: { k: "option", some: num, none: "undef" }, readonly: true }], rest: true }, [none, array(packed)])).toContain("← f ([none])")
    // A list that is spread stays in the list, and has no place at a parameter.
    expect(call(REST, [lit(1), spread(packed)])).toContain("← f (([1]) ++ ys)")
    expect(call(AFTER, [spread(packed)])).toContain(NO_PLACE)
    expect(call({ params: [list] }, [spread(packed)])).toContain(NO_PLACE)
    // No argument for a parameter before the list, and a list that is spread where no list is taken.
    expect(call(AFTER, [array(packed)])).toContain(NO_PLACE)
    expect(call({ params: [num] }, [lit(1), spread(packed)])).toContain(NO_PLACE)
    // An argument past the last parameter is dropped (T-P6-262).
    expect(call({ params: [num] }, [lit(1), lit(2)])).toContain("← f 1\n")
    expect(call({ params: [num] }, [array(packed, lit(1), lit(2))])).toContain("← f 1\n")
    // An argument has not the whole place of the call: the receiver of a method starts where the call does.
    for (const at of [span(10, 15), span(15, 20)]) expect(call({ params: [{ k: "array", elem: list, readonly: true }], rest: true }, [array(at, lit(1))])).toContain("← f ([([1])])")
    // A list written as an argument is one argument; so is one with no place in the source, as in a program that has none.
    expect(call({ params: [list] }, [array(span(12, 18), lit(1), lit(2))])).toContain("← f ([1, 2])")
    expect(call({ params: [list] }, [array(span(0, 0), lit(1), lit(2))], span(0, 0))).toContain("← f ([1, 2])")
  })
})
