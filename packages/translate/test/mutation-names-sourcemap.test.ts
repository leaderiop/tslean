import { describe, expect, it } from "vitest"
import type { SourceSpan } from "@ts-lean/tsir"
import type { Translation } from "../src/index.ts"
import { buildSourceMap, leanToTs, renderSourceMap, summarize, tsToLean, verifySourceMap } from "../src/sourcemap.ts"
import type { ModuleSourceMap, RefusedEntry, SourceMapEntry } from "../src/sourcemap.ts"
import { positionOf } from "../src/sourcemap.ts"

/** In-process coverage of the source maps (`src/sourcemap.ts`, T-P2-08, EL-COMP-004) for the Stryker run (T-P2-75).
 * `sourcemap.test.ts` checks the corpus round trip; this file states each rule of the module on hand-built maps and
 * outcomes, with the exact problem and error texts:
 * - a map is built from the outcomes of its module only, entries sorted by Lean name, refusals by id, reporter, line;
 * - the lookups (forward by Lean name; reverse to the innermost span holding a UTF-16 offset, ties to the first entry);
 * - the totals; TypeScript's line-break rules for line and column;
 * - every problem `verifySourceMap` reports, one rule at a time. */

const MOD = "m.ts"
const PREFIX = "R.M"
// The TS source of module m.ts and the Lean text of R.M.
const SOURCE = ["export const k = 1", "export function f(x) {", "  return x", "}", "const g = (y) => y", ""].join("\n")
const OTHER = "export const z = 2\n"
const LEAN = ["namespace R.M", "def k : Int := 1", "def f (x : Int) : Int := x", "-- TSL-E501: refused here", "def g := 0", "end R.M"].join("\n")
const spanOf = (needle: string, endNeedle: string, file = MOD, text = SOURCE): SourceSpan => {
  const start = text.indexOf(needle)
  const end = text.indexOf(endNeedle, start) + endNeedle.length
  return { file, start, end, ...positionOf(text, start) }
}
const K = spanOf("export const k", "1")
const F = spanOf("export function f", "}")
const G = spanOf("(y) =>", "y\n")
const entry = (lean: string, kind: SourceMapEntry["kind"], tsirId: string, leanLine: number, ts: SourceSpan | null): SourceMapEntry => ({
  lean,
  kind,
  tsirId,
  leanLine,
  ts,
  spanSource: ts === null ? null : "tsir",
})
const kEntry = entry("R.M.k", "constant", "v:m.ts#k", 2, K)
const fEntry = entry("R.M.f", "function", "v:m.ts#f", 3, F)
const gEntry = entry("R.M.g", "function", "v:m.ts#g", 5, G)
const map = (entries: readonly SourceMapEntry[], refused: readonly RefusedEntry[] = []): ModuleSourceMap => ({ version: "tsl-map/1", module: MOD, entries, refused })
const ENV = { prefix: PREFIX, leanFile: LEAN, readSource: (file: string) => (file === MOD ? SOURCE : file === "o.ts" ? OTHER : undefined) }
const verify = (m: ModuleSourceMap, env = ENV): string[] => verifySourceMap(m, env)

