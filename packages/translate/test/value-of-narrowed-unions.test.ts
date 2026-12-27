import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { isDateValueType } from "@ts-lean/tsir/builtins"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { typeofCtorName } from "../src/typeof-unions.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-97: `if (x instanceof Date) …; return x` over `x: string | Date | null`. The checker narrows the union inside the
 * option, the Lean value stays the option of the declared union, and a read of the VALUE narrows the payload: an absent
 * value stays absent, a present one is taken through the union's `tsAs_<tag>`, a wrong narrowing a model failure. A type
 * test and a nil test read the declared option. Every row runs the fixture function in Node (this process imports the
 * fixture; a `Date` argument is a fresh one per run) and becomes a `#guard` on the emitted Lean, through the real
 * compiler. */

const DIR = "packages/translate/test/fixtures/value-of-narrowed-unions"
const REL = `${DIR}/input.ts`

const DATES = [new Date(5), new Date(Number.NaN)]
const TEXTS = ["", "ab"]
const NUMBERS = [0, 3, Number.NaN]
const each = (fns: readonly string[], values: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((v) => ({ fn, args: [v] })))

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const holders = [null, undefined, ...TEXTS, ...DATES].flatMap((both) =>
  [null, ...TEXTS, ...DATES].flatMap((nullable) => [undefined, "", "ab", ...NUMBERS].map((optional) => ({ nullable, both, ...(optional === undefined ? {} : { optional }) }))))
const kinds = [...TEXTS, ...NUMBERS, true, false]
const nullables = [null, ...TEXTS, ...DATES]
const undefs = [undefined, ...TEXTS, ...DATES]
const lists = [[], ...[...TEXTS, ...DATES].map((v) => [v, "z"])]

const ROWS: readonly Row[] = [
  ...each(["retNull", "retWider", "argNull", "orNull", "nullishNull", "chainNull"], nullables),
  ...each(["retUndef", "retDate", "orUndef", "nullishUndef", "chainUndef", "chainCall", "bound", "aliased"], undefs),
  ...each(["retBoth", "retLessNull", "retLessUndef", "argBoth", "orBoth", "nullishBoth", "chainBoth"], [null, ...undefs]),
  ...each(["retNumber"], [null, ...TEXTS, ...NUMBERS]),
  ...each(["retSub", "secondTypeof", "secondOr"], [null, ...kinds]),
  ...each(["subBoth"], [null, undefined, ...kinds]),
  ...nullables.flatMap((x) => [null, ...TEXTS].map((y) => ({ fn: "andNull", args: [x, y] }))),
  ...undefs.flatMap((x) => [undefined, ...TEXTS].flatMap((y) => ["andUndef", "andRight", "nullishRight"].map((fn) => ({ fn, args: [x, y] })))),
  ...undefs.flatMap((x) => TEXTS.map((y) => ({ fn: "equal", args: [x, y] }))),
  { fn: "constant", args: [] },
  ...each(["fieldRet", "fieldBoth", "fieldArg", "fieldOr", "fieldNullish", "fieldChain"], holders),
  ...holders.slice(0, 36).flatMap((h) => [null, ...TEXTS].map((y) => ({ fn: "fieldAnd", args: [h, y] }))),
  ...each(["chained"], [undefined, ...holders]),
  ...each(["memberRet", "memberArg", "memberOr", "memberChain"], nullables.map((v) => [1, v])),
  ...each(["memberBoth"], [undefined, ...nullables].map((v) => [1, v])),
  ...nullables.flatMap((v) => [null, ...TEXTS].map((y) => ({ fn: "memberAnd", args: [[1, v], y] }))),
  ...each(["elementRet", "elementArg", "elementOr", "elementChain"], lists),
  ...lists.flatMap((xs) => [undefined, ...TEXTS].map((y) => ({ fn: "elementAnd", args: [xs, y] }))),
  ...nullables.flatMap((x) => holders.slice(0, 36).map((h) => ({ fn: "nilTests", args: [x, h] }))),
  ...each(["secondUndef"], [undefined, ...kinds]),
  ...each(["lastTypeof"], [undefined, ...TEXTS, ...NUMBERS]),
  ...each(["secondField"], [null, ...kinds].map((f) => ({ f }))),
  ...each(["secondMember"], [null, ...kinds].map((v) => [1, v])),
  ...each(["secondElement"], [[], ...kinds.map((v) => [v])]),
  ...each(["secondInstanceof"], [...nullables, ...NUMBERS]),
  ...each(["secondInstanceofBoth"], [undefined, ...nullables, ...NUMBERS]),
  ...each(["loop", "object", "list"], nullables),
  ...nullables.flatMap((x) => [...[true, false].map((c) => ({ fn: "either", args: [x, c] })), { fn: "closure", args: [x, ["z", "ab", ""]] }]),
  ...undefs.flatMap((x) => [undefined, ...TEXTS].map((y) => ({ fn: "long", args: [x, y] }))),
  ...each(["chainedElement"], [undefined, ...lists]),
  ...each(["secondSwitch"], [undefined, ...kinds]),
  ...each(["lied"], [null, ...TEXTS]),
  ...each(["secondIsArray"], [undefined, ...TEXTS, ...NUMBERS, [], ["a"]]),
]

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
  readonly names: LeanNames
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, e: Emitted): string {
  if (isDateValueType(type)) {
    const t = (v as Date).getTime()
    return Number.isNaN(t) ? "TsLean.JsDate.nanCell" : `(TsLean.JsDate.cellOfInt ${t})`
  }
  switch (type.k) {
    case "num":
      return Number.isNaN(v) ? "TsLean.JsNum.nan" : `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, e)).join(", ")}]`
    case "tuple":
      return `(${type.elems.map((t, i) => term((v as unknown[])[i], t, e)).join(", ")})`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, e)})`
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, e)})`
    case "ref": {
      const decl = e.mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "alias") return term(v, decl.target, e)
      if (decl?.k === "record") {
        const field = (f: (typeof decl.fields)[number]): string => {
          const held: TsirType = f.optional && f.type.k !== "option" ? { k: "option", some: f.type, none: "undef" } : f.type
          return `${f.name} := ${term((v as Record<string, unknown>)[f.name], held, e)}`
        }
        return `{ ${decl.fields.map(field).join(", ")} }`
      }
      if (decl?.k === "typeofUnion") {
        const kind = Array.isArray(v) ? "array" : { string: "str", number: "num", boolean: "bool", object: "opaque" }[typeof v as "string" | "number" | "boolean" | "object"]
        return `(${typeofCtorName(e.names, decl, typeof v as "string")} ${term(v, decl.members.find((m) => m.k === kind)!, e)})`
      }
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, text: moduleText(mod).join("\n"), names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

