import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm } from "./support/scalar-terms.ts"
import { ENDS, thrownTest } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-177: a local that holds functions whose type nothing fixes (in an array or a tuple, in the result of a function, at
 * a parameter the value drops, at two error types, in an operand no text holds) is emitted at its declared type, as is
 * every local that holds a function (T-P6-722). Every row runs the fixture function in Node and becomes a `#guard` on the emitted Lean
 * (the value, or that it throws), through the real compiler. */

const DIR = "packages/translate/test/fixtures/open-function-types"
const REL = `${DIR}/input.ts`

type Js = (...args: readonly unknown[]) => unknown

const NUMBERS = [0, 1, 2, 7]


type Observed = { readonly value: unknown } | { readonly thrown: unknown }

/** The arguments of a row: the identity for a function parameter, the number for any other. */
const argumentsFor = (types: readonly TsirType[], n: number): readonly unknown[] => types.map((t) => (t.k === "fn" ? (x: number) => x : n))

/** What the function does in Node; a function it returns is called with 5, of an array of them the length is read. */
function observe(fn: Js, args: readonly unknown[]): Observed {
  try {
    const value = fn(...args)
    return { value: typeof value === "function" ? (value as Js)(5) : Array.isArray(value) ? value.length : value }
  } catch (thrown) {
    return { thrown }
  }
}

function guardFor(name: string, n: number, node: Observed, mod: TsirModule): string {
  const fn = mod.functions.find((f) => f.name === name)!
  const applied = [name, ...fn.params.map((p) => (p.type.k === "fn" ? "(fun n => pure n)" : numberTerm(n)))].join(" ")
  const call = fn.result.k === "fn" ? `(${applied}) >>= fun g => g ${numberTerm(5)}` : fn.result.k === "array" ? `(${applied}) >>= fun g => pure (TsLean.Array.length g)` : applied
  const arm = "thrown" in node ? `| ${ENDS.throws(thrownTest(node.thrown, fn.throws, mod))}` : `| some (.ok v) => v == ${numberTerm(node.value)}`
  return `#guard (match ((${call} : TsLean.JsResult TsLean.TslValue TsLean.JsNum)).run with ${arm} | _ => false)`
}

async function fixture(): Promise<{ readonly mod: TsirModule; readonly text: string; readonly names: readonly string[]; readonly js: Readonly<Record<string, Js>> }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  const js = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Js>
  return { mod, text: moduleText(mod).join("\n"), names: Object.keys(js), js }
}

const probe = (mod: TsirModule, text: string, guards: readonly string[]): string => [HEADER([mod]), text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

/** The type the local `local` of `fn` carries; `undefined`: no ascription. */
function ascribed(text: string, fn: string, local: string): string | undefined {
  const body = new RegExp(`^def ${fn} [\\s\\S]*?(?=^(?:def|end|theorem) |(?![\\s\\S]))`, "m").exec(text)![0]
  const found = new RegExp(`^ *let (?:mut )?${local}(?: : (.*?))? := `, "m").exec(body)
  if (found === null) throw new Error(`no local ${local} in ${fn}`)
  return found[1]
}

/** The judged local is `f`; a pattern reads its value from a local of its own, and of `returnedTwice` it is the function `f`
 * returns that nothing fixes. */
const judged = (name: string): string => (/^(?:fixedD|d)estructured(?!Local)/.test(name) ? "pat'" : name === "returnedTwice" ? "g" : "f")

describe("a local that holds functions no use of which fixes their type (T-P6-177)", () => {
  it("every row agrees with Node in the real Lean compiler, for every function of the fixture", { timeout: 900000 }, async () => {
    const { mod, text, names, js } = await fixture()
    expect(names.length).toBeGreaterThan(100)
    const observed = names.flatMap((name) => NUMBERS.map((n) => ({ name, n, node: observe(js[name]!, argumentsFor(mod.functions.find((f) => f.name === name)!.params.map((p) => p.type), n)) })))
    // Both outcomes occur, so neither arm of the guard is idle.
    expect(new Set(observed.map((o) => "thrown" in o.node))).toEqual(new Set([true, false]))
    const outcome = await lean(probe(mod, text, observed.map((o) => guardFor(o.name, o.n, o.node, mod))), { name: "OpenFunctionTypesProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: guards with a wrong outcome are rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod, text } = await fixture()
    const wrong = [guardFor("arrayUncalled", 7, { value: 8 }, mod), guardFor("tryAndAfter", 0, { value: 0 }, mod), guardFor("nilNot", 1, { value: 1 }, mod), guardFor("returned", 1, { thrown: true }, mod)]
    const outcome = await lean(probe(mod, text, wrong), { name: "OpenFunctionTypesControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(4)
  })

  it("the local carries its declared type", async () => {
    const { text, names } = await fixture()
    // The type of a list of records is that of the record, which names its field's.
    expect(Object.fromEntries(names.map((name) => [name, ascribed(text, name, judged(name)) !== undefined]))).toEqual(Object.fromEntries(names.map((name) => [name, name !== "fixedArrayRecords"])))
    expect(["arrayUncalled", "arrayThrows", "mapValues", "returned", "droppedOmitted", "tryAndAfter"].map((name) => ascribed(text, name, "f"))).toEqual([
      "(List (TsLean.JsNum → TsLean.JsResult ε TsLean.JsNum))",
      "(List (TsLean.JsNum → TsLean.JsResult TsLean.TslValue (List TsLean.JsNum)))",
      "(TsLean.JsMap (TsLean.JsNum → TsLean.JsResult ε TsLean.JsNum))",
      "(TsLean.JsNum → TsLean.JsResult ε (TsLean.JsNum → TsLean.JsResult ε TsLean.JsNum))",
      "((Option TsLean.JsNum) → TsLean.JsResult ε TsLean.JsNum)",
      "(TsLean.JsNum → TsLean.JsResult TsLean.TslValue TsLean.JsNum)",
    ])
    // The local that holds a returned function carries the type instead of the function.
    expect(ascribed(text, "fixedReturnedKept", "g")).toBe("(TsLean.JsNum → TsLean.JsResult ε TsLean.JsNum)")
  })
})