describe("verifySourceMap: a faithful map has no problem", () => {
  it("functions, a constant, an arrow function bound by const, a span-less type, a translator and a front refusal", () => {
    const type = entry("R.M.Record_T", "type", "t:m.ts#T", 1, null)
    const refused: RefusedEntry[] = [
      { tsirId: "v:m.ts#h", reporter: "translator", codes: ["TSL-E501"], ts: K, leanLine: 4 },
      { tsirId: null, reporter: "translator", codes: ["TSL-E501"], ts: null, leanLine: 4 },
      { tsirId: "v:m.ts#z", reporter: "front", codes: ["TSL-E101"], ts: spanOf("export const z", "2", "o.ts", OTHER) },
    ]
    // The type's line does not declare it: a type's line is checked like any entry's, so it gets one problem only.
    expect(verify(map([kEntry, fEntry, gEntry], refused))).toEqual([])
    expect(verify(map([type]))).toEqual(["R.M.Record_T: Lean line 1 does not declare it"])
  })

  it("accepts every declaration keyword and leading blanks before it", () => {
    for (const keyword of ["def", "structure", "abbrev", "opaque", "inductive"]) {
      const lean = `namespace R.M\n  ${keyword} k : Int := 1`
      expect(verify(map([kEntry]), { ...ENV, leanFile: lean }), keyword).toEqual([])
    }
    expect(verify(map([kEntry]), { ...ENV, leanFile: "namespace R.M\ntheorem k : True := trivial" })).toEqual(["R.M.k: Lean line 2 does not declare it"])
    expect(verify(map([kEntry]), { ...ENV, leanFile: "namespace R.M\nx def k : Int := 1" })).toEqual(["R.M.k: Lean line 2 does not declare it"])
    expect(verify(map([kEntry]), { ...ENV, leanFile: "namespace R.M\ndefk : Int := 1" })).toEqual(["R.M.k: Lean line 2 does not declare it"])
  })

  it("the declared name must end where the entry's name ends", () => {
    for (const longer of ["k2", "k'", "k.x", "k«", "k»", "kk"]) {
      expect(verify(map([kEntry]), { ...ENV, leanFile: `namespace R.M\ndef ${longer} : Int := 1` }), longer).toEqual(["R.M.k: Lean line 2 does not declare it"])
    }
    expect(verify(map([kEntry]), { ...ENV, leanFile: "namespace R.M\ndef k(x : Int) := 1" })).toEqual([])
  })

  it("matches the short name literally, regular-expression characters included", () => {
    const dotted = entry("R.M.«a.b»", "constant", "v:m.ts#k", 2, K)
    expect(verify(map([dotted]), { ...ENV, leanFile: "namespace R.M\ndef «a.b» : Int := 1" })).toEqual([])
    expect(verify(map([dotted]), { ...ENV, leanFile: "namespace R.M\ndef «aXb» : Int := 1" })).toEqual(["R.M.«a.b»: Lean line 2 does not declare it"])
  })
})

