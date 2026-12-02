import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { errorTypeOf } from "../src/funs.ts"
import { indexProgram } from "../src/program.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { jsStringTerm } from "../src/print.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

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
  ["wuVal", "n"], ["wuInnerTag", "s"], ["buVal", "n"], ["juVal", "n"], ["auVal", "n"], ["cuVal", "n"], ["wrVal", "n"], ["wsVal", "n"], ["wsInnerTag", "s"], ["suVal", "n"],
]
const ROWS: readonly Row[] = READERS.flatMap(([fn, result]) => NS.map((i): Row => ({ fn, args: [i], result })))

describe("a nested field's record is order-free across union aliases (T-P2-77)", () => {
  it("both declaration orders, TypeScript and Schema forms: one union per alias, readers agree with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const mod = program.modules.find((m) => m.path === INPUT) as TsirModule
    const status = new Map(outcomes.map((o) => [o.decl, o]))
    const aliases = ["AU", "BU", "CU", "EU", "JU", "KU", "SU", "WR", "WS", "WU"]
    expect(aliases.map((a) => [a, status.get(`t:${INPUT}#${a}`)?.status])).toEqual(aliases.map((a) => [a, "typeOnly"]))
    // The unions are the aliases' own only: no synthesized same-shape union
    // for a narrowing reader.
    const unions = mod.types.filter((t) => t.k === "union")
    expect(unions.map((u) => u.id).sort()).toEqual(aliases.map((a) => `t:${INPUT}#${a}`))
    // The nested field is the variant record of the union that has its shape
    // as a member, whichever union is declared first.
    const field = (record: string, name: string) => {
      const decl = mod.types.find((t) => t.id === `t:${INPUT}#${record}`)
      return decl?.k === "record" ? decl.fields.find((f) => f.name === name)?.type : undefined
    }
    expect([field("WUW", "inner"), field("JUJ", "inner"), field("WSSW", "inner"), field("AUA", "inner"), field("CUD", "e")]).toEqual([
      { k: "ref", decl: `t:${INPUT}#BUB` },
      { k: "ref", decl: `t:${INPUT}#KUK` },
      { k: "ref", decl: `t:${INPUT}#SUSB` },
      { k: "ref", decl: `t:${INPUT}#CUC` },
      { k: "ref", decl: `t:${INPUT}#EUE` },
    ])
    // The one anonymous record is WR's field: the union that has its shape
    // as a variant, RU, is refused, so it claims nothing.
    const anonymous = mod.types.filter((t) => t.k === "record" && t.id.startsWith(`t:${INPUT}#Record_`)).map((t) => t.id)
    expect(anonymous).toHaveLength(1)
    expect(field("WRWR", "inner")).toEqual({ k: "ref", decl: anonymous[0] })
    for (const fn of ["wuOf", "buOf", "juOf", "auOf", "cuOf", "wrOf", "wsOf", "suOf", ...READERS.map(([f]) => f)]) {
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
    expect(outcomes.filter((o) => o.status === "refused" && o.decl.includes(INPUT)).map((o) => [o.decl, o.codes])).toEqual([[`t:${INPUT}#RU`, ["TSL-E102"]]])
  })

  it("many union aliases with unclaimed tagged object fields: the collection stays polynomial and maps each alias once", { timeout: 120000 }, async () => {
    const MANY = `${DIR}/many/input.ts`
    const started = Date.now()
    const { program, outcomes } = await extractTypeValid(`${DIR}/many/tsconfig.json`, { repoRoot: REPO })
    const elapsed = Date.now() - started
    const mod = program.modules.find((m) => m.path === MANY) as TsirModule
    const names = Array.from({ length: 20 }, (_, i) => `U${i}`)
    expect(names.map((a) => [a, outcomes.find((o) => o.decl === `t:${MANY}#${a}`)?.status])).toEqual(names.map((a) => [a, "typeOnly"]))
    // In declaration order: an alias asked on trial and not claiming is rolled back and maps at its own turn.
    expect(mod.types.filter((t) => t.k === "union").map((u) => u.id)).toEqual(names.map((a) => `t:${MANY}#${a}`))
    expect(outcomes.find((o) => o.decl === `v:${MANY}#u0`)?.status).toBe("extracted")
    // Nested trials (2^20 alias mappings) run for many minutes; one level is about N^2 / 2 = 200.
    expect(elapsed).toBeLessThan(60000)
  })

  it("a checker panic in the alias that asked, after a union alias was mapped on demand for it, sets that alias aside, never the one mapped on demand", async () => {
    const PANIC = `${DIR}/panic/input.ts`
    const { outcomes } = await extractTypeValid(`${DIR}/panic/tsconfig.json`, { repoRoot: REPO })
    const of = (name: string) => outcomes.find((o) => o.decl.endsWith(`${PANIC}#${name}`))
    expect([of("WP")?.status, of("WP")?.codes]).toEqual(["refused", ["TSL-E218"]])
    expect(of("PU")?.status).toBe("typeOnly")
    expect(of("puOf")?.status).toBe("extracted")
  })
})
