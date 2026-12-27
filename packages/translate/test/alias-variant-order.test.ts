import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { errorTypeOf } from "../src/funs.ts"
import { indexProgram } from "../src/program.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { jsStringTerm } from "../src/print.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P2-77: the record a nested object field maps to does not depend on the
 * declaration order of the union alias that has the field and the union alias
 * that has the field's shape as a variant. With the variant's union declared
 * LATER, the alias pass used to map the field to an anonymous record, and a
 * function narrowing the alias (mapped once every union is collected) got the
 * variant record instead: a second same-shape union. Both orders and both
 * paths (TypeScript type, Schema.Union declaration text) run in the real Lean
 * compiler against FRESH Node. */

const DIR = "packages/translate/test/fixtures/alias-variant-order"
const INPUT = `${DIR}/input.ts`

type Slot = "s" | "b" | "n"
const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
const term = (v: unknown, slot: Slot): string =>
  slot === "s" ? jsStringTerm(v as string) : slot === "b" ? (v ? "true" : "false") : num(v as number)

interface Row { readonly fn: string; readonly args: readonly unknown[]; readonly result: Slot }

const NS = [0, 1, 7, -3]
const READERS: readonly (readonly [string, Slot])[] = [
  ["wuVal", "n"], ["wuInnerTag", "s"], ["buVal", "n"], ["juVal", "n"], ["auVal", "n"], ["cuVal", "n"], ["wrVal", "n"], ["wvVal", "n"], ["vwVal", "n"], ["wxVal", "n"], ["xuVal", "n"], ["woVal", "n"], ["wbVal", "n"], ["wcVal", "n"], ["wsVal", "n"], ["wsInnerTag", "s"], ["suVal", "n"],
]
const ROWS: readonly Row[] = READERS.flatMap(([fn, result]) => NS.map((i): Row => ({ fn, args: [i], result })))