describe("verifySourceMap: entry problems", () => {
  it("a repeated Lean name is a duplicate entry (and its forward lookup finds the first one)", () => {
    const again = { ...fEntry, ts: { ...F } }
    expect(verify(map([fEntry, again]))).toEqual(["R.M.f: duplicate entry", "R.M.f: forward lookup disagrees"])
  })

  it("an entry outside the module's namespace, a name that only starts like the prefix included", () => {
    expect(verify(map([{ ...kEntry, lean: "Q.M.k" }]))).toEqual(["Q.M.k: not under namespace R.M"])
    expect(verify(map([{ ...kEntry, lean: "R.Mk" }]))).toEqual(["R.Mk: not under namespace R.M", "R.Mk: Lean line 2 does not declare it"])
  })

  it("a Lean line past the end of the text, or the line before the right one", () => {
    expect(verify(map([{ ...kEntry, leanLine: 99 }]))).toEqual(["R.M.k: Lean line 99 does not declare it"])
    expect(verify(map([{ ...kEntry, leanLine: 1 }]))).toEqual(["R.M.k: Lean line 1 does not declare it"])
    expect(verify(map([{ ...kEntry, leanLine: 0 }]))).toEqual(["R.M.k: Lean line 0 does not declare it"])
  })

  it("a function or a constant without a TS span; a type without one is fine", () => {
    expect(verify(map([{ ...fEntry, ts: null }]))).toEqual(["R.M.f: function has no TS span"])
    expect(verify(map([{ ...kEntry, ts: null }]))).toEqual(["R.M.k: constant has no TS span"])
    const lean = `${LEAN}\nstructure Record_T where`
    expect(verify(map([entry("R.M.Record_T", "type", "t:m.ts#T", 7, null)]), { ...ENV, leanFile: lean })).toEqual([])
  })

  it("a span in another file than the module", () => {
    const z = spanOf("export const z", "2", "o.ts", OTHER)
    expect(verify(map([{ ...kEntry, tsirId: "v:m.ts#z", ts: z }]))).toEqual(["R.M.k: span file o.ts is not the module m.ts"])
  })

  it("a span whose source is not found stops the entry's checks there", () => {
    expect(verify(map([kEntry]), { ...ENV, readSource: () => undefined })).toEqual(["R.M.k: TS source m.ts not found"])
  })

  it("a span outside its source: negative start, empty or inverted, past the end", () => {
    const n = SOURCE.length
    expect(verify(map([{ ...kEntry, ts: { ...K, start: -1 } }]))).toEqual([`R.M.k: span [-1, ${K.end}) outside m.ts (${n} UTF-16 units)`])
    expect(verify(map([{ ...kEntry, ts: { ...K, end: K.start } }]))).toEqual([`R.M.k: span [${K.start}, ${K.start}) outside m.ts (${n} UTF-16 units)`])
    expect(verify(map([{ ...kEntry, ts: { ...K, end: n + 1 } }]))).toEqual([`R.M.k: span [${K.start}, ${n + 1}) outside m.ts (${n} UTF-16 units)`])
    // The span may end at the very end of the source, and start at offset 0.
    expect(verify(map([{ ...kEntry, ts: { ...K, end: n } }]))).toEqual([])
    expect(K.start).toBe(0)
  })

  it("a line or column that disagrees with the offset", () => {
    expect(verify(map([{ ...fEntry, ts: { ...F, line: 1 } }]))).toEqual([`R.M.f: span says 1:${F.column} but offset ${F.start} is ${F.line}:${F.column}`])
    expect(verify(map([{ ...fEntry, ts: { ...F, column: 2 } }]))).toEqual([`R.M.f: span says ${F.line}:2 but offset ${F.start} is ${F.line}:${F.column}`])
  })

  it("the span's text must name the declaration's TS identifier as a whole word", () => {
    expect(verify(map([{ ...kEntry, tsirId: "v:m.ts#x" }]))).toEqual(["R.M.k: span text does not mention `x`"])
    // `export` contains `xp`, but not as a word.
    expect(verify(map([{ ...kEntry, tsirId: "v:m.ts#xp" }]))).toEqual(["R.M.k: span text does not mention `xp`"])
    expect(verify(map([{ ...kEntry, tsirId: "v:m.ts#expor" }]))).toEqual(["R.M.k: span text does not mention `expor`"])
    expect(verify(map([{ ...kEntry, tsirId: "v:m.ts#xport" }]))).toEqual(["R.M.k: span text does not mention `xport`"])
    // A generic instance's id (`f<number>`) names `f`.
    expect(verify(map([{ ...fEntry, tsirId: "v:m.ts#f<number>" }]))).toEqual([])
    // `$` is an identifier character: `$k` does not mention `k`, and `k$` does not either.
    const dollar = "export const $k$ = 1\n"
    const span = spanOf("export const", "1", MOD, dollar)
    expect(verify(map([{ ...kEntry, ts: span }]), { ...ENV, readSource: () => dollar })).toEqual(["R.M.k: span text does not mention `k`"])
    for (const text of ["export const $k = 1\n", "export const k$ = 1\n", "export const _k = 1\n", "export const k_ = 1\n"]) {
      const s = spanOf("export const", "1", MOD, text)
      expect(verify(map([{ ...kEntry, ts: s }]), { ...ENV, readSource: () => text }), text).toEqual(["R.M.k: span text does not mention `k`"])
    }
  })

  it("a monomorphized instance's span (its generic's node) is checked against its generic's name, `instanceOf` (T-P4-17)", () => {
    // `f__num` is an instance of `f`: its span is `f`'s declaration, which never spells `f__num`.
    const instance: SourceMapEntry = { ...fEntry, tsirId: "v:m.ts#f__num", instanceOf: "f" }
    expect(verify(map([instance]))).toEqual([])
    // Without the link the instance name is looked for, and is not there (check-step 79 on the T-P0-74 branch).
    const { instanceOf: _dropped, ...unlinked } = instance
    expect(verify(map([unlinked]))).toEqual(["R.M.f: span text does not mention `f__num`"])
    // The link names the generic to look for: a generic the span does not mention fails, whole word only.
    expect(verify(map([{ ...instance, instanceOf: "g" }]))).toEqual(["R.M.f: span text does not mention `g`"])
    expect(verify(map([{ ...instance, instanceOf: "fu" }]))).toEqual(["R.M.f: span text does not mention `fu`"])
    // A plain function whose span does not mention its own name still fails.
    expect(verify(map([{ ...fEntry, tsirId: "v:m.ts#h" }]))).toEqual(["R.M.f: span text does not mention `h`"])
  })

  it("an arrow function's span: the name before it on the span's first line counts, a name on an earlier line does not", () => {
    expect(verify(map([gEntry]))).toEqual([])
    const split = "const g =\n  (y) => y\n"
    const span = spanOf("(y)", "y\n", MOD, split)
    expect(verify(map([{ ...gEntry, ts: span }]), { ...ENV, readSource: () => split })).toEqual(["R.M.g: span text does not mention `g`"])
    // The name in the span text only, not before it on the line, with the regular-expression characters of the name literal.
    const own = "  let v = 1; g(1)\n"
    const inner = spanOf("g(1", ")", MOD, own)
    expect(verify(map([{ ...gEntry, ts: inner }]), { ...ENV, readSource: () => own })).toEqual([])
    expect(verify(map([{ ...gEntry, tsirId: "v:m.ts#g.", ts: inner }]), { ...ENV, readSource: () => own })).toEqual(["R.M.g: span text does not mention `g.`"])
  })

  it("a type the source declares by name is spanned at a text naming it; a synthesized type is exempt (T-P0-27)", () => {
    const source = "export interface Point { readonly x: number }\nexport function f(p: { readonly a: number }) { return p }\n"
    const lean = "namespace R.M\nstructure Point where\nstructure «RecordA-1» where\nend R.M"
    const env = { ...ENV, leanFile: lean, readSource: () => source }
    const statement = spanOf("export interface Point", "}", MOD, source)
    const site = spanOf("{ readonly a", "}", MOD, source)
    const point = entry("R.M.Point", "type", "t:m.ts#Point", 2, statement)
    const synthesized = entry("R.M.«RecordA-1»", "type", "t:m.ts#RecordA-1", 3, site)
    expect(verify(map([point, synthesized]), env)).toEqual([])
    // A declared type spanned elsewhere is a problem; so is a synthesized-looking name the source does declare.
    expect(verify(map([{ ...point, ts: site }]), env)).toEqual(["R.M.Point: span text does not mention `Point`"])
    for (const keyword of ["type", "enum", "class"]) {
      const declares = `${source}export ${keyword} RecordA-1 {}\n`
      expect(verify(map([synthesized]), { ...env, readSource: () => declares }), keyword).toEqual(["R.M.«RecordA-1»: span text does not mention `RecordA-1`"])
    }
    // A declaration of the name is the whole name after the keyword and blanks, never a longer name, a name's tail or a
    // property access: those names are synthesized, so a site that does not spell them is fine.
    const withAccess = `${source}const v = x.type Foo\n`
    for (const name of ["Poin", "oint", "Foo"]) {
      expect(verify(map([{ ...point, tsirId: `t:m.ts#${name}`, ts: site }]), { ...env, readSource: () => withAccess }), name).toEqual([])
    }
  })

  it("a reverse lookup that finds a smaller span of another entry not inside this one", () => {
    // `x` is the smallest span holding F's start? No: a span starting before F and ending inside it.
    const straddle = entry("R.M.k", "constant", "v:m.ts#k", 2, { file: MOD, start: F.start - 3, end: F.start + 5, ...positionOf(SOURCE, F.start - 3) })
    const problems = verify(map([straddle, fEntry]), { ...ENV, readSource: () => SOURCE })
    expect(problems).toContain("R.M.f: reverse lookup at its own start finds R.M.k")
    // A smaller span inside the entry's own span starting at the same offset is fine.
    const inside = entry("R.M.k", "constant", "v:m.ts#k", 2, { file: MOD, start: F.start, end: F.start + 8, ...positionOf(SOURCE, F.start) })
    const fine = verify(map([inside, fEntry]))
    expect(fine.filter((p) => p.startsWith("R.M.f"))).toEqual([])
    // The same span on an earlier entry: the reverse lookup finds that one, which is inside (equal to) the span.
    const same = entry("R.M.k", "constant", "v:m.ts#k", 2, F)
    expect(verify(map([same, fEntry])).filter((p) => p.startsWith("R.M.f"))).toEqual([])
  })
})

