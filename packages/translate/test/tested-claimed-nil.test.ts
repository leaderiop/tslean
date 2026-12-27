import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { isUnknownType } from "@ts-lean/tsir"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-191: a value a written type predicate claims is a nil, then only tested (`x ? …`, `x === null`, an operand of a tested
 * `||`), never gives the answer of that nil when it is another value. Each row runs the fixture function in Node and becomes a
 * `#guard` on the emitted Lean, through the real compiler: a model failure exactly where a false claim is read, and the
 * value Node returns everywhere else. */

const DIR = "packages/translate/test/fixtures/tested-claimed-nil"
const REL = `${DIR}/input.ts`

type Args = readonly unknown[]
interface Case {
  readonly rows: readonly Args[]
  /** Is a false claim to a nil read? */
  readonly fails: (...args: Args) => boolean
}

const TEXTS = [null, "q", ""]
const UNDEFS = [undefined, "q", ""]
const BOTHS = [null, undefined, "q", ""]
const UNIONS = [null, "ab", "", 7, 0, true, false]
const NUMS = [null, 7, 0]
const BOOLS = [true, false]
const product = (...lists: readonly (readonly unknown[])[]): readonly Args[] => lists.reduce<readonly Args[]>((rows, list) => rows.flatMap((r) => list.map((v) => [...r, v])), [[]])

/** The claim is false of `v`: the predicate holds (`v` is not the one value `except` it answers `false` for), and `v` is no `nil`. */
const lie = (nil: unknown, except: unknown) => (v: unknown): boolean => v !== nil && v !== except
const never = (): boolean => false

const cases = (names: string, rows: readonly Args[], fails: Case["fails"]): readonly (readonly [string, Case])[] => names.split(" ").map((name) => [name, { rows, fails }])

const nullText = lie(null, "")
const undefText = lie(undefined, "")
const nullUnion = lie(null, true)
const text = (...rest: readonly (readonly unknown[])[]): readonly Args[] => product(TEXTS, ...rest)
const boxes = BOTHS.flatMap((v) => UNIONS.map((w) => ({ v: v ?? null, w: v === undefined ? undefined : w, ...(typeof v === "string" ? { o: v } : {}) })))

const CASES = new Map<string, Case>([
  ...cases("test testIf testNot testNotNot testWhile testFor testClosure isNil isNilFlipped isNotNil kind isText switched", text(), nullText),
  ...cases("testOr testAnd", text(BOOLS), nullText),
  ...cases("testAndNum testOrFallible", text([0, 3]), nullText),
  ...cases("same sameFlipped differs", text(TEXTS), nullText),
  ...cases("sameOf", text(BOTHS), nullText),
  ...cases("orTested andTested", text(TEXTS), nullText),
  ...cases("testUndef isUndefined", product(UNDEFS), undefText),
  ...cases("isOtherNil isOtherNotNil", product(BOTHS), nullText),
  ...cases("isUndefinedOf", product(BOTHS), undefText),
  ...cases("testText isNilText", product(UNIONS), nullUnion),
  ...cases("testTextOf isNilTextOf isNotNilTextOf", product([undefined, ...UNIONS]), nullUnion),
  ...cases("testTextUndef", product([undefined, ...UNIONS]), lie(undefined, true)),
  ...cases("sameText", product(UNIONS, UNIONS), nullUnion),
  ...cases("sameNum", product(NUMS, NUMS), lie(null, 0)),
  // Two claims, both read once both predicates hold.
  ...cases("sameNil", text(TEXTS), (x, y) => x !== "" && y !== "" && (nullText(x) || nullText(y))),
  // The operand is read only where the other one does not decide.
  ...cases("testOrRight", text(BOOLS), (x, y) => nullText(x) && y === false),
  ...cases("testAndRight andValueRight condTested condCompared", text(BOOLS), (x, y) => nullText(x) && y === true),
  ...cases("testAndFallible", text([0, 3]), (x, n) => nullText(x) && n !== 0),
  ...cases("testOrText", product(UNIONS, UNIONS), (y, x) => nullUnion(x) && !y),
  // The value lands at the option its place holds: it is passed on, and tested, as it is.
  ...cases("nullishValue nullishTested orValueRight", text(TEXTS), never),
  ...cases("localTest", product(BOOLS), (c) => c === true),
  ...cases("assignedTest assignedIs", [[]], never),
  ...cases("fieldTest fieldIs", product(boxes), (b) => nullText((b as { v: unknown }).v)),
  ...cases("fieldNot fieldIsOf", product(boxes), (b) => nullUnion((b as { w: unknown }).w)),
  ...cases("fieldOptional", product(boxes), (b) => undefText((b as { o?: unknown }).o)),
  ...cases("fieldChained", product([undefined, ...boxes]), (b) => undefText((b as { o?: unknown } | undefined)?.o)),
  ...cases("memberTest memberIs", product(TEXTS.map((v) => [v, 1])), (t) => nullText((t as Args)[0])),
  ...cases("elementTest elementIs", product([[], ["q"], [""]]), (xs) => undefText((xs as Args)[0])),
  ...cases("unitTest", product(["", "q"]), undefText),
  ...cases("plainTest plainIs", [[null]], never),
  // A claim to a literal is not checked, and the value is tested; a claim to a kind of a union is checked (T-P6-172).
  ...cases("emptyTest emptyLocal emptyCast truthyTest", product(["q", "", "k"]), never),
  ...cases("emptyFound", product([[], ["q"], [""], ["k"], ["k", "q"]]), never),
  ...cases("zeroTest", product([0, 3, 5]), never),
  ...cases("emptyOr", product(["q", "", "k"], ["", "r"]), never),
  ...cases("emptyOption", product([null, "q", "", "k"]), never),
  ...cases("emptyOptionOr", product([null, "q", "", "k"], ["", "r"]), never),
  ...cases("oneTest", product(["k", "q", 1, 0, 7, true]), (x) => x !== "k" && typeof x !== "number"),
  ...cases("unknownTest unknownIs", product([null, undefined, 7]), lie(null, 7)),
  ...cases("unknownElement", product([[], [null], [undefined], [7]]), (xs) => (xs as Args)[0] === undefined),
])

