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
import { ctorName } from "../src/unions.ts"
import { HEADER, REPO, derivingInstance, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-134: `us.filter((u) => typeof u === "string")`, and `find`, whose callback narrows the element by an inferred or a
 * written type predicate. The row keeps the receiver's element type and the call is typed at the narrowed one: each kept
 * element is taken through the narrowing a read of it uses, a false predicate a model failure. Every row runs the fixture
 * function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean, in the real compiler. */

const DIR = "packages/translate/test/fixtures/narrowing-filters"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  /** The predicate is false of a kept element: Node returns it, the model fails. */
  readonly lied?: true
}

const u = undefined
const each = (fns: readonly string[], lists: readonly unknown[]): Row[] => fns.flatMap((fn) => lists.map((us) => ({ fn, args: [us] })))
const lied = (fn: string, us: unknown): Row => ({ fn, args: [us], lied: true })

const TEXTS = [[], ["a"], [1, 2], ["a", 1, "", "bc", 0], [Number.NaN, "a", "a"]]
const KINDS = [...TEXTS, [true, "a", false, 3]]
const DAY = new Date(5)
const DATES = [[], ["a", DAY, "b", new Date(Number.NaN)], ["a"], [DAY]]
const LISTS = [[], ["a", ["b", "c"], []], ["a"], [["x"]]]
const POINTS = [[], ["a", { x: 1 }, "b", { x: 2 }], ["a"]]
const A = { k: "a", n: 1 }
const B = { k: "b", s: "x" }
const C = { k: "c", n: 3 }
const SHAPES = [[], [A], [B], [C, B, A, { k: "a", n: 4 }], [B, C]]
const OPTIONS = [[], [1], [u], [u, 1, u, 0], [3, u]]
const TEXT_OPTIONS = [[], ["a", u, 1, ""], [u], [1], [u, 2, "b"]]
const BOTH = [[], [1, null, u, 0], [null], [u], [u, null, 2]]
const TEXT_BOTH = [[], ["a", null, 1, u, ""], [null, "b"], [u, 2], [1]]

