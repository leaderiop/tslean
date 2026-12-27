import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { typeofCtorName } from "../src/typeof-unions.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-109: string and number literals, with or without `string & {}`, beside one record (tempo's `Format`, with one
 * record) are the sum of T-P6-108: the member of a kind is what a union of its literals alone maps to. Each row runs the
 * fixture function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean, through the real
 * compiler. */

const DIR = "packages/translate/test/fixtures/literal-or-record-union"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const STYLES = [{ date: "" }, { date: "full", time: "short" }]
const NAMED = ["full", "long", "short"]
const TEXTS = [...NAMED, "", "Full", "\u{1F600}x"]
const FORMATS = [...TEXTS, ...STYLES]
const LEVELS = [1, 2, 3, ...STYLES]
const each = (fns: readonly string[], values: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((x) => ({ fn, args: [x] })))

const ROWS: readonly Row[] = [
  ...each(["namedIsText", "namedKind", "rank", "named", "fromUnion"], [...NAMED, ...STYLES]),
  ...each(["oneLiteral"], ["auto", ...STYLES]),
  ...each(["formatIsText", "formatTruthy", "formatText", "formatStyle", "formatSwitch"], FORMATS),
  ...each(["openAlone", "openUnion", "fromText"], TEXTS),
  ...each(["openAbsent"], [undefined, null, "full", ""]),
  ...each(["formatAbsent", "defaulted"], [undefined, ...FORMATS]),
  ...each(["level", "levelIsTwo"], LEVELS),
  ...each(["mixed"], ["auto", "none", 0, 1, false, ...STYLES]),
  ...each(["fromNamed"], NAMED),
  { fn: "fromLiterals", args: [] },
]

const str = (v: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, k) => v.charCodeAt(k)).join(", ")}])`

interface Emitted {
  readonly mod: TsirModule
  readonly names: LeanNames
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, e: Emitted): string {
  if (type.k === "option") {
    if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, e)})`
    return v === undefined || v === null ? "none" : `(some ${term(v, type.some, e)})`
  }
  const decl = type.k === "ref" ? e.mod.types.find((t) => t.id === type.decl) : undefined
  if (decl?.k === "alias") return term(v, decl.target, e)
  if (decl?.k === "record") {
    const fields = decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], f.optional && f.type.k !== "option" ? { k: "option", some: f.type, none: "undef" } : f.type, e)}`)
    return `({ ${fields.join(", ")} } : ${e.names.ref(decl.id, "record")})`
  }
  if (decl?.k === "typeofUnion") {
    const tag = typeof v === "object" ? "record" : (typeof v as "string" | "number" | "boolean")
    const record = decl.members.at(-1)!
    return `(${typeofCtorName(e.names, decl, tag)} ${term(v, tag === "record" ? record : { k: "lit", value: v as string }, e)})`
  }
  if (typeof v === "string") return str(v)
  if (typeof v === "number") return `(TsLean.JsNum.int ${v})`
  if (typeof v === "boolean") return String(v)
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)
  if (fn === undefined) throw new Error(`no function ${row.fn}`)
  const call = `(${row.fn} (ε := Empty) ${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
  return `-- ${row.fn}(${row.args.map((x) => JSON.stringify(x)).join(", ")}) — Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(node, fn.result, e)} | _ => false)`
}

const probe = (e: Emitted, guards: readonly string[]): string => `${HEADER([e.mod])}\n${moduleText(e.mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`

describe("string and number literals beside one record agree with Node in the real Lean compiler (T-P6-109)", () => {
  it("every row agrees with Node, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: unknown[]) => unknown>
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    expect(exports["fromLiterals"]!()).toBe("full d 4 200")
    const outcome = await lean(probe(e, ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), e))), { name: "LiteralOrRecordUnionProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard claiming another string's style is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor({ fn: "formatStyle", args: ["Full"] }, "full", e)]), { name: "LiteralOrRecordUnionControl" })
    expectRejected(outcome, FALSE_GUARD)
  })
})