describe("verifySourceMap: refusal problems", () => {
  const translator = (patch: Partial<RefusedEntry>): RefusedEntry => ({ tsirId: "v:m.ts#h", reporter: "translator", codes: ["TSL-E501"], ts: K, leanLine: 4, ...patch })

  it("a translator refusal whose Lean line does not hold its first code, or is past the end", () => {
    expect(verify(map([], [translator({ leanLine: 2 })]))).toEqual(["refused v:m.ts#h: Lean line 2 does not hold TSL-E501"])
    expect(verify(map([], [translator({ leanLine: 99 })]))).toEqual(["refused v:m.ts#h: Lean line 99 does not hold TSL-E501"])
    // A line past the end holds no text at all, whatever the code.
    expect(verify(map([], [translator({ codes: ["here"], leanLine: 99 })]))).toEqual(["refused v:m.ts#h: Lean line 99 does not hold here"])
    expect(verify(map([], [translator({ tsirId: null, ts: null, leanLine: 2 })]))).toEqual(["refused <none>: Lean line 2 does not hold TSL-E501"])
    expect(verify(map([], [translator({ codes: ["TSL-E599", "TSL-E501"] })]))).toEqual(["refused v:m.ts#h: Lean line 4 does not hold TSL-E599"])
    // The line is checked only for a translator refusal that has one.
    const { leanLine: _line, ...withoutLine } = translator({})
    expect(verify(map([], [withoutLine]))).toEqual([])
    expect(verify(map([], [{ ...translator({ leanLine: 2 }), reporter: "front" }]))).toEqual([])
  })

  it("a refusal without a code", () => {
    expect(verify(map([], [translator({ codes: [] })]))).toEqual(["refused v:m.ts#h: no code"])
    expect(verify(map([], [translator({ tsirId: null, ts: null, codes: [] })]))).toEqual(["refused <none>: no code"])
  })

  it("a refusal of a declaration without a span; one outside any declaration may have none", () => {
    expect(verify(map([], [translator({ ts: null })]))).toEqual(["refused v:m.ts#h: no TS span"])
    expect(verify(map([], [{ tsirId: "v:m.ts#z", reporter: "front", codes: ["TSL-E101"], ts: null }]))).toEqual(["refused v:m.ts#z: no TS span"])
    expect(verify(map([], [translator({ tsirId: null, ts: null })]))).toEqual([])
  })

  it("a refusal span outside its source, empty, or in a file not found", () => {
    const n = SOURCE.length
    expect(verify(map([], [translator({ ts: { ...K, end: n + 1 } })]))).toEqual(["refused v:m.ts#h: span outside m.ts"])
    expect(verify(map([], [translator({ ts: { ...K, end: n } })]))).toEqual([])
    expect(verify(map([], [translator({ ts: { ...K, end: K.start } })]))).toEqual(["refused v:m.ts#h: span outside m.ts"])
    expect(verify(map([], [translator({ ts: { ...K, file: "x.ts" } })]))).toEqual(["refused v:m.ts#h: span outside x.ts"])
  })

  it("a refusal span whose line or column disagrees with its offset", () => {
    expect(verify(map([], [translator({ ts: F })]))).toEqual([])
    expect(verify(map([], [translator({ ts: { ...F, line: 1 } })]))).toEqual(["refused v:m.ts#h: span line/column disagree with the offset"])
    expect(verify(map([], [translator({ ts: { ...F, column: 9 } })]))).toEqual(["refused v:m.ts#h: span line/column disagree with the offset"])
  })

  it("reports problems in order: entries first, then refusals in map order", () => {
    const problems = verify(map([{ ...fEntry, ts: null }, { ...kEntry, lean: "Q.k", leanLine: 1 }], [translator({ codes: [] }), translator({ tsirId: "v:m.ts#i", ts: null })]))
    expect(problems).toEqual([
      "R.M.f: function has no TS span",
      "Q.k: not under namespace R.M",
      "Q.k: Lean line 1 does not declare it",
      "refused v:m.ts#h: no code",
      "refused v:m.ts#i: no TS span",
    ])
  })
})

