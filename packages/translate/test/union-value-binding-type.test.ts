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

/** T-P6-64: a `const` / `let` holding the VALUE of a fallible `&&` / `||` over a union (or numbers), tested later through
 * the source variable (`const u = x && (s || boomN(n)); if (u)`). The value form binds `let and_N ← if …`; with no type
 * on that binding, Lean had not inferred `and_N`'s type when it elaborated the later `match u with …` against `Prop`, and
 * failed `Decidable (match u with …)`, so the whole module stopped building. The binding now carries its Lean type
 * (`let and_N : <T> ← if …`). Each row runs the fixture function in Node (this process imports the fixture) and becomes a
 * `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/union-value-binding-type"
const REL = `${DIR}/input.ts`
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

type Arg = number | string

interface Row {
  readonly fn: string
  readonly args: readonly Arg[]
}

/** Every member of the union, truthy and falsy: `""`, a non-empty string, `0`, a non-zero number, `NaN`. */
const UNION: readonly Arg[] = ["", "a", 0, 3, NaN]
/** Numbers: a truthy one, `0` and `NaN`. */
const NUMS = [3, 0, NaN]
/** `boomN` arguments: truthy, falsy and throwing (past 100). */
const BOOMS = [2, 0, 1000]
const triples = <A, B, C>(as: readonly A[], bs: readonly B[], cs: readonly C[]): [A, B, C][] =>
  as.flatMap((a) => bs.flatMap((b) => cs.map((c): [A, B, C] => [a, b, c])))

const UNION_FNS = ["storedAnd", "storedOr", "storedTerm", "storedWhile", "storedEq", "storedValue"]
const NUMBER_FNS = ["numberStored"]
/** Functions whose result is the union itself (its `Sum` carrier), not a number. */
const UNION_RESULT = new Set(["storedValue"])

const ROWS: readonly Row[] = [
  ...UNION_FNS.flatMap((fn) => triples(UNION, UNION, BOOMS).map((args) => ({ fn, args }))),
  ...NUMBER_FNS.flatMap((fn) => triples(NUMS, NUMS, BOOMS).map((args) => ({ fn, args }))),
]

function term(v: Arg): string {
  if (typeof v === "number") return Number.isNaN(v) ? "TsLean.JsNum.nan" : `(TsLean.JsNum.int ${v})`
  return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
}

/** A `string | number` argument: its `Sum_StringOrNumber` constructor. */
const union = (v: Arg): string => `(Sum_StringOrNumber.${typeof v} ${term(v)})`

function argTerms(row: Row): string[] {
  if (NUMBER_FNS.includes(row.fn)) return row.args.map(term)
  return row.args.map((a, i) => (i < 2 ? union(a) : term(a)))
}

function guardFor(row: Row, node: { readonly ok: true; readonly value: unknown } | { readonly ok: false }, generic: ReadonlySet<string>): string {
  const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${argTerms(row).join(" ")})`
  const head = `-- ${row.fn}(${row.args.map((a) => (Number.isNaN(a) ? "NaN" : JSON.stringify(a))).join(", ")}) — Node: ${node.ok ? (Number.isNaN(node.value) ? "NaN" : JSON.stringify(node.value)) : "throws"}`
  if (!node.ok) return `${head}\n#guard (match ${call}.run with | some (.ok _) => false | _ => true)`
  const value = node.value as Arg
  // A union result has no `DecidableEq`: its constructor is matched, then its payload compared.
  const check = UNION_RESULT.has(row.fn) ? `(match v with | .${typeof value} p => decide (p = ${term(value)}) | _ => false)` : `decide (v = ${term(value)})`
  return `${head}\n#guard (match ${call}.run with | some (.ok v) => ${check} | _ => false)`
}

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

describe("a stored fallible `&&` / `||` VALUE over a union or numbers, tested later, builds in Lean (T-P6-64)", () => {
  it("every function is emitted", async () => {
    const mod = await fixture()
    const declarations = translate([mod]).declarations
    const statuses = [...declarations].filter(([key]) => key.startsWith("v:")).map(([key, d]) => [key.split("#")[1], d.status])
    expect(statuses.sort()).toEqual(["boomN", ...NUMBER_FNS, ...UNION_FNS].sort().map((fn) => [fn, "emitted"]))
  })

  it("the value form's `←` binding carries the Lean type of the value", async () => {
    const text = moduleText(await fixture()).join("\n")
    const body = (fn: string): string => text.slice(text.indexOf(`def ${fn} `), text.indexOf("\ndef ", text.indexOf(`def ${fn} `) + 1))
    for (const fn of ["storedAnd", "storedTerm", "storedWhile", "storedValue"]) {
      expect({ fn, typed: /let and_\d+ : [\w.]*\bSum_StringOrNumber ← if \(_root_\.Option\.any \(fun \(present_\d+ : [\w.]*\bSum_\w+\) => [^\n]*\) \(some and_l_\d+\)\) then/.test(body(fn)) }).toEqual({ fn, typed: true })
    }
    for (const fn of ["storedOr", "storedEq"]) {
      expect({ fn, typed: /let or_\d+ : [\w.]*\bSum_StringOrNumber ← if \(_root_\.Option\.any \(fun \(present_\d+ : [\w.]*\bSum_\w+\) => [^\n]*\) \(some or_l_\d+\)\) then/.test(body(fn)) }).toEqual({ fn, typed: true })
    }
    expect(body("numberStored")).toMatch(/let and_\d+ : TsLean\.JsNum ← if \(match and_l_\d+ with /)
    // The source variable is a plain `let` of the bound name, and its later test reads it as before.
    expect(body("storedAnd")).toMatch(/let u := and_\d+\n/)
    expect(body("storedAnd")).toMatch(/\n {4}if \(\(fun \(x : [\w.]*\bSum_\w+\) => match x with \| \.string v => [^\n]*\) u\) then\n/)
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
      expect({ fn, skips: mine.some((g) => /, 1000\) — Node: (?!throws)/.test(g)) }).toEqual({ fn, skips: true })
    }
    // The `while` runs its body for a truthy stored value (3 iterations) and not for a falsy one.
    expect(guards.some((g) => g.startsWith("-- storedWhile(") && g.includes("Node: 3\n"))).toBe(true)
    expect(guards.some((g) => g.startsWith("-- storedWhile(") && g.includes("Node: 0\n"))).toBe(true)
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that contradicts Node is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await fixture()
    // `storedAnd("a", "", 0)` is 0 in Node (`boomN(0)` is falsy).
    const wrong = `#guard (match (storedAnd ${union("a")} ${union("")} ${term(0)}).run with | some (.ok v) => decide (v = (TsLean.JsNum.int 1)) | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`)
    expectRejected(result, FALSE_GUARD)
  })
})
