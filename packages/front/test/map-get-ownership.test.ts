import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { analyzeLocalMutation } from "../src/ownership/local.ts"
import type { TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { lit, meta, span, syntheticProgram } from "../../tsir/test/support/positions.ts"

/** T-P2-138: R-Escape (spec 007 §3) reads a call from its catalogue row, whether the translator models the call (a
 * `libCall`: `find`, `Map#get`) or not (an `extCall`: `findLast`). Before, only an `extCall`'s receiver was read: a
 * `libCall`'s receiver escaped whole, so modelling `Map#get` alone refused every builder it reads (`TSL-E300`). */

const DIR = "packages/front/test/fixtures/map-get-ownership"
const REL = `${DIR}/input.ts`

async function analyzed() {
  const { program } = await extractProgram(`${DIR}/tsconfig.json`, { repoRoot: decodeURIComponent(new URL("../../..", import.meta.url).pathname), keepReceiverMutation: true, reportOwnershipOnly: true })
  const analysis = analyzeLocalMutation(program)
  const mod = program.modules.find((m) => m.path === REL)!
  return (name: string) => {
    const fn = mod.functions.find((f) => f.name === name)!
    const calls: string[] = []
    const walk = (v: unknown): void => {
      if (v === null || typeof v !== "object") return
      const node = v as Record<string, unknown>
      if (node["k"] === "libCall" || node["k"] === "extCall") calls.push(`${String(node["k"])} ${String(node["form"] ?? node["ext"])}`)
      for (const x of Object.values(node)) walk(x)
    }
    walk(fn.body)
    return { calls, ownership: analysis.ownershipByFn.get(fn.id)!, violations: analysis.violations.filter((v) => v.decl === fn.id).map((v) => v.code) }
  }
}

describe("R-Escape reads a modelled call as its catalogue row does (T-P2-138)", () => {
  it("a slot of the builder may be written after a kept part was read out, by a modelled call or an opaque one", async () => {
    const of = await analyzed()
    expect(of("slotAfterFind").calls).toEqual(["libCall Array.find"])
    expect(of("slotAfterFindLast").calls).toEqual(["extCall x:es/Array#prototype.findLast"])
    for (const name of ["slotAfterFind", "slotAfterFindLast"]) expect([name, of(name).violations]).toEqual([name, []])
  })

  it("a value the builder holds may not: the kept part may be it (TSL-E300), by either call", async () => {
    const of = await analyzed()
    for (const name of ["partAfterFind", "partAfterFindLast"]) expect([name, of(name).violations]).toEqual([name, ["TSL-E300"]])
  })

  it("`Map#get` reads the map builder: the writes that follow it are admitted, the entry it hands out escapes", async () => {
    const of = await analyzed()
    const counted = of("counted")
    expect(counted.calls).toContain("libCall Map.get")
    expect(counted.violations).toEqual([])
    expect(of("entryKept").violations).toEqual(["TSL-E300"])
  })

  it("a kept result hands out a part of an array parameter (escaping), nothing of a primitive one (borrowed)", async () => {
    const of = await analyzed()
    expect(of("firstRow").ownership).toEqual({ ownedLocals: [], borrowedLocals: [], escapingLocals: ["l:rows"] })
    expect(of("parts").ownership).toEqual({ ownedLocals: [], borrowedLocals: ["l:path"], escapingLocals: [] })
    expect(of("readBox").ownership).toEqual({ ownedLocals: [], borrowedLocals: ["l:box"], escapingLocals: [] })
  })

  it("the calls in the receiver's index key are examined: what an unknown callee may keep escapes (TSL-E300)", async () => {
    const of = await analyzed()
    const kinds = { keyThenSlice: "libCall Array.slice", keyThenGet: "libCall Map.get", keyThenFindLast: "extCall x:es/ReadonlyArray#prototype.findLast" }
    for (const [name, call] of Object.entries(kinds)) {
      expect([name, of(name).calls]).toEqual([name, [call]])
      expect([name, of(name).violations]).toEqual([name, ["TSL-E300"]])
    }
  })

  it("a library model that is no ES built-in may keep its receiver: the receiver escapes whole", () => {
    const rows: TsirType = { k: "array", elem: { k: "ref", decl: "t:input.ts#Rec" as never }, readonly: false }
    const out = { k: "var", ref: "l:f_out" as never, type: rows, span } as TsirExpr
    const slotAfter = (model: string): readonly string[] => {
      const body: TsirStmt[] = [
        { k: "let", id: "l:f_out" as never, name: "out", type: rows, mutable: false, init: { k: "array", items: [], type: rows, span } },
        { k: "let", id: "l:f_kept" as never, name: "kept", type: rows.k === "array" ? rows.elem : rows, mutable: false, init: { k: "libCall", model: model as never, form: null, receiver: out, args: [], ...meta, type: rows.k === "array" ? rows.elem : rows } as TsirExpr },
        { k: "assign", target: { k: "index", base: { k: "local", local: "l:f_out" as never }, index: lit(0) }, value: { k: "object", decl: "t:input.ts#Rec" as never, fields: [], type: rows.k === "array" ? rows.elem : rows, span } } as TsirStmt,
      ]
      return analyzeLocalMutation(syntheticProgram([{ name: "f", body }])).violations.map((v) => v.code)
    }
    expect(slotAfter("lib:es/Array#prototype.at")).toEqual([])
    expect(slotAfter("pkg:some/Lib#at")).toEqual(["TSL-E300"])
  })

  it("the get-then-push idiom whose entry is kept elsewhere stays refused in a normal run (T-P2-31's conditions are unchanged)", async () => {
    const { outcomes } = await extractProgram(`${DIR}/tsconfig.json`, { repoRoot: decodeURIComponent(new URL("../../..", import.meta.url).pathname) })
    const of = (name: string) => outcomes.find((o) => o.decl === `v:${REL}#${name}`)
    expect(of("counted")).toMatchObject({ status: "extracted" })
    expect(of("entryKept")).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
  })

  it("a local kept by a call in the receiver's index key is no fresh result: its caller may not write it (TSL-E313)", async () => {
    const { outcomes } = await extractProgram(`${DIR}/tsconfig.json`, { repoRoot: decodeURIComponent(new URL("../../..", import.meta.url).pathname) })
    expect(outcomes.find((o) => o.decl === `v:${REL}#useUser`)).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
  })
})
