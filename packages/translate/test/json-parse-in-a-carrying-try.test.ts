import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { FACADE, facadeNames } from "../src/facade.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { scalarTerm } from "./support/scalar-terms.ts"
import { ENDS } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-394: a call that hands on the value it may throw runs at the declared error type, also in a block of a `try` that carries a local, whose
 * steps run at `ε × σ`. Every function runs in Node and in the real Lean compiler. */

const DIR = "packages/translate/test/fixtures/json-parse-in-a-carrying-try"
const REL = `${DIR}/input.ts`
const INPUTS = ["4", "{", "", "2"]

type Js = (s: string) => number | string

/** The model has one value for each `SyntaxError` of `JSON.parse`, without its message. */
const SYNTAX_ERROR = "(TsLean.TslValue.toJson e).compress == (TsLean.TslValue.toJson TsLean.Json.syntaxError).compress"

async function fixture(): Promise<{ readonly mod: TsirModule; readonly js: Readonly<Record<string, Js>>; readonly text: string }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL)!
  return { mod, js: (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Js>, text: moduleText(mod).join("\n") }
}

/** What Node does, as a guard on the Lean of the function. */
function guard(name: string, input: string, js: Js): string {
  let arm: string
  try {
    arm = `| some (.ok v) => v == ${scalarTerm(js(input))}`
  } catch (thrown) {
    if (!(thrown instanceof SyntaxError)) throw thrown
    arm = `| ${ENDS.throws(SYNTAX_ERROR)}`
  }
  return `#guard (match (${name} ${scalarTerm(input)}).run with ${arm} | _ => false)`
}

describe("`JSON.parse` in a `try` that carries a local (T-P6-394)", () => {
  it("every function gives what Node gives, and a wrong value is rejected", { timeout: 600000 }, async () => {
    const { mod, js, text } = await fixture()
    const names = Object.keys(js)
    expect(names).toHaveLength(14)
    const probe = (guards: readonly string[]): string => [HEADER([mod]), text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")
    const guards = names.flatMap((name) => INPUTS.map((input) => guard(name, input, js[name]!)))
    expect(guards.filter((g) => g.includes(SYNTAX_ERROR))).toHaveLength(2)
    const outcome = await lean(probe(guards), { name: "JsonParseInACarryingTry" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    expectRejected(await lean(probe([guard("cast", "{", () => 8)]), { name: "JsonParseInACarryingTryControl" }), FALSE_GUARD)
  })

  it("only a call in such a block names its error type", async () => {
    const { text } = await fixture()
    const of = (name: string): string => text.split(/^(?=def )/m).find((d) => d.startsWith(`def ${name} `))!
    expect(of("cast")).toMatch(/← \(TsLean\.Json\.parseAs .* : TsLean\.JsResult TsLean\.TslValue _\)/)
    expect(of("carriesNothing")).toMatch(/← TsLean\.Json\.parseAs /)
    expect(of("anotherCall")).toMatch(/← TsLean\.Math\.max /)
    // The loop of `loopAround` has a `try` in it, and the blocks of `nested` are two.
    expect(["loopAround", "nested"].map((name) => of(name).match(/: TsLean\.JsResult TsLean\.TslValue _\)/g)?.length)).toEqual([1, 2])
  })

  it("Lean says which names of the facade take a value of the error type, and the rows of those say so", { timeout: 600000 }, async () => {
    const names = facadeNames()
    const outcome = await lean(
      [
        "import Lean.Elab.Command",
        HEADER([(await fixture()).mod]),
        "open Lean Meta in",
        "run_meta",
        `  for name in [${names.map((n) => `\`\`${n}`).join(", ")}] do`,
        "    forallTelescope (← getConstInfo name).type fun args result => do",
        "      if result.isAppOf ``TsLean.JsResult then",
        "        for a in args do",
        "          if (← a.fvarId!.getBinderInfo).isExplicit && (← inferType a) == result.getArg! 0 then logInfo m!\"TAKES {name};\"",
      ].join("\n"),
      { name: "FacadeNamesThatTakeAThrownValue" },
    )
    expect(outcome.status, outcome.output).toBe(0)
    const taking = [...outcome.output.matchAll(/TAKES ([^;]+);/g)].map((m) => m[1]!)
    expect(taking.sort()).toEqual(["TsLean.Json.parse", "TsLean.Json.parseAs"])
    for (const [form, row] of Object.entries(FACADE)) expect(row.passesThrown === true, form).toBe(row.names.some((n) => taking.includes(n)))
  })
})
