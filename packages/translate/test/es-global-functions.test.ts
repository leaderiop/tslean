import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { FACADE } from "../src/facade.ts"
import { TranslatorRefusal } from "../src/refusal.ts"
import { reference, runConstant, show } from "../src/model-run.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import type { Translation } from "../src/translation.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-18: the ES global functions `parseInt`, `parseFloat`, `isNaN`, `isFinite` and the conversions `String(x)`,
 * `Number(x)`, `Boolean(x)` called without `new` are library calls with forms (`globalThis.*`) and `FACADE` rows onto
 * `lean/TsLean/Global.lean` (and the `JsNum` predicates), not `TSL-E213`. The emitted functions type-check in real Lean
 * and evaluate to what Node computes on the same inputs, or to the model failure the grid justifies. */

const DIR = "packages/translate/test/fixtures/es-global-functions"
const REL = `${DIR}/input.ts`

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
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
    if (n.k === "extCall") found.push([n.ext])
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

describe("ES global functions and primitive conversions (T-P6-18)", () => {
  it("the FACADE rows emit by the argument's primitive kind; an argument of no kind is a translator refusal", () => {
    const call = (form: "globalThis.String" | "globalThis.Number" | "globalThis.Boolean", k: "num" | "str" | "bool") =>
      FACADE[form].emit({ form, receiver: null, args: ["(x)"], bareArgs: ["x"], receiverType: null, argTypes: [{ k }], resultType: { k: "str" } })
    expect(call("globalThis.String", "num")).toEqual({ fn: "TsLean.JsString.ofNum", monadic: true, args: ["(x)"] })
    expect(call("globalThis.String", "str")).toEqual({ fn: "_root_.id", monadic: false, args: ["(x)"] })
    expect(call("globalThis.String", "bool")).toEqual({ fn: "TsLean.JsString.ofBool", monadic: false, args: ["(x)"] })
    expect(call("globalThis.Number", "num")).toEqual({ fn: "_root_.id", monadic: false, args: ["(x)"] })
    expect(call("globalThis.Number", "str")).toEqual({ fn: "TsLean.JsNum.ofJsString", monadic: true, args: ["(x)"] })
    expect(call("globalThis.Number", "bool")).toEqual({ fn: "TsLean.JsNum.ofBool", monadic: false, args: ["(x)"] })
    expect(call("globalThis.Boolean", "num")).toEqual({ fn: "TsLean.JsNum.toBool", monadic: false, args: ["(x)"] })
    expect(call("globalThis.Boolean", "str")).toEqual({ fn: "TsLean.JsString.toBool", monadic: false, args: ["(x)"] })
    expect(call("globalThis.Boolean", "bool")).toEqual({ fn: "_root_.id", monadic: false, args: ["(x)"] })
    const refused = FACADE["globalThis.String"].emit({ form: "globalThis.String", receiver: null, args: ["(x)"], bareArgs: ["x"], receiverType: null, argTypes: [{ k: "array", elem: { k: "num" }, readonly: false }], resultType: { k: "str" } })
    expect(refused).toBeInstanceOf(TranslatorRefusal)
    const radix = FACADE["globalThis.parseInt"].emit({ form: "globalThis.parseInt", receiver: null, args: ["(s)", "(r)"], bareArgs: ["s", "r"], receiverType: null, argTypes: [{ k: "str" }, { k: "num" }], resultType: { k: "num" } })
    expect(radix).toEqual({ fn: "TsLean.JsNum.parseInt", monadic: true, args: ["(s)", "(some (r))"] })
    const noRadix = FACADE["globalThis.parseInt"].emit({ form: "globalThis.parseInt", receiver: null, args: ["(s)"], bareArgs: ["s"], receiverType: null, argTypes: [{ k: "str" }], resultType: { k: "num" } })
    expect(noRadix).toEqual({ fn: "TsLean.JsNum.parseInt", monadic: true, args: ["(s)", "none"] })
  })

  it("the front end records the forms, and the translator emits the Global rows", async () => {
    const mod = await fixture()
    expect(formsOf(mod, "parseDecimal")).toEqual([["lib:es/globalThis#parseInt", "globalThis.parseInt"]])
    expect(formsOf(mod, "segmentValue")).toEqual([
      ["lib:es/globalThis#parseInt", "globalThis.parseInt"],
      ["lib:es/globalThis#isNaN", "globalThis.isNaN"],
    ])
    expect(formsOf(mod, "showMode")).toEqual([["lib:es/globalThis#String", "globalThis.String"]])
    const text = moduleText(mod).join("\n")
    expect(text).toContain("TsLean.JsNum.parseInt s none")
    expect(text).toContain("TsLean.JsNum.parseInt s (some radix)")
    expect(text).toContain("TsLean.JsNum.parseInt v (some (TsLean.JsNum.int 10))")
    expect(text).toContain("TsLean.JsNum.parseFloat s")
    expect(text).toContain("return (TsLean.JsNum.isNaN x)")
    expect(text).toContain("return (TsLean.JsNum.isFinite x)")
    expect(text).toContain("TsLean.JsString.ofNum n")
    expect(text).toContain("TsLean.JsNum.ofJsString s")
    expect(text).not.toContain("ext_es_")
  })

  it("the emitted functions type-check and evaluate to the Node results (real Lean)", { timeout: 400000 }, async () => {
    const mod = await fixture()
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: never[]) => unknown>
    const call = (name: string, ...args: unknown[]): unknown => (node[name] as (...a: unknown[]) => unknown)(...args)
    const strings = ["", "  12abc", "0x1f", "1e3", "-0", "  42", "​7", "Infinity", "1.5", "9007199254740993", "zz", "\u{1F600}"]
    const guards: string[] = []
    for (const s of strings) {
      guards.push(`#guard (parseDecimal (ε := Empty) ${units(s)}).run = ${num(call("parseDecimal", s) as number)}`)
      guards.push(`#guard (parseFloating (ε := Empty) ${units(s)}).run = ${num(call("parseFloating", s) as number)}`)
      guards.push(`#guard (readNumber (ε := Empty) ${units(s)}).run = ${num(call("readNumber", s) as number)}`)
      guards.push(`#guard (segmentValue (ε := Empty) ${units(s)}).run = ${num(call("segmentValue", s) as number)}`)
      guards.push(`#guard (truthyString (ε := Empty) ${units(s)}).run = some (.ok ${call("truthyString", s) as boolean})`)
      guards.push(`#guard (showString (ε := Empty) ${units(s)}).run = some (.ok ${units(call("showString", s) as string)})`)
      for (const radix of [2, 16, 36, 1]) guards.push(`#guard (parseRadix (ε := Empty) ${units(s)} ${numIn(radix)}).run = ${num(call("parseRadix", s, radix) as number)}`)
    }
    for (const n of [0, -7, 255, 2 ** 53 - 1, NaN, Infinity, -Infinity]) {
      guards.push(`#guard (showNumber (ε := Empty) ${numIn(n)}).run = some (.ok ${units(call("showNumber", n) as string)})`)
      guards.push(`#guard (truthyNumber (ε := Empty) ${numIn(n)}).run = some (.ok ${call("truthyNumber", n) as boolean})`)
      guards.push(`#guard (isNotANumber (ε := Empty) ${numIn(n)}).run = some (.ok ${call("isNotANumber", n) as boolean})`)
      guards.push(`#guard (isFiniteNumber (ε := Empty) ${numIn(n)}).run = some (.ok ${call("isFiniteNumber", n) as boolean})`)
      guards.push(`#guard (sameNumber (ε := Empty) ${numIn(n)}).run = ${num(call("sameNumber", n) as number)}`)
    }
    // A fraction is erased: `String(1.5)` and an unsafe integer fail the model, never a guessed string.
    guards.push(`#guard (showNumber (ε := Empty) .frac).run = some (.error (.model .nonIntegral))`)
    guards.push(`#guard (showNumber (ε := Empty) (.int 9007199254740992)).run = some (.error (.model .unsafeNumber))`)
    for (const b of [true, false]) {
      guards.push(`#guard (showFlag (ε := Empty) ${b}).run = some (.ok ${units(call("showFlag", b) as string)})`)
      guards.push(`#guard (readFlag (ε := Empty) ${b}).run = ${num(call("readFlag", b) as number)}`)
      guards.push(`#guard (truthyFlag (ε := Empty) ${b}).run = some (.ok ${call("truthyFlag", b) as boolean})`)
    }
    guards.push(`#guard (showMode (ε := Empty) ${units("a")}).run = some (.ok ${units(call("showMode", "a") as string)})`)
    const text = `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  // T-P6-18 review: a module constant built from these calls is `Option.get (run) rfl`, which Lean must finish. The model
  // run (`model-run.ts`) evaluates the seven forms by `Global.lean`'s own rows, and refuses (`TSL-E502`, located at the
  // constant) a run that fails the model or needs a power `10^k` past Lean's exponent threshold (256); `Global.lean`'s fixed
  // bounds are numerals. Both directions against real Lean: every emitted constant elaborates to Node's value and the module
  // elaborates whole; every constant refused by the run fails in Lean when emitted unchecked (the control).
  it("module constants from the global functions elaborate to the Node value or are refused TSL-E502 (real Lean)", { timeout: 600000 }, async () => {
    const dir = `${DIR}/constants`
    const rel = `${dir}/input.ts`
    const { program, outcomes } = await extractTypeValid(`${dir}/tsconfig.json`, { repoRoot: REPO })
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${rel}#`) && o.status !== "extracted" && o.status !== "typeOnly")).toEqual([])
    const mod = program.modules.find((m) => m.path === rel) as TsirModule
    const translated = (checked: boolean): Translation => {
      const before = reference.enabled
      reference.enabled = checked
      try {
        return translate([mod])
      } finally {
        reference.enabled = before
      }
    }
    const checked = translated(true)
    const outcome = (name: string) => checked.declarations.get(`v:${rel}#${name}`)!
    const names = mod.constants.map((c) => (c.id as string).slice((c.id as string).indexOf("#") + 1))
    const refused = names.filter((n) => outcome(n).status === "refused")
    for (const n of refused) {
      const o = outcome(n)
      expect(o.status === "refused" && o.code === "TSL-E502" && /^has an initialiser that leaves the verified model/.test(o.detail), `${n}: ${JSON.stringify(o)}`).toBe(true)
    }
    // the fixture's own classification (Node: the value; the model: a fraction erased, an unsafe integer, a power past 256)
    // (and a scan as deep as Lean's recursion limit: one `ELEMENT_COST` per code unit)
    expect(refused).toEqual(["fracRadix", "numUnsafe", "floatPast256", "floatHuge", "floatUnsafe", "showFrac", "midDigits", "longDigits", "longFloat", "longBlank", "fracPastMargin"])
    // The margins: refusals where Lean would still have finished (a power just past 256 at the top level, a 40-digit scan).
    const margin = ["floatPast256", "midDigits"]
    const past = outcome("floatPast256")
    expect(past.status === "refused" ? past.detail : "").toContain("needs the power 10^257")
    const emitted = names.filter((n) => !refused.includes(n))
    expect(emitted).toContain("intDecimal")
    expect(emitted).toEqual(expect.arrayContaining(["numDecimal", "floatHalf", "showSeven", "zeroFalsy", "floatAt256", "fracInsideMargin", "zeroBound", "infinityBound"]))
    expect(outcome("readsConstants").status).toBe("emitted")

    const node = (await import(pathToFileURL(join(REPO, rel)).href)) as Record<string, unknown>
    // The run's own value is Node's (a dependent constant reads it), and a form with no row is never `completes`.
    const index = indexProgram([mod])
    const nodeShow = (v: unknown): string => (typeof v === "number" ? (Number.isNaN(v) || !Number.isFinite(v) || Number.isInteger(v) ? String(v) : "frac") : typeof v === "string" ? JSON.stringify(v) : String(v))
    for (const c of mod.constants.filter((c) => emitted.includes(c.name))) expect(show(runConstant(c, index).value), c.name).toBe(nodeShow(node[c.name]))
    const someCall = mod.constants.find((c) => c.name === "notANumber")!
    const unknownForm = { ...someCall, id: `${someCall.id as string}_probe`, value: { ...someCall.value, form: "globalThis.noSuchForm" } } as unknown as typeof someCall
    expect(runConstant(unknownForm, index).verdict).toEqual({ k: "undecided", why: "the library call `globalThis.noSuchForm` (no reference row)" })
    const guards = emitted.map((n) => {
      const v = node[n]
      if (typeof v === "boolean") return `#guard (${n} == ${v})`
      if (typeof v === "string") return `#guard decide (${n} = ${units(v)})`
      return `#guard decide (${n} = ${numIn(v as number)})`
    })
    const namespace = namespacePrefix(rel, DEFAULT_LEAN_ROOT)
    const body = (t: Translation): string => {
      const lines = t.files[t.modules.get(rel)!.file]!.split("\n")
      return lines.slice(lines.findIndex((l) => l.startsWith("namespace "))).join("\n")
    }
    const ok = await lean(`${HEADER([mod])}\n${body(checked)}\nopen ${namespace}\n${guards.join("\n")}\n`, { runTimeoutMs: 400000 })
    expect(ok.output).not.toContain("error")
    expect(ok.status).toBe(0)

    // The control: the same module emitted without the run. Each constant the run refused has a Lean error in its `def`.
    const control = `${HEADER([mod])}\n${body(translated(false))}\n`
    const run = await lean(control, { runTimeoutMs: 400000 })
    const defs: [string, number][] = []
    control.split("\n").forEach((l, i) => {
      const m = /^def (\w+)/.exec(l)
      if (m !== null) defs.push([m[1]!, i + 1])
    })
    const failing = new Set<string>()
    for (const line of run.output.split("\n")) {
      const m = /:(\d+):\d+: error/.exec(line)
      if (m === null) continue
      let owner: string | undefined
      for (const [name, at] of defs) if (at <= Number(m[1])) owner = name
      if (owner !== undefined) failing.add(owner)
    }
    for (const n of refused.filter((r) => !margin.includes(r))) expect(failing.has(n), `${n} elaborates unchecked:\n${run.output.slice(0, 4000)}`).toBe(true)
    for (const n of [...emitted, ...margin]) expect(failing.has(n), `${n} fails unchecked`).toBe(false)
  })
})
