import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { stringTerm as units } from "./support/scalar-terms.ts"
import { throwGuard } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-99: `s.trim()`, `s.trimStart()` and `s.trimEnd()` are the call forms `String.trim`, `String.trimStart` and
 * `String.trimEnd` (ECMA-262 §22.1.3.32 to .34), emitted as `TsLean.JsString.trim`, `trimStart` and `trimEnd` where the
 * call was an opaque external that may throw anything. Each row runs the fixture function in Node (this process imports
 * the fixture) and becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/string-trim"
const REL = `${DIR}/input.ts`

/** WhiteSpace (ECMA-262 §12.2: tab, VT, FF, U+FEFF and every `Space_Separator`) and LineTerminator (§12.3), one by one. */
const WHITE = [
  0x09, 0x0b, 0x0c, 0xfeff,
  0x20, 0xa0, 0x1680, 0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200a, 0x202f, 0x205f, 0x3000,
  0x0a, 0x0d, 0x2028, 0x2029,
]
/** Code units that are not white space: the neighbours of each range, U+0085 (NEL), U+180E and the zero-width characters. */
const NOT_WHITE = [0x00, 0x08, 0x0e, 0x1f, 0x21, 0x85, 0x9f, 0xa1, 0x167f, 0x1681, 0x180e, 0x1fff, 0x200b, 0x200c, 0x200d, 0x2027, 0x202a, 0x202e, 0x2030, 0x205e, 0x2060, 0x2fff, 0x3001, 0xfefe, 0xff00]

const at = (unit: number): string => {
  const c = String.fromCharCode(unit)
  return `${c}${c}a${c}b${c}`
}
const STRINGS = [
  ...WHITE.map(at),
  ...NOT_WHITE.map(at),
  "",
  "ab",
  " ",
  String.fromCharCode(...WHITE),
  `${String.fromCharCode(...WHITE)}x${String.fromCharCode(...WHITE)}`,
  " ​ ",
  "\uD800",
  "\uDC00",
  " \uD83D ",
  "\uDE00 \uD83D\t",
  " \u{1F600} \u{1F600} ",
]

interface Row {
  readonly fn: string
  readonly args: readonly (string | undefined)[]
}
const MEMBERS = ["trimmed", "trimmedStart", "trimmedEnd"] as const
const ROWS: readonly Row[] = [
  ...MEMBERS.flatMap((fn) => STRINGS.map((s) => ({ fn, args: [s] }))),
  { fn: "literal", args: [] },
  ...[undefined, "", " x\n"].map((s) => ({ fn: "optional", args: [s] })),
  { fn: "nonEmpty", args: [" x "] },
]

const shown = (v: unknown): string => (v === undefined ? "undefined" : JSON.stringify(v).replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`))

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

/** Every `libCall` / `extCall` node of a function, in order. */
function callsOf(mod: TsirModule, name: string): TsirExpr[] {
  const found: TsirExpr[] = []
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return void node.forEach(walk)
    if (typeof node !== "object" || node === null) return
    const k = (node as { k?: unknown }).k
    if (k === "libCall" || k === "extCall") found.push(node as TsirExpr)
    Object.values(node).forEach(walk)
  }
  walk(mod.functions.find((f) => f.name === name)!.body)
  return found
}

type Fn = (...args: unknown[]) => unknown

/** A function that throws nothing is generic in its error type `ε`. */
function guardFor(row: Row, node: unknown, mod: TsirModule): string {
  const optional = row.fn === "optional"
  const value = (s: unknown): string => (!optional ? units(s as string) : s === undefined ? "none" : `(some ${units(s as string)})`)
  const generic = mod.functions.find((f) => f.name === row.fn)!.throws === null
  const call = `(${row.fn}${generic ? " (ε := Empty)" : ""} ${row.args.map(value).join(" ")})`
  return `-- ${row.fn}(${row.args.map(shown).join(", ")}) — Node: ${shown(node)}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${value(node)}) | _ => false)`
}

describe("`trim`, `trimStart` and `trimEnd` are their own rows, in the real Lean compiler against fresh Node runs (T-P6-99)", () => {
  it("the front end records the form of each member; nothing stays an external, and the one throw of `nonEmpty` is its own error", async () => {
    const mod = await fixture()
    for (const [fn, member] of [["trimmed", "trim"], ["trimmedStart", "trimStart"], ["trimmedEnd", "trimEnd"], ["literal", "trim"], ["optional", "trim"]] as const) {
      expect(callsOf(mod, fn).map((c) => (c.k === "libCall" ? [c.model, c.form] : [c.k])), fn).toEqual([[`lib:es/String#prototype.${member}`, `String.${member}`]])
    }
    const emitted = moduleText(mod).join("\n")
    for (const member of ["trim", "trimStart", "trimEnd"]) expect(emitted).toMatch(new RegExp(`TsLean\\.JsString\\.${member} s\\b`))
    expect(emitted).not.toContain("ext_es_String_prototype_trim")
    expect(mod.functions.filter((f) => f.throws !== null).map((f) => f.name)).toEqual(["nonEmpty"])
  })

  it("the white space of the rows is the running engine's, code unit by code unit", () => {
    const engine = Array.from({ length: 0x10000 }, (_, u) => u).filter((u) => String.fromCharCode(u).trim() === "")
    expect(engine).toEqual([...WHITE].sort((a, b) => a - b))
    for (const u of NOT_WHITE) expect(at(u).trim(), u.toString(16)).toBe(at(u))
  })

  it("every row agrees with Node", { timeout: 900000 }, async () => {
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const mod = await fixture()
    const emitted = moduleText(mod).join("\n")
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), mod))
    // A blank text throws in both.
    expect(() => exports.nonEmpty!(" ﻿")).toThrow("blank (2)")
    guards.push(throwGuard(`nonEmpty ${units(" \ufeff")}`, new Error("blank (2)"), mod.functions.find((f) => f.name === "nonEmpty")!.throws, mod))
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`, { name: "StringTrimProbe" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that takes U+200B for white space is rejected by the same probe", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const wrong = guardFor({ fn: "trimmed", args: ["​a"] }, "a", mod)
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${wrong}\n`, { name: "StringTrimControl" })
    expectRejected(result, FALSE_GUARD)
  })
})
