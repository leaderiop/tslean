import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { encodeValue, fromJson, toJson } from "@ts-lean/tsir"
import { extractProgram } from "../../front/src/extract.ts"
import { errorTypeName, throwingFunctions } from "../src/funs.ts"
import { namespacePrefix } from "../src/layout.ts"
import { docCommentText, isWellFormedUtf16, jsStringTerm, leanStringLiteral } from "../src/print.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P2-47: a string literal is emitted as the exact UTF-16 code units
 * JavaScript gives it. Before, every literal was a Lean string literal, where
 * a lone surrogate became U+FFFD: `s === "\uD800"` was true in Node and false
 * in Lean, `throw "\uD800x"` threw `"�x"` — silently. Literal TYPES the
 * checker API reports with U+FFFD (its image of a lone surrogate) are taken
 * from the literal's own node when typed there, and refused otherwise. Real
 * Lean against FRESH Node runs. */

const DIR = "packages/translate/test/fixtures/lone-surrogate-literals"
const REL = `${DIR}/input.ts`

type Slot = "s" | "b" | "n" | "set"

const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`

function term(v: unknown, slot: Slot): string {
  switch (slot) {
    case "s": return jsStringTerm(v as string)
    case "b": return v ? "true" : "false"
    case "n": return num(v as number)
    case "set": return `(TsLean.JsSet.ofValues [${(v as readonly string[]).map((k) => `TsLean.JsKey.str ${jsStringTerm(k)}`).join(", ")}])`
  }
}

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  readonly slots: readonly Slot[]
  readonly result: Slot
}

/** Strings every comparison is probed with: lone high/low surrogates, a
 * well-formed pair, U+FFFD itself, NUL, BOM, a combining sequence and its
 * precomposed form, an astral character, the empty string. */
const PROBES = ["\uD800", "\uDC00", "\uDBFF", "𐀀", "�", "\u0000", "﻿", "é", "é", "\u{1F600}", "\uD83D", "", "x"]
const unary = (fn: string, result: Slot): readonly Row[] => PROBES.map((s) => ({ fn, args: [s], slots: ["s"], result }))
const nullary = (fn: string, result: Slot): Row => ({ fn, args: [], slots: [], result })

const ROWS: readonly Row[] = [
  ...unary("eqHigh", "b"), ...unary("eqLow", "b"), ...unary("eqFffd", "b"), ...unary("bom", "b"), ...unary("combining", "b"),
  ...unary("switchLone", "n"), ...unary("concatHigh", "s"),
  nullary("eqPairHalves", "b"), nullary("lenMixed", "n"), nullary("lenAstral", "n"), nullary("lenAstralSource", "n"),
  nullary("reversedPair", "s"), nullary("nul", "s"), nullary("controls", "s"),
  nullary("bomLead", "s"), nullary("bomAfterLone", "s"), ...unary("template", "s"),
  ...[["\uD800"], ["�"], ["\uDC00", "𐀀"], []].map((keys): Row => ({ fn: "hasKey", args: [new Set(keys)], slots: ["set"], result: "b" })),
]

async function fixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string>; readonly refused: ReadonlyMap<string, readonly string[]> }> {
  const { program, outcomes } = await extractProgram(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  const decls = new Map(mod.types.map((d) => [d.id as string, d]))
  const throwers = throwingFunctions(mod)
  const refused = new Map(outcomes.filter((o) => o.decl.includes(`${REL}#`) && o.status === "refused").map((o) => [o.decl.split("#")[1]!, o.codes]))
  return { mod, refused, generic: new Set(mod.functions.filter((f) => errorTypeName(f, decls, throwers) === null).map((f) => f.name)) }
}

const show = (v: unknown): string => JSON.stringify(v instanceof Set ? [...v] : v)

