import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-201: a read of `m.size` hands out no stored array, so a local map that has one keeps its get-then-push update
 * (EL-COMP-007 §4a). Every row runs the fixture function in Node and becomes a `#guard` on the emitted Lean, through the
 * real compiler. */

const DIR = "packages/translate/test/fixtures/map-size-write-back"
const REL = `${DIR}/input.ts`
const BAD = `${DIR}/refusals.ts`

const INPUTS: readonly (readonly string[])[] = [[], ["a"], ["a", "a"], ["b", "a", "b", "c", "a"]]
const FUNCTIONS = ["sizeAfter", "sizePushed", "sizeBetween"]

/** The Lean term of a Node value. */
function term(v: unknown): string {
  if (typeof v === "number") return `(TsLean.JsNum.int (${v}))`
  if (typeof v === "string") return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
  if (Array.isArray(v)) return `[${v.map(term).join(", ")}]`
  if (v instanceof Map) return `(TsLean.JsMap.ofEntries [${[...v].map(([k, x]) => `(TsLean.JsKey.str ${term(k)}, ${term(x)})`).join(", ")}])`
  throw new Error(`no Lean term for ${String(v)}`)
}

const guardFor = (name: string, input: readonly string[], node: unknown): string =>
  `#guard (match ((${name} ${term(input)} : TsLean.JsResult TsLean.TslValue _)).run with | some (.ok v) => decide (v = ${term(node)}) | _ => false)`

async function probe(guards: readonly string[], name: string): Promise<{ readonly status: number | null; readonly output: string }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return lean([HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n"), { name })
}

describe("a read of the size of a map beside a write-back (T-P6-201)", () => {
  it("every row agrees with Node in the real Lean compiler", { timeout: 900000 }, async () => {
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (xs: readonly string[]) => unknown>
    expect(Object.keys(exports).sort()).toEqual([...FUNCTIONS].sort())
    const outcome = await probe(FUNCTIONS.flatMap((fn) => INPUTS.map((xs) => guardFor(fn, xs, exports[fn]!(xs)))), "MapSizeProbe")
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a wrong size, and a push that is lost, are rejected by the same probe", { timeout: 900000 }, async () => {
    const wrong = [guardFor("sizeAfter", ["a", "a"], 2), guardFor("sizePushed", ["a", "a"], new Map([["a", [0]]])), guardFor("sizeBetween", ["b", "a", "b"], new Map([["b", [0]], ["a", [1]]]))]
    const outcome = await probe(wrong, "MapSizeControl")
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(wrong.length)
  })

  it("an iteration, a callback and a second holder of the entry stay refused TSL-E313 beside a read of the size", async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.refusals.json`)
    const codes = ["iterated", "visited", "kept"].map((fn) => {
      const span = outcomes.find((o) => o.decl === `v:${BAD}#${fn}` && o.status === "refused")?.span
      return [fn, program.diagnostics.filter((d) => span !== undefined && d.span.file === BAD && d.span.start >= span.start && d.span.end <= span.end).map((d) => d.code)]
    })
    expect(codes).toEqual([["iterated", ["TSL-E313"]], ["visited", ["TSL-E313"]], ["kept", ["TSL-E313"]]])
  })
})
