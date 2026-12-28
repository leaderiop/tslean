import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { declarationsAt, translate } from "../src/index.ts"
import type { Translation } from "../src/index.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-448: whose Lean a position is of, and a translation without what Lean gave up on. */
const SOURCE = `export interface Point { readonly x: number; readonly y: number }
export interface Held { readonly name: string; readonly cells: { readonly at: Point } }
export type Shape = { readonly kind: "a"; readonly n: number } | { readonly kind: "b"; readonly s: string }
export const LIMIT: number = 3
export function first(p: Point): number { return p.x }
export function count(h: Held): number { return h.cells.at.y }
export function caller(p: Point): number { return first(p) }
export function rest(n: number): number { return n + LIMIT }
`
const dir = mkdtempSync(join(tmpdir(), "tslean-gave-up-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
let modules: readonly TsirModule[]
let whole: Translation
beforeAll(async () => {
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, include: ["./*.ts"] }))
  writeFileSync(join(dir, "a.ts"), SOURCE)
  modules = (await recorded(join(dir, "tsconfig.json"), { root: dir })).program.modules
  whole = translate(modules)
}, 60_000)

const at = (file: string, start: RegExp, after = 0): readonly string[] => {
  const line = whole.files[file]!.split("\n").findIndex((l) => start.test(l))
  expect(line).toBeGreaterThan(-1)
  return declarationsAt(whole, file, line + 1 + after).map((id) => id.slice(id.indexOf("#") + 1))
}

describe("declarationsAt", () => {
  it.each([
    ["a function, at its head", /^def first /, 0, ["first"]],
    ["a function, in its body", /^def first /, 2, ["first"]],
    ["a constant", /^def LIMIT /, 0, ["LIMIT"]],
    ["a type", /^abbrev Record_Held /, 0, ["Held"]],
    ["an encoder", /def enc_Record_Held /, 1, ["Held"]],
    ["a decoder", /def dec_Record_Point /, 2, ["Point"]],
  ] as const)("in a module's file: %s", (_, start, after, ids) => {
    expect(at("TsLeanCorpus/A.lean", start, after)).toEqual(ids)
  })

  it("an entry of the oracle is of the function it calls", () => {
    expect(at("TsLeanCorpus/A/Oracle.lean", /TsLeanCorpus\.A\.count /)).toEqual(["count"])
  })

  it("a canonical shape is of the types that need it, also through another shape", () => {
    expect(at("TsLeanCorpus/Shapes.lean", /^structure Shape_x_y_/, 1)).toEqual(expect.arrayContaining(["Point", "Held"]))
    const held = at("TsLeanCorpus/Shapes.lean", /^structure Shape_cells_name_/)
    expect(held).toContain("Held")
    expect(held).not.toContain("Point")
  })

  it("is of no declaration in a file that is not generated, or before the first definition", () => {
    expect(declarationsAt(whole, "TsLean/Value.lean", 1)).toEqual([])
    expect(declarationsAt(whole, "TsLeanCorpus/A.lean", 1)).toEqual([])
  })
})

describe("translate without what Lean gave up on", () => {
  const without = (id: string) => {
    const translation = translate(modules, { gaveUp: new Map([[id, "SAID"]]) })
    const refused = Object.fromEntries([...translation.declarations.values()].flatMap((d) => (d.status === "refused" ? [[d.id.slice(d.id.indexOf("#") + 1), `${d.code} ${d.detail}`]] : [])))
    return { refused, text: Object.values(translation.files).join("\n") }
  }

  it("a function is refused with its callers", () => {
    const { refused, text } = without("v:a.ts#first")
    expect(Object.keys(refused).sort()).toEqual(["caller", "first"])
    expect(refused["first"]).toMatch(/^TSL-E500 is one that Lean gave up on \(SAID\)/)
    expect(refused["caller"]).toMatch(/^TSL-E507 /)
    expect(text).not.toMatch(/^def (first|caller) /m)
  })

  it("a constant is refused with what reads it", () => {
    expect(Object.keys(without("v:a.ts#LIMIT").refused).sort()).toEqual(["LIMIT", "rest"])
  })

  it("a type is refused with what holds it, and has no shape and no codec", () => {
    const { refused, text } = without("t:a.ts#Held")
    expect(refused["Held"]).toMatch(/^TSL-E500 type Held is one that Lean gave up on \(SAID\)/)
    expect(refused["count"]).toMatch(/^TSL-E500 uses `Held`, which has no Lean type: /)
    expect(refused["rest"]).toBeUndefined()
    expect(text).not.toMatch(/structure Shape_cells_name_|def enc_Record_Held /)
  })
})