describe("string literals keep their exact UTF-16 code units (T-P2-47)", () => {
  it("every comparison, length, concatenation, switch, throw and set key agrees with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { mod, generic, refused } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...xs: unknown[]) => unknown>
    const call = (fn: string, args: readonly string[]): string => `(${fn}${generic.has(fn) ? " (ε := Empty)" : ""}${args.map((a) => ` ${a}`).join("")})`
    const guards = ROWS.map((row) => {
      const node = exports[row.fn]!(...row.args)
      const c = call(row.fn, row.args.map((a, i) => term(row.slots[i] === "s" ? a : row.slots[i] === "set" ? [...(a as Set<string>)] : a, row.slots[i]!)))
      return `-- ${row.fn}(${row.args.map(show).join(", ")}) — Node: ${show(node)}\n#guard (match ${c}.run with | some (.ok v) => decide (v = ${term(node, row.result)}) | _ => false)`
    })
    // The thrown value against the DRT's capture of Node's throw (`encodeValue`
    // with no type guidance, then its canonical JSON): `{"utf16":[55296,120]}`.
    let captured: unknown
    try { exports.throwLone!(1) } catch (e) { captured = toJson(encodeValue(e, null)) }
    expect(captured).toEqual({ utf16: [0xd800, 0x78] })
    guards.push(`-- throwLone(1) — Node throws ${JSON.stringify(captured)}\n#guard (match (throwLone (TsLean.JsNum.int 1)).run with | some (.error (.thrown v)) => (TsLean.TslValue.toJson v).compress == ${leanStringLiteral(JSON.stringify(captured))} | _ => false)`)
    guards.push(`#guard (match (throwLone (TsLean.JsNum.int 0)).run with | some (.ok v) => decide (v = ${num(exports.throwLone!(0) as number)}) | _ => false)`)
    // Map keys: the emitted literal terms as `JsMap` keys (a `Map` method is an
    // opaque external in the translator, so the rows run the library directly).
    const m = new Map([["\uDC00", 1], ["\uD800", 2], ["�", 3]])
    const lm = `(TsLean.JsMap.ofEntries [${[...m].map(([k, v]) => `(TsLean.JsKey.str ${jsStringTerm(k)}, ${v})`).join(", ")}] : TsLean.JsMap Nat)`
    guards.push(`-- new Map(…).size — Node: ${m.size}\n#guard decide (TsLean.JsMap.size ${lm} = ${num(m.size)})`)
    for (const k of ["\uDC00", "\uD800", "�", "\uDBFF"]) {
      guards.push(`-- map.get(${show(k)}) — Node: ${show(m.get(k))}\n#guard (TsLean.JsMap.get ${lm} (TsLean.JsKey.str ${jsStringTerm(k)})) == ${m.get(k) === undefined ? "none" : `some ${m.get(k)}`}`)
    }
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- TSL-E5/)
    expect(guards.length).toBeGreaterThanOrEqual(124)
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    // Only the two genuine U+FFFD literals (`eqFffd`, `switchLone`) reach a
    // Lean string literal as U+FFFD; a lone surrogate never does.
    expect(emitted.match(/�/g)?.length).toBe(2)
    expect(isWellFormedUtf16(emitted)).toBe(true)
    // A literal union and a tagged union whose members the checker reports
    // only as U+FFFD are refused (loud), never emitted with the wrong units.
    for (const name of ["Mark", "markIs", "markOf", "Shape", "kindOf", "isOdd"]) expect(refused.get(name), name).toEqual(["TSL-E103"])
    expect([...refused.keys()].sort()).toEqual(["Mark", "Shape", "isOdd", "kindOf", "markIs", "markOf"])
  })

  it("keeps every well-formed literal's text, spells lone surrogates as units", () => {
    expect(jsStringTerm("plain")).toBe(`(TsLean.JsString.ofUtf16 "plain")`)
    expect(jsStringTerm("\u{1F600}�")).toBe(`(TsLean.JsString.ofUtf16 "\u{1F600}�")`)
    expect(jsStringTerm("\b\f\u0000")).toBe(`(TsLean.JsString.ofUtf16 "\\x08\\x0c\\x00")`)
    expect(jsStringTerm("\uD800x")).toBe("(TsLean.JsString.ofUnits #[0xD800, 0x0078])")
    expect(jsStringTerm("\uDE00\uD83D")).toBe("(TsLean.JsString.ofUnits #[0xDE00, 0xD83D])")
    expect(() => leanStringLiteral("a\uDC00")).toThrow(/ts-lean internal error/)
    expect(docCommentText("a\uD800-/b/-")).toBe("a\\u{D800}- /b/ -")
  })

  it("serializes a lone-surrogate string to its UTF-16 units, astral characters as their pair (the T-P4-02 residual)", () => {
    const s = "\uD800\u{1F600}x"
    const json = toJson({ k: "str", value: s })
    expect(json).toEqual({ utf16: [0xd800, 0xd83d, 0xde00, 0x78] })
    expect(fromJson(json)).toEqual({ k: "utf16", units: [0xd800, 0xd83d, 0xde00, 0x78] })
  })
})
