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

/** T-P2-62: a `Schema.Union` alias mapped from its declaration TEXT whose
 * member has a nested `Schema.Struct` / `Schema.TaggedStruct` const as a field.
 * The text path gives that field the record the checker path gives the
 * field's type, so a function that narrows a value of the alias refs the
 * alias's own union, and no second same-shape union is emitted. Every row
 * runs in the real Lean compiler against FRESH Node: narrowing, nested field
 * reads and the nested `_tag`. */

const DIR = "packages/translate/test/fixtures/schema-nested-record"
const INPUT = `${DIR}/input.ts`

type Slot = "s" | "b" | "n"
const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
const term = (v: unknown, slot: Slot): string =>
  slot === "s" ? jsStringTerm(v as string) : slot === "b" ? (v ? "true" : "false") : num(v as number)

interface Row { readonly fn: string; readonly args: readonly unknown[]; readonly slots: readonly Slot[]; readonly result: Slot }

const NS = [0, 1, 7, -3]
const ROWS: readonly Row[] = [
  ...NS.map((i): Row => ({ fn: "wuVal", args: [i], slots: ["n"], result: "n" })),
  ...NS.map((i): Row => ({ fn: "wuInnerTag", args: [i], slots: ["n"], result: "s" })),
  ...NS.map((i): Row => ({ fn: "wuIsW", args: [i], slots: ["n"], result: "b" })),
  ...NS.map((i): Row => ({ fn: "vuVal", args: [i], slots: ["n"], result: "n" })),
  ...NS.map((i): Row => ({ fn: "vuInnerTag", args: [i], slots: ["n"], result: "s" })),
  ...["", "x", "\uD800"].map((s): Row => ({ fn: "vuMade", args: [s], slots: ["s"], result: "n" })),
]

describe("nested schema records share one identity across the text and checker paths (T-P2-62)", () => {
  it("a text-mapped Schema.Union with Struct and TaggedStruct fields: narrowing readers agree with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const mod = program.modules.find((m) => m.path === INPUT) as TsirModule
    const status = new Map(outcomes.map((o) => [o.decl, o]))
    // Both aliases map by text (a type declaration that maps is `typeOnly`).
    expect([status.get(`t:${INPUT}#WU`)?.status, status.get(`t:${INPUT}#VU`)?.status]).toEqual(["typeOnly", "typeOnly"])
    // The full tag sets are the aliases' own unions only: no synthesized
    // same-shape `Union<tags>` for the narrowing readers.
    const unions = mod.types.filter((t) => t.k === "union")
    expect(unions.map((u) => u.id).sort()).toEqual([`t:${INPUT}#VU`, `t:${INPUT}#WU`])
    for (const fn of ["wuOf", "wuVal", "wuInnerTag", "wuIsW", "vuOf", "vuVal", "vuInnerTag", "vuInner", "vuMade"]) {
      expect([fn, status.get(`v:${INPUT}#${fn}`)?.status]).toEqual([fn, "extracted"])
    }
    const index = indexProgram([mod])
    const generic = new Set(mod.functions.filter((f) => errorTypeOf(f, index.throws(f.id as string)) === "generic").map((f) => f.name))
    const exports = (await import(pathToFileURL(join(REPO, INPUT)).href)) as Record<string, (...xs: unknown[]) => unknown>
    const prefix = prefixUnder(INPUT, DEFAULT_LEAN_ROOT)
    const guards = ROWS.map((row) => {
      const node = exports[row.fn]!(...row.args)
      const c = `(${prefix}.${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""}${row.args.map((a, i) => ` ${term(a, row.slots[i]!)}`).join("")})`
      return `-- ${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")}) — Node: ${JSON.stringify(node)}\n#guard (match ${c}.run with | some (.ok v) => decide (v = ${term(node, row.result)}) | _ => false)`
    })
    expect(guards.length).toBe(5 * NS.length + 3)
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- TSL-E5/)
    const result = await lean(`${HEADER([mod])}\n${emitted}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    // Nothing in the module is refused.
    expect(outcomes.filter((o) => o.status === "refused" && o.decl.includes(INPUT)).map((o) => [o.decl, o.codes])).toEqual([])
  })
})
