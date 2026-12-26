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

/** T-P2-52: a `Schema.Union` of `Schema.TaggedStruct("Tag", { … })` consts
 * maps from its declaration TEXT: the tag argument is read as ONE whole quoted
 * literal and cooked (a lone surrogate, a BOM, an escaped quote), so the alias
 * is no longer refused TSL-E103 and its uses ref the alias's own union. Every
 * row runs in the real Lean compiler against FRESH Node. A constant tag, a
 * spread and a computed field map by the members the checker gives the type
 * (T-P6-154); a computed tag, a second `_tag` and a non-struct member stay refused,
 * located. */

const DIR = "packages/translate/test/fixtures/schema-tagged-struct"
const INPUT = `${DIR}/input.ts`

type Slot = "s" | "b" | "n"
const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
const term = (v: unknown, slot: Slot): string =>
  slot === "s" ? jsStringTerm(v as string) : slot === "b" ? (v ? "true" : "false") : num(v as number)

interface Row { readonly fn: string; readonly args: readonly unknown[]; readonly slots: readonly Slot[]; readonly result: Slot }

const PROBES = ["\uD800", "\uDC00", "�", "���", "B", "b", "﻿c", "c", "a\"b,c", "a\\\"b,c", "a", ""]
const range = (n: number): readonly number[] => [...Array(n).keys()]
const ROWS: readonly Row[] = [
  ...range(4).map((i): Row => ({ fn: "tuTag", args: [i], slots: ["n"], result: "s" })),
  ...range(4).flatMap((i) => PROBES.map((s): Row => ({ fn: "tuEq", args: [i, s], slots: ["n", "s"], result: "b" }))),
  ...range(4).map((i): Row => ({ fn: "tuVal", args: [i], slots: ["n"], result: "n" })),
  ...["", "x", "\uD800"].map((s): Row => ({ fn: "tuMade", args: [s], slots: ["s"], result: "n" })),
  // The reviewer's probe: TB is a member of the text-mapped TU AND the field
  // `inner` of WU's member TW; `wuVal` narrows WU (text-mapped since T-P2-62).
  ...[0, 1, 7, -3].map((i): Row => ({ fn: "wuVal", args: [i], slots: ["n"], result: "n" })),
  ...["nuVal", "suVal", "cuVal"].flatMap((fn) => [0, 7].map((i): Row => ({ fn, args: [i], slots: ["n"], result: "n" }))),
]

describe("Schema.TaggedStruct members on the Schema text path (T-P2-52)", () => {
  it("a Schema.Union of TaggedStruct consts maps by text, cooked tags agree with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    const mod = program.modules.find((m) => m.path === INPUT) as TsirModule
    const status = new Map(outcomes.map((o) => [o.decl, o]))
    // The alias maps by text: one union, its own cooked tags, no second
    // same-shape `Union<tags>` inductive for the uses (they ref the alias).
    // (a type declaration that maps is `typeOnly`; refused is the failure)
    expect(status.get(`t:${INPUT}#TU`)?.status).toBe("typeOnly")
    // T-P2-62: WU, whose member W has the TaggedStruct TB as its field
    // `inner`, maps by text too, and that field is TU's variant record (the
    // record the checker path gives the field's type).
    expect(status.get(`t:${INPUT}#WU`)?.status).toBe("typeOnly")
    const wuw = mod.types.find((t) => t.id === `t:${INPUT}#WUW`)
    expect(wuw?.k === "record" ? wuw.fields.find((f) => f.name === "inner")?.type : undefined).toEqual({ k: "ref", decl: `t:${INPUT}#TUB` })
    // No synthesized same-shape union for the narrowing reader of WU.
    expect(mod.types.filter((t) => t.k === "union" && t.variants.some((v) => v.tag === "W")).map((t) => t.id)).toEqual([`t:${INPUT}#WU`])
    const unions = mod.types.filter((t) => t.k === "union")
    // Narrowing residues (`tuVal`'s fall-through) are their own subset
    // unions; the FULL tag set is the alias's union only.
    const full = unions.filter((u) => u.k === "union" && u.variants.length === 4)
    expect(full.map((u) => [u.id, u.k === "union" ? u.variants.map((v) => v.tag) : []])).toEqual([[`t:${INPUT}#TU`, ["\uD800", "B", "\uFEFFc", "a\"b,c"]]])
    for (const fn of ["tuOf", "tuTag", "tuEq", "tuVal", "tuMake", "tuMade", "wuOf", "wuVal", "nuOf", "nuVal", "suOf", "suVal", "cuOf", "cuVal"]) expect([fn, status.get(`v:${INPUT}#${fn}`)?.status]).toEqual([fn, "extracted"])
    const index = indexProgram([mod])
    const generic = new Set(mod.functions.filter((f) => errorTypeOf(f, index.throws(f.id as string)) === "generic").map((f) => f.name))
    const exports = (await import(pathToFileURL(join(REPO, INPUT)).href)) as Record<string, (...xs: unknown[]) => unknown>
    const prefix = prefixUnder(INPUT, DEFAULT_LEAN_ROOT)
    const guards = ROWS.map((row) => {
      const node = exports[row.fn]!(...row.args)
      const c = `(${prefix}.${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""}${row.args.map((a, i) => ` ${term(a, row.slots[i]!)}`).join("")})`
      return `-- ${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")}) — Node: ${JSON.stringify(node)}\n#guard (match ${c}.run with | some (.ok v) => decide (v = ${term(node, row.result)}) | _ => false)`
    })
    expect(guards.length).toBe(4 + 4 * PROBES.length + 4 + 3 + 4 + 6)
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- TSL-E5/)
    const result = await lean(`${HEADER([mod])}\n${emitted}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    // Refused at the alias, located: a tag the checker has no literal for (a
    // concatenation), a member that is neither Struct nor TaggedStruct, and a
    // second `_tag` among the fields, whose type is `never`.
    const refusedTypes = outcomes.filter((o) => o.status === "refused" && o.decl.startsWith("t:")).map((o) => [o.decl.split("#")[1], o.codes])
    expect(refusedTypes.sort()).toEqual([["MU", ["TSL-E103"]], ["OU", ["TSL-E103"]], ["XU", ["TSL-E116"]]])
    const located = (program.diagnostics as readonly { code: string; message: string; span: { file: string; line: number } }[])
      .filter((d) => d.span.file === INPUT && (d.code === "TSL-E103" || d.code === "TSL-E116")).map((d) => [d.span.line, d.message] as const)
      .sort((a, b) => a[0] - b[0])
    expect(located).toEqual([
      [47, expect.stringContaining("`readonly number[]` is no record")],
      [51, expect.stringContaining("`_tag` is not a literal type in every member")],
      [56, expect.stringContaining("`never` is unresolvable in v0")],
    ])
  })
})
