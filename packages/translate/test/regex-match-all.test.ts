import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-73: `String#matchAll` consumed at once (`for…of`, an array spread: the list of every match array) and a function
 * replacement of `replace` / `replaceAll` run the modelled engine (`lean/TsLean/Regex.lean`, EL-COMP-012 §6.1). Each
 * fixture function (`fixtures/regex-match-all/input.ts`) runs in Node (this process imports the fixture) on generated
 * inputs, astral characters, lone surrogates and undefined captures included, and each answer becomes a `#guard` on the
 * emitted Lean, through the real compiler. A capture that did not participate shows as "<u>" (or "u"), so every
 * undefined capture is a compared row; the replacers read the match, the captures, the position and the string. */

const DIR = "packages/translate/test/fixtures/regex-match-all"
const REL = `${DIR}/input.ts`

const ALPHABET = ["a", "b", "x", "ab", "\n", "\u{1F600}", "\uD83D", "\uDE00"]
const GENERATED = ["", ...ALPHABET, ...ALPHABET.flatMap((p) => ALPHABET.map((q) => p + q))]
const SAMPLES = ["aab", "abab", "xbab", "bxa", "aXa", "a\u{1F600}b", "\u{1F600}\u{1F600}", "\uD83D\uD83D", "x\uDE00y", "aaab\u{1F600}x", "babxab"]
const INPUTS = [...new Set([...GENERATED, ...SAMPLES])]

const STRING_FNS = ["loopAll", "spreadLast", "unitPairs", "upperAll", "firstOnly", "withInput", "constant", "allCaps", "emptyOffsets", "marks", "throwOnB"]
const NUM_FNS = ["spreadCount", "spreadCountUnicode"]
const FORMS: Readonly<Record<string, readonly string[]>> = {
  loopAll: ["String.matchAll:regexp", "RegExp.literal"],
  spreadCount: ["String.matchAll:regexp", "RegExp.literal"],
  spreadCountUnicode: ["String.matchAll:regexp", "RegExp.literal"],
  spreadLast: ["String.matchAll:regexp", "RegExp.literal"],
  unitPairs: ["String.matchAll:regexp", "RegExp.literal"],
  upperAll: ["String.replace:regexp:fn", "RegExp.literal"],
  firstOnly: ["String.replace:regexp:fn", "RegExp.literal"],
  withInput: ["String.replace:regexp:fn", "RegExp.literal"],
  constant: ["String.replaceAll:regexp:fn", "RegExp.literal"],
  allCaps: ["String.replaceAll:regexp:fn", "RegExp.literal"],
  emptyOffsets: ["String.replaceAll:regexp:fn", "RegExp.literal"],
  marks: ["String.replace:regexp:fn", "RegExp.literal"],
  throwOnB: ["String.replace:regexp:fn", "RegExp.literal", "Error.new"],
}
/** The functions whose replacer throws: their error type is the thrown value's (no `ε` to instantiate), and a row where
 * Node throws is a row where the Lean result is a thrown error. */
const THROWING = new Set(["throwOnB"])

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

function guardFor(row: Row, node: { readonly value: unknown } | { readonly thrown: string }): string {
  const call = THROWING.has(row.fn) ? `(${row.fn} ${units(row.arg)})` : `(${row.fn} (ε := Empty) ${units(row.arg)})`
  if ("thrown" in node) return `-- ${row.fn}(${JSON.stringify(row.arg)}) — Node throws: ${JSON.stringify(node.thrown)}\n#guard (match ${call}.run with | some (.error (.thrown _)) => true | _ => false)`
  return `-- ${row.fn}(${JSON.stringify(row.arg)}) — Node: ${JSON.stringify(node.value)}\n#guard (match ${call}.run with | some (.ok v) => v == ${expected(node.value)} | _ => false)`
}

/** Node's answer for a row: its value, or the message of the error it throws. */
function run(fn: (s: string) => unknown, arg: string): { readonly value: unknown } | { readonly thrown: string } {
  try {
    return { value: fn(arg) }
  } catch (error) {
    return { thrown: (error as Error).message }
  }
}

describe("matchAll and a function replacement run the modelled engine, in the real Lean compiler against fresh Node runs (T-P6-73)", () => {
  it("the front end records the matchAll and replacer forms; no call stays an external", async () => {
    const mod = await fixture()
    const forms = (fn: string) => callsOf(mod.functions.find((f) => f.name === fn)!.body).map((c) => (c.k === "libCall" ? c.form : c.k))
    for (const [fn, expectedForms] of Object.entries(FORMS)) expect(forms(fn), fn).toEqual(expectedForms)
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toContain("ext_es_")
    // the replacer is adapted to the model's one-argument callback, each parameter read at its own kind
    expect(emitted).toMatch(/TsLean\.JsString\.replaceRegExpFn s .*\(fun (c_\d+) => TsLean\.JsString\.ReplacerCall\.str \1 0 >>= fun (a_\d+) => TsLean\.JsString\.ReplacerCall\.opt \1 1 >>= fun (a_\d+) => TsLean\.JsString\.ReplacerCall\.opt \1 2 >>= fun (a_\d+) => TsLean\.JsString\.ReplacerCall\.num \1 3 >>= fun (a_\d+) => \(fun \(m : TsLean\.JsString\)/)
    // a replacer of no parameter is applied to `()`
    expect(emitted).toMatch(/\(fun c_\d+ => \(fun \(\) => do\n\s+pure \(TsLean\.JsString\.ofUtf16 "-"\)\) \(\)\)/)
    expect(emitted).toMatch(/for m in matchAllRegExp_\d+ do/)
  })

  it("every row agrees with Node, undefined captures included", { timeout: 1800000 }, async () => {
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (s: string) => unknown>
    // The headline rows are real in Node.
    expect(exports.loopAll!("abxa")).toBe("[3:ab|b|<u>][3:x|<u>|x][3:a|<u>|<u>]")
    expect(exports.firstOnly!("xbab")).toBe("x<bub1>ab")
    expect(exports.withInput!("ab")).toBe("<au02><ub12>")
    expect(exports.spreadCountUnicode!("\u{1F600}")).toBe(2)
    expect(exports.spreadCount!("\u{1F600}")).toBe(3)
    expect(exports.constant!("ax")).toBe("-a--")
    const mod = await fixture()
    expect(run(exports.throwOnB!, "xab")).toEqual({ thrown: "b at 2" })
    expect(run(exports.throwOnB!, "xa")).toEqual({ value: "x1" })
    const answers = ROWS.map((row) => run(exports[row.fn]!, row.arg))
    // only the throwing replacer throws, and on some rows only
    expect(new Set(ROWS.filter((_, i) => "thrown" in answers[i]!).map((row) => row.fn))).toEqual(THROWING)
    const guards = ROWS.map((row, i) => guardFor(row, answers[i]!))
    const text = `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`
    const result = await lean(text, { name: "RegexMatchAllProbe", runTimeoutMs: 1500000 })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(guards.length).toBe(ROWS.length)
  })

  it("control: a guard claiming the replacer sees an undefined capture as the empty string is rejected by the same probe", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const wrong = `#guard (match (firstOnly (ε := Empty) ${units("xbab")}).run with | some (.ok v) => v == ${units("x<bb1>ab")} | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${wrong}\n`, { name: "RegexMatchAllControl" })
    expectRejected(result, FALSE_GUARD)
  })
})
