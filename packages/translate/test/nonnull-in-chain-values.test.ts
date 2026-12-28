import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { endGuard, ENDS, resultGuard, type TermOf, valuePrinter } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-308: a `!` inside an optional chain is what it is outside one. A receiver that is nil skips the chain, in Node and in Lean; with one
 * that is there, a nil under the `!` is a model failure, where Lean gave the `undefined` of a skipped chain and Node throws. Each row runs in
 * Node and is evaluated by Lean. */
const DIR = "packages/translate/test/fixtures/nonnull-in-chain/chains"
const REL = `${DIR}/input.ts`
const LOADS = `${DIR}/loads.ts`

/** The rows hold Node's values; the printer writes each as Lean takes it, by the type of the parameter. */
const NONE = undefined
const c = (n: number) => ({ c: n })
/** A record, without its absent fields. */
const record = (fields: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined))
const b = (own: unknown) => record({ b: own, xs: [c(5)], s: "ab", full: c(8) })
const HAS = b(c(3))
const LACKS = b(NONE)
const DEEP = { b: { c: { d: c(6), e: 7 } } }
const NO_B = {}
const NO_C = { b: {} }
const NO_D = { b: { c: { e: 7 } } }
const KEYED = new Map([["k", { c: 2 }]])
const PLAIN = { k: { c: 2 } }
const answers = (value: unknown) => () => value
const TWO_X = (v: unknown) => record({ k: "x", v })

/** The rows of a function `f` of one receiver: absent, the claim true, the claim false. */
const three = (...more: readonly unknown[]): readonly (readonly unknown[])[] => [[NONE, ...more], [HAS, ...more], [LACKS, ...more]]
const ROWS: Readonly<Record<string, readonly (readonly unknown[])[]>> = {
  middle: three(),
  twiceClaimed: three(),
  ended: three(),
  outside: three(),
  atEnd: [NONE, DEEP, NO_B, NO_C, NO_D].map((x) => [x]),
  laterLink: [NONE, DEEP, NO_B, NO_C].map((x) => [x]),
  bothLinks: [NONE, DEEP, NO_B, NO_C, NO_D].map((x) => [x]),
  noClaim: [NONE, DEEP, NO_B, NO_C].map((x) => [x]),
  indexed: [[NONE, 0], [[c(4)], 0], [[c(4)], 1], [[], 0]],
  under: [[NONE, 0], [HAS, 0], [HAS, 1]],
  charAt: [[NONE, 0], [HAS, 1], [HAS, 2]],
  byCall: [[NONE, 3], [[c(1), c(5)], 3], [[c(1)], 3]],
  byMap: [[NONE, "k"], [KEYED, "k"], [KEYED, "z"]],
  byKey: [[NONE, "k"], [PLAIN, "k"], [PLAIN, "z"]],
  calledMaybe: [[NONE, 1], [answers(c(4)), 1], [answers(NONE), 1]],
  noNil: three(),
  ofNull: [[null], [HAS], [LACKS]],
  ofBoth: [[NONE], [null], [HAS], [LACKS]],
  undefUnder: [[NONE], [record({ b: c(3) })], [record({ b: NONE })]],
  fallback: three(9),
  typeOf: three(),
  tested: three(),
  compared: three(),
  argument: three(),
  callArg: [[NONE, [c(1)]], [record({ b: [1, 2] }), [c(1)]], [record({ b: NONE }), [c(1)]], [NONE, []], [record({ b: [1, 2] }), []]],
  effects: [[[], NONE], [[], [c(4)]], [[1], [c(4)]]],
  madeOnce: [[answers(NONE)], [answers(HAS)], [answers(LACKS)]],
  narrowedLink: three(),
  inLambda: [[[NONE, HAS]], [[NONE, LACKS]]],
  statement: three(),
  negated: three(),
  guarded: three(),
  switched: [[NONE], [record({ u: { k: "x", v: 1 } })], [record({})]],
  member: [[NONE], [record({ t: [1, { c: 2 }] })], [record({})]],
  time: [[NONE], [record({})]],
  spread: [[NONE], [record({ b: [1, 2] })], [record({ b: NONE })]],
  // With the claim false, Node catches its TypeError and gives 5; the model has failed, and nothing is stated of the call.
  caught: [[NONE], [HAS]],
  present: [[HAS], [LACKS]],
  closed: [[]],
  tag: [[NONE], [TWO_X(c(1))]],
  widened: [[[]], [[NONE, record({ b: c(3) })]], [[record({ b: NONE })]]],
  variant: [[[]], [[TWO_X(c(3))]], [[TWO_X(NONE)]]],
  either: [[true, NONE], [false, LACKS], [true, HAS], [true, LACKS]],
  inner: [[NONE, LACKS], [[c(4)], NONE], [[c(4)], LACKS], [[c(4)], HAS]],
  innerCall: [[NONE, LACKS], [KEYED, NONE], [KEYED, LACKS], [KEYED, HAS]],
  plain: [[HAS], [LACKS]],
  cast: three(),
  chosen: [["p"], ["q"]],
  twiceCalled: [[NONE, 1], [answers(c(4)), 1], [answers(NONE), 1]],
  twiceChosen: [["p"], ["q"]],
  thriceMiddle: three(),
  chosenByNumber: [[1], [2]],
  byExternal: [[NONE, 0], [HAS, 0], [HAS, 5]],
}
/** What `byExternal` calls, for the text "ab". Neither throws, so each has any error type (T-P6-322). */
const EXTERNALS = `namespace TsLeanCorpus.External
def ext_es_String_prototype_codePointAt_01a51312 {ε : Type} (_ : TsLean.JsString) (i : TsLean.JsNum) : TsLean.JsResult ε (Option TsLean.JsNum) :=
  pure (match i with | .int 0 => some (.int 97) | _ => none)
def ext_es_Number_prototype_toString_933768cb {ε : Type} (_ : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsString := pure (TsLean.JsString.ofString "97")
end TsLeanCorpus.External`

