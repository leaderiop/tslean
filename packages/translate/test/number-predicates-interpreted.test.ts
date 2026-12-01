import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule } from "@ts-lean/tsir"
import { builtinRef, builtinRow, selectForm } from "@ts-lean/tsir/builtins"
import type { TypeResolver } from "@ts-lean/tsir/builtins"
import { extractTypeValid } from "../../front/src/extract.ts"
import { FACADE } from "../src/facade.ts"
import { translate } from "../src/translation.ts"

/** T-P2-26: `Number.isInteger` / `isFinite` / `isNaN` over a plain number are library calls with their own forms
 * (`Number.isInteger`, `Number.isFinite`, `Number.isNaN`) and `FACADE` rows onto the `TsLean.JsNum` predicates
 * (`lean/TsLean/Num.lean`, ECMA-262 §21.1.2.10/.2/.4), not opaque externals constrained by hypotheses. The predicates
 * are total and pure: no `←`, no fault. A non-number argument (`Number.isFinite("5")` is `false`, no coercion) and the
 * form-less `Number.isSafeInteger` stay opaque. The emitted terms elaborate in real Lean through the corpus
 * (`lean/TsLeanCorpus/Apps/NumberGuardErasure.lean`, `lake build TsLeanCorpus`) and `facade.test.ts`'s name probe;
 * the proofs over them (`proof/TsLeanProofs/NumberGuardErasure.lean`) carry no external hypothesis. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/translate/test/fixtures/number-predicates-interpreted"
const REL = `${DIR}/input.ts`

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

/** Every `libCall` / `extCall` node of a function, in order, as `[kind, model or id, form]`. */
function callsOf(mod: TsirModule, name: string): unknown[] {
  const found: unknown[] = []
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return void node.forEach(walk)
    if (typeof node !== "object" || node === null) return
    const n = node as TsirExpr
    if (n.k === "libCall") found.push(["libCall", n.model, n.form])
    if (n.k === "extCall") found.push(["extCall", n.ext])
    Object.values(node).forEach(walk)
  }
  walk(mod.functions.find((f) => f.name === name)!.body)
  return found
}

function emittedBody(mod: TsirModule, name: string): string {
  const translation = translate([mod])
  expect(translation.projectRefusals).toEqual([])
  const text = translation.files[translation.modules.get(mod.path)!.file]!
  const start = text.indexOf(`def ${name} `)
  expect(start, `def ${name}`).toBeGreaterThanOrEqual(0)
  const end = text.indexOf("\ndef ", start + 1)
  return text.slice(start, end === -1 ? undefined : end)
}

describe("Number.isInteger/isFinite/isNaN are interpreted library calls (T-P2-26)", () => {
  it("the catalogue rows carry the forms, and a form accepts exactly one plain-number argument", () => {
    for (const member of ["isInteger", "isFinite", "isNaN"] as const) {
      const row = builtinRow(builtinRef(`lib:es/NumberConstructor#${member}`)!)
      expect(row.forms.map((f) => f.id), member).toEqual([`Number.${member}`])
      const types: TypeResolver = { resolve: (t) => t }
      const judged = (args: unknown[]) => selectForm(row, { receiver: null, args: args as never, result: { k: "bool" } }, types)
      expect(judged([{ k: "num" }]).k, member).toBe("form")
      expect(judged([{ k: "lit", value: 3 }]).k, member).toBe("form")
      expect(judged([{ k: "str" }]), member).toEqual({ k: "unmodelled", reason: `a \`Number.${member}\` argument that is not a plain number` })
      expect(judged([{ k: "option", some: { k: "num" } }]).k, member).toBe("unmodelled")
      expect(judged([]).k, member).toBe("unmodelled")
    }
    expect(builtinRow(builtinRef("lib:es/NumberConstructor#isSafeInteger")!).forms).toEqual([])
  })

  it("the FACADE rows are the pure JsNum predicates, argument only", () => {
    for (const member of ["isInteger", "isFinite", "isNaN"] as const) {
      const row = FACADE[`Number.${member}`]
      expect(row.names).toEqual([`TsLean.JsNum.${member}`])
      const out = row.emit({ form: `Number.${member}`, receiver: null, args: ["(x)"], bareArgs: ["x"], receiverType: null, argTypes: [{ k: "num" }], resultType: { k: "bool" } })
      expect(out).toEqual({ fn: `TsLean.JsNum.${member}`, monadic: false, args: ["(x)"] })
    }
  })

  it("the front end records the forms for a number argument; a string argument and isSafeInteger stay opaque", async () => {
    const mod = await fixture()
    expect(callsOf(mod, "isInt")).toEqual([["libCall", "lib:es/NumberConstructor#isInteger", "Number.isInteger"]])
    expect(callsOf(mod, "isFin")).toEqual([["libCall", "lib:es/NumberConstructor#isFinite", "Number.isFinite"]])
    expect(callsOf(mod, "isNan")).toEqual([["libCall", "lib:es/NumberConstructor#isNaN", "Number.isNaN"]])
    expect(callsOf(mod, "positiveInt")[0]).toEqual(["libCall", "lib:es/NumberConstructor#isInteger", "Number.isInteger"])
    expect(callsOf(mod, "finiteString")).toEqual([["extCall", "x:es/NumberConstructor#isFinite"]])
    expect(callsOf(mod, "isSafe")).toEqual([["extCall", "x:es/NumberConstructor#isSafeInteger"]])
  })

  it("the translator emits the pure predicates, no external, no bind", async () => {
    const mod = await fixture()
    expect(emittedBody(mod, "isInt")).toMatch(/return \(TsLean\.JsNum\.isInteger x\)\s*$/)
    expect(emittedBody(mod, "isFin")).toMatch(/return \(TsLean\.JsNum\.isFinite x\)\s*$/)
    expect(emittedBody(mod, "isNan")).toMatch(/return \(TsLean\.JsNum\.isNaN x\)\s*$/)
    const guarded = emittedBody(mod, "positiveInt")
    expect(guarded).toContain("TsLean.JsNum.isInteger x")
    expect(guarded).not.toMatch(/← TsLean\.JsNum\.isInteger/)
    for (const name of ["isInt", "isFin", "isNan", "positiveInt"]) expect(emittedBody(mod, name), name).not.toContain("ext_es_NumberConstructor")
    expect(emittedBody(mod, "finiteString")).toContain("ext_es_NumberConstructor_isFinite_")
    expect(emittedBody(mod, "isSafe")).toContain("ext_es_NumberConstructor_isSafeInteger_")
  })
})
