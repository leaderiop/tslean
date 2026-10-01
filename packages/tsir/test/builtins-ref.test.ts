import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { builtinRef, builtinRefOfOrigin, constructorModelId } from "../src/builtins/ref.ts"
import { decodeTsirModule, SCHEMA_VERSION } from "../src/schema.ts"

describe("builtins/ref — the id grammar and owner canonicalisation", () => {
  it("every alias spelling canonicalises to its base owner", () => {
    expect(builtinRef("lib:es/ReadonlyArray#prototype.map")).toEqual({ owner: "Array", member: "map", placement: "instance", spelledOwner: "ReadonlyArray", readonlyView: true })
    expect(builtinRef("lib:es/ReadonlyMap#prototype.get")).toEqual({ owner: "Map", member: "get", placement: "instance", spelledOwner: "ReadonlyMap", readonlyView: true })
    expect(builtinRef("lib:es/ReadonlySet#prototype.has")).toEqual({ owner: "Set", member: "has", placement: "instance", spelledOwner: "ReadonlySet", readonlyView: true })
    expect(builtinRef("x:es/NumberConstructor#isInteger")).toEqual({ owner: "Number", member: "isInteger", placement: "static", spelledOwner: "NumberConstructor", readonlyView: false })
    expect(builtinRef("x:es/ObjectConstructor#keys")).toEqual({ owner: "Object", member: "keys", placement: "static", spelledOwner: "ObjectConstructor", readonlyView: false })
    expect(builtinRef("lib:es/CallableFunction#prototype.call")).toEqual({ owner: "Function", member: "call", placement: "instance", spelledOwner: "CallableFunction", readonlyView: false })
    expect(builtinRef("lib:es/NewableFunction#prototype.bind")).toEqual({ owner: "Function", member: "bind", placement: "instance", spelledOwner: "NewableFunction", readonlyView: false })
  })

  it("all 12 typed arrays get family TypedArray and keep their own spelling", () => {
    for (const owner of ["Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float16Array", "Float32Array", "Float64Array", "BigInt64Array", "BigUint64Array"]) {
      expect(builtinRef(`lib:es/${owner}#prototype.fill`)).toEqual({ owner, member: "fill", placement: "instance", family: "TypedArray", spelledOwner: owner, readonlyView: false })
    }
  })

  it("IteratorObject and Generator owners get family Iterator", () => {
    expect(builtinRef("lib:es/ArrayIterator#prototype.next")).toEqual({ owner: "ArrayIterator", member: "next", placement: "instance", family: "Iterator", spelledOwner: "ArrayIterator", readonlyView: false })
    expect(builtinRef("lib:es/IteratorObject#prototype.next")).toEqual({ owner: "IteratorObject", member: "next", placement: "instance", family: "Iterator", spelledOwner: "IteratorObject", readonlyView: false })
    expect(builtinRef("lib:es/Generator#prototype.next")).toEqual({ owner: "Generator", member: "next", placement: "instance", family: "Iterator", spelledOwner: "Generator", readonlyView: false })
  })

  it("#constructor and #value placements", () => {
    expect(builtinRef("lib:es/Map#constructor")).toEqual({ owner: "Map", member: "constructor", placement: "constructor", spelledOwner: "Map", readonlyView: false })
    expect(builtinRef("lib:es/Set#constructor")).toEqual({ owner: "Set", member: "constructor", placement: "constructor", spelledOwner: "Set", readonlyView: false })
    expect(builtinRef("lib:es/NaN#value")).toEqual({ owner: "NaN", member: "value", placement: "value", spelledOwner: "NaN", readonlyView: false })
    expect(builtinRef("lib:es/undefined#value")).toEqual({ owner: "undefined", member: "value", placement: "value", spelledOwner: "undefined", readonlyView: false })
  })

  it("x:effect/…, pkg:… and lib:ts/never#type are undefined", () => {
    expect(builtinRef("x:effect/Effect#gen")).toBeUndefined()
    expect(builtinRef("pkg:lodash/map#default")).toBeUndefined()
    expect(builtinRef("lib:ts/never#type")).toBeUndefined()
    expect(builtinRef("not-an-id")).toBeUndefined()
  })

  it("constructorModelId round-trips", () => {
    expect(constructorModelId("Map")).toBe("lib:es/Map#constructor")
    expect(constructorModelId("Set")).toBe("lib:es/Set#constructor")
    expect(builtinRef(constructorModelId("Map"))?.member).toBe("constructor")
  })

  it("builtinRefOfOrigin matches builtinRef on the `lib:` prefixed id, local/package origins are undefined", () => {
    expect(builtinRefOfOrigin({ k: "lib", name: "es/Array#prototype.map" })).toEqual(builtinRef("lib:es/Array#prototype.map"))
    expect(builtinRefOfOrigin({ k: "local", module: "a.ts", name: "f" })).toBeUndefined()
    expect(builtinRefOfOrigin({ k: "package", pkg: "effect", module: "Effect", export: "gen" })).toBeUndefined()
  })

  it("every id in the TSIR goldens parses (0 failures for every lib:es/x:es id)", () => {
    const goldenDir = path.resolve(import.meta.dirname, "../../../fixtures/golden/tsir")
    let checked = 0
    for (const file of readdirSync(goldenDir).filter((f) => f.endsWith(".tsir.json"))) {
      const text = readFileSync(path.join(goldenDir, file), "utf8")
      const parsed: unknown = JSON.parse(text)
      const module = decodeTsirModule(SCHEMA_VERSION, parsed)
      for (const fn of module.functions) {
        for (const id of allIds(fn)) {
          if (id.startsWith("lib:es/") || id.startsWith("x:es/")) {
            checked++
            expect(builtinRef(id), `${id} in ${file}`).toBeDefined()
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(0)
  })
})

/** Every `libCall.model` / `extCall.ext` / `libConst.model` id reachable from a function. */
function allIds(fn: { readonly body: readonly unknown[] }): readonly string[] {
  const out: string[] = []
  const walk = (node: unknown): void => {
    if (node === null || typeof node !== "object") return
    const o = node as Record<string, unknown>
    if (typeof o.model === "string") out.push(o.model)
    if (typeof o.ext === "string") out.push(o.ext)
    for (const value of Object.values(o)) {
      if (Array.isArray(value)) for (const item of value) walk(item)
      else if (typeof value === "object") walk(value)
    }
  }
  walk(fn)
  return out
}
