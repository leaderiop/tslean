import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-61: an `if` (statement, `else if` rung, `? :`) whose test is the VALUE of a fallible `&&` / `||` over a union
 * (both operands the same `string | number`, so the value form is used) or over numbers. The value is bound by
 * `let and_N ← if …` and tested by the `match` of its truthiness; Lean elaborated that `match` against `Prop` and failed
 * `Decidable (match and_N …)`, so the whole module stopped building. Each row runs the fixture function in Node (this
 * process imports the fixture) and becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/union-logical-if-decidable"
const REL = `${DIR}/input.ts`
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

type Arg = number | string | boolean

interface Row {
  readonly fn: string
  readonly args: readonly Arg[]
}

/** Every member of the union, truthy and falsy: `""`, a non-empty string, `0`, a non-zero number, `NaN`. */
const UNION: readonly Arg[] = ["", "a", 0, 3, NaN]
/** Numbers: a truthy one, `0` and `NaN`. */
const NUMS = [3, 0, NaN]
/** `boomN` / `boomU` arguments: truthy, falsy (`0`; `boomU(2)` is `""`) and throwing (past 100). */
const BOOMS = [2, 0, 1000]
const triples = <A, B, C>(as: readonly A[], bs: readonly B[], cs: readonly C[]): [A, B, C][] =>
  as.flatMap((a) => bs.flatMap((b) => cs.map((c): [A, B, C] => [a, b, c])))

const UNION_FNS = ["unionAnd", "unionOr", "unionNested", "unionTerm", "unionRung", "mixedOuter"]
const NUMBER_FNS = ["numberAnd", "numberOrTerm"]

const ROWS: readonly Row[] = [
  ...UNION_FNS.flatMap((fn) => triples(UNION, [...UNION, "z"], BOOMS).map((args) => ({ fn, args: fn === "mixedOuter" ? [...args, true] : args }))),
  ...triples(UNION, UNION, BOOMS).map((args) => ({ fn: "mixedOuter", args: [...args, false] })),
  ...NUMBER_FNS.flatMap((fn) => triples(NUMS, NUMS, BOOMS).map((args) => ({ fn, args }))),
  ...triples(UNION, UNION, [0]).map(([x, s]) => ({ fn: "unionPure", args: [x, s] })),
  ...UNION.map((x) => ({ fn: "unionPlain", args: [x] })),
  ...[2, 0, 1000].map((n) => ({ fn: "boolCall", args: [n] })),
]

function term(v: Arg): string {
  if (typeof v === "boolean") return v ? "true" : "false"
  if (typeof v === "number") return Number.isNaN(v) ? "TsLean.JsNum.nan" : `(TsLean.JsNum.int ${v})`
  return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
}

/** A `string | number` parameter: its `Sum_StringOrNumber` constructor. */
const union = (v: Arg): string => `(Sum_StringOrNumber.${typeof v} ${term(v)})`

function argTerms(row: Row): string[] {
  if (NUMBER_FNS.includes(row.fn) || row.fn === "boolCall") return row.args.map(term)
  return row.args.map((a, i) => (i < 2 ? union(a) : term(a)))
}

function guardFor(row: Row, node: { readonly ok: true; readonly value: unknown } | { readonly ok: false }, generic: ReadonlySet<string>): string {
  const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${argTerms(row).join(" ")})`
  const head = `-- ${row.fn}(${row.args.map((a) => (Number.isNaN(a) ? "NaN" : JSON.stringify(a))).join(", ")}) — Node: ${node.ok ? JSON.stringify(node.value) : "throws"}`
  if (!node.ok) return `${head}\n#guard (match ${call}.run with | some (.ok _) => false | _ => true)`
  return `${head}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(node.value as Arg)}) | _ => false)`
}

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