const shown = (v: unknown): string => (v instanceof Date ? `Date(${v.getTime()})` : JSON.stringify(v, (_, x: unknown) => (typeof x === "number" && Number.isNaN(x) ? "NaN" : x)) ?? "undefined")

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  // A function that calls a fallible library row has a concrete error type.
  const err = e.text.includes(`def ${row.fn} {ε : Type}`) ? "(ε := Empty) " : ""
  const call = `(${row.fn} ${err}${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
  return `-- ${row.fn}(${row.args.map(shown).join(", ")}) Node: ${shown(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(node, fn.result, e)} | _ => false)`
}

const probe = (e: Emitted, guards: readonly string[]): string => `${HEADER([e.mod])}\n${e.text}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`

/** The emitted definition of `name`, its union references written short. */
const defOf = (text: string, name: string): string => new RegExp(`^def ${name} [\\s\\S]*?(?=\\n(?:def |end |--))`, "m").exec(text)![0].replaceAll(`${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}.`, "")

describe("the value of an absent value of a narrowed union (T-P6-97)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(e.mod.functions.map((f) => f.name).filter((n) => n in exports)))
    // The headline rows are real in Node: each nil keeps its own value, the empty string is present.
    expect([exports["retBoth"]!(null), exports["retBoth"]!(undefined), exports["retBoth"]!(""), exports["orBoth"]!(""), exports["nullishBoth"]!("")]).toEqual([null, undefined, "", "none", ""])
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), e))
    // The lying predicate: Node returns the `Date` itself, the model fails.
    expect(exports["lied"]!(DATES[0])).toBe(DATES[0])
    guards.push(`#guard (match (lied (ε := Empty) (some (Sum_StringOrDate.object (TsLean.JsDate.cellOfInt 5)))).run with | some (.error (.model .unsupported)) => true | _ => false)`)
    const outcome = await lean(probe(e, guards), { name: "ValueOfNarrowedUnionsProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard claiming an absent value is present is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor({ fn: "retNull", args: [null] }, "", e)]), { name: "ValueOfNarrowedUnionsControl" })
    expectRejected(outcome, FALSE_GUARD)
  })

  it("a value read narrows the payload once; a truthiness, a nil or a type test reads the declared option", async () => {
    const { text } = await fixture()
    const body = (name: string): string => defOf(text, name)
    expect(body("retNull")).toMatch(/let x_kind_(\d+) ← match x with\n +\| some (present_\d+) => do\n +let (kind_\d+) ← \(Sum_StringOrDate\.tsAs_string \2\)\.getDM [^\n]+\n +pure \(some \3\)\n +\| none => pure none\n +return x_kind_\1/)
    expect(body("nilTests")).toContain("if (x).isNone then")
    expect(body("nilTests")).toContain("(h.nullable).isNone")
    for (const name of ["nilTests", "secondOr", "secondUndef", "secondField", "secondInstanceof", "secondInstanceofBoth", "secondIsArray", "secondSwitch"]) expect(body(name)).not.toContain("_kind_")
    // A read that is not narrowed is as declared: `y: string | undefined`.
    expect(body("andRight")).not.toContain("y_kind_")
  })

  it("a place declared at an alias of the option is narrowed from the union the alias names", async () => {
    const { mod } = await fixture()
    const fn = mod.functions.find((f) => f.name === "aliased")!
    const alias = { ...mod.types.find((t) => t.k === "typeofUnion")!, id: `t:${REL}#Aliased`, name: "Aliased" }
    const types = [...mod.types, { k: "alias", id: alias.id, name: alias.name, target: fn.params[0]!.type, span: alias.span } as unknown as TsirTypeDecl]
    const params = [{ ...fn.params[0]!, type: { k: "ref", decl: alias.id } as TsirType }]
    const text = moduleText({ ...mod, types, functions: [{ ...fn, params }], constants: [] }).join("\n")
    expect(defOf(text, "aliased")).toMatch(/\(Sum_StringOrDate\.tsAs_string present_\d+\)\.getDM/)
  })
})
