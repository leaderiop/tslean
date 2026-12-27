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

/** T-P6-92: `if (x instanceof Date) …; if (!x) …` over `x: string | Date | null`. The checker narrows the union inside the
 * option to one member, the Lean value stays the option of the declared union, and its truthiness is tested as that
 * union's (ECMA-262 §7.1.2 reads the value alone). Every row runs the fixture function in Node (this process imports the
 * fixture; a `Date` argument is a fresh one per run) and becomes a `#guard` on the emitted Lean, through the real
 * compiler: the empty string, `0`, `NaN`, `false`, the invalid `Date` and each nil among them. */

const DIR = "packages/translate/test/fixtures/truthiness-of-narrowed-unions"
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

const ROWS: readonly Row[] = [
  ...each(["dateNull", "loop"], [null, ...TEXTS, ...DATES]),
  ...each(["dateUndef", "onlyDate", "aliased"], [undefined, ...TEXTS, ...DATES]),
  ...each(["dateBoth", "bothLessNull"], [null, undefined, ...TEXTS, ...DATES]),
  ...each(["numberNull", "stringNull"], [null, ...TEXTS, ...NUMBERS]),
  ...each(["numberUndef", "stringUndef"], [undefined, ...TEXTS, ...NUMBERS]),
  ...each(["numberBoth", "stringBoth"], [null, undefined, ...TEXTS, ...NUMBERS]),
  ...each(["subUnion"], [null, ...TEXTS, ...NUMBERS, true, false]),
  ...each(["onlyBoolean"], [null, ...TEXTS, true, false]),
  ...each(["fieldNull", "fieldOptional", "fieldBoth"], holders),
  ...each(["chained"], [undefined, ...holders]),
  ...each(["member"], [null, ...TEXTS, ...DATES].map((v) => [1, v])),
  ...each(["element", "boundElement"], [[], ...[...TEXTS, ...DATES].map((v) => [v, "z"])]),
  ...each(["chainedElement"], [undefined, [], ...[...TEXTS, ...DATES].map((v) => [v, "z"])]),
  { fn: "constant", args: [] },
  ...[undefined, ...TEXTS].flatMap((x) => TEXTS.map((y) => ({ fn: "plainOr", args: [x, y] }))),
  ...[undefined, ...TEXTS, ...DATES].flatMap((x) => [
    ...[true, false].map((c) => ({ fn: "andFlag", args: [x, c] })),
    ...TEXTS.map((y) => ({ fn: "orText", args: [x, y] })),
    ...[undefined, ...TEXTS].map((y) => ({ fn: "textOr", args: [x, y] })),
    ...TEXTS.flatMap((y) => TEXTS.map((z) => ({ fn: "deep", args: [x, y, z] }))),
  ]),
]

interface Emitted {
  readonly mod: TsirModule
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
      return Number.isNaN(v) ? "TsLean.JsNum.nan" : `(TsLean.JsNum.int ${v as number})`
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
        const kind = { string: "str", number: "num", boolean: "bool", object: "opaque" }[typeof v as "string" | "number" | "boolean" | "object"]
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
  return { mod, names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

const shown = (v: unknown): string => (v instanceof Date ? `Date(${v.getTime()})` : JSON.stringify(v, (_, x: unknown) => (typeof x === "number" && Number.isNaN(x) ? "NaN" : x)) ?? "undefined")

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  const call = `(${row.fn} (ε := Empty) ${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
  return `-- ${row.fn}(${row.args.map(shown).join(", ")}) Node: ${shown(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(node, fn.result, e)} | _ => false)`
}

const probe = (e: Emitted, guards: readonly string[]): string => `${HEADER([e.mod])}\n${moduleText(e.mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`

/** The emitted definition of `name`, its union references written short. */
const defOf = (text: string, name: string): string => new RegExp(`^def ${name} [\\s\\S]*?(?=\\n(?:def |end |--))`, "m").exec(text)![0].replaceAll(`${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}.`, "")

describe("the truthiness of an absent value of a narrowed union (T-P6-92)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    // The headline rows are real in Node: the falsy members and the nils take the falsy branch.
    expect([exports["dateBoth"]!(""), exports["dateBoth"]!(null), exports["dateBoth"]!("ab"), exports["numberBoth"]!(0), exports["numberBoth"]!(3)]).toEqual([0, 0, 2, 7, 3])
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), e))
    const outcome = await lean(probe(e, guards), { name: "TruthinessOfNarrowedUnionsProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard claiming the empty string is truthy is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor({ fn: "stringNull", args: [""] }, 0, e)]), { name: "TruthinessOfNarrowedUnionsControl" })
    expectRejected(outcome, FALSE_GUARD)
  })

  it("the payload is tested as the declared union, through `val?` for `T | null | undefined`, and a tested `||` in the condition form", async () => {
    const text = moduleText((await fixture()).mod).join("\n")
    const union = String.raw`\(_root_\.Option\.any \(fun \((present_\d+) : [\w.]*\bSum_\w+\) => \(\(fun \(x : [\w.]*\bSum_\w+\) => match x with \| \.string v => \(!v\.units\.isEmpty\) \| \.object _ => true\) \1\)\) `
    expect(defOf(text, "dateNull")).toMatch(new RegExp(String.raw`if \(!${union}x\)\) then`))
    expect(defOf(text, "dateBoth")).toMatch(new RegExp(String.raw`if \(!${union}\(TsLean\.Nilable\.val\? x\)\)\) then`))
    expect(defOf(text, "orText")).toMatch(new RegExp(String.raw`if \(${union}x\) \|\| \(!y\.units\.isEmpty\)\) then`))
    // A read that is not narrowed keeps the test of its own type: `y: string | undefined`.
    expect(defOf(text, "textOr")).toMatch(/\(_root_\.Option\.any \(fun \((present_\d+) : TsLean\.JsString\) => \(!\1\.units\.isEmpty\)\) y\)/)
    // An `||` with no narrowed operand keeps the form of its value.
    expect(defOf(text, "plainOr")).toMatch(/let or_l_\d+ := x\n/)
  })

  it("a place declared at an alias of the option is tested as the union the alias names", async () => {
    const { mod } = await fixture()
    const fn = mod.functions.find((f) => f.name === "aliased")!
    const alias = { ...mod.types.find((t) => t.k === "typeofUnion")!, id: `t:${REL}#Aliased`, name: "Aliased" }
    const types = [...mod.types, { k: "alias", id: alias.id, name: alias.name, target: fn.params[0]!.type, span: alias.span } as unknown as TsirTypeDecl]
    const params = [{ ...fn.params[0]!, type: { k: "ref", decl: alias.id } as TsirType }]
    const text = moduleText({ ...mod, types, functions: [{ ...fn, params }], constants: [] }).join("\n")
    expect(defOf(text, "aliased")).toMatch(/return \(if \(_root_\.Option\.any \(fun \((present_\d+) : [\w.]*\bSum_\w+\) => \(\(fun \(x : [\w.]*\bSum_\w+\) => match x with \| \.string v => \(!v\.units\.isEmpty\) \| \.object _ => true\) \1\)\) x\) then/)
  })
})
