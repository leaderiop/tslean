import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-138: the element `const x = xs.pop()` or `shift()` takes out of an owned local whose elements may be nil. An
 * element `undefined` and an array with no element are one value, an element `null` is another. Every row runs the
 * fixture function in Node and becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/taken-nilable-elements"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const over = (fns: readonly string[], values: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((v) => ({ fn, args: [v] })))

const UNDEFS = [[], [undefined], [3], [3, undefined], [undefined, 3], [3, 4]]
const NULLS = [[], [null], [3], [3, null], [null, 3], [3, 4]]
const BOTHS = [...UNDEFS, ...NULLS, [null, undefined], [undefined, null]]
const ITEMS = [[], [null], [{ n: 5 }], [null, { n: 5 }], [{ n: 5 }, null], [{ n: 5 }, null, { n: 6 }]]

const ROWS: readonly Row[] = [
  ...over(["popUndef", "shiftUndef", "chainUndef", "aliasUndef", "widened"], UNDEFS),
  ...over(["popNull", "shiftNull"], NULLS),
  ...over(["popBoth", "shiftBoth"], BOTHS),
  ...over(["chainNull"], [undefined, ...NULLS]),
  ...over(["chainBoth"], [undefined, null, ...BOTHS]),
  ...over(["aliasNull"], [[], [null], ["a"], ["a", null], [null, "a"]]),
  ...over(["record"], ITEMS),
  ...over(["onlyUndef"], [[], [undefined], [undefined, undefined]]),
  ...over(["inLambda"], [[], NULLS]),
  ...over(["plain", "widenedPlain"], [[], [1], [1, 2]]),
]

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "undef":
      return "()"
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, mod)).join(", ")}]`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, mod)})`
      // The other nil at a `T | undefined` is a wrong value in Node, never a row.
      if (v === (type.none === "undef" ? null : undefined)) throw new Error(`${String(v)} at a type that does not hold it`)
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "record") return `{ n := ${term((v as { readonly n: number }).n, { k: "num" }, mod)} }`
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function fixture(): Promise<{ readonly mod: TsirModule; readonly text: string }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, text: moduleText(mod).join("\n") }
}

const probe = (mod: TsirModule, text: string, guards: readonly string[]): string => [HEADER([mod]), text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

const shown = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => (x === undefined ? "undefined" : x)) ?? "undefined"

function guardFor(row: Row, node: unknown, mod: TsirModule): string {
  const fn = mod.functions.find((f) => f.name === row.fn)!
  // A function that throws nothing by itself is generic in its error type.
  const call = `(${row.fn}${fn.throws === null ? " (ε := Empty)" : ""} ${fn.params.map((p, i) => term(row.args[i], p.type, mod)).join(" ")})`
  return `-- ${row.fn}(${row.args.map(shown).join(", ")}) Node: ${shown(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(node, fn.result, mod)} | _ => false)`
}

describe("an element taken out of an array whose elements may be nil (T-P6-138)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const { mod, text } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(mod.functions.map((f) => f.name)))
    // The headline facts are Node's: `null` is handed out as `null`, no element as `undefined`.
    expect([exports["popNull"]!([3, null]), exports["popNull"]!([]), exports["popUndef"]!([3, undefined])]).toEqual([null, undefined, undefined])
    const outcome = await lean(probe(mod, text, ROWS.map((row) => guardFor(row, exports[row.fn]!(...structuredClone(row.args)), mod))), { name: "TakenNilableElementsProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: guards that hand out one nil as the other are rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod, text } = await fixture()
    const wrong = [guardFor({ fn: "popNull", args: [[null]] }, undefined, mod), guardFor({ fn: "popNull", args: [[]] }, null, mod), guardFor({ fn: "popBoth", args: [[undefined]] }, null, mod)]
    const outcome = await lean(probe(mod, text, wrong), { name: "TakenNilableElementsControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(3)
  })

  it("the conversion to a wider declared type is the element's, never the builder's update", async () => {
    const { text } = await fixture()
    const body = /^def widenedPlain [\s\S]*?(?=\n(?:def |end ))/m.exec(text)![0]
    expect(body).toContain("let x := (TsLean.Nilable.ofUndefOption (_root_.List.head? xs))\n")
    expect(body).toContain("xs := (_root_.List.tail xs)\n")
  })

  it("an element taken out of a tuple is refused at the write (T-P6-300), and by the translator were it extracted", async () => {
    const path = `${DIR}/refused.ts`
    const { outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${path}#`))).toMatchObject([{ decl: `v:${path}#tuple`, status: "refused", codes: ["TSL-E313"] }])
    const { program } = await recorded(`${DIR}/tsconfig.json`, { keepReceiverMutation: true })
    const kept = program.modules.find((m) => m.path === path) as TsirModule
    expect(moduleText(kept).join("\n")).toMatch(/-- TSL-E500: function tuple: an element taken out of a `tuple` has no emission/)
  })
})
