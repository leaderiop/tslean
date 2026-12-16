import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { DEFAULT_LEAN_ROOT } from "../src/lean-names.ts"

/* T-P6-49: the oracle entry of a class member (`Class.constructor`, a method, a get accessor, a static: the front end
 * names each `Class.member`, T-P6-09) is not a module export, even when its class is exported: the module exports the
 * class, and Node reaches the member only through it. Its entry still dispatches (the oracle answers it), so the DRT can
 * list it under notRun by name; a module function of the same module stays exported. */

const path = "apps/shapes.ts"
const span = { file: path, start: 0, end: 1, line: 1, column: 1 }
const NUM = { k: "num" }

const fn = (name: string, exported: boolean) => ({
  id: `v:${path}#${name}`, name, exported, typeParams: [], params: [{ id: "l:x", name: "x", type: NUM }], result: NUM, throws: null,
  effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }, ownership: null,
  body: [{ k: "return", value: { k: "var", ref: "l:x", type: NUM, span } }], span, specs: null,
})

const module = (functions: readonly ReturnType<typeof fn>[]): TsirModule =>
  ({ path, types: [], externals: [], assumptions: [], constants: [], functions }) as unknown as TsirModule

describe("oracle entries of class members (T-P6-49)", () => {
  it("a member of an exported class is not exported; a module function is; neither is refused", () => {
    const table = translate([module([fn("Rect.constructor", true), fn("Rect.area", true), fn("Rect.square", true), fn("rectArea", true)])], { root: DEFAULT_LEAN_ROOT }).oracle
    expect(table.map((e) => [e.name, e.exportName, e.exported, e.refused])).toEqual([
      ["Rect.area", "Rect.area", false, null],
      ["Rect.constructor", "Rect.constructor", false, null],
      ["Rect.square", "Rect.square", false, null],
      ["rectArea", "rectArea", true, null],
    ])
  })

  it("a member of a class that is not exported, and a module function that is not exported, stay not exported", () => {
    const table = translate([module([fn("Box.get", false), fn("helper", false)])], { root: DEFAULT_LEAN_ROOT }).oracle
    expect(table.map((e) => [e.name, e.exported])).toEqual([["Box.get", false], ["helper", false]])
  })
})
