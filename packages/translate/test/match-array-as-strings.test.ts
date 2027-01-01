import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { leanTerm } from "./support/value-printer.ts"

/** T-P6-356: a match array where strings are expected. Each function of the fixture runs in Node and in the real Lean compiler on each text. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/match-array-as-strings"
const REL = `${DIR}/input.ts`
const TEXTS = ["", "a", "ab", "aba", "xyz", "aabbab", "b"]

/** The functions that ask for a string where a capture took no part: `(b)?` in these texts. Node gives `undefined` there, or throws at its `length`. */
const ABSENT = ["a", "aabbab"]
const ASKS_FOR_STRINGS = ["fieldOr", "member", "inTuples", "captures", "executed", "captureLengths", "captureSizes", "tail", "added", "widerCaptures"]

describe("a match array where strings are expected (T-P6-356)", () => {
  it("has Node's value in the real Lean compiler, and is a model failure where a capture that took no part is asked to be a string", { timeout: 900000 }, async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const mod = program.modules.find((m) => m.path === REL)!
    const names = mod.functions.filter((f) => f.exported)
    expect(names.length).toBe(66)
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (s: string) => unknown>
    // Node's own words for the nine: an `undefined` in a list of strings, or a TypeError.
    expect(JSON.stringify([node["captures"]!("a"), node["tail"]!("a")])).toBe('[["a","a",null],["a",null]]')
    expect(() => node["captureLengths"]!("a")).toThrow(TypeError)
    const text = moduleText(mod).join("\n")
    const { declarations } = translate(program.modules)
    // The full name: a function may be called as a word of Lean (`local`).
    const leanOf = (name: string): string => (declarations.get(`v:${REL}#${name}`) as { readonly lean: string }).lean
    const guard = (fn: (typeof names)[number], arg: string, value: unknown): string => {
      const run = `(show TsLean.JsResult TsLean.TslValue _ from ${leanOf(fn.name)} ${leanTerm(arg, fn.params[0]!.type, mod)}).run`
      const fails = ASKS_FOR_STRINGS.includes(fn.name) && ABSENT.includes(arg)
      return `#guard (match ${run} with | ${fails ? "some (.error (.model .unsupported)) => true" : `some (.ok v) => v == ${leanTerm(value, fn.result, mod)}`} | _ => false)`
    }
    const guards = names.flatMap((fn) => TEXTS.map((arg) => (ASKS_FOR_STRINGS.includes(fn.name) && ABSENT.includes(arg) ? guard(fn, arg, undefined) : guard(fn, arg, node[fn.name]!(arg)))))
    const probe = (lines: readonly string[]) => lean([HEADER([mod]), text, ...lines].join("\n"), { name: "MatchArrayAsStringsProbe" })
    const outcome = await probe(guards)
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // A wrong value is rejected.
    expectRejected(await probe([guard(names.find((f) => f.name === "rest")!, "ab", 1)]), FALSE_GUARD)
  })

  it("a place whose value has another shape is refused", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const refused = [...translate(program.modules).declarations.values()].filter((d) => d.status === "refused")
    expect(refused.map((d) => [d.id.split("#")[1], d.status === "refused" ? d.code : ""]).toSorted()).toEqual([["optionalField", "TSL-E512"], ["orText", "TSL-E512"], ["recursive", "TSL-E512"]])
  })
})
