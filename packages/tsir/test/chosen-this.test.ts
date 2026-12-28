import { describe, expect, it } from "vitest"
import { builtinRow, catalogueRows, type BuiltinRef } from "../src/builtins/index.ts"

/** T-P6-321: the members that run a function on an object they are given, and the argument that makes a call do so. */
const at = (owner: string, placement: BuiltinRef["placement"], member: string, family?: "TypedArray"): unknown =>
  builtinRow({ owner, member, placement, spelledOwner: owner, readonlyView: false, ...(family === undefined ? {} : { family }) }).facts.choosesThisAt

const EACH = ["every", "filter", "find", "findIndex", "findLast", "findLastIndex", "forEach", "map", "some"]

describe("a built-in that gives a function its `this`", () => {
  it.each([...EACH, "flatMap"])("Array#%s", (member) => expect(at("Array", "instance", member)).toBe(1))
  it.each(EACH)("Float64Array#%s", (member) => expect(at("Float64Array", "instance", member, "TypedArray")).toBe(1))
  it.each([
    ["Map", "instance", "forEach", 1],
    ["Set", "instance", "forEach", 1],
    ["Array", "static", "from", 2],
    ["Array", "static", "fromAsync", 2],
    ["JSON", "static", "stringify", 1],
  ] as const)("%s %s %s", (owner, placement, member, place) => expect(at(owner, placement, member)).toBe(place))
  it("a typed array's `from`, with its family or without", () => expect([at("Float64Array", "static", "from", "TypedArray"), at("Float64Array", "static", "from")]).toEqual([2, 2]))
  it.each([
    ["Function", "instance", "call"],
    ["Function", "instance", "bind"],
    ["Function", "constructor", "constructor"],
    ["globalThis", "static", "Function"],
    ["globalThis", "static", "eval"],
    ["Proxy", "constructor", "constructor"],
  ] as const)("always: %s %s %s", (owner, placement, member) => expect(at(owner, placement, member)).toBe("always"))
  it("always: the members of Reflect that run a function or an accessor", () => {
    const members = catalogueRows().filter((row) => row.ref.owner === "Reflect")
    expect(members.length).toBeGreaterThan(10)
    expect(members.filter((row) => row.facts.choosesThisAt !== null).map((row) => [row.ref.member, row.facts.choosesThisAt]).sort()).toEqual([["apply", "always"], ["construct", "always"], ["get", "always"], ["set", "always"]])
  })
})

/** T-P6-457: a member of `Object` or `Reflect` that writes nothing and is no value for code to hold freely gives a way to a built-in the
 * code could not name: a member, a prototype, or what a constructor returns. */
describe("a static member of Object or Reflect that hands on nothing", () => {
  const statics = catalogueRows().filter((row) => ["Object", "Reflect"].includes(row.ref.owner) && row.ref.placement === "static")
  const names = (rows: typeof statics): string[] => rows.map((row) => `${row.ref.owner}.${row.ref.member}`).sort()
  it("all the others write or are these", () => {
    expect(names(statics.filter((row) => !row.facts.handsOnNothing && row.facts.writes === null))).toEqual([
      "Object.getOwnPropertyDescriptor", "Object.getOwnPropertyDescriptors", "Object.getPrototypeOf", "Reflect.construct", "Reflect.get", "Reflect.getOwnPropertyDescriptor", "Reflect.getPrototypeOf",
    ])
  })
  it("none of them writes, and there are 16", () => {
    const plain = statics.filter((row) => row.facts.handsOnNothing)
    expect([plain.length, names(plain.filter((row) => row.facts.writes !== null))]).toEqual([16, []])
  })
  it("nobody said it of another built-in, nor of one no row lists", () => {
    expect(catalogueRows().filter((row) => row.facts.handsOnNothing)).toHaveLength(16)
    expect(builtinRow({ owner: "Object", member: "keysOf", placement: "static", spelledOwner: "Object", readonlyView: false }).facts.handsOnNothing).toBe(false)
  })
})

describe("a built-in that gives none", () => {
  it.each([
    ["Array", "instance", "sort"],
    ["Array", "instance", "reduce"],
    ["Array", "static", "of"],
    ["Map", "instance", "get"],
    ["JSON", "static", "parse"],
    ["String", "instance", "replace"],
    ["Object", "static", "groupBy"],
  ] as const)("%s %s %s", (owner, placement, member) => expect(at(owner, placement, member)).toBeNull())
  it("a typed array's other members", () => expect([at("Float64Array", "static", "of", "TypedArray"), at("Float64Array", "instance", "sort", "TypedArray"), at("Float64Array", "constructor", "constructor", "TypedArray")]).toEqual([null, null, null]))
})

describe("a member that no row lists", () => {
  it.each([
    ["Console", "instance", "log"],
    ["Array", "instance", "notThere"],
    ["Nobody", "instance", "forEach"],
  ] as const)("%s %s %s", (owner, placement, member) => expect(at(owner, placement, member)).toBe("unlisted"))
})
