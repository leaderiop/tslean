import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirFunction, TsirModule, TsirType } from "@ts-lean/tsir"
import { isDateValueType } from "@ts-lean/tsir/builtins"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { typeofCtorName } from "../src/typeof-unions.ts"
import { HEADER, REPO, lean } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-85: an overload set is one Lean function, its implementation's, and a call typed by any overload is a call of it.
 * Each row runs an exported function of the front fixture in Node (this process imports it; a `Date` argument is a fresh
 * `new Date(t)` per run) and becomes a `#guard` on the emitted Lean, through the real compiler: the overloaded functions
 * called at every arity their overloads allow (the DRT way, at the implementation's parameters), and callers that resolve to
 * each overload (`calls.ts`, another module). */

const DIR = "packages/front/test/fixtures/overloaded-functions"
const INPUT = `${DIR}/input.ts`
const CALLS = `${DIR}/calls.ts`

/** A `Date` argument, by its time value. */
class At {
  readonly t: number
  constructor(t: number) {
    this.t = t
  }
}
const at = (t: number): At => new At(t)

type Row = readonly [module: string, fn: string, ...args: unknown[]]

const DAY = 86_400_000
/** Whole days: the model holds no fraction (`JsNum.frac`), and a difference of days divides. */
const DATES = ["", "abc", at(0), at(3 * DAY), at(-DAY), at(Number.NaN)]
const TIMES = [...DATES, at(3 * DAY + 5), at(-1)]
const NILS = [undefined, null]

const ROWS: readonly Row[] = [
  ...[null, ...TIMES].flatMap((a) => [...NILS, ...TIMES].map((b): Row => [INPUT, "sameDay", a, b])),
  ...[null, ...DATES].flatMap((a) => [...NILS, ...DATES].flatMap((b): Row[] => [[INPUT, "diffDays", a, b, "floor"], [CALLS, "daysAndOne", a, b]])),
  ...[undefined, "trunc"].map((m): Row => [INPUT, "diffDays", "abc", at(0), m]),
  ...["", "abc", 0, -7].map((x): Row => [INPUT, "size", x]),
  ...[[1], [1, 2], [1, undefined, null], [1, undefined, 3], [1, 2, null], [1, 2, 3]].map((args): Row => [INPUT, "arity", ...args]),
  [INPUT, "twice", 21],
  ...[[5], [5, 10], [0, 4], [100]].map((args): Row => [INPUT, "countdown", ...args]),
  ...[true, false].map((x): Row => [INPUT, "flag", x]),
  ...TIMES.flatMap((a): Row[] => [[CALLS, "sameDayOne", a], [CALLS, "sameDayNullFirst", a], ...[null, ...TIMES].map((b): Row => [CALLS, "sameDayTwo", a, b])]),
  ...["", "abc"].flatMap((a) => ["", "ab"].flatMap((b): Row[] => [[CALLS, "sameDayStrings", a, b], [CALLS, "daysBoth", a, b]])),
  ...["", "abc"].flatMap((a): Row[] => [[CALLS, "daysOmitted", a], [CALLS, "daysNull", a], [CALLS, "sizeOfText", a]]),
  [CALLS, "sizeOfNumber", 41],
  [CALLS, "sizes", ["", "a", "bcd"]],
  [CALLS, "arities", 1, 2],
  [CALLS, "circleArea", 3],
  [CALLS, "heldArea", { kind: "circle", r: 4 }],
  [CALLS, "squareArea", 3],
  [CALLS, "heldSquare", { kind: "square", side: 4 }],
  [CALLS, "twiceAll", [1, -2]],
  [CALLS, "count", 7],
  [CALLS, "flags"],
  ...[["id"], ["", "z"]].map((args): Row => [INPUT, "label", ...args]),
  [CALLS, "labels"],
]

const num = (v: number): string => {
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  if (!Number.isSafeInteger(v) || Object.is(v, -0)) throw new Error(`no row holds ${v}`)
  return `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
}
const str = (v: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, k) => v.charCodeAt(k)).join(", ")}])`

interface Emitted {
  readonly mods: readonly TsirModule[]
  readonly names: LeanNames
}

/** The Lean term of a value at a TSIR type (a `Date` is an {@link At}). */
function term(v: unknown, type: TsirType, e: Emitted): string {
  if (isDateValueType(type)) {
    const { t } = v as At
    return Number.isNaN(t) ? "TsLean.JsDate.nanCell" : `(TsLean.JsDate.cellOfInt ${t < 0 ? `(${t})` : t})`
  }
  switch (type.k) {
    case "num":
      return num(v as number)
    case "bool":
      return String(v)
    case "str":
    case "lit":
      return str(v as string)
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, e)).join(", ")}]`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, e)})`
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, e)})`
    case "ref": {
      const decl = e.mods.flatMap((m) => m.types).find((t) => t.id === type.decl)
      if (decl?.k === "enum") return str(v as string)
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], f.type, e)}`).join(", ")} }`
      if (decl?.k === "alias") return term(v, decl.target, e)
      if (decl?.k === "typeofUnion") {
        const tag = typeof v === "string" ? "string" : typeof v === "number" ? "number" : "object"
        const member = decl.members.find((m) => (tag === "object" ? isDateValueType(m) : m.k === (tag === "string" ? "str" : "num")))!
        return `(${typeofCtorName(e.names, decl, tag)} ${term(v, member, e)})`
      }
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.status !== "extracted" && o.status !== "typeOnly")).toEqual([])
  const mods = [INPUT, CALLS].map((path) => program.modules.find((m) => m.path === path)!)
  return { mods, names: leanNames(indexProgram(mods), DEFAULT_LEAN_ROOT) }
}

const functionOf = (e: Emitted, [module, name]: Row): TsirFunction => e.mods.find((m) => m.path === module)!.functions.find((f) => f.name === name) ?? expect.fail(`no function ${name}`)

const live = (v: unknown): unknown => (v instanceof At ? new Date(v.t) : v)
const shown = (v: unknown): string => (v instanceof At ? `Date(${v.t})` : v === undefined ? "undefined" : JSON.stringify(v))

type Fn = (...args: unknown[]) => unknown

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const [module, name, ...args] = row
  const fn = functionOf(e, row)
  const call = `(${namespacePrefix(module, DEFAULT_LEAN_ROOT)}.${name} (ε := Empty) ${fn.params.map((p, i) => term(args[i], p.type, e)).join(" ")})`
  return `-- ${name}(${args.map(shown).join(", ")}) — Node: ${shown(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(node, fn.result, e)} | _ => false)`
}

/** The two modules as one file, the imported one first. */
function probe(e: Emitted, guards: readonly string[]): string {
  const translation = translate(e.mods)
  expect(translation.projectRefusals).toEqual([])
  expect([...translation.declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
  const text = e.mods.map((m) => {
    const lines = translation.files[translation.modules.get(m.path)!.file]!.split("\n")
    return lines.slice(lines.findIndex((l) => l.startsWith("namespace "))).join("\n")
  })
  return `${HEADER(e.mods)}\n${text.join("\n")}\n${guards.join("\n")}\n`
}

describe("an overload set agrees with Node in the real Lean compiler (T-P6-85)", () => {
  it("every row agrees with Node, and every exported function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const modules = new Map<string, Record<string, Fn>>()
    for (const path of [INPUT, CALLS]) modules.set(path, (await import(pathToFileURL(join(REPO, path)).href)) as Record<string, Fn>)
    const exported = e.mods.flatMap((m) => m.functions.filter((f) => f.exported).map((f) => f.name))
    // `area` takes a record of a union: its rows are its callers'.
    expect(new Set([...ROWS.map(([, name]) => name), "area"])).toEqual(new Set(exported))
    const node = ([module, name, ...args]: Row): unknown => modules.get(module)![name]!(...args.map(live))
    // The headline rows are real in Node: `null` and an omitted date are both the epoch here, an invalid date equals nothing.
    expect([node([INPUT, "sameDay", null, undefined]), node([CALLS, "sameDayOne", at(3 * DAY)]), node([INPUT, "sameDay", at(Number.NaN), at(Number.NaN)])]).toEqual([true, false, false])
    expect([node([INPUT, "arity", 1]), node([INPUT, "arity", 1, undefined, null]), node([CALLS, "arities", 1, 2])]).toEqual(["one", "one and a third", "one, two 2"])
    const outcome = await lean(probe(e, ROWS.map((row) => guardFor(row, node(row), e))), { name: "OverloadedFunctionsProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard claiming an omitted date is not the epoch is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor([CALLS, "sameDayOne", at(0)], false, e)]), { name: "OverloadedFunctionsControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output).toContain("did not evaluate to `true`")
  })
})