describe("lookups", () => {
  it("leanToTs: the entry's span, null for an unknown name or a span-less entry", () => {
    const m = map([kEntry, entry("R.M.Record_T", "type", "t:m.ts#T", 1, null)])
    expect(leanToTs(m, "R.M.k")).toBe(K)
    expect(leanToTs(m, "R.M.Record_T")).toBeNull()
    expect(leanToTs(m, "R.M.nope")).toBeNull()
  })

  it("tsToLean: the span holds [start, end) of its own file only", () => {
    const m = map([fEntry])
    expect(tsToLean(m, MOD, F.start)?.lean).toBe("R.M.f")
    expect(tsToLean(m, MOD, F.end - 1)?.lean).toBe("R.M.f")
    expect(tsToLean(m, MOD, F.end)).toBeUndefined()
    expect(tsToLean(m, MOD, F.start - 1)).toBeUndefined()
    expect(tsToLean(m, "o.ts", F.start)).toBeUndefined()
    expect(tsToLean(map([{ ...fEntry, ts: null }]), MOD, F.start)).toBeUndefined()
  })

  it("tsToLean: the innermost span wins in either order; equal sizes go to the first entry", () => {
    const outer = entry("R.M.a", "function", "v:m.ts#a", 1, { file: MOD, start: 0, end: 50, line: 1, column: 1 })
    const inner = entry("R.M.b", "function", "v:m.ts#b", 1, { file: MOD, start: 10, end: 20, line: 1, column: 11 })
    expect(tsToLean(map([outer, inner]), MOD, 15)?.lean).toBe("R.M.b")
    expect(tsToLean(map([inner, outer]), MOD, 15)?.lean).toBe("R.M.b")
    expect(tsToLean(map([outer, inner]), MOD, 25)?.lean).toBe("R.M.a")
    // Sizes are compared, not positions: a later, smaller span far from the start still wins.
    const late = entry("R.M.d", "function", "v:m.ts#d", 1, { file: MOD, start: 30, end: 40, line: 1, column: 31 })
    expect(tsToLean(map([outer, late]), MOD, 35)?.lean).toBe("R.M.d")
    const twin = entry("R.M.c", "function", "v:m.ts#c", 1, { file: MOD, start: 12, end: 22, line: 1, column: 13 })
    expect(tsToLean(map([inner, twin]), MOD, 15)?.lean).toBe("R.M.b")
    expect(tsToLean(map([twin, inner]), MOD, 15)?.lean).toBe("R.M.c")
  })
})

