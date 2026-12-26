import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { Diagnostic, TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P0-68: a property of a function value (a TypeScript expando assignment `f.v = 5`, or `length`/`name`). On the
 * T-P2-56 branch `fVal`/`hVal` were extracted and the emitted Lean did not elaborate (`Invalid field 'v': The
 * environment does not contain 'Function.v'`), where Node returns 5 / 7 at 0 / 2. Each row of the probe is now either
 * refused with a located code, or emitted, elaborated by the real Lean compiler and equal to what Node computes. */

const DIR = "packages/translate/test/fixtures/function-expando-properties"
const REL = `${DIR}/input.ts`
const id = (name: string): string => `v:${REL}#${name}`

async function extracted(): Promise<{ readonly mod: TsirModule; readonly diagnostics: readonly Diagnostic[]; readonly outcomes: ReadonlyMap<string, { readonly status: string; readonly codes: readonly string[]; readonly span?: { readonly line: number } }> }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, diagnostics: program.diagnostics, outcomes: new Map(outcomes.map((o) => [o.decl, o as never])) }
}

const num = (v: number): string => (Number.isInteger(v) ? `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})` : "TsLean.JsNum.frac")

/** A row: the export, its argument, and what the front end does with it (refused with a code at a line, or emitted). */
type Row = { readonly name: string; readonly arg?: number } & ({ readonly refused: string; readonly line: number } | { readonly refused?: undefined })
const ROWS: readonly Row[] = [
  { name: "fVal", arg: 0, refused: "TSL-E230", line: 6 },
  { name: "hVal", arg: 2, refused: "TSL-E230", line: 11 },
  { name: "callH", arg: 2, refused: "TSL-E217", line: 12 },
  { name: "h", refused: "TSL-E244", line: 8 },
  { name: "plainLen", arg: 1, refused: "TSL-E214", line: 15 },
  { name: "plainName", refused: "TSL-E214", line: 16 },
  { name: "plain" },
  { name: "callPlain", arg: 4 },
]

describe("a property of a function value: every row agrees with Node in real Lean, or is refused, located (T-P0-68)", () => {
  it("Node computes the probe's values (the refused rows' JavaScript meaning)", async () => {
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...a: number[]) => unknown>
    expect(exports["fVal"]!(0)).toBe(5)
    expect(exports["hVal"]!(2)).toBe(7)
    expect(exports["plainLen"]!(1)).toBe(3)
    expect(exports["plainName"]!()).toBe("plain")
  })

  it("each refused row carries its code, located at the read or the declaration", async () => {
    const { mod, diagnostics, outcomes } = await extracted()
    for (const row of ROWS) {
      const o = outcomes.get(id(row.name))
      if (row.refused === undefined) {
        expect(o?.status, row.name).toBe("extracted")
        continue
      }
      expect(o, row.name).toMatchObject({ status: "refused", codes: [row.refused] })
      expect(diagnostics.some((d) => d.code === row.refused && d.span?.file === REL && d.span.line === row.line), row.name).toBe(true)
      expect(translate([mod]).declarations.has(id(row.name)), row.name).toBe(false)
    }
  })

  it("the emitted module elaborates in real Lean and each extracted row agrees with Node", async () => {
    const { mod } = await extracted()
    const translation = translate([mod])
    expect([...translation.declarations.values()].filter((d) => d.status !== "emitted").map((d) => d.id)).toEqual([])
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...a: number[]) => number>
    const guards = ROWS.filter((r) => r.refused === undefined && r.arg !== undefined).map((r) => {
      const call = r.name === "plain" ? `${r.name} (ε := Empty) ${num(r.arg!)} ${num(1)}` : `${r.name} (ε := Empty) ${num(r.arg!)}`
      const value = r.name === "plain" ? exports[r.name]!(r.arg!, 1) : exports[r.name]!(r.arg!)
      return `#guard (match (${call}).run with | some (.ok r) => decide (r = ${num(value)}) | _ => false)`
    })
    guards.push(`#guard (match (plain (ε := Empty) ${num(2)} ${num(3)}).run with | some (.ok r) => decide (r = ${num(exports["plain"]!(2, 3))}) | _ => false)`)
    const header = HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")
    const text = [header, moduleText(mod).join("\n"), `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")
    const result = await lean(text, { name: "FunctionExpandoProbe" })
    expect(result.output).not.toContain("error")
    expect(result.status, result.output).toBe(0)
  })
})
