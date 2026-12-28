import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm as num } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-174: the module-state scan saw a store into an element of a fresh container only as `c[k] = v`. A constant stored by a
 * destructuring target, a for-of head or a target in parentheses was taken for a read, so a write through the element counted
 * as a write to the code's own object and the constant was extracted with its initializer (model 1, Node 90). */

const DIR = "packages/translate/test/fixtures/fresh-container-targets"
const REL = `${DIR}/input.ts`
/** Extracted before the rule, each with a wrong value. */
const WITNESSES = ["listedRead", "namedRead", "loopedRead", "listDefaultedRead", "nameDefaultedRead", "nestedRead", "restedRead", "loopListedRead", "parenthesizedRead", "assertedRead", "prefixAssertedRead", "compoundRead", "satisfiedRead", "nonNullRead", "listAssertedRead", "elementReadRead", "lengthListedRead", "sizeLoopedRead", "lengthParenthesizedRead"]
/** Refused before the rule too. */
const CONTROLS = ["pushedRead", "methodStoredRead", "callbackStoredRead", "getterRead", "inheritedRead", "chosenRead", "shadowedRead"]
/** The constant keeps its value (its initializer's `A`), and is refused all the same. */
const CAUTIOUS: readonly (readonly [string, number])[] = [["keyLoopedRead", 1], ["objectRestedRead", 2]]
const EXTRACTED = ["readOfRead", "storedOfRead", "givenOfRead", "defaultOfRead", "loopedOfRead", "spreadOfRead", "comparedOfRead"]
const refused = { status: "refused", codes: ["TSL-E217"] }

async function fixture(): Promise<{ readonly mod: TsirModule; readonly statusOf: (name: string) => unknown }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  const byName = new Map(outcomes.map((o) => [o.decl, { status: o.status, codes: o.codes }]))
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, statusOf: (name) => byName.get(`v:${REL}#${name}`) }
}

type Read = (n: number) => number
const node = async (): Promise<Record<string, Read>> => (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Read>

describe("an element of a fresh container that is a destructuring or for-of target is a store (T-P6-174)", () => {
  it("a constant stored in any of these forms, and written through the element, is refused", async () => {
    const { statusOf } = await fixture()
    const js = await node()
    const names = [...WITNESSES, ...CONTROLS]
    // Node reads the written value: accepting one would be a wrong translation.
    expect(names.map((name) => [name, statusOf(name), js[name]!(0)])).toEqual(names.map((name) => [name, refused, 90]))
  })

  it("a for-in head and an object rest are stores too, whatever they store", async () => {
    const { statusOf } = await fixture()
    const js = await node()
    expect(CAUTIOUS.map(([name]) => [name, statusOf(name), js[name]!(0)])).toEqual(CAUTIOUS.map(([name, value]) => [name, refused, value]))
  })

  it("a read of an element, and a store of a new object, keep the container fresh: Node and Lean agree", { timeout: 600000 }, async () => {
    const { mod, statusOf } = await fixture()
    const js = await node()
    expect(EXTRACTED.map((name) => [name, statusOf(name)])).toEqual(EXTRACTED.map((name) => [name, { status: "extracted", codes: [] }]))
    const guards = EXTRACTED.flatMap((name) => [0, 7].map((n) => `#guard (match (${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}.${name} (ε := Empty) ${num(n)}).run with | some (.ok v) => decide (v = ${num(js[name]!(n))}) | _ => false)`))
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })
})
