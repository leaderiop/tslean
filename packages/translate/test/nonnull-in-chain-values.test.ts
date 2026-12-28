import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-308: a `!` inside an optional chain is what it is outside one. A receiver that is nil skips the chain, in Node and in Lean; with one
 * that is there, a nil under the `!` is a model failure, where Lean gave the `undefined` of a skipped chain and Node throws. Each row runs in
 * Node and is evaluated by Lean. */
const DIR = "packages/translate/test/fixtures/nonnull-in-chain/chains"
const REL = `${DIR}/input.ts`
const LOADS = `${DIR}/loads.ts`

/** An argument, as Node takes it and as Lean does. */
type Arg = readonly [node: unknown, lean: string]
const NONE: Arg = [undefined, "none"]
const some = ([node, lean]: Arg): Arg => [node, `(some ${lean})`]
const num = (n: number): Arg => [n, `(.int ${n})`]
const list = (items: readonly Arg[]): Arg => [items.map(([node]) => node), `[${items.map(([, lean]) => lean).join(", ")}]`]
const c = (n: number): Arg => [{ c: n }, `{ c := .int ${n} }`]
/** A record, its absent fields left out in Node and `none` in Lean. */
const record = (fields: Readonly<Record<string, Arg>>): Arg => [
  Object.fromEntries(Object.entries(fields).filter(([, [node]]) => node !== undefined).map(([name, [node]]) => [name, node])),
  `{ ${Object.entries(fields).map(([name, [, lean]]) => `${name} := ${lean}`).join(", ")} }`,
]
const b = (own: Arg): Arg => record({ b: own, xs: list([c(5)]), s: ["ab", '(TsLean.JsString.ofString "ab")'], full: c(8) })
const HAS = b(some(c(3)))
const LACKS = b(NONE)
const deep = (inner: Arg): Arg => record({ b: inner })
const DEEP = deep(some(record({ c: some(record({ d: some(c(6)), e: num(7) })) })))
const NO_B = deep(NONE)
const NO_C = deep(some(record({ c: NONE })))
const NO_D = deep(some(record({ c: some(record({ d: NONE, e: num(7) })) })))
const KEYED: Arg = [new Map([["k", { c: 2 }]]), '(TsLean.JsMap.set TsLean.JsMap.empty (TsLean.JsKey.str (TsLean.JsString.ofString "k")) { c := .int 2 })']
const PLAIN: Arg = [{ k: { c: 2 } }, KEYED[1]]
const text = (s: string): Arg => [s, `(TsLean.JsString.ofString ${JSON.stringify(s)})`]
const wide = (own: Readonly<Record<string, Arg>>): Arg => record({ t: NONE, u: NONE, d: NONE, ...own })
const answers = (value: Arg): Arg => [() => value[0], `(fun _ => pure ${value[1]})`]
const NULL: Arg = [null, "none"]
const NULLISH: Arg = [null, "TsLean.Nilable.null"]

const [YES, NO]: readonly [Arg, Arg] = [[true, "true"], [false, "false"]]
const TWO_X = (v: Arg): Arg => [v[0] === undefined ? { k: "x" } : { k: "x", v: v[0] }, `(.x { v := ${v[1]} })`]