describe("summarize", () => {
  it("counts entries by kind, types with and without a span, refusals by reporter, over every map", () => {
    const type = entry("R.M.Record_T", "type", "t:m.ts#T", 1, null)
    const spanned = entry("R.M.Record_U", "type", "t:m.ts#U", 1, K)
    const front: RefusedEntry = { tsirId: "v:m.ts#z", reporter: "front", codes: ["TSL-E101"], ts: null }
    const translator: RefusedEntry = { tsirId: "v:m.ts#h", reporter: "translator", codes: ["TSL-E501"], ts: K, leanLine: 4 }
    expect(summarize([map([kEntry, fEntry, type], [front, translator]), map([gEntry, spanned, type], [front, front])])).toEqual({
      functions: 2,
      constants: 1,
      types: 3,
      typesWithSpan: 1,
      typesWithoutSpan: 2,
      refusedFront: 3,
      refusedTranslator: 1,
    })
    expect(summarize([])).toEqual({ functions: 0, constants: 0, types: 0, typesWithSpan: 0, typesWithoutSpan: 0, refusedFront: 0, refusedTranslator: 0 })
  })
})

describe("positionOf", () => {
  it("1:1 at offset 0, columns in UTF-16 units", () => {
    expect(positionOf("abc", 0)).toEqual({ line: 1, column: 1 })
    expect(positionOf("abc", 2)).toEqual({ line: 1, column: 3 })
  })

  it("LF, CR, CR LF (once), LS and PS each end a line; the offset itself is not read", () => {
    expect(positionOf("a\nb", 2)).toEqual({ line: 2, column: 1 })
    expect(positionOf("a\nb", 1)).toEqual({ line: 1, column: 2 })
    expect(positionOf("a\rb", 2)).toEqual({ line: 2, column: 1 })
    expect(positionOf("a\r\nbc", 4)).toEqual({ line: 2, column: 2 })
    expect(positionOf("a\r\nb", 2)).toEqual({ line: 1, column: 3 })
    expect(positionOf("a b", 2)).toEqual({ line: 2, column: 1 })
    expect(positionOf("a b", 2)).toEqual({ line: 2, column: 1 })
    expect(positionOf("a\r\rb", 3)).toEqual({ line: 3, column: 1 })
    expect(positionOf("a\tb\u0085c", 4)).toEqual({ line: 1, column: 5 })
  })

  it("an offset past the end counts the text's lines and goes on in columns", () => {
    expect(positionOf("a\nb", 5)).toEqual({ line: 2, column: 4 })
  })
})

