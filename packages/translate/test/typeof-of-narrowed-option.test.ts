import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { isDateValueType } from "@ts-lean/tsir/builtins"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { typeofCtorName } from "../src/typeof-unions.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-179: `typeof`, `Array.isArray` and `instanceof Date` of an option of a union of primitive members a written type
 * predicate narrowed, to one kind or to the nil itself. The predicate may be false of the value: the test then gives
 * Node's answer where the option is held, and a model failure where a present value was claimed absent, or an absent one
 * present. Every row runs the fixture function in Node and becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/typeof-of-narrowed-option"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  /** The claim is one the emission checks, and it is false of the value: a model failure. */
  readonly fails: boolean
}

const TEXTS = ["ab", "", 3, true, false]
const LISTED = ["ab", ["x"], []]
const DATED = ["ab", new Date(5)]
const holder = (part: object): object => ({ nullable: null, both: null, listed: null, dated: null, ...part })
const chain = (v: unknown): unknown => (v === undefined ? undefined : holder({ optional: v }))

/** One row per value: the argument `wrap` holds it in, and whether the claim of it fails. */
const each = (fns: readonly string[], values: readonly unknown[], wrap: (v: unknown) => unknown = (v) => v, fails: (v: unknown) => boolean = () => false): Row[] =>
  fns.flatMap((fn) => values.map((v) => ({ fn, args: [wrap(v)], fails: fails(v) })))
/** A present value the predicate claims to be the nil (it says no of `true`). */
const claimedNil = (v: unknown): boolean => v !== null && v !== undefined && v !== true
const present = (v: unknown): boolean => v !== null && v !== undefined

const pairOf = (v: unknown): unknown => [0, v]
const listOf = (v: unknown): unknown => (v === undefined ? [] : [v])
const optionalOf = (v: unknown): unknown => holder(v === undefined ? {} : { optional: v })

const ROWS: readonly Row[] = [
  ...each(["localNull", "localNullNot", "localNullObject", "localNullOther", "localNumber", "localKinds", "localLiteral", "localValue", "checked"], [null, ...TEXTS]),
  ...each(["localUndef", "localUndefAbsent", "localUndefOther"], [undefined, ...TEXTS]),
  ...each(["localPresent"], [null, ...TEXTS], undefined, (v) => typeof v !== "string" && v !== true),
  ...each(["localLessUndef"], [null, undefined, ...TEXTS]),
  ...each(["field", "fieldOther"], [null, ...TEXTS], (v) => holder({ nullable: v })),
  ...each(["fieldOptional"], [undefined, ...TEXTS], optionalOf),
  ...each(["fieldLessUndef"], [null, undefined, ...TEXTS], (v) => holder({ both: v })),
  ...each(["chained"], [undefined, ...TEXTS], chain),
  ...each(["member", "memberOther"], [null, ...TEXTS], pairOf),
  ...each(["element", "elementOther"], [undefined, ...TEXTS], listOf),
  ...each(["listLocal", "listText", "listTextOf", "listObject"], [null, ...LISTED]),
  ...each(["listField"], [null, ...LISTED], (v) => holder({ listed: v })),
  ...each(["listMember"], [null, ...LISTED], pairOf),
  ...each(["listElement"], [undefined, ...LISTED], listOf),
  ...each(["dateLocal", "dateTextOf", "dateArray"], [null, ...DATED]),
  ...each(["pointObject"], [null, ...DATED, { x: 1 }]),
  ...each(["dateField"], [null, ...DATED], (v) => holder({ dated: v })),
  ...each(["dateMember"], [null, ...DATED], pairOf),
  ...each(["dateElement"], [undefined, ...DATED], listOf),
  ...each(["nilObject", "nilString", "nilValue"], [null, ...TEXTS], undefined, claimedNil),
  ...each(["nilOne"], [null, "ab", "no"], undefined, (v) => v === "ab"),
  ...each(["nilUndef"], [undefined, ...TEXTS], undefined, claimedNil),
  ...each(["nilBoth", "nilBothUndef"], [null, undefined, ...TEXTS], undefined, present),
  ...each(["nilListed"], [null, ...LISTED], undefined, present),
  ...each(["nilField"], [null, ...TEXTS], (v) => holder({ nullable: v }), claimedNil),
  ...each(["nilFieldOptional"], [undefined, ...TEXTS], optionalOf, claimedNil),
  ...each(["fieldNilBoth"], [null, undefined, ...TEXTS], (v) => holder({ both: v }), present),
  ...each(["chainedNil"], [undefined, ...TEXTS], chain, claimedNil),
  ...each(["nilMember"], [null, ...TEXTS], pairOf, claimedNil),
  ...each(["nilElement"], [undefined, ...TEXTS], listOf, claimedNil),
  ...each(["nilThenKind"], [null, ...TEXTS]),
  { fn: "assigned", args: [], fails: false },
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
        const isRecord = typeof v === "object" && !(v instanceof Date) && !Array.isArray(v)
        const member = decl.members.find((m) => (typeof v === "string" ? m.k === "str" : typeof v === "number" ? m.k === "num" : typeof v === "boolean" ? m.k === "bool" : isRecord ? m.k === "ref" : m.k === "array" || isDateValueType(m)))!
        return `(${typeofCtorName(e.names, decl, isRecord ? "record" : (typeof v as "string"))} ${term(v, member, e)})`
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

const shown = (v: unknown): string => (v instanceof Date ? "Date" : (JSON.stringify(v) ?? "undefined"))

const FAILED = "some (.error (.model .unsupported)) => true"

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  const call = `(${row.fn} (ε := Empty) ${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
  const wanted = row.fails ? FAILED : `some (.ok v) => v == ${term(node, fn.result, e)}`
  return `-- ${row.fn}(${row.args.map(shown).join(", ")}) Node: ${shown(node)}\n#guard (match ${call}.run with | ${wanted} | _ => false)`
}

const probe = (e: Emitted, guards: readonly string[]): string => `${HEADER([e.mod])}\n${moduleText(e.mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`

describe("a type test of an option a type predicate narrowed (T-P6-179)", () => {
  it("gives Node's answer or fails the model, in the real Lean compiler, for every function and constant of the fixture", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>
    const functions = Object.keys(exports).filter((n) => typeof exports[n] === "function")
    const constants = Object.keys(exports).filter((n) => typeof exports[n] !== "function")
    expect([...new Set(ROWS.map((r) => r.fn))].sort()).toEqual(functions.sort())
    expect([...translate([e.mod]).declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
    // The headline rows are real in Node: the value answers, not the claim.
    const run = (fn: string, ...args: readonly unknown[]): unknown => (exports[fn] as (...args: readonly unknown[]) => unknown)(...args)
    expect([run("localNull", 3), run("localNullOther", 3), run("localUndef", false), run("nilObject", "ab"), exports["falseClaim"], exports["falseClaimOther"]]).toEqual([false, true, false, false, false, true])
    const guards = [...ROWS.map((row) => guardFor(row, run(row.fn, ...row.args), e)), ...constants.map((n) => `#guard ${n} == ${String(exports[n])}`)]
    const outcome = await lean(probe(e, guards), { name: "TypeofOfNarrowedOption" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard claiming the claimed type's answer is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor({ fn: "localNull", args: [3], fails: false }, true, e)]), { name: "TypeofOfNarrowedOptionControl" })
    expect(outcome.output).toContain("error")
    expectRejected(outcome, FALSE_GUARD)
  })
})