/** The rows of a function `f` of one receiver: absent, the claim true, the claim false. */
const three = (...more: readonly Arg[]): readonly (readonly Arg[])[] => [[NONE, ...more], [some(HAS), ...more], [some(LACKS), ...more]]
const ROWS: Readonly<Record<string, readonly (readonly Arg[])[]>> = {
  middle: three(),
  twiceClaimed: three(),
  ended: three(),
  outside: three(),
  atEnd: [NONE, DEEP, NO_B, NO_C, NO_D].map((x) => [x === NONE ? x : some(x)]),
  laterLink: [NONE, DEEP, NO_B, NO_C].map((x) => [x === NONE ? x : some(x)]),
  bothLinks: [NONE, DEEP, NO_B, NO_C, NO_D].map((x) => [x === NONE ? x : some(x)]),
  noClaim: [NONE, DEEP, NO_B, NO_C].map((x) => [x === NONE ? x : some(x)]),
  indexed: [[NONE, num(0)], [some(list([c(4)])), num(0)], [some(list([c(4)])), num(1)], [some(list([])), num(0)]],
  under: [[NONE, num(0)], [some(HAS), num(0)], [some(HAS), num(1)]],
  charAt: [[NONE, num(0)], [some(HAS), num(1)], [some(HAS), num(2)]],
  byCall: [[NONE, num(3)], [some(list([c(1), c(5)])), num(3)], [some(list([c(1)])), num(3)]],
  byMap: [[NONE, text("k")], [some(KEYED), text("k")], [some(KEYED), text("z")]],
  byKey: [[NONE, text("k")], [some(PLAIN), text("k")], [some(PLAIN), text("z")]],
  calledMaybe: [[NONE, num(1)], [some(answers(some(c(4)))), num(1)], [some(answers(NONE)), num(1)]],
  noNil: three(),
  ofNull: [[NULL], [some(HAS)], [some(LACKS)]],
  ofBoth: [[[undefined, "TsLean.Nilable.undef"]], [NULLISH], [[HAS[0], `(TsLean.Nilable.val ${HAS[1]})`]], [[LACKS[0], `(TsLean.Nilable.val ${LACKS[1]})`]]],
  undefUnder: [[NONE], [some(record({ b: some(c(3)) }))], [some(record({ b: NONE }))]],
  fallback: three(num(9)),
  typeOf: three(),
  tested: three(),
  compared: three(),
  argument: three(),
  callArg: [[NONE, list([c(1)])], [some(record({ b: some(list([num(1), num(2)])) })), list([c(1)])], [some(record({ b: NONE })), list([c(1)])], [NONE, list([])], [some(record({ b: some(list([num(1), num(2)])) })), list([])]],
  effects: [[list([]), NONE], [list([]), some(list([c(4)]))], [list([num(1)]), some(list([c(4)]))]],
  madeOnce: [[answers(NONE)], [answers(some(HAS))], [answers(some(LACKS))]],
  narrowedLink: three(),
  inLambda: [[list([NONE, some(HAS)])], [list([NONE, some(LACKS)])]],
  statement: three(),
  negated: three(),
  guarded: three(),
  switched: [[NONE], [some(wide({ u: some([{ k: "x", v: 1 }, "(.x { v := .int 1 })"]) }))], [some(wide({}))]],
  member: [[NONE], [some(wide({ t: some([[1, { c: 2 }], "(.int 1, { c := .int 2 })"]) }))], [some(wide({}))]],
  time: [[NONE], [some(wide({}))]],
  spread: [[NONE], [some(record({ b: some(list([num(1), num(2)])) }))], [some(record({ b: NONE }))]],
  // With the claim false, Node catches its TypeError and gives 5; the model has failed, and nothing is stated of the call.
  caught: [[NONE], [some(HAS)]],
  present: [[HAS], [LACKS]],
  closed: [[]],
  tag: [[NONE], [some(TWO_X(some(c(1))))]],
  widened: [[list([])], [list([NONE, some(record({ b: some(c(3)) }))])], [list([some(record({ b: NONE }))])]],
  variant: [[list([])], [list([TWO_X(some(c(3)))])], [list([TWO_X(NONE)])]],
  either: [[YES, NONE], [NO, some(LACKS)], [YES, some(HAS)], [YES, some(LACKS)]],
  inner: [[NONE, some(LACKS)], [some(list([c(4)])), NONE], [some(list([c(4)])), some(LACKS)], [some(list([c(4)])), some(HAS)]],
  innerCall: [[NONE, some(LACKS)], [some(KEYED), NONE], [some(KEYED), some(LACKS)], [some(KEYED), some(HAS)]],
  plain: [[HAS], [LACKS]],
  cast: three(),
  chosen: [[text("p")], [text("q")]],
  twiceCalled: [[NONE, num(1)], [some(answers(some(c(4)))), num(1)], [some(answers(NONE)), num(1)]],
  twiceChosen: [[text("p")], [text("q")]],
  thriceMiddle: three(),
  chosenByNumber: [[num(1)], [num(2)]],
  byExternal: [[NONE, num(0)], [some(HAS), num(0)], [some(HAS), num(5)]],
}
/** What `byExternal` calls, for the text "ab". Neither throws, so each has any error type (T-P6-322). */
const EXTERNALS = `namespace TsLeanCorpus.External
def ext_es_String_prototype_codePointAt_01a51312 {ε : Type} (_ : TsLean.JsString) (i : TsLean.JsNum) : TsLean.JsResult ε (Option TsLean.JsNum) :=
  pure (match i with | .int 0 => some (.int 97) | _ => none)
def ext_es_Number_prototype_toString_933768cb {ε : Type} (_ : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsString := pure (TsLean.JsString.ofString "97")
end TsLeanCorpus.External`

