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
  ...NS.map((i): Row => ({ fn: "buVal", args: [i], slots: ["n"], result: "n" })),
  ...NS.map((i): Row => ({ fn: "cuVal", args: [i], slots: ["n"], result: "n" })),
  ...NS.map((i): Row => ({ fn: "wuVal", args: [i], slots: ["n"], result: "n" })),
  ...NS.map((i): Row => ({ fn: "wuInnerTag", args: [i], slots: ["n"], result: "s" })),
  ...NS.map((i): Row => ({ fn: "wuIsW", args: [i], slots: ["n"], result: "b" })),
  ...NS.map((i): Row => ({ fn: "vuVal", args: [i], slots: ["n"], result: "n" })),
  ...NS.map((i): Row => ({ fn: "vuInnerTag", args: [i], slots: ["n"], result: "s" })),
  ...NS.map((i): Row => ({ fn: "vuExtra", args: [i], slots: ["n"], result: "n" })),
  ...["", "x", "\uD800"].map((s): Row => ({ fn: "vuMade", args: [s], slots: ["s"], result: "n" })),
]

describe("nested schema records share one identity across the text and checker paths (T-P2-62)", () => {
  it("a text-mapped Schema.Union with Struct and TaggedStruct fields: narrowing readers agree with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const mod = program.modules.find((m) => m.path === INPUT) as TsirModule
    const status = new Map(outcomes.map((o) => [o.decl, o]))
    // Both aliases map by text (a type declaration that maps is `typeOnly`).
    const aliases = ["BU", "CU", "VU", "WU"]
    expect(aliases.map((a) => [a, status.get(`t:${INPUT}#${a}`)?.status])).toEqual(aliases.map((a) => [a, "typeOnly"]))
    // The unions are the aliases' own only: no synthesized same-shape
    // `Union<tags>` for the narrowing readers.
    const unions = mod.types.filter((t) => t.k === "union")
    expect(unions.map((u) => u.id).sort()).toEqual(aliases.map((a) => `t:${INPUT}#${a}`))
    // The nested field of each member is the record the checker path gives
    // its type: the variant record of the union that has SB / TB as a member.
    const field = (record: string, name: string) => {
      const decl = mod.types.find((t) => t.id === `t:${INPUT}#${record}`)
      return decl?.k === "record" ? decl.fields.find((f) => f.name === name)?.type : undefined
    }
    expect([field("WUW", "inner"), field("VUV", "inner")]).toEqual([
      { k: "ref", decl: `t:${INPUT}#BUB` },
      { k: "ref", decl: `t:${INPUT}#CUC` },
    ])
    // A TaggedStruct field that is no union's member: the anonymous record
    // of its fields and its cooked `_tag`.
    const extra = field("VUZ", "extra")
    const extraDecl = extra?.k === "ref" ? mod.types.find((t) => t.id === extra.decl) : undefined
    expect(extraDecl?.k === "record" ? extraDecl.fields.map((f) => [f.name, f.type]) : undefined).toEqual([
      ["_tag", { k: "lit", value: "E" }],
      ["e", { k: "num" }],
    ])
    for (const fn of ["buOf", "buVal", "cuOf", "cuVal", "wuOf", "wuVal", "wuInnerTag", "wuIsW", "vuOf", "vuVal", "vuInnerTag", "vuExtra", "vuInner", "vuMade"]) {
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
    expect(guards.length).toBe(8 * NS.length + 3)
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- TSL-E5/)
    const result = await lean(`${HEADER([mod])}\n${emitted}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    // Only QU is refused (its member's TaggedStruct field has no literal
    // tag), TSL-E103 located at the alias.
    expect(outcomes.filter((o) => o.status === "refused" && o.decl.includes(INPUT)).map((o) => [o.decl, o.codes])).toEqual([[`t:${INPUT}#QU`, ["TSL-E103"]]])
    const located = (program.diagnostics as readonly { code: string; message: string; span: { file: string; line: number } }[])
      .filter((d) => d.span.file === INPUT && d.code === "TSL-E103").map((d) => [d.span.line, d.message] as const)
    expect(located).toEqual([[83, expect.stringContaining("Schema.Union member Q has a property outside the schema subset")]])
  })
})