/** The value of the form has no emission: the claimed nil has no carrier with the other operand, or the cast no conversion. */
const REFUSED = ["orValue", "andValue", "castTest"]

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  if (isUnknownType(type)) return v === undefined ? "TsLean.Unknown.undef" : v === null ? "TsLean.Unknown.null" : `(TsLean.Unknown.num ${term(v, { k: "num" }, mod)})`
  switch (type.k) {
    case "null":
      return "()"
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "array":
      return `[${(v as Args).map((x) => term(x, type.elem, mod)).join(", ")}]`
    case "tuple":
      return `(${type.elems.map((t, i) => term((v as Args)[i], t, mod)).join(", ")})`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, mod)})`
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "alias") return term(v, decl.target, mod)
      if (decl?.k === "typeofUnion") return `(.${typeof v} ${term(v, { k: typeof v === "string" ? "str" : typeof v === "boolean" ? "bool" : "num" }, mod)})`
      if (decl?.k === "record") {
        const at = (f: (typeof decl.fields)[number]): TsirType => (f.optional && f.type.k !== "option" ? { k: "option", some: f.type, none: "undef" } : f.type)
        return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], at(f), mod)}`).join(", ")} }`
      }
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

const functionOf = (mod: TsirModule, name: string): TsirModule["functions"][number] => mod.functions.find((f) => f.name === name)!

/** A guard that the call gives the Lean `value`, or fails in the model when there is none. */
function guard(name: string, args: Args, value: string | undefined, mod: TsirModule, text: string): string {
  // A function that throws fixes its error type itself, so it has no `ε` parameter.
  const err = text.includes(`def ${name} {ε : Type}`) ? "(ε := Empty) " : ""
  const call = `(${name} ${err}${functionOf(mod, name).params.map((p, i) => term(args[i], p.type, mod)).join(" ")})`
  const arm = value === undefined ? "some (.error (.model .unsupported)) => true" : `some (.ok v) => v == ${value}`
  return `#guard (match ${call}.run with | ${arm} | _ => false)`
}

const probe = (mod: TsirModule, text: string, guards: readonly string[]): string => [HEADER([mod]), text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

const emitted = async (): Promise<{ readonly mod: TsirModule; readonly text: string }> => {
  const whole = await fixture()
  const mod = { ...whole, functions: whole.functions.filter((f) => !REFUSED.includes(f.name)) }
  return { mod, text: moduleText(mod).join("\n") }
}

describe("a value claimed a nil and only tested (T-P6-191)", () => {
  it("gives Node's answer, or fails the model where a false claim is read, in the real Lean compiler", { timeout: 900000 }, async () => {
    const { mod, text } = await emitted()
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: Args) => unknown>
    expect(new Set([...CASES.keys(), ...REFUSED])).toEqual(new Set(Object.keys(node)))
    const guards = [...CASES].flatMap(([name, { rows, fails }]) =>
      rows.map((args) => guard(name, args, fails(...args) ? undefined : term(node[name]!(...args), functionOf(mod, name).result, mod), mod, text)))
    const outcome = await lean(probe(mod, text, guards), { name: "TestedClaimedNil" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard with the claimed nil's answer and one with a model failure of a true claim are rejected", { timeout: 900000 }, async () => {
    const { mod, text } = await emitted()
    const outcome = await lean(probe(mod, text, [guard("isNil", ["q"], "true", mod, text), guard("isNil", [null], undefined, mod, text)]), { name: "TestedClaimedNilControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(2)
  })

  it("the value of a `||` or `&&` with a claimed nil on its left, and a cast to a nil, are refused", async () => {
    const { declarations } = translate([await fixture()])
    const refused = [...declarations].filter(([, d]) => d.status !== "emitted").map(([id, d]) => [id.split("#")[1], (d as { readonly code?: string }).code])
    expect(refused.sort()).toEqual([["andValue", "TSL-E500"], ["castTest", "TSL-E512"], ["orValue", "TSL-E500"]])
  })
})
