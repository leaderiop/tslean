import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm } from "./support/scalar-terms.ts"
import { ENDS, thrownTest } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-291: a function converted to a type with other parameters is a lambda, and no use of it need say which types these have. T-P6-698: one that a library
 * call stores is converted to the type of its place. */

const DIR = "packages/translate/test/fixtures/converted-function-binders"
const REL = `${DIR}/input.ts`
const NUMBERS = [0, 2, 7]

type Observed = { readonly value: number } | { readonly thrown: unknown }

let mod: TsirModule
let text: string
let js: Readonly<Record<string, (n: number) => number>>

function observe(name: string, n: number): Observed {
  try {
    return { value: js[name]!(n) }
  } catch (thrown) {
    return { thrown }
  }
}

function guardFor(name: string, n: number, node: Observed): string {
  const arm = "thrown" in node ? `| ${ENDS.throws(thrownTest(node.thrown, mod.functions.find((f) => f.name === name)!.throws, mod))}` : `| some (.ok v) => v == ${numberTerm(node.value)}`
  return `#guard (match ((${name} ${numberTerm(n)} : TsLean.JsResult TsLean.TslValue TsLean.JsNum)).run with ${arm} | _ => false)`
}

const probe = (guards: readonly string[]): string => [HEADER([mod]), text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

beforeAll(async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  mod = program.modules.find((m) => m.path === REL) as TsirModule
  text = moduleText(mod).join("\n")
  js = (await import(pathToFileURL(join(REPO, REL)).href)) as typeof js
}, 300_000)

describe("the binders of a converted function (T-P6-291)", () => {
  it("every function of the fixture gives Node's value in the real Lean compiler", { timeout: 900_000 }, async () => {
    const names = Object.keys(js)
    expect(names.length).toBeGreaterThan(55)
    const observed = names.flatMap((name) => NUMBERS.map((n) => ({ name, n, node: observe(name, n) })))
    expect(new Set(observed.map((o) => "thrown" in o.node))).toEqual(new Set([true, false]))
    const outcome = await lean(probe(observed.map((o) => guardFor(o.name, o.n, o.node))), { name: "ConvertedBindersProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("a guard of a wrong value is rejected", { timeout: 300_000 }, async () => {
    expectRejected(await lean(probe([guardFor("renamed", 2, { value: 3 })]), { name: "ConvertedBindersControl" }), FALSE_GUARD)
  })
})
