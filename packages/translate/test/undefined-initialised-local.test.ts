import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-156: a local initialised with a value that is only `undefined` or `null` is emitted at its declared type. Every
 * row runs the fixture function in Node and becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/undefined-initialised-local"
const REL = `${DIR}/input.ts`

type Rows = Readonly<Record<string, readonly (readonly unknown[])[]>>

const ROWS: Rows = {
  returned: [[]],
  returnedNull: [[]],
  element: [[[]], [[undefined]]],
  popped: [[[]], [[undefined, undefined]]],
  testedUndef: [[]],
  testedNull: [[]],
  bothUndef: [[]],
  bothNull: [[]],
  widened: [[]],
  throughAlias: [[]],
  record: [[7]],
  array: [[7]],
  callback: [[7]],
  parameter: [[undefined]],
  mutable: [[]],
  assigned: [[1], [2]],
  loopState: [[]],
  inLambda: [[7]],
  present: [[7]],
  atMostOne: [[1]],
  initialiserThrows: [[1], [2]],
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType): string {
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "undef":
      return "()"
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem)).join(", ")}]`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some)})`
      if (v === (type.none === "undef" ? null : undefined)) throw new Error(`${String(v)} at a type that does not hold it`)
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some)})`
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function fixture(): Promise<{ readonly mod: TsirModule; readonly text: string }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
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

/** The one line of `fn` that declares its local `x`. */
const declared = (text: string, fn: string): string => new RegExp(`^def ${fn} [\\s\\S]*?^ *(let (?:mut )?x\\b.*)$`, "m").exec(text)![1]!

describe("a local initialised with a value that is only a nil (T-P6-156)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const { mod, text } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(Object.keys(ROWS))).toEqual(new Set(mod.functions.map((f) => f.name)))
    const guards = Object.entries(ROWS).flatMap(([fn, rows]) => rows.map((args) => guardFor(fn, args, exports[fn]!(...structuredClone(args)), mod)))
    const outcome = await lean(probe(mod, text, guards), { name: "UndefinedInitialisedLocalProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: guards with a wrong value are rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod, text } = await fixture()
    const wrong = [guardFor("returned", [], 1, mod), guardFor("bothNull", [], false, mod), guardFor("widened", [], null, mod)]
    const outcome = await lean(probe(mod, text, wrong), { name: "UndefinedInitialisedLocalControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(3)
  })

  it("the local carries its declared type, and one with a present value keeps its text", async () => {
    const { text } = await fixture()
    expect(["testedUndef", "testedNull", "bothUndef", "bothNull", "throughAlias", "mutable", "present"].map((fn) => declared(text, fn))).toEqual([
      "let x : (Option TsLean.JsNum) := none",
      "let x : (Option TsLean.JsNum) := none",
      "let x : (TsLean.Nilable TsLean.JsNum) := TsLean.Nilable.undef",
      "let x : (TsLean.Nilable TsLean.JsNum) := TsLean.Nilable.null",
      "let x : (Option TsLean.JsString) := none",
      "let mut x : (Option TsLean.JsNum) := none",
      "let x := (some v)",
    ])
  })
})
