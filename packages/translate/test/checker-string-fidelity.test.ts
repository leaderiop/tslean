import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { errorTypeOf } from "../src/funs.ts"
import { indexProgram } from "../src/program.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { isWellFormedUtf16, jsStringTerm } from "../src/print.ts"
import { declName } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-P2-48: the checker API reports a lone surrogate in a literal type's value
 * or a property name as three U+FFFD, so `"\uD800"`, `"\uDC00"` and
 * `"\uFFFD\uFFFD\uFFFD"` read alike, while the checker keeps them apart. T-P2-47
 * refused every such member, tag and name; they are now recovered from the
 * source literals of their types (by checker type id) and the declarations of
 * their properties, and the Schema initializer text is cooked. Every row runs
 * in the real Lean compiler against FRESH Node; what no source literal spells
 * stays refused with a located code. */

const DIR = "packages/front/test/fixtures/checker-string-fidelity"
const INPUT = `${DIR}/input.ts`
const SCHEMA = `${DIR}/schema.ts`
const ESCAPES = `${DIR}/escapes.ts`

type Slot = "s" | "b" | "n"

const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`

function term(v: unknown, slot: Slot): string {
  switch (slot) {
    case "s": return jsStringTerm(v as string)
    case "b": return v ? "true" : "false"
    case "n": return num(v as number)
  }
}

interface Row {
  readonly module: string
  readonly fn: string
  readonly args: readonly unknown[]
  readonly slots: readonly Slot[]
  readonly result: Slot
}

/** Strings every equality is probed with: the members themselves, their
 * checker images, the other lone surrogates, a BOM-less twin, the empty
 * string. */
const PROBES = ["\uD800", "\uDC00", "\uD801", "\uDC01", "\uDC02", "\uFFFD", "\uFFFD\uFFFD\uFFFD", "\uFEFFa", "a", "\uFEFFk", "k", "􏿿", "\u{10FFFF}", "a\"b,c", "\uFEFFx", "x", ""]
/** The review rows' probes (escapes.ts): each spelling's value, its checker
 * image, its neighbours. */
const ESCAPE_PROBES = ["\uD800", "\uDC00", "\uFFFD\uFFFD\uFFFD", "x", "😀", "\uD83D", "\uDE00", "\uDE00\uD83D", "q", "\uD806", "\uD806\n", "\xFF\uDB00", "\xFF", "c", "\uDC05", "\uD805", "\uD808", "m", ""]
const range = (n: number): readonly number[] => [...Array(n).keys()]
const on = (module: string, probes: readonly string[] = PROBES) => ({
  n: (fn: string, count: number, result: Slot): readonly Row[] => range(count).map((i) => ({ module, fn, args: [i], slots: ["n"], result })),
  ns: (fn: string, count: number, result: Slot): readonly Row[] => range(count).flatMap((i) => probes.map((s): Row => ({ module, fn, args: [i, s], slots: ["n", "s"], result }))),
})
const input = on(INPUT)
const schema = on(SCHEMA)
const escapes = on(ESCAPES, ESCAPE_PROBES)

const ROWS: readonly Row[] = [
  // literal union
  ...input.n("markText", 8, "s"), ...input.ns("markEq", 7, "b"), ...input.n("markLen", 7, "n"), ...input.n("markIsLow", 7, "b"), ...input.n("markCodeOf", 7, "n"),
  // discriminated union tags
  ...input.n("kindOf", 4, "s"), ...input.ns("kindEq", 4, "b"), ...input.n("shapeValue", 4, "n"),
  // a tag spelled by an `as const` expression
  ...input.n("taggedTag", 2, "s"),
  // records whose field names hold lone surrogates / U+FFFD
  ...input.n("keysZ", 3, "n"), ...input.n("inlineY", 3, "n"),
  ...input.n("crossedN", 2, "n"),
  // a generic call inferred through lone-surrogate-named properties
  ...["\uD800", "\uFFFD", "x"].map((s): Row => ({ module: INPUT, fn: "secondOf", args: [s], slots: ["s"], result: "s" })),
  // Schema initializer text
  ...schema.n("pickTag", 3, "s"), ...schema.ns("pickEq", 3, "b"), ...schema.n("pickValue", 3, "n"),
  // review rows: braced / paired / continued / hex spellings, another file's
  // literals, a template literal type, merged declarations, `ᵤ` in names
  ...escapes.ns("bracedEq", 3, "b"), ...escapes.ns("pairedEq", 3, "b"), ...escapes.ns("continuedEq", 3, "b"),
  ...escapes.ns("nearEq", 3, "b"), ...escapes.ns("templatedEq", 2, "b"),
  ...escapes.n("mergedW", 2, "n"), ...escapes.n("namesU", 2, "n"), ...escapes.n("namesA", 2, "n"), ...escapes.n("namesAu", 2, "b"), ...escapes.n("namesAB", 2, "n"),
]

async function fixture(): Promise<{
  readonly modules: readonly TsirModule[]
  readonly generic: ReadonlySet<string>
  readonly refused: ReadonlyMap<string, readonly string[]>
  readonly diagnostics: readonly { readonly code: string; readonly span: { readonly file: string; readonly line: number } }[]
}> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  const modules = [INPUT, SCHEMA, ESCAPES].map((path) => program.modules.find((m) => m.path === path) as TsirModule)
  const generic = new Set<string>()
  for (const mod of modules) {
    const index = indexProgram(modules)
    for (const f of mod.functions) if (errorTypeOf(f, index.throws(f.id as string)) === "generic") generic.add(`${mod.path}#${f.name}`)
  }
  const refused = new Map(outcomes.filter((o) => o.status === "refused").map((o) => [o.decl.split(":")[1]!, o.codes]))
  return { modules, generic, refused, diagnostics: program.diagnostics as never }
}