type Fn = (...args: readonly unknown[]) => unknown

const program = async (): Promise<readonly TsirModule[]> => (await recorded(`${DIR}/tsconfig.json`)).program.modules

describe("a `!` inside an optional chain (T-P6-308)", () => {
  it("Lean gives what Node gives, and fails where Node throws", { timeout: 900_000 }, async () => {
    const mod = (await program()).find((m) => m.path === REL)!
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Readonly<Record<string, Fn>>
    const term: TermOf = valuePrinter([mod], { given: (v, type) => (typeof v === "function" && type.k === "fn" ? `(fun _ => pure ${term((v as () => unknown)(), type.result)})` : undefined) })
    let throws = 0
    const guards = Object.entries(ROWS).flatMap(([name, calls]) => {
      const f = mod.functions.find((each) => each.name === name)!
      return calls.map((args) => {
        expect(args.length, name).toBeLessThanOrEqual(f.params.length)
        const call = `(${[name, ...f.params.map(({ type }, i) => term(args[i], type))].join(" ")} : JsResult TslValue _)`
        let value: unknown
        try {
          value = exports[name]!(...args)
        } catch (e) {
          // Node throws a TypeError at the nil under the `!`; the model has no value for it and fails.
          expect(e).toBeInstanceOf(TypeError)
          throws++
          return endGuard(call, ENDS.modelFails("unsupported"))
        }
        return resultGuard(call, value, f.result, mod)
      })
    })
    const outcome = await lean([HEADER([mod]), EXTERNALS, ...moduleText(mod), `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...guards, ""].join("\n"), { name: "NonnullInChainValues" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    expect(throws).toBeGreaterThan(30)
  })
  it("every function of the module has its rows, or is refused", async () => {
    // `nullUnder`: the `null` under the `!` would be read as the `undefined` of the chain; the exactness check says so (T-P6-425).
    const { program: { modules }, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    const refused = outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status === "refused").map(({ decl, codes }) => [decl.slice(decl.indexOf("#") + 1), codes])
    expect(Object.fromEntries(refused)).toEqual({ calledField: ["TSL-E214"], calledLink: ["TSL-E214"], nullUnder: ["TSL-E305"] })
    const functions = modules.find((m) => m.path === REL)!.functions.map((f) => f.name)
    expect(functions.filter((name) => ROWS[name] === undefined).sort()).toEqual(["isWider", "isX", "same"])
  })

  it("a constant that is a chain with a false `!` is refused, and one whose chain is skipped is its value", async () => {
    const { declarations } = translate(await program())
    const status = (name: string): string => declarations.get(`v:${LOADS}#${name}`)!.status
    expect(["skipped", "claimed", "found", "noFunction", "ofUnion", "ofMember"].map(status)).toEqual(["emitted", "emitted", "emitted", "emitted", "emitted", "emitted"])
    expect(["field", "element", "noResult", "noMember"].map(status)).toEqual(["refused", "refused", "refused", "refused"])
  })

  it("each assertion is the operation of one expression, though the `!` writes the text of the receiver (T-P6-429)", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const found = [...translate(program.modules).declarations.values()].flatMap((d) => (d.status === "emitted" && d.kind === "function" ? d.operations.map((o) => ({ ...o, fn: d.id.split("#")[1]! })) : []))
      .flatMap((o) => o.names.filter((name) => name.includes("a:nonNull.")).map((name) => ({ fn: o.fn, key: `${o.span.file} ${name}` })))
    expect(found.length).toBeGreaterThan(40)
    // A table read by a chosen key is a read for each of its entries, each with the assertion.
    expect(found.filter(({ key }, i) => found.findIndex((o) => o.key === key) !== i).map(({ fn }) => fn)).toEqual(["chosen", "chosenByNumber", "twiceChosen"])
  })
})
