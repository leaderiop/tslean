import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-163: a local whose initialiser holds only nils inside an array, a tuple, a function result or the branches of a
 * conditional is emitted at its declared type; one value of a known type fixes it, and the text has no ascription. Every
 * row runs the fixture function in Node and becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/nil-container-local"
const REL = `${DIR}/input.ts`

type Rows = Readonly<Record<string, readonly (readonly unknown[])[]>>

const ROWS: Rows = {
  arrayUndef: [[7]],
  arrayNull: [[7]],
  arrayBoth: [[7]],
  arrayNested: [[7]],
  arrayElementRead: [[]],
  arrayOfNilType: [[[]], [[undefined, undefined]]],
  arraySpreads: [[[], []], [[undefined], [null, null]]],
  arrayInOption: [[1], [2]],
  arrayOfConditional: [[1], [2]],
  arrayOfFunctions: [[7]],
  arrayCast: [[7]],
  arrayMutable: [[1], [2]],
  arrayInLoop: [[]],
  tupleMember: [[1], [2]],
  tupleSecondMember: [[1], [2]],
  conditional: [[1], [2]],
  conditionalNested: [[0], [1], [2]],
  conditionalArrays: [[1], [2]],
  conditionalFunctions: [[1], [2]],
  functionTyped: [[]],
  functionDropsParameter: [[7]],
  functionResult: [[]],
  functionBothNils: [[1], [2]],
  functionOfArray: [[7]],
  functionBlock: [[1], [2]],
  functionBareReturn: [[1], [2]],
  functionFallsOff: [[1], [2]],
  functionInnerReturn: [[7]],
  functionThrows: [[1], [2]],
  functionNoReturn: [[1]],
  functionSwitch: [[1], [2]],
  functionInTry: [[1], [2]],
  fixedArray: [[7]],
  fixedSpread: [[[undefined], [7]]],
  fixedConditional: [[1], [2]],
  fixedConditionalElse: [[1], [2]],
  fixedTuple: [[1], [2]],
  fixedEmpty: [[7]],
  fixedFunction: [[1], [2]],
  fixedFunctionLater: [[1], [2]],
  fixedVoid: [[1], [2]],
  fixedParameter: [[7]],
  fixedVoidEnd: [[1]],
  fixedVoidReturn: [[7]],
  fixedOnlyThrows: [[1]],
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType): string {
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "undef":
    case "null":
      return "()"
    case "option":
      return `(some ${term(v, type.some)})`
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem)).join(", ")}]`
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function fixture(): Promise<{ readonly mod: TsirModule; readonly text: string }> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, text: moduleText(mod).join("\n") }
}

function guardFor(name: string, args: readonly unknown[], node: unknown, mod: TsirModule): string {
  const fn = mod.functions.find((f) => f.name === name)!
  const call = [name, ...fn.params.map((p, i) => term(args[i], p.type))].join(" ")
  // The error type of a function that cannot throw is a parameter nothing else fixes.
  return `#guard (match ((${call} : TsLean.JsResult TsLean.TslValue _)).run with | some (.ok v) => v == ${term(node, fn.result)} | _ => false)`
}

const probe = (mod: TsirModule, text: string, guards: readonly string[]): string => [HEADER([mod]), text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

/** The type `fn` ascribes to its local `x`, or `undefined` when it has none. */
const ascribed = (text: string, fn: string): string | undefined => new RegExp(`^def ${fn} [\\s\\S]*?^ *let (?:mut )?x\\b(?: : (.*?))? := `, "m").exec(text)![1]

describe("a local whose initialiser holds only nils (T-P6-163)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const { mod, text } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(Object.keys(ROWS))).toEqual(new Set(mod.functions.map((f) => f.name)))
    const guards = Object.entries(ROWS).flatMap(([fn, rows]) => rows.map((args) => guardFor(fn, args, exports[fn]!(...structuredClone(args)), mod)))
    const outcome = await lean(probe(mod, text, guards), { name: "NilContainerLocalProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: guards with a wrong value are rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod, text } = await fixture()
    const wrong = [guardFor("arrayUndef", [7], 7, mod), guardFor("conditional", [2], false, mod), guardFor("functionInTry", [2], 3, mod)]
    const outcome = await lean(probe(mod, text, wrong), { name: "NilContainerLocalControl" })
    expect(outcome.status).not.toBe(0)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(3)
  })

  it("the local carries its declared type, and one whose type a value fixes keeps its text", async () => {
    const { text } = await fixture()
    const fixed = Object.keys(ROWS).filter((fn) => fn.startsWith("fixed"))
    expect(Object.fromEntries(Object.keys(ROWS).map((fn) => [fn, ascribed(text, fn) !== undefined]))).toEqual(Object.fromEntries(Object.keys(ROWS).map((fn) => [fn, !fixed.includes(fn)])))
    expect(["arrayUndef", "arrayBoth", "tupleMember", "conditional", "functionDropsParameter"].map((fn) => ascribed(text, fn))).toEqual([
      "(List (Option TsLean.JsNum))",
      "(List (TsLean.Nilable TsLean.JsNum))",
      "((TsLean.Nilable TsLean.JsNum) × TsLean.JsNum)",
      "(TsLean.Nilable TsLean.JsNum)",
      "(TsLean.JsNum → TsLean.JsResult ε (Option TsLean.JsNum))",
    ])
  })
})