const ROWS: readonly Row[] = [
  ...each(["texts", "numbers", "textsWritten", "longTexts", "literal", "textLengths", "countTexts", "textsAt", "widened", "bound", "named", "aliased", "discarded"], TEXTS),
  ...each(["subUnion", "twice"], KINDS),
  ...each(["textsOf", "firstTextOf"], [u, ...TEXTS.map((us) => ({ us }))]),
  ...each(["firstPresentTextOf"], [u, ...TEXT_OPTIONS.map((us) => ({ us }))]),
  ...each(["firstAbsentOf"], [u, ...OPTIONS.map((us) => ({ us }))]),
  ...each(["discardedOf"], [u, { us: ["a", 1] }]),
  ...each(["kept"], [[], [["a"], [], ["b", "c"]]]),
  ...each(["dates", "notDates", "firstDate"], DATES),
  ...each(["lists", "notLists"], LISTS),
  ...each(["points", "pointsWritten"], POINTS),
  ...each(["as", "asWritten", "bs", "notB", "notBList", "notBWritten", "ownRecord", "firstA", "firstNotB"], SHAPES),
  ...each(["oks"], [[], [{ ok: true, v: 1 }, { ok: false, e: "x" }, { ok: true, v: 2 }]]),
  ...each(["again"], [[], [{ k: "y", s: "" }, { k: "x", n: 1 }]]),
  ...each(["notY"], [[], [{ k: "x", n: 1 }, { k: "y", s: "" }, { k: "z", b: true }]]),
  ...each(["present", "absent", "firstPresent", "firstAbsent"], OPTIONS),
  ...each(["presentText", "presentUnion", "notNumber", "firstPresentText", "firstNotUndefined"], TEXT_OPTIONS),
  ...each(["presentWritten"], [[], ["a", null, ""], [null]]),
  ...each(["presentA", "presentNotB"], [...SHAPES, [u, A, B, u, C]]),
  ...each(["notUndefined", "notNull", "neither", "nulls"], BOTH),
  ...each(["neitherText", "notNumberBoth", "notUndefinedNorNumber"], TEXT_BOTH),
  ...each(["firstText", "firstTextAt", "firstOr"], TEXTS),
  // A predicate that is false of nothing it keeps, then of one element.
  ...each(["liedText", "liedFind"], [[], ["a"]]),
  lied("liedText", ["a", 1]),
  lied("liedFind", [1, "a"]),
  ...each(["liedA", "liedNotB"], [[]]),
  lied("liedA", [A, C]),
  lied("liedNotB", [C, B]),
  ...each(["liedPresent"], [["a", 3]]),
  lied("liedPresent", ["a", u]),
  lied("liedPresent", [1]),
  ...each(["liedAbsent"], [[u, 3]]),
  lied("liedAbsent", [u, 1]),
  ...each(["liedAbsentOf"], [u, { us: [3, u] }]),
  lied("liedAbsentOf", { us: [1] }),
  ...each(["liedNotNull"], [[u, 1]]),
  lied("liedNotNull", [1, null]),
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
    case "lit":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "undef":
      return "()"
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, e)).join(", ")}]`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, e)})`
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, e)})`
    case "ref": {
      const decl = e.mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "alias") return term(v, decl.target, e)
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], f.type, e)}`).join(", ")} }`
      if (decl?.k === "union") {
        const tag = (v as Record<string, string | boolean>)[decl.tagField]!
        return `(${ctorName(e.names, decl, tag)} ${term(v, { k: "ref", decl: decl.variants.find((x) => x.tag === tag)!.record } as TsirType, e)})`
      }
      if (decl?.k === "typeofUnion") {
        const kind = typeof v === "object" && !Array.isArray(v) && !(v instanceof Date) ? "record" : (typeof v as "string")
        const member = { string: "str", number: "num", boolean: "bool", record: "ref", object: Array.isArray(v) ? "array" : "opaque" }[kind as "string" | "record"]
        return `(${typeofCtorName(e.names, decl, kind)} ${term(v, decl.members.find((m) => m.k === member)!, e)})`
      }
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, text: moduleText(mod).join("\n"), names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

const shown = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => (typeof x === "number" && Number.isNaN(x) ? "NaN" : x === undefined ? "undefined" : x)) ?? "undefined"

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  const err = e.text.includes(`def ${row.fn} {ε : Type}`) ? "(ε := Empty) " : ""
  const call = `(${row.fn} ${err}${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
  const arm = row.lied === true ? "some (.error (.model .unsupported)) => true" : `some (.ok v) => v == ${term(node, fn.result, e)}`
  return `-- ${row.fn}(${row.args.map(shown).join(", ")}) Node: ${shown(node)}\n#guard (match ${call}.run with | ${arm} | _ => false)`
}

/** The tagged unions derive no `BEq`: the guards compare them with one derived here. */
const probe = (e: Emitted, guards: readonly string[]): string => {
  const unions = e.mod.types.filter((t) => t.k === "union").map((t) => e.names.ref(t.id, "union"))
  return `${HEADER([e.mod])}\n${e.text}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${derivingInstance("BEq", unions, e.text)}\n${guards.join("\n")}\n`
}

describe("a filter or find that narrows its elements (T-P6-134)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(e.mod.functions.map((f) => f.name).filter((n) => n in exports)))
    // The headline rows are real in Node, and a false predicate keeps the value there.
    expect([exports["texts"]!(["a", 1]), exports["as"]!([A, B]), exports["dates"]!(["a", DAY]), exports["notNull"]!([1, null, u])]).toEqual([["a"], [1], [DAY], [1, u]])
    expect([exports["liedText"]!(["a", 1]), exports["liedFind"]!([1, "a"])]).toEqual([["a", 1], 1])
    const outcome = await lean(probe(e, ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), e))), { name: "NarrowingFiltersProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // One kind or variant is one application of its function, with no block around it.
    expect(e.text).toMatch(/mapM \(fun kept_\d+ => \(\S+\.tsAs_a kept_\d+\)\.getDM \(TsLean\.failModel TsLean\.ModelError\.unsupported\)\) filterM_/)
  })

  it("control: a guard claiming another list, and one claiming that a false predicate returns, are rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const guards = [guardFor({ fn: "texts", args: [["a", 1]] }, ["b"], e), "#guard (match (liedText (ε := Empty) [Sum_StringOrNumber.number (.int 1)]).run with | some (.ok _) => true | _ => false)"]
    for (const guard of guards) {
      const outcome = await lean(probe(e, [guard]), { name: "NarrowingFiltersControl" })
      expectRejected(outcome, FALSE_GUARD)
      expect(outcome.output).toContain("did not evaluate to `true`")
    }
  })

  it("a narrowing the model does not have is refused, never emitted at the wrong type", { timeout: 900000 }, async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const translation = translate([program.modules.find((m) => m.path === `${DIR}/refused.ts`)!])
    const outcomeOf = (fn: string): unknown => translation.declarations.get(`v:${DIR}/refused.ts#${fn}`)
    const none = expect.stringContaining("narrows the elements to a type the model has no narrowing to")
    expect(outcomeOf("intersection")).toMatchObject({ status: "refused", code: "TSL-E500", detail: expect.stringContaining("an intersection of its `a` member with a record the union does not hold") })
    for (const fn of ["otherField", "otherRecord"]) expect(outcomeOf(fn), fn).toMatchObject({ status: "refused", code: "TSL-E500", detail: none })
  })
})