describe("an `if` over a fallible `&&` / `||` VALUE over a union or numbers builds in Lean (T-P6-61)", () => {
  it("every function is emitted", async () => {
    const mod = await fixture()
    const declarations = translate([mod]).declarations
    const statuses = [...declarations].filter(([key]) => key.startsWith("v:")).map(([key, d]) => [key.split("#")[1], d.status])
    expect(statuses.sort()).toEqual(["big", "boolCall", "boomN", "boomU", ...NUMBER_FNS, ...UNION_FNS, "unionPlain", "unionPure"].sort().map((fn) => [fn, "emitted"]))
  })

  it("the test of a `←`-bound value is ascribed `Bool`; the value form, its operands' tests and a pure value keep their text", async () => {
    const text = moduleText(await fixture()).join("\n")
    const body = (fn: string): string => text.slice(text.indexOf(`def ${fn} `), text.indexOf("\ndef ", text.indexOf(`def ${fn} `) + 1))
    // The reported shape: the VALUE form (`and_l_N`, the union's `Sum` carrier), then the statement test of `and_N`.
    expect(body("unionAnd")).toMatch(/let and_l_\d+ := x\n/)
    expect(body("unionAnd")).toMatch(/\n {4}if \(\(\(fun \(x : [\w.]*\bSum_\w+\) => match x with \| \.string v => .*\) and_\d+\) : Bool\) then\n/)
    expect(body("unionOr")).toMatch(/\n {4}if \(\(\(fun \(x : [\w.]*\bSum_\w+\) => match x with \| \.string v => .*\) or_\d+\) : Bool\) then\n/)
    expect(body("unionNested")).toMatch(/\n {4}if \(\(\(fun \(x : [\w.]*\bSum_\w+\) => match x with \| \.string v => .*\) and_\d+\) : Bool\) then\n/)
    expect(body("unionTerm")).toMatch(/\n {4}return \(if \(\(\(fun \(x : [\w.]*\bSum_\w+\) => match x with \| \.string v => .*\) and_\d+\) : Bool\) then /)
    expect(body("unionRung")).toMatch(/if \(\(\(fun \(x : [\w.]*\bSum_\w+\) => match x with \| \.string v => .*\) and_\d+\) : Bool\) then\n/)
    expect(body("numberAnd")).toMatch(/\n {4}if \(\(match and_\d+ with \| TsLean\.JsNum\.int 0 => false .* : Bool\) then\n/)
    // The value form's own test of its left operand (`let and_N : <T> ← if (match and_l_M …) then do`, typed since T-P6-64) is not ascribed.
    expect(body("unionAnd")).toMatch(/let and_\d+ : [\w.]*\bSum_StringOrNumber ← if \(_root_\.Option\.any \(fun \(present_\d+ : [\w.]*\bSum_\w+\) => [^\n]*\) \(some and_l_\d+\)\) then do\n/)
    expect(body("unionAnd")).not.toMatch(/\(some and_l_\d+\)\) : Bool\)/)
    // A pure value is a term, not a bound name: its test keeps the text it had.
    expect(body("unionPure")).toMatch(/\n {4}if \(\(fun \(x : [\w.]*\bSum_\w+\) => match x with [^\n]*\) \(if \(_root_\.Option\.any \(fun \(present_\d+ : [\w.]*\bSum_\w+\) => [^\n]*\) \(some and_l_\d+\)\) then [^\n]*\) then\n/)
    expect(body("unionPure")).not.toContain(": Bool")
    // A plain read has no binding; a `←`-bound `boolean` is the `Bool` itself.
    expect(body("unionPlain")).toMatch(/\n {4}if \(\(fun \(x : [\w.]*\bSum_\w+\) => match x with [^\n]*\) x\) then\n/)
    expect(body("unionPlain")).not.toContain(": Bool")
    expect(body("boolCall")).toMatch(/\n {4}if big_\d+ then\n/)
    // An operand of the condition form keeps its text: the bound union value is a `Bool` argument of `&&`.
    expect(body("mixedOuter")).toMatch(/\n {4}if \(\(\(fun \(x : [\w.]*\bSum_\w+\) => match x with [^\n]*\) and_\d+\) && [^\n]*\) then\n/)
    expect(body("mixedOuter")).not.toMatch(/and_\d+\) : Bool\)/)
  })

  it("every row agrees with Node, in the real Lean compiler", { timeout: 600000 }, async () => {
    const mod = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: unknown[]) => unknown>
    const emitted = moduleText(mod).join("\n")
    const generic = new Set([...emitted.matchAll(/^def (\w+) \{ε : Type\}/gm)].map((m) => m[1]!))
    const guards = ROWS.map((row) => {
      let node: { readonly ok: true; readonly value: unknown } | { readonly ok: false }
      try {
        node = { ok: true, value: exports[row.fn]!(...row.args) }
      } catch {
        node = { ok: false }
      }
      return guardFor(row, node, generic)
    })
    // The throwing path and the short circuit are observed: for each function some rows throw, and some rows with the
    // throwing argument do not (the fallible operand was skipped).
    for (const fn of [...UNION_FNS, ...NUMBER_FNS]) {
      const mine = guards.filter((g) => g.startsWith(`-- ${fn}(`))
      expect({ fn, throws: mine.some((g) => g.includes("Node: throws")) }).toEqual({ fn, throws: true })
      expect({ fn, skips: mine.some((g) => /, 1000(, (true|false))?\) — Node: \d/.test(g)) }).toEqual({ fn, skips: true })
    }
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that contradicts Node is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await fixture()
    // `unionAnd("a", "", 0)` is 0 in Node (`boomN(0)` is falsy).
    const wrong = `#guard (match (unionAnd ${union("a")} ${union("")} ${term(0)}).run with | some (.ok v) => decide (v = (TsLean.JsNum.int 1)) | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`)
    expectRejected(result, FALSE_GUARD)
  })
})
