import { describe, expect, it } from "vitest"

import "../src/builtins/es/index.ts"
import { registerArea } from "../src/builtins/catalogue.ts"
import { classified } from "../src/builtins/es/members.ts"
import { builtinRef, builtinRefOfOrigin, canonicalModelId, constructorOriginName } from "../src/builtins/ref.ts"

/** T-P2-63 (DoD merge-gate 45): the edges of the ES id grammar (D-03 §2) and of the area-row helpers, at their public
 * interface: what is NOT an ES id, which spellings are NOT canonicalised, and the row registry's duplicate guard. */

describe("builtinRef: the whole id is the grammar, never a part of it (T-P2-63)", () => {
  it("a prefix or suffix around an ES id is no ES id", () => {
    expect(builtinRef("lib:es/Array#prototype.map")).toBeDefined()
    expect(builtinRef("xlib:es/Array#prototype.map")).toBeUndefined()
    expect(builtinRef(" lib:es/Array#prototype.map")).toBeUndefined()
    expect(builtinRef("lib:es/Array#prototype.map!")).toBeUndefined()
    expect(builtinRef("lib:es/Array#prototype.map.x")).toBeUndefined()
    expect(builtinRef("lib:ts/Array#prototype.map")).toBeUndefined()
    expect(builtinRef("pkg:es/Array#map")).toBeUndefined()
  })

  it("only an exact `Readonly(Array|Map|Set)` spelling is a read-only view, only a `…Constructor` suffix a constructor interface", () => {
    expect(builtinRef("lib:es/XReadonlyArray#prototype.map")).toEqual({ owner: "XReadonlyArray", member: "map", placement: "instance", spelledOwner: "XReadonlyArray", readonlyView: false })
    expect(builtinRef("lib:es/ReadonlyArrayLike#prototype.map")).toEqual({ owner: "ReadonlyArrayLike", member: "map", placement: "instance", spelledOwner: "ReadonlyArrayLike", readonlyView: false })
    expect(builtinRef("lib:es/MapConstructorLike#of")).toEqual({ owner: "MapConstructorLike", member: "of", placement: "static", spelledOwner: "MapConstructorLike", readonlyView: false })
    expect(builtinRef("lib:es/MapConstructor#groupBy")?.owner).toBe("Map")
  })

  it("only an owner ENDING in Iterator, Generator or IteratorObject is of the iterator family; no other ref carries a family key", () => {
    expect(builtinRef("lib:es/GeneratorFunction#prototype.call")).toEqual({ owner: "GeneratorFunction", member: "call", placement: "instance", spelledOwner: "GeneratorFunction", readonlyView: false })
    expect("family" in builtinRef("lib:es/Array#prototype.map")!).toBe(false)
    expect("family" in builtinRef("lib:es/IteratorHelpers#prototype.map")!).toBe(false)
    expect(builtinRef("lib:es/AsyncGenerator#prototype.next")?.family).toBe("Iterator")
  })

  it("`value` is the placement of the three global constants' `value` only", () => {
    for (const owner of ["NaN", "Infinity", "undefined"]) {
      expect(builtinRef(`lib:es/${owner}#value`)?.placement, owner).toBe("value")
      expect(builtinRef(`lib:es/${owner}#other`)?.placement, owner).toBe("static")
    }
    expect(builtinRef("lib:es/Number#value")?.placement).toBe("static")
    expect(builtinRef("lib:es/NaN#prototype.value")?.placement).toBe("instance")
    expect(builtinRef("lib:es/Number#constructor")?.placement).toBe("constructor")
  })

  it("builtinRefOfOrigin reads only a lib origin", () => {
    expect(builtinRefOfOrigin({ k: "lib", name: "es/NumberConstructor#isInteger" })?.owner).toBe("Number")
    expect(builtinRefOfOrigin({ k: "local", module: "a.ts", name: "es/NumberConstructor#isInteger" })).toBeUndefined()
    expect(builtinRefOfOrigin({ k: "lib", name: "ts/Foo#bar" })).toBeUndefined()
  })

  it("the model-id and origin spellers", () => {
    expect(canonicalModelId({ owner: "Array", member: "map", placement: "instance" })).toBe("lib:es/Array#prototype.map")
    expect(canonicalModelId({ owner: "Math", member: "max", placement: "static" })).toBe("lib:es/Math#max")
    expect(canonicalModelId({ owner: "Map", member: "constructor", placement: "constructor" })).toBe("lib:es/Map#constructor")
    expect(constructorOriginName("Set")).toBe("es/Set#constructor")
  })
})

describe("the area-row helpers (T-P2-63)", () => {
  it("classified: explicit rows first, one row per listed name, a name listed twice (or already explicit) kept once, blanks ignored", () => {
    const rows = classified(
      [{ owner: "O", member: "a", placement: "instance", facts: { indirect: true }, spec: "explicit" }],
      [
        { owner: "O", placement: "instance", spec: "group 1", names: " a  b\tc b ", facts: { realm: "refused" } },
        { owner: "O", placement: "static", spec: "group 2", names: "a", family: "Iterator" },
        { owner: "O", placement: "instance", spec: "group 3", names: "c d" },
      ],
    )
    expect(rows).toEqual([
      { owner: "O", member: "a", placement: "instance", facts: { indirect: true }, spec: "explicit" },
      { owner: "O", member: "b", placement: "instance", facts: { realm: "refused" }, spec: "group 1" },
      { owner: "O", member: "c", placement: "instance", facts: { realm: "refused" }, spec: "group 1" },
      { owner: "O", member: "a", placement: "static", family: "Iterator", facts: {}, spec: "group 2" },
      { owner: "O", member: "d", placement: "instance", facts: {}, spec: "group 3" },
    ])
    expect("family" in rows[1]!).toBe(false)
  })

  it("registerArea refuses a row the catalogue already has, naming its key", () => {
    expect(() => registerArea([{ owner: "Array", member: "map", placement: "instance", facts: {}, spec: "ECMA-262 §23.1.3.21" }])).toThrow("builtins: duplicate row Array#prototype.map")
    expect(() => registerArea([{ owner: "Math", member: "max", placement: "static", facts: {}, spec: "ECMA-262 §21.3.2.24" }])).toThrow("builtins: duplicate row Math#max")
  })
})
