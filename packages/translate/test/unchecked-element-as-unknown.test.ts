import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { stringTerm } from "./support/scalar-terms.ts"
import { throwGuard, valueGuard } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-217: with `noUncheckedIndexedAccess` off, an element that is not there is `undefined` wherever its place is typed `unknown`,
 * and an element whose own type admits `undefined` is read as with the flag on. Every function of the fixture is called with an
 * empty list, with a list of one and with a list of two, and judged against real Lean and Node. */

const DIR = "packages/translate/test/fixtures/unchecked-element-as-unknown"

type Arguments = readonly (readonly [lean: string, js: readonly unknown[]])[]

/** The lists each family of functions is called with, by the first letter of its name. */
const LISTS: Readonly<Record<string, Arguments>> = {
  u: [
    ["[]", []],
    ["[.undef]", [undefined]],
    ["[.null, .null, .null]", [null, null, null]],
    [`[.str ${stringTerm("a")}, .null, .str ${stringTerm("c")}]`, ["a", null, "c"]],
    ["[.num (.int 1)]", [1]],
    [`[.arr [.str ${stringTerm("b")}]]`, [["b"]]],
  ],
  o: [
    ["[]", []],
    ["[none]", [undefined]],
    [`[some ${stringTerm("a")}]`, ["a"]],
  ],
  s: [
    ["[]", []],
    [`[${stringTerm("q")}]`, ["q"]],
    [`[${stringTerm("a")}, ${stringTerm("b")}]`, ["a", "b"]],
  ],
}

/** What the call gives in Node, asked of Lean: its text, or the value it throws. */
const guardOf = (call: string, f: (xs: readonly unknown[]) => string, xs: readonly unknown[], mod: TsirModule): string => {
  const typed = `${call} : TsLean.JsResult TsLean.TslValue TsLean.JsString`
  let text: string
  try {
    text = f(xs)
  } catch (thrown) {
    return throwGuard(typed, thrown, null, mod)
  }
  return valueGuard(typed, stringTerm(text))
}

describe("an element read where the place takes `undefined`, with `noUncheckedIndexedAccess` off (T-P6-217)", () => {
  it("every function gives Node's value in the real Lean compiler, for a list with the element and one without", { timeout: 900000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
    const mod = program.modules.find((m) => m.path === `${DIR}/input.ts`)!
    expect([...translate([mod]).declarations].filter(([, o]) => o.status === "refused")).toEqual([])
    const node = (await import(pathToFileURL(join(REPO, DIR, "input.ts")).href)) as Record<string, (xs: readonly unknown[]) => string>
    const names = Object.keys(node)
    expect(names.length).toBe(61)
    // The parameter of the functions named `…Chain` that are exported is a list or `undefined`.
    const argument = (name: string, list: string): string => (name === "uNameChain" || name === "sDeclaredChain" ? `(some ${list})` : list)
    const guards = names.flatMap((name) => LISTS[name[0]!]!.map(([list, xs]) => guardOf(`${name} ${argument(name, list)}`, node[name]!, xs, mod)))
    expect(guards.length).toBe(17 * 6 + 7 * 3 + 37 * 3)
    const outcome = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(`${DIR}/input.ts`, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`, { name: "UncheckedElementAsUnknown" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })
})
