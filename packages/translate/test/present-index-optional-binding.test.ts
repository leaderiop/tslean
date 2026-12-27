import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { typeofCtorName } from "../src/typeof-unions.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-129: `const y: string | undefined = xs[0]` after `xs[0] === undefined` is excluded. The declared type is itself an
 * option, so the local holds the present element converted to it, never an option around that option. Every row runs the
 * fixture function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean, through the real
 * compiler. */

const DIR = "packages/translate/test/fixtures/present-index-optional-binding"
const REL = `${DIR}/input.ts`
const CONSTANTS = `${DIR}/constants.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const TEXTS = [[], [""], ["ab", "z"]]
const each = (fns: readonly string[], values: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((v) => ({ fn, args: [v] })))
const either = (fns: readonly string[], values: readonly unknown[], seconds: readonly unknown[]): Row[] =>
  fns.flatMap((fn) => values.flatMap((v) => seconds.map((second) => ({ fn, args: [v, second] }))))

const ROWS: readonly Row[] = [
  ...each(["bound", "boundAlias", "boundArgument", "unannotated", "exact", "constBoth", "untested"], TEXTS),
  ...either(["boundAt"], TEXTS, [0, 1, 2, -1, Number.NaN]),
  ...each(["boundUnit"], ["", "ab"]),
  ...each(["boundOptional"], [...TEXTS, [undefined, "z"]]),
  ...each(["boundChained"], [undefined, ...TEXTS]),
  ...each(["boundRecord"], [[], [{ n: 3 }]]),
  ...each(["boundProperty"], [{}, { a: "" }, { b: "z", a: "ab" }]),
  ...either(["rewritten", "narrowedLater", "orNull", "unionWider"], TEXTS, [true, false]),
  ...either(["orBoth"], TEXTS, [0, 1, 2]),
  ...each(["member", "memberOptional"], [[1, ""], [1, "ab"]]),
  ...each(["memberOptional"], [[1, undefined]]),
  ...either(["unionWhole"], [...TEXTS, [0], [3, "z"]], [true, false]),
  ...each(["unionKind"], [...TEXTS, [0], [3, "z"]]),
  ...each(["lied"], [[""], ["ab", "z"]]),
]

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
  readonly names: LeanNames
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, e: Emitted): string {
  switch (type.k) {
    case "num":
      return Number.isNaN(v) ? "TsLean.JsNum.nan" : `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "map":
      return `(TsLean.JsMap.ofEntries [${Object.entries(v as object).map(([k, x]) => `(TsLean.JsKey.str ${term(k, type.key, e)}, ${term(x, type.value, e)})`).join(", ")}])`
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
        const kind = { string: "str", number: "num" }[typeof v as "string" | "number"]
        return `(${typeofCtorName(e.names, decl, typeof v as "string")} ${term(v, decl.members.find((m) => m.k === kind)!, e)})`
      }
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function modules(): Promise<ReadonlyMap<string, TsirModule>> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  return new Map(program.modules.map((m) => [m.path as string, m]))
}

async function fixture(): Promise<Emitted> {
  const mod = (await modules()).get(REL)!
  return { mod, text: moduleText(mod).join("\n"), names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

const shown = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => (typeof x === "number" && Number.isNaN(x) ? "NaN" : x)) ?? "undefined"

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  // A function that calls a fallible library row has a concrete error type.
  const err = e.text.includes(`def ${row.fn} {ε : Type}`) ? "(ε := Empty) " : ""
  const call = `(${row.fn} ${err}${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
  return `-- ${row.fn}(${row.args.map(shown).join(", ")}) Node: ${shown(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(node, fn.result, e)} | _ => false)`
}

const probe = (e: Emitted, guards: readonly string[]): string => `${HEADER([e.mod])}\n${e.text}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`

describe("a present index read bound to an optional type (T-P6-129)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(e.mod.functions.map((f) => f.name).filter((n) => n in exports)))
    // The headline rows are real in Node.
    expect([exports["bound"]!(["ab"]), exports["rewritten"]!(["ab"], true), exports["orBoth"]!(["ab"], 1), exports["lied"]!([])]).toEqual(["ab", undefined, null, undefined])
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), e))
    // The lying predicate: Node returns the absent element, the model fails.
    guards.push("#guard (match (lied (ε := Empty) []).run with | some (.error (.model .unsupported)) => true | _ => false)")
    const outcome = await lean(probe(e, guards), { name: "PresentIndexOptionalBindingProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard claiming another value is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor({ fn: "bound", args: [["ab"]] }, undefined, e)]), { name: "PresentIndexOptionalBindingControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output).toContain("did not evaluate to `true`")
  })

  it("the reference run of a constant fails where the binding fails in Lean, and completes elsewhere", { timeout: 900000 }, async () => {
    const mod = (await modules()).get(CONSTANTS)!
    const { declarations } = translate([mod])
    const outcomes = mod.constants.map((c) => [c.name, declarations.get(c.id as string)!.status])
    expect(outcomes).toEqual([["PRESENT", "emitted"], ["ABSENT", "refused"], ["UNREAD", "refused"], ["UNREAD_NULL", "refused"], ["UNREAD_BOTH", "refused"], ["UNREAD_KEPT", "emitted"]])
    const guards = ['#guard PRESENT == (TsLean.JsString.ofUtf16 "ab")', "#guard UNREAD_KEPT == (TsLean.JsNum.int 1)"]
    const text = `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(CONSTANTS, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`
    const outcome = await lean(text, { name: "PresentIndexOptionalBindingConstants" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })
})