type Fn = (...args: readonly unknown[]) => unknown
/** What Node answers, as Lean writes it, or that it throws. */
function answered(f: Fn, args: readonly Arg[]): string {
  try {
    return JSON.stringify(f(...args.map(([node]) => node))) ?? "undefined"
  } catch (e) {
    expect(e).toBeInstanceOf(TypeError)
    return "throws"
  }
}

const program = async (): Promise<readonly TsirModule[]> => (await recorded(`${DIR}/tsconfig.json`)).program.modules

describe("a `!` inside an optional chain (T-P6-308)", () => {
  it("Lean gives what Node gives, and fails where Node throws", { timeout: 900_000 }, async () => {
    const mod = (await program()).find((m) => m.path === REL)!
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Readonly<Record<string, Fn>>
    const rows = Object.entries(ROWS).flatMap(([name, calls]) => calls.map((args, i) => ({ label: `${name}[${i}]`, term: [name, ...args.map(([, arg]) => arg)].join(" "), node: answered(exports[name]!, args) })))
    const probe = [
      HEADER([mod]),
      EXTERNALS,
      ...moduleText(mod),
      "class Shown (α : Type) where shown : α → String",
      "open Shown",
      "instance : Shown JsNum := ⟨fun n => match n with | .int i => toString i | _ => \"?\"⟩",
      "instance : Shown Bool := ⟨toString⟩",
      "instance : Shown JsString := ⟨fun s => match s.toString? with | some t => t.quote | none => \"?\"⟩",
      "instance {α} [Shown α] : Shown (Option α) := ⟨fun o => match o with | none => \"undefined\" | some a => shown a⟩",
      "instance {α} [Shown α] : Shown (List α) := ⟨fun xs => \"[\" ++ \",\".intercalate (xs.map fun x => match shown x with | \"undefined\" => \"null\" | s => s) ++ \"]\"⟩",
      "def said {α} [Shown α] (r : JsResult TslValue α) : String := match TsLean.run r with | some (.ok a) => shown a | _ => \"throws\"",
      `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`,
      ...rows.map(({ label, term }) => `#eval IO.println s!"ROW ${label} {said (${term})}"`),
      "",
    ].join("\n")
    const outcome = await lean(probe, { name: "NonnullInChainValues" })
    expect(outcome.output).not.toContain("error")
    const said = new Map(outcome.output.split("\n").flatMap((line) => (line.startsWith("ROW ") ? [[line.split(" ")[1]!, line.split(" ").slice(2).join(" ")] as const] : [])))
    expect(Object.fromEntries(said)).toEqual(Object.fromEntries(rows.map(({ label, node }) => [label, node])))
    expect(rows.filter(({ node }) => node === "throws").length).toBeGreaterThan(30)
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
