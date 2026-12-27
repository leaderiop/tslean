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

/** T-P6-104: `if (t[1] instanceof Date) …; return t[1]` over `t: readonly [number, string | Date]`, and the same read of
 * an array element. The checker narrows the union and excludes every nil, the Lean member stays the declared union, and
 * the read takes it through the union's `tsAs_<tag>`, as the read of a local or a field does; a wrong narrowing is a model
 * failure. Every row runs the fixture function in Node (this process imports the fixture) and becomes a `#guard` on the
 * emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/present-index-narrowing"
const REL = `${DIR}/input.ts`

const DATES = [new Date(5), new Date(Number.NaN)]
const TEXTS = ["", "ab"]
const NUMBERS = [0, 3, Number.NaN]
const each = (fns: readonly string[], values: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((v) => ({ fn, args: [v] })))

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const MIXED = [...TEXTS, ...DATES]
const KINDS = [...TEXTS, ...NUMBERS, true, false]
const lists = (values: readonly unknown[]): readonly unknown[] => [[], ...values.map((v) => [v, "z"])]
const pairs = (values: readonly unknown[]): readonly unknown[] => values.map((v) => [1, v])

const ROWS: readonly Row[] = [
  ...each(["elemRet", "elemArg", "elemDate", "elemWider", "elemBound", "elemAlias", "elemOr"], lists(MIXED)),
  ...each(["elemSub", "elemTypeof"], lists(KINDS)),
  ...lists(MIXED).flatMap((xs) => [0, 1, 2, -1, Number.NaN].map((i) => ({ fn: "elemAt", args: [xs, i] }))),
  ...each(["elemConstIndex"], [[], [1], ["a", 2], [1, "a", 3, 4]]),
  ...each(["elemOptional"], lists([undefined, ...MIXED])),
  ...each(["elemChained"], [undefined, ...lists(MIXED)]),
  ...each(["elemTruthy"], lists([...TEXTS, ...NUMBERS])),
  ...each(["elemInstanceof"], lists([...MIXED, ...NUMBERS])),
  ...each(["memberRet", "memberArg", "memberDate", "memberBound"], pairs(MIXED)),
  ...each(["memberFirst"], MIXED.map((v) => [v, 1])),
  ...each(["memberOnly"], MIXED.map((v) => [v])),
  ...each(["memberList"], pairs([...TEXTS, [], ["a", "b"]])),
  ...each(["memberSub", "memberTypeof", "memberSwitch"], pairs(KINDS)),
  ...each(["memberTruthy"], pairs([...TEXTS, ...NUMBERS])),
  ...pairs(MIXED).flatMap((t) => TEXTS.map((y) => ({ fn: "memberAnd", args: [t, y] }))),
  ...each(["memberInstanceof"], pairs([...MIXED, ...NUMBERS])),
  ...each(["memberField"], pairs(MIXED).map((t) => ({ t }))),
  ...pairs(MIXED).map((t) => ({ fn: "memberClosure", args: [t, ["z", "ab", ""]] })),
  ...each(["nullRet"], pairs([null, ...MIXED])),
  ...each(["undefRet"], pairs([undefined, ...MIXED])),
  ...each(["bothRet"], pairs([null, undefined, ...MIXED])),
  ...each(["nullTruthy"], pairs([null, ...TEXTS, ...NUMBERS])),
  ...each(["bothTruthy"], pairs([null, undefined, ...TEXTS, ...NUMBERS])),
  ...each(["nullTypeof"], pairs([null, ...KINDS])),
  ...each(["bothTypeof"], pairs([null, undefined, ...KINDS])),
  ...pairs(MIXED).flatMap((t) => lists(MIXED).map((xs) => ({ fn: "whole", args: [t, xs] }))),
  ...each(["boundWhole"], lists(MIXED)),
  ...each(["boundText"], lists(TEXTS)),
  ...each(["liedMember"], pairs(TEXTS)),
  ...each(["liedElem", "liedBound"], lists(TEXTS)),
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

describe("a present index read of a narrowed union (T-P6-104)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(e.mod.functions.map((f) => f.name).filter((n) => n in exports)))
    // The headline rows are real in Node.
    expect([exports["elemRet"]!(["ab"]), exports["memberRet"]!([1, ""]), exports["nullRet"]!([1, "ab"]), exports["memberTruthy"]!([1, 0])]).toEqual(["ab", "", "ab", 0])
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), e))
    // The lying predicates: Node returns the `Date` itself, the model fails.
    const union = "(Sum_StringOrDate.object (TsLean.JsDate.cellOfInt 5))"
    for (const [fn, arg, held] of [["liedMember", [1, DATES[0]], `(TsLean.JsNum.int 1, ${union})`], ["liedElem", [DATES[0]], `[${union}]`], ["liedBound", [DATES[0]], `[${union}]`]] as const) {
      expect(exports[fn]!(arg)).toBe(DATES[0])
      guards.push(`#guard (match (${fn} (ε := Empty) ${held}).run with | some (.error (.model .unsupported)) => true | _ => false)`)
    }
    const outcome = await lean(probe(e, guards), { name: "PresentIndexNarrowingProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard claiming another value is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor({ fn: "memberRet", args: [[1, "ab"]] }, "d", e)]), { name: "PresentIndexNarrowingControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output).toContain("did not evaluate to `true`")
  })
})