const show = (v: unknown): string => JSON.stringify(v)

describe("checker strings keep their exact UTF-16 code units (T-P2-48)", () => {
  it("literal-union members, tags, property names and Schema tags agree with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { modules, generic, refused, diagnostics } = await fixture()
    const exports = new Map<string, Record<string, (...xs: unknown[]) => unknown>>()
    for (const path of [INPUT, SCHEMA, ESCAPES]) exports.set(path, (await import(pathToFileURL(join(REPO, path)).href)) as Record<string, (...xs: unknown[]) => unknown>)
    const guards = ROWS.map((row) => {
      const node = exports.get(row.module)![row.fn]!(...row.args)
      const fn = `${namespacePrefix(row.module)}.${row.fn}`
      const c = `(${fn}${generic.has(`${row.module}#${row.fn}`) ? " (ε := Empty)" : ""}${row.args.map((a, i) => ` ${term(a, row.slots[i]!)}`).join("")})`
      return `-- ${row.fn}(${row.args.map(show).join(", ")}) — Node: ${show(node)}\n#guard (match ${c}.run with | some (.ok v) => decide (v = ${term(node, row.result)}) | _ => false)`
    })
    expect(guards.length).toBe(570)
    const emitted = modules.flatMap((m) => moduleText(m)).join("\n")
    expect(emitted).not.toMatch(/-- TSL-E5/)
    // No lone surrogate reaches the file as U+FFFD: names are ⟪XXXX⟫-quoted
    // (T-P2-46), strings are `ofUnits` (T-P2-47), and a synthesized
    // `decl.name` in a docstring is written `\u{D800}` (T-P2-50):
    // the members of the 16 enums that have one. No name has one (T-P6-279).
    const lines = emitted.split("\n")
    expect(lines.filter((l) => !isWellFormedUtf16(l))).toEqual([])
    expect(lines.filter((l) => l.startsWith("/-- `") && l.includes("\\u{D")).length).toBe(16)
    const result = await lean(`${HEADER(modules)}\n${emitted}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    // What no literal of the source spells stays refused, located.
    expect([...refused].filter(([id]) => id.startsWith(DIR)).sort()).toEqual([
      [`${INPUT}#Mapped`, ["TSL-E100"]],
      [`${INPUT}#Spliced`, ["TSL-E100"]],
      [`${INPUT}#mappedOk`, ["TSL-E100"]],
      [`${INPUT}#splicedLen`, ["TSL-E100"]],
    ])
    const located = diagnostics.filter((d) => d.span.file === INPUT).map((d) => [d.code, d.span.line]).sort()
    expect(located).toEqual([["TSL-E100", 82], ["TSL-E100", 83], ["TSL-E100", 84], ["TSL-E100", 85]])
  })

  it("declaration names are injective: `ᵤ` and escape-looking text are escaped, every UTF-16 unit is its own escape", () => {
    const names = ["A", "a_b", "a-b", "aᵤ002Db", "ᵤ0041", "ᵤ1D640041", "ᵤ", "\uD83D\uDE00", "\uDE00\uD83D", "\uD83D", "\uDE00", "\uFFFD", "\uFFFD\uFFFD\uFFFD", "Shape\uD801", "Shape\uDC01", "𐀀", "\uD800\uDC01", ""]
    const spelled = names.map((n) => declName(`t:m.ts#${n}`, "record"))
    expect(new Set(spelled).size).toBe(names.length)
    expect(declName("t:m.ts#ᵤ0041")).toBe("Record_ᵤ1D640041")
    expect(declName("t:m.ts#😀", "enum")).toBe("Enum_ᵤD83DᵤDE00")
    for (const name of spelled) expect(name).toMatch(/^Record_(?:[A-Za-z0-9_]|ᵤ[0-9A-F]{4})*$/)
  })
})
