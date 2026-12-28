import { isUnknownType, walkExpr, walkStmts } from "@ts-lean/tsir"
import type { TsirExpr, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { readTsirGoldens } from "./support/golden-source.ts"

/** `fixtures/apps/unknown-questions.ts` asks each question to an `unknown` value on its own (T-P6-434), and must stay complete. What it
 * owes is read from the code, never from a list here: the definitions of `TsLean.Unknown` and the match arms that the translator writes,
 * and every form that another golden applies to an `unknown`.
 *
 * What this cannot see: a form of TypeScript that no golden has and that ends in the same TSIR (`switch (typeof v)` is a `typeof`), and
 * one that the front end accepts by a general rule (`some` of any list). No code names these for `unknown`. */

const REPO = join(import.meta.dirname, "../../..")
const read = (path: string): string => readFileSync(join(REPO, path), "utf8")
const sorted = (xs: Iterable<string>): string[] => [...new Set(xs)].sort()
const all = (text: string, re: RegExp): string[] => [...text.matchAll(re)].map((m) => m[1]!)

const withoutComments = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")
const SOURCES = "packages/translate/src"
const translator = sourcesIn(SOURCES)

/** The text of each source below `dir`. */
function sourcesIn(dir: string): string[] {
  return readdirSync(join(REPO, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sourcesIn(`${dir}/${e.name}`) : e.name.endsWith(".ts") ? [withoutComments(read(`${dir}/${e.name}`))] : [])
}

const MODULE = "apps/unknown-questions.ts"
const lean = read("lean/TsLeanCorpus/Apps/UnknownQuestions.lean")

describe("the questions to an unknown value (T-P6-434)", () => {
  it("each definition and constructor of TsLean.Unknown that the translator can write is written for the module", () => {
    const library = read("lean/TsLean/Value.lean")
    const carrier = library.slice(library.indexOf("\ninductive Unknown where"))
    const constructors = all(carrier.slice(0, carrier.indexOf("deriving")), /^ {2}\| (\w+)/gm)
    const space = carrier.slice(carrier.indexOf("\nnamespace Unknown"), carrier.indexOf("\nend Unknown"))
    const definitions = all(space, /^def (\w+)/gm)
    expect(constructors).toContain("undef")
    expect(definitions).toContain("asUndef")
    // The translator writes a name whole, or puts it into `TsLean.Unknown.${…}` from a literal of the same file.
    const named = new Set([...translator.flatMap((t) => [...all(t, /TsLean\.Unknown\.(\w+)/g), ...(t.includes("TsLean.Unknown.${") ? all(t, /"(\w+)"/g) : [])])])
    // A definition that the translator does not name is a helper: another one uses it.
    const helpers = definitions.filter((d) => !named.has(d))
    for (const h of helpers) expect(space.split(new RegExp(`\\b${h}\\b`)).length, `${h} is neither written by the translator nor used in TsLean.Unknown`).toBeGreaterThan(2)
    const owed = [...constructors, ...definitions].filter((n) => named.has(n))
    const written = new Set(all(lean, /TsLean\.Unknown\.(\w+)/g))
    expect(sorted(owed.filter((n) => !written.has(n)))).toEqual([])
    expect(owed.length).toBeGreaterThan(20)
  })

  it("each arm of a match on the carrier is written for the module", () => {
    const arms = sorted(translator.flatMap((t) => all(t, /\bctor: "\.(\w+)"/g)))
    expect(arms.length).toBeGreaterThan(4)
    expect(arms.filter((a) => !new RegExp(`\\| \\.${a}\\b`).test(lean))).toEqual([])
  })

  it("each form that a golden applies to an unknown value, or to a list or a Record of them, is in the module", () => {
    const forms = new Map<string, string[]>()
    for (const module of readTsirGoldens(join(REPO, "fixtures/golden/tsir")).modules) for (const form of formsOf(module)) forms.set(form, [...(forms.get(form) ?? []), module.path])
    expect(forms.size).toBeGreaterThan(20)
    expect([...forms].filter(([, at]) => !at.includes(MODULE))).toEqual([])
  })
})

const ofUnknown = (t: TsirType): boolean => isUnknownType(t) || (t.k === "array" && isUnknownType(t.elem)) || (t.k === "map" && isUnknownType(t.value))

/** The nodes that ask something of an operand; a `return` or a `let` only hands it on. */
function operandsOf(e: TsirExpr | TsirStmt): readonly (readonly [string, TsirExpr])[] {
  switch (e.k) {
    case "eq":
      return [[e.negate ? "!==" : "===", e.l], [e.negate ? "!==" : "===", e.r]]
    case "typeTest":
      return [[`${e.op} ${String(e.value)}`, e.arg]]
    case "index":
      return [["[]", e.arr]]
    case "field":
      return [[`.${e.name}`, e.obj]]
    case "forOf":
      return [["for of", e.iterable]]
    case "libCall":
      return [...(e.receiver === null || e.receiver === undefined ? [] : [e.receiver]), ...e.args].map((x, i) => [`${e.model} ${i}`, x] as const)
    default:
      return []
  }
}

function formsOf(module: TsirModule): string[] {
  const found: string[] = []
  const see = (e: TsirExpr | TsirStmt): void => {
    for (const [form, operand] of operandsOf(e)) if (ofUnknown(operand.type)) found.push(`${form} of ${operand.type.k}`)
  }
  for (const f of module.functions) walkStmts(f.body, { expr: see, stmt: see })
  for (const c of module.constants) walkExpr(c.value, { expr: see, stmt: see })
  return sorted(found)
}
