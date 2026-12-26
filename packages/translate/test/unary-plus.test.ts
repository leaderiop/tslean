import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-30: unary `+` on a string or a boolean is the `globalThis.Number` libCall of `Number(x)` (T-P6-18), so the
 * translator emits the same `FACADE` row (`TsLean.JsNum.ofJsString`, `TsLean.JsNum.ofBool`), and `+n` on a number is `n`.
 * The emitted functions type-check in real Lean and evaluate to what Node computes on the task's grid (whitespace, `""`,
 * `"0x1F"`, `"1e3"`, `"Infinity"`, `"-0"`, `"1_000"`, …): StringToNumber, not `parseFloat`. A fraction is erased to
 * `frac` and an unsafe integer fails the model (ADR-EL-008), never a rounded value. */

const DIR = "packages/translate/test/fixtures/unary-plus"
const REL = `${DIR}/input.ts`

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted" && o.status !== "typeOnly")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

function formsOf(mod: TsirModule, name: string): unknown[] {
  const found: unknown[] = []
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return void node.forEach(walk)
    if (typeof node !== "object" || node === null) return
    const n = node as TsirExpr
    if (n.k === "libCall") found.push([n.model, n.form])
    Object.values(node).forEach(walk)
  }
  walk(mod.functions.find((f) => f.name === name)!.body)
  return found
}

const units = (s: string): string => `(JsString.ofUnits #[${Array.from({ length: s.length }, (_, i) => s.charCodeAt(i)).join(", ")}])`

/** A JavaScript number as the model's expected `run` (an unsafe integer or a fraction erased to `frac`). */
function num(v: number): string {
  if (Number.isNaN(v)) return "some (.ok .nan)"
  if (v === Infinity) return "some (.ok .posInf)"
  if (v === -Infinity) return "some (.ok .negInf)"
  if (!Number.isInteger(v)) return "some (.ok .frac)"
  return Number.isSafeInteger(v) ? `some (.ok (.int (${BigInt(v)})))` : "some (.error (.model .unsafeNumber))"
}

const numIn = (v: number): string => (Number.isNaN(v) ? ".nan" : v === Infinity ? ".posInf" : v === -Infinity ? ".negInf" : Number.isInteger(v) ? `(.int (${BigInt(v)}))` : ".frac")

const NUMBER = ["lib:es/globalThis#Number", "globalThis.Number"]

/** The task's grid (whitespace, `""`, `"0x1F"`, `"1e3"`, `"Infinity"`, `"-0"`, `"1_000"`) and its neighbours. */
const GRID = ["", " ", "  12  ", "\t\n 7 \r", "0x1F", "0b101", "0o17", "1e3", "-1e3", "Infinity", "-Infinity", "-0", "1_000", "1.5", "12abc", "abc", "+3", "9007199254740993", "0x", " 7 "]

describe("unary `+` translates through the ToNumber row of `Number(x)` (T-P6-30)", () => {
  it("the front end records the Number form for `+s` and `+b`, none for `+n`, and the translator emits the same rows as `Number(x)`", async () => {
    const mod = await fixture()
    expect(formsOf(mod, "plusString")).toEqual([NUMBER])
    expect(formsOf(mod, "numberString")).toEqual([NUMBER])
    expect(formsOf(mod, "plusFlag")).toEqual([NUMBER])
    expect(formsOf(mod, "plusNumber")).toEqual([])
    expect(formsOf(mod, "majorPlusMinor")).toEqual([NUMBER, NUMBER])
    const text = moduleText(mod).join("\n")
    const bodyOf = (name: string): string => {
      const start = text.indexOf(`def ${name} `)
      expect(start, name).toBeGreaterThanOrEqual(0)
      const ends = ["\ndef ", "\nend "].map((m) => text.indexOf(m, start + 1)).filter((i) => i >= 0)
      // the definition, without its name and with the translator's fresh-name counters (`ofJsString_4`) erased
      return text.slice(start, Math.min(...ends)).replace(/^def \S+/, "def _").replace(/_\d+\b/g, "_n")
    }
    expect(bodyOf("plusString")).toContain("TsLean.JsNum.ofJsString s")
    expect(bodyOf("plusString")).toBe(bodyOf("numberString"))
    expect(bodyOf("plusFlag")).toContain("TsLean.JsNum.ofBool b")
    expect(bodyOf("plusNumber")).not.toContain("TsLean.JsNum.of")
  })

  it("the emitted functions type-check and evaluate to the Node results on the grid (real Lean)", { timeout: 400000 }, async () => {
    const mod = await fixture()
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: never[]) => unknown>
    const call = (name: string, ...args: unknown[]): number => (node[name] as (...a: unknown[]) => number)(...args)
    const guards: string[] = []
    for (const s of GRID) {
      expect(Object.is(call("plusString", s), call("numberString", s)), JSON.stringify(s)).toBe(true)
      guards.push(`#guard (plusString (ε := Empty) ${units(s)}).run = ${num(call("plusString", s))}`)
      guards.push(`#guard (plusString (ε := Empty) ${units(s)}).run = (numberString (ε := Empty) ${units(s)}).run`)
    }
    for (const [major, minor] of [["1", "2"], [" 3", "4 "], ["0x10", "1e2"], ["", "x"], ["-0", "7"]] as const) {
      guards.push(`#guard (parsePair (ε := Empty) ${units(major)} ${units(minor)}).run = ${num(call("parsePair", major, minor))}`)
    }
    for (const n of [0, -7, 255, 2 ** 53 - 1, NaN, Infinity, -Infinity]) {
      guards.push(`#guard (plusNumber (ε := Empty) ${numIn(n)}).run = ${num(call("plusNumber", n))}`)
    }
    guards.push(`#guard (plusNumber (ε := Empty) .frac).run = some (.ok .frac)`)
    // a fraction read from a string is erased, and the sum of a fraction fails the model, never a rounded integer (ADR-EL-008)
    expect(call("parsePair", "1.5", "2")).toBe(3.5)
    guards.push(`#guard (parsePair (ε := Empty) ${units("1.5")} ${units("2")}).run = some (.error (.model .nonIntegral))`)
    for (const b of [true, false]) guards.push(`#guard (plusFlag (ε := Empty) ${b}).run = ${num(call("plusFlag", b))}`)
    // the Pitfalls row, on Node's side: StringToNumber, not parseFloat
    expect([call("plusString", "  12  "), call("plusString", ""), call("plusString", "1_000")]).toEqual([12, 0, NaN])
    const text = `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })
})
