import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-44: the match array (`RegExp#exec`, `String#match` with and without `g`), `String#search` and `String#replaceAll`
 * with a regular expression run the modelled engine (`lean/TsLean/Regex.lean`, EL-COMP-012 §6.1). Each fixture function
 * (`fixtures/regex-match/input.ts`: tempo's patterns and the engine's edges) runs in Node (this process imports the
 * fixture) on generated inputs, astral characters, lone surrogates and undefined captures included, and each answer
 * becomes a `#guard` on the emitted Lean, through the real compiler. A match array is `(string | undefined)[]`: the
 * fixture shows an undefined capture as "<u>", so every undefined capture is a compared row. */

const DIR = "packages/translate/test/fixtures/regex-match"
const REL = `${DIR}/input.ts`

const ALPHABET = ["a", "b", "x", "y", "-", "+", "0", "5", "\n", "\u{1F600}", "\uD83D", "\uDE00"]
const GENERATED = ["", ...ALPHABET, ...ALPHABET.flatMap((p) => ALPHABET.map((q) => p + q))]
const SAMPLES = [
  "2024-01", "2024-01-15", "2024-13-99", "x2024-01", "2024-01-1", "+05:32", "+05:32:11", "-0532", "-053211", "+05:3", "05:32", "T+05:32Z",
  "ab", "ba", "xyz", "xxy", "aab", "abab", "bab", "aXa", "a\u{1F600}b", "\u{1F600}\u{1F600}", "\uD83D\uD83D", "x\uDE00y", "abc1", "a\nb", "123",
]
const INPUTS = [...new Set([...GENERATED, ...SAMPLES])]

const STRING_FNS = ["isoParts", "offsetParts", "execAB", "freshExecGlobal", "everyA", "unicodeMatch", "unitMatch", "replaceAllPairs", "replaceAllEmpty", "replaceAllUnits"]
const NUM_FNS = ["emptyGlobal", "emptyGlobalUnicode", "searchDigit", "searchIso", "searchGlobal", "searchAstral"]
const FORMS: Readonly<Record<string, readonly string[]>> = {
  isoParts: ["String.match:regexp"],
  offsetParts: ["String.match:regexp"],
  execAB: ["RegExp.exec"],
  freshExecGlobal: ["RegExp.exec", "RegExp.literal"],
  everyA: ["String.match:regexp", "RegExp.literal"],
  emptyGlobal: ["String.match:regexp", "RegExp.literal"],
  emptyGlobalUnicode: ["String.match:regexp", "RegExp.literal"],
  unicodeMatch: ["String.match:regexp", "RegExp.literal"],
  unitMatch: ["String.match:regexp", "RegExp.literal"],
  searchDigit: ["String.search:regexp", "RegExp.literal"],
  searchIso: ["String.search:regexp"],
  searchGlobal: ["String.search:regexp", "RegExp.literal"],
  searchAstral: ["String.search:regexp", "RegExp.literal"],
  replaceAllPairs: ["String.replaceAll:regexp", "RegExp.literal"],
  replaceAllEmpty: ["String.replaceAll:regexp", "RegExp.literal"],
  replaceAllUnits: ["String.replaceAll:regexp", "RegExp.literal"],
}

interface Row {
  readonly fn: string
  readonly arg: string
}

const ROWS: readonly Row[] = [...STRING_FNS, ...NUM_FNS].flatMap((fn) => INPUTS.map((arg) => ({ fn, arg })))

const units = (s: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: s.length }, (_, k) => s.charCodeAt(k)).join(", ")}])`

function expected(value: unknown): string {
  if (typeof value === "string") return units(value)
  const n = value as number
  if (!Number.isInteger(n)) throw new Error(`a non-integral answer ${n}`)
  return `(TsLean.JsNum.int ${n < 0 ? `(${n})` : n})`
}

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

/** Every `libCall` / `extCall` node of a function body, in order. */
function callsOf(node: unknown): TsirExpr[] {
  const found: TsirExpr[] = []
  const walk = (n: unknown): void => {
    if (Array.isArray(n)) return void n.forEach(walk)
    if (typeof n !== "object" || n === null) return
    const k = (n as { k?: unknown }).k
    if (k === "libCall" || k === "extCall") found.push(n as TsirExpr)
    Object.values(n).forEach(walk)
  }
  walk(node)
  return found
}

function guardFor(row: Row, node: unknown): string {
  const call = `(${row.fn} (ε := Empty) ${units(row.arg)})`
  return `-- ${row.fn}(${JSON.stringify(row.arg)}) — Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${expected(node)} | _ => false)`
}

describe("match arrays, search and replaceAll run the modelled engine, in the real Lean compiler against fresh Node runs (T-P6-44)", () => {
  it("the front end records the match forms over the match-array carrier; no call stays an external", async () => {
    const mod = await fixture()
    const forms = (fn: string) => callsOf(mod.functions.find((f) => f.name === fn)!.body).map((c) => (c.k === "libCall" ? c.form : c.k))
    for (const [fn, expectedForms] of Object.entries(FORMS)) expect(forms(fn), fn).toEqual(expectedForms)
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toContain("ext_es_")
    expect(emitted).toMatch(/← TsLean\.JsString\.matchRegExp s [\w.]+\.ISO\n/)
    expect(emitted).toMatch(/← TsLean\.RegExp\.exec [\w.]+\.AB s\n/)
    // the match array is `(string | undefined)[]`
    const execType = (callsOf(mod.functions.find((f) => f.name === "execAB")!.body)[0] as { type: TsirType }).type
    expect(execType).toEqual({ k: "option", some: { k: "array", elem: { k: "option", some: { k: "str" }, none: "undef" }, readonly: false }, none: "null" })
    // a match never throws: the error type stays generic
    expect(emitted).toMatch(/def isoParts \{ε : Type\} /)
  })

  it("every row agrees with Node, undefined captures included", { timeout: 1800000 }, async () => {
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (s: string) => unknown>
    // The headline rows are real in Node.
    expect(exports.execAB!("b")).toBe("3|b|<u>|b|<u>")
    expect(exports.isoParts!("2024-01")).toBe("4|2024-01|2024|01|<u>")
    expect(exports.everyA!("bab")).toBe("3|b|b")
    expect(exports.emptyGlobalUnicode!("\u{1F600}")).toBe(2)
    expect(exports.emptyGlobal!("\u{1F600}")).toBe(3)
    expect(exports.replaceAllPairs!("aab")).toBe("[|a][b|ab]")
    const mod = await fixture()
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn]!(row.arg)))
    const text = `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`
    const result = await lean(text, { name: "RegexMatchProbe", runTimeoutMs: 1500000 })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(guards.length).toBe(ROWS.length)
  })

  it("control: a guard claiming the undefined capture of /(a)|(b)/ is the empty string is rejected by the same probe", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const wrong = `#guard (match (execAB (ε := Empty) ${units("b")}).run with | some (.ok v) => v == ${units("3|b||b|<u>")} | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${wrong}\n`, { name: "RegexMatchControl" })
    expectRejected(result, FALSE_GUARD)
  })
})