describe("a nested field's record is order-free across union aliases (T-P2-77)", () => {
  it("both declaration orders, TypeScript and Schema forms: one union per alias, readers agree with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    const mod = program.modules.find((m) => m.path === INPUT) as TsirModule
    const status = new Map(outcomes.map((o) => [o.decl, o]))
    const aliases = ["AU", "BB1", "BB2", "BC1", "BC2", "BU", "CU", "EU", "JU", "KU", "OB", "SU", "VW", "WB", "WC", "WO", "WR", "WS", "WU", "WV", "WX", "XC", "XU"]
    expect(aliases.map((a) => [a, status.get(`t:${INPUT}#${a}`)?.status])).toEqual(aliases.map((a) => [a, "typeOnly"]))
    // The unions are the aliases' own, and the tag of each record below that no
    // union of the module has: no synthesized same-shape union for a narrowing reader.
    const unions = mod.types.filter((t) => t.k === "union")
    const alone = unions.filter((u) => u.k === "union" && u.variants.length === 1)
    expect(unions.filter((u) => !alone.includes(u)).map((u) => u.id).sort()).toEqual(aliases.map((a) => `t:${INPUT}#${a}`))
    // The nested field is the variant record of the union that has its shape
    // as a member, whichever union is declared first.
    const field = (record: string, name: string) => {
      const decl = mod.types.find((t) => t.id === `t:${INPUT}#${record}`)
      return decl?.k === "record" ? decl.fields.find((f) => f.name === name)?.type : undefined
    }
    // A non-claiming union between the asker and the claimant (XU before XC),
    // a boolean tag (OB), and two later claimants (BB1 and BB2: the first
    // declared wins, as BC1 does when both are declared first).
    const fields = [
      ["WUW", "inner"], ["JUJ", "inner"], ["WSSW", "inner"], ["AUA", "inner"], ["CUD", "e"], ["WXX1", "inner"], ["WOO1", "inner"], ["WBB1", "inner"], ["WCC1", "inner"],
    ] as const
    expect(fields.map(([record, name]) => field(record, name))).toEqual(
      ["BUB", "KUK", "SUSB", "CUC", "EUE", "XCXB", "OBTrue", "BB1BB", "BC1BC"].map((record) => ({ k: "ref", decl: `t:${INPUT}#${record}` })),
    )
    // The anonymous records of a variant are the fields whose shape is a variant only of a
    // REFUSED union, which names nothing in either order: RU (refused while
    // mapped, TSL-E102) and PU, PV (refused after the alias pass by
    // positivity, TSL-E109; PU declared after WV, PV before VW).
    const anonymous = alone.flatMap((u) => (u.k === "union" ? u.variants.map((v) => v.record) : []))
    expect(anonymous.map((id) => id.replace(/-[0-9a-f]{12}$/, "")).sort()).toEqual(["P", "PQ", "R"].map((tag) => `t:${INPUT}#Record${tag}`))
    expect(mod.types.filter((t) => t.k === "record" && t.id.startsWith(`t:${INPUT}#Record_`))).toEqual([])
    expect([field("WRWR", "inner"), field("WVV1", "inner"), field("VWU1", "inner")].map((type) => type?.k === "ref" && anonymous.includes(type.decl))).toEqual([true, true, true])
    for (const fn of ["wuOf", "buOf", "juOf", "auOf", "cuOf", "wrOf", "wvOf", "vwOf", "wxOf", "xuOf", "woOf", "wbOf", "wcOf", "wsOf", "suOf", ...READERS.map(([f]) => f)]) {
      expect([fn, status.get(`v:${INPUT}#${fn}`)?.status]).toEqual([fn, "extracted"])
    }
    const index = indexProgram([mod])
    const generic = new Set(mod.functions.filter((f) => errorTypeOf(f, index.throws(f.id as string)) === "generic").map((f) => f.name))
    const exports = (await import(pathToFileURL(join(REPO, INPUT)).href)) as Record<string, (...xs: unknown[]) => unknown>
    const prefix = prefixUnder(INPUT, DEFAULT_LEAN_ROOT)
    const guards = ROWS.map((row) => {
      const node = exports[row.fn]!(...row.args)
      const c = `(${prefix}.${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""}${row.args.map((a) => ` ${term(a, "n")}`).join("")})`
      return `-- ${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")}) — Node: ${JSON.stringify(node)}\n#guard (match ${c}.run with | some (.ok v) => decide (v = ${term(node, row.result)}) | _ => false)`
    })
    expect(guards.length).toBe(READERS.length * NS.length)
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- TSL-E5/)
    const result = await lean(`${HEADER([mod])}\n${emitted}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(outcomes.filter((o) => o.status === "refused" && o.decl.includes(INPUT)).map((o) => [o.decl, o.codes])).toEqual([
      [`t:${INPUT}#RU`, ["TSL-E102"]],
      [`t:${INPUT}#PU`, ["TSL-E109"]],
      [`t:${INPUT}#PV`, ["TSL-E109"]],
    ])
  })

  it("many union aliases with unclaimed tagged object fields: the collection stays polynomial and maps each alias once", { timeout: 120000 }, async () => {
    const MANY = `${DIR}/many/input.ts`
    const started = Date.now()
    const { program, outcomes } = await recorded(`${DIR}/many/tsconfig.json`)
    const elapsed = Date.now() - started
    const mod = program.modules.find((m) => m.path === MANY) as TsirModule
    const names = Array.from({ length: 20 }, (_, i) => `U${i}`)
    expect(names.map((a) => [a, outcomes.find((o) => o.decl === `t:${MANY}#${a}`)?.status])).toEqual(names.map((a) => [a, "typeOnly"]))
    // In declaration order: an alias asked on trial and not claiming is rolled back and maps at its own turn.
    // A union of one variant says a constant of a nested record (EL-COMP-018).
    expect(mod.types.filter((t) => t.k === "union" && t.variants.length > 1).map((u) => u.id)).toEqual(names.map((a) => `t:${MANY}#${a}`))
    expect(outcomes.find((o) => o.decl === `v:${MANY}#u0`)?.status).toBe("extracted")
    // Nested trials (2^20 alias mappings) run for many minutes; one level is about N^2 / 2 = 200.
    expect(elapsed).toBeLessThan(60000)
  })

  it("a checker panic in the alias that asked, after a union alias was mapped on demand for it, sets that alias aside, never the one mapped on demand", async () => {
    const PANIC = `${DIR}/panic/input.ts`
    const { outcomes } = await recorded(`${DIR}/panic/tsconfig.json`)
    const of = (name: string) => outcomes.find((o) => o.decl.endsWith(`${PANIC}#${name}`))
    expect([of("WP")?.status, of("WP")?.codes]).toEqual(["refused", ["TSL-E218"]])
    expect(of("PU")?.status).toBe("typeOnly")
    expect(of("puOf")?.status).toBe("extracted")
  })
})