describe("buildSourceMap", () => {
  type Outcome = Record<string, unknown>
  const translation = (outcomes: readonly Outcome[], modules: readonly string[] = [MOD]): Translation =>
    ({ modules: new Map(modules.map((m) => [m, {}])), declarations: new Map(outcomes.map((o) => [o.id as string, o])) }) as unknown as Translation
  const emitted = (id: string, kind: string, lean: string, leanLine: number, span?: SourceSpan, module = MOD): Outcome => ({ id, kind, module, status: "emitted", lean, leanLine, ...(span === undefined ? {} : { span }) })
  const refusedOutcome = (id: string, kind: string, leanLine: number, span?: SourceSpan): Outcome => ({ id, kind, module: MOD, status: "refused", code: "TSL-E501", detail: `no model for ${id}`, leanLine, ...(span === undefined ? {} : { span }) })
  const NO_FRONT = { refused: [] }

  it("maps the module's emitted outcomes, sorted by Lean name, and skips other modules", () => {
    const t = translation(
      [
        emitted("v:m.ts#z", "function", "R.M.z", 9, F),
        emitted("v:m.ts#a", "constant", "R.M.a", 2, K),
        emitted("t:m.ts#T", "type", "R.M.Record_T", 1, K),
        emitted("v:n.ts#a", "function", "R.N.a", 1, F, "n.ts"),
        emitted("v:m.ts#m", "function", "R.M.m", 5, G),
      ],
      [MOD, "n.ts"],
    )
    const m = buildSourceMap(t, MOD, NO_FRONT)
    expect(m).toEqual({
      version: "tsl-map/1",
      module: MOD,
      entries: [
        { lean: "R.M.Record_T", kind: "type", tsirId: "t:m.ts#T", leanLine: 1, ts: K, spanSource: "tsir" },
        { lean: "R.M.a", kind: "constant", tsirId: "v:m.ts#a", leanLine: 2, ts: K, spanSource: "tsir" },
        { lean: "R.M.m", kind: "function", tsirId: "v:m.ts#m", leanLine: 5, ts: G, spanSource: "tsir" },
        { lean: "R.M.z", kind: "function", tsirId: "v:m.ts#z", leanLine: 9, ts: F, spanSource: "tsir" },
      ],
      refused: [],
    })
    // Sorted whatever the insertion order.
    const reversed = translation([emitted("v:m.ts#m", "function", "R.M.m", 5, G), emitted("v:m.ts#a", "constant", "R.M.a", 2, K), emitted("v:m.ts#z", "function", "R.M.z", 9, F)])
    expect(buildSourceMap(reversed, MOD, NO_FRONT).entries.map((e) => e.lean)).toEqual(["R.M.a", "R.M.m", "R.M.z"])
  })

  it("an instance's entry carries its outcome's generic name (`instanceOf`, T-P4-17); any other entry has no such key", () => {
    const t = translation([{ ...emitted("v:m.ts#f__num", "function", "R.M.f__num", 3, F), instanceOf: "f" }, emitted("v:m.ts#a__b", "function", "R.M.a__b", 5, G)])
    expect(buildSourceMap(t, MOD, NO_FRONT).entries).toEqual([
      { lean: "R.M.a__b", kind: "function", tsirId: "v:m.ts#a__b", leanLine: 5, ts: G, spanSource: "tsir" },
      { lean: "R.M.f__num", kind: "function", tsirId: "v:m.ts#f__num", leanLine: 3, ts: F, spanSource: "tsir", instanceOf: "f" },
    ])
  })

  it("a type takes its outcome's TSIR span (T-P0-27), or null when its TSIR has none: no internal error", () => {
    const t = translation([emitted("t:m.ts#T", "type", "R.M.Record_T", 1, K), emitted("t:m.ts#U", "type", "R.M.Record_U", 2)])
    const m = buildSourceMap(t, MOD, NO_FRONT)
    expect(m.entries).toEqual([
      { lean: "R.M.Record_T", kind: "type", tsirId: "t:m.ts#T", leanLine: 1, ts: K, spanSource: "tsir" },
      { lean: "R.M.Record_U", kind: "type", tsirId: "t:m.ts#U", leanLine: 2, ts: null, spanSource: null },
    ])
    // A type refused by the translator keeps its TSIR span too.
    const refused = buildSourceMap(translation([refusedOutcome("t:m.ts#V", "type", 3, G)]), MOD, NO_FRONT)
    expect(refused.refused).toEqual([{ tsirId: "t:m.ts#V", reporter: "translator", codes: ["TSL-E501"], ts: G, message: "no model for t:m.ts#V", leanLine: 3 }])
  })

  it("translator refusals carry code, detail, line and span; front refusals their codes and span (or null)", () => {
    const t = translation([refusedOutcome("v:m.ts#h", "function", 4, F), refusedOutcome("t:m.ts#T", "type", 3)])
    const codes = ["TSL-E101", "TSL-E102"]
    const m = buildSourceMap(t, MOD, { refused: [{ decl: "v:m.ts#q", codes, span: K }, { decl: "v:m.ts#a", codes: ["TSL-E103"] }] })
    expect(m.entries).toEqual([])
    expect(m.refused).toEqual([
      { tsirId: "t:m.ts#T", reporter: "translator", codes: ["TSL-E501"], ts: null, message: "no model for t:m.ts#T", leanLine: 3 },
      { tsirId: "v:m.ts#a", reporter: "front", codes: ["TSL-E103"], ts: null },
      { tsirId: "v:m.ts#h", reporter: "translator", codes: ["TSL-E501"], ts: F, message: "no model for v:m.ts#h", leanLine: 4 },
      { tsirId: "v:m.ts#q", reporter: "front", codes: ["TSL-E101", "TSL-E102"], ts: K },
    ])
    // The codes are copied, not shared.
    expect(m.refused[3]!.codes).not.toBe(codes)
  })

  it("sorts refusals by id, then reporter (front first), then Lean line", () => {
    const t = translation([refusedOutcome("v:m.ts#b", "function", 7, F)])
    const m = buildSourceMap(t, MOD, { refused: [{ decl: "v:m.ts#b", codes: ["TSL-E101"], span: K }, { decl: "v:m.ts#a", codes: ["TSL-E102"], span: K }] })
    expect(m.refused.map((r) => [r.tsirId, r.reporter])).toEqual([["v:m.ts#a", "front"], ["v:m.ts#b", "front"], ["v:m.ts#b", "translator"]])
    const twice = translation([refusedOutcome("v:m.ts#b", "function", 7, F)])
    const after = buildSourceMap(twice, MOD, { refused: [{ decl: "v:m.ts#c", codes: ["TSL-E101"] }] })
    expect(after.refused.map((r) => r.tsirId)).toEqual(["v:m.ts#b", "v:m.ts#c"])
  })

  it("the sort is stable: two front rows of one declaration keep their manifest order", () => {
    const m = buildSourceMap(translation([]), MOD, { refused: [{ decl: "v:m.ts#a", codes: ["TSL-E101"] }, { decl: "v:m.ts#a", codes: ["TSL-E102"] }, { decl: "v:m.ts#a", codes: ["TSL-E103"] }] })
    expect(m.refused.map((r) => r.codes[0])).toEqual(["TSL-E101", "TSL-E102", "TSL-E103"])
  })

  it("the sort's id key is followed by a separator below every character, so `a` sorts before `a-b`", () => {
    const m = buildSourceMap(translation([]), MOD, { refused: [{ decl: "v:m.ts#a!", codes: ["TSL-E101"] }, { decl: "v:m.ts#a", codes: ["TSL-E101"] }] })
    expect(m.refused.map((r) => r.tsirId)).toEqual(["v:m.ts#a", "v:m.ts#a!"])
  })

  it("internal errors: a module the translation does not hold, a span-less function or constant, two outcomes on one Lean name", () => {
    expect(() => buildSourceMap(translation([]), "x.ts", NO_FRONT)).toThrow(new Error("ts-lean internal error: source map: module x.ts is not a module of the translation"))
    expect(() => buildSourceMap(translation([emitted("v:m.ts#f", "function", "R.M.f", 3)]), MOD, NO_FRONT)).toThrow(
      new Error("ts-lean internal error: source map: function v:m.ts#f has no TSIR span on its outcome"),
    )
    expect(() => buildSourceMap(translation([refusedOutcome("v:m.ts#k", "constant", 3)]), MOD, NO_FRONT)).toThrow(
      new Error("ts-lean internal error: source map: constant v:m.ts#k has no TSIR span on its outcome"),
    )
    expect(() => buildSourceMap(translation([emitted("v:m.ts#f", "function", "R.M.f", 3, F), emitted("v:m.ts#g", "function", "R.M.f", 5, G)]), MOD, NO_FRONT)).toThrow(
      new Error("ts-lean internal error: source map: two declarations map to the Lean name `R.M.f`"),
    )
  })

  it("renders canonical JSON: sorted keys, two-space indent, trailing newline", () => {
    const m = buildSourceMap(translation([emitted("v:m.ts#a", "constant", "R.M.a", 2, { file: MOD, start: 0, end: 1, line: 1, column: 1 })]), MOD, NO_FRONT)
    expect(renderSourceMap(m)).toBe(
      [
        "{",
        '  "entries": [',
        "    {",
        '      "kind": "constant",',
        '      "lean": "R.M.a",',
        '      "leanLine": 2,',
        '      "spanSource": "tsir",',
        '      "ts": {',
        '        "column": 1,',
        '        "end": 1,',
        '        "file": "m.ts",',
        '        "line": 1,',
        '        "start": 0',
        "      },",
        '      "tsirId": "v:m.ts#a"',
        "    }",
        "  ],",
        '  "module": "m.ts",',
        '  "refused": [],',
        '  "version": "tsl-map/1"',
        "}",
        "",
      ].join("\n"),
    )
  })
})
