import { describe, expect, it } from "vitest"
import { builtinRow, type BuiltinRef } from "../src/builtins/index.ts"

/** T-P6-440: the members that only call the function they are given, and at which place. What is not here keeps it. */
const places = (owner: string, placement: BuiltinRef["placement"], member: string, family?: "TypedArray" | "Iterator"): readonly number[] =>
  builtinRow({ owner, member, placement, ...(family === undefined ? {} : { family }) } as BuiltinRef).facts.onlyCalls

const LISTS = ["every", "filter", "find", "findIndex", "findLast", "findLastIndex", "forEach", "map", "reduce", "reduceRight", "some", "sort", "toSorted"]

describe("a built-in that only calls the function it is given", () => {
  it.each([...LISTS, "flatMap"])("Array#%s", (member) => {
    expect([places("Array", "instance", member), places("ReadonlyArray", "instance", member)]).toEqual([[0], [0]])
  })
  it.each(LISTS)("Float64Array#%s", (member) => {
    expect(places("Float64Array", "instance", member, "TypedArray")).toEqual([0])
  })
  it.each([
    ["Array", "static", "from", 1],
    ["Object", "static", "groupBy", 1],
    ["Map", "static", "groupBy", 1],
    ["Map", "instance", "forEach", 0],
    ["ReadonlyMap", "instance", "forEach", 0],
    ["Set", "instance", "forEach", 0],
    ["ReadonlySet", "instance", "forEach", 0],
    ["String", "instance", "replace", 1],
    ["String", "instance", "replaceAll", 1],
  ] as const)("%s %s %s", (owner, placement, member, place) => {
    expect(places(owner, placement, member)).toEqual([place])
  })
  it("Float64Array.from", () => {
    expect(places("Float64Array", "static", "from", "TypedArray")).toEqual([1])
  })
})

describe("a built-in that keeps the function it is given, or may", () => {
  it.each([
    ...["push", "unshift", "splice", "fill", "with", "concat", "toSpliced", "includes", "indexOf"].map((member) => ["Array", "instance", member] as const),
    ["Array", "static", "of"],
    ["Array", "static", "fromAsync"],
    ["Map", "instance", "set"],
    ["Map", "constructor", "constructor"],
    ["Map", "instance", "getOrInsert"],
    ["Set", "instance", "add"],
    ["Set", "constructor", "constructor"],
    ["Object", "static", "assign"],
    ["Object", "static", "fromEntries"],
    ["Function", "instance", "bind"],
    ["Promise", "instance", "then"],
    ["FinalizationRegistry", "constructor", "constructor"],
    ["Nobody", "instance", "map"],
  ] as const)("%s %s %s", (owner, placement, member) => {
    expect(places(owner, placement, member)).toEqual([])
  })
  // §27.1.4: a lazy helper answers an iterator that calls the function later.
  it.each(["map", "filter", "flatMap"])("Iterator#%s", (member) => {
    expect(places("Iterator", "instance", member, "Iterator")).toEqual([])
  })
  it("Float64Array: `of`, and a member that takes no function", () => {
    expect([places("Float64Array", "static", "of", "TypedArray"), places("Float64Array", "instance", "fill", "TypedArray"), places("Float64Array", "constructor", "map", "TypedArray")]).toEqual([[], [], []])
  })
})
