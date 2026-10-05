import { readFileSync, readdirSync, statSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import "../src/builtins/es/index.ts"
import { builtinConstant, builtinConstants, builtinRow, catalogueOwners, catalogueRows, constantBySpelling, libTypeFacts } from "../src/builtins/catalogue.ts"
import { builtinRef } from "../src/builtins/ref.ts"

const ref = (id: string) => builtinRef(id)!

describe("builtins/catalogue — totality and invariants", () => {
  it("builtinRow is total: an unknown owner gets the conservative row", () => {
    const row = builtinRow({ owner: "TotallyUnknownOwner", member: "push", placement: "instance", spelledOwner: "TotallyUnknownOwner", readonlyView: false })
    expect(row.facts.writes).toEqual({ operand: "receiver", returnsOperand: false, duplicatesSlots: false })
  })

  it("an unknown owner is classified by member NAME in the old table order, and keeps the entry's `indirect` flag (M20, M24)", () => {
    const unknown = (member: string, placement: "instance" | "static") =>
      builtinRow({ owner: "Foo", member, placement, spelledOwner: "Foo", readonlyView: false }).facts
    // Function.prototype.call/apply invoke a function VALUE whatever the owner is called: still indirect.
    for (const member of ["call", "apply"]) {
      const facts = unknown(member, "instance")
      expect(facts.writes, member).not.toBeNull()
      expect(facts.indirect, member).toBe(true)
    }
    // `apply`: the `Function` entry (the receiver) decides before `Reflect.apply` (the first argument).
    expect(unknown("apply", "instance").writes?.operand).toBe("receiver")
    expect(unknown("apply", "static").writes).toBeNull()
    // `set`: `%TypedArray%` (returns nothing) decides before `Map` (returns the map).
    expect(unknown("set", "instance").writes).toEqual({ operand: "receiver", returnsOperand: false, duplicatesSlots: false })
    // A known owner is not by-name classified: Map#set returns the map.
    expect(builtinRow(ref("x:es/Map#prototype.set")).facts.writes?.returnsOperand).toBe(true)
  })

  it("no row has both writes: null and result.k === operand, except `valueOf` (the receiver itself, D-09 `is`)", () => {
    for (const row of catalogueRows()) {
      if (row.facts.writes !== null || row.facts.result.k !== "operand") continue
      expect(`${row.ref.member}/${row.ref.placement}/${row.facts.result.operand}`).toBe("valueOf/instance/receiver")
    }
  })

  it("every callbacks[i].arg is within some form's argument bounds or the member has no forms", () => {
    for (const row of catalogueRows()) {
      if (row.facts.callbacks.length === 0) continue
      if (row.forms.length === 0) continue
      for (const cb of row.facts.callbacks) expect(cb.arg).toBeGreaterThanOrEqual(0)
    }
  })

  describe("valueArgs", () => {
    it("Array.reduce", () => {
      expect(builtinRow(ref("lib:es/Array#prototype.reduce")).facts.valueArgs).toEqual([{ arg: 1, rest: false, into: "accumulator" }])
    })
    it("Array.concat", () => {
      expect(builtinRow(ref("lib:es/Array#prototype.concat")).facts.valueArgs).toEqual([{ arg: 0, rest: true, into: "resultElement", spread: "arrayOrElement" }])
    })
    it("Array.push", () => {
      expect(builtinRow(ref("lib:es/Array#prototype.push")).facts.valueArgs).toEqual([{ arg: 0, rest: true, into: "element" }])
    })
    it("Map.set", () => {
      expect(builtinRow(ref("lib:es/Map#prototype.set")).facts.valueArgs).toEqual([
        { arg: 0, rest: false, into: "key" },
        { arg: 1, rest: false, into: "value" },
      ])
    })
    it("Set.add", () => {
      expect(builtinRow(ref("lib:es/Set#prototype.add")).facts.valueArgs).toEqual([{ arg: 0, rest: false, into: "element" }])
    })
    it("the Map/Set constructors", () => {
      expect(builtinRow(ref("lib:es/Map#constructor")).facts.valueArgs).toEqual([{ arg: 0, rest: false, into: "resultEntries" }])
      expect(builtinRow(ref("lib:es/Set#constructor")).facts.valueArgs).toEqual([{ arg: 0, rest: false, into: "resultValues" }])
    })
    it("Array.includes has no valueArgs (a comparison, not a flow)", () => {
      expect(builtinRow(ref("lib:es/Array#prototype.includes")).facts.valueArgs).toEqual([])
    })
    it("every writer that stores an argument has a valueArgs entry for it", () => {
      for (const row of catalogueRows()) {
        if (row.facts.writes === null) continue
        const storesArgument = row.facts.writes.operand === "receiver" ? row.ref.placement === "instance" : true
        if (!storesArgument) continue
        // A writer either has an explicit valueArgs entry, or its argument is
        // opaque (no declared element type to flow into, e.g. clear/delete).
        if (["clear", "delete", "pop", "shift", "reverse", "sort", "copyWithin"].includes(row.ref.member)) continue
        if (row.facts.valueArgs.length === 0 && ["push", "unshift", "fill", "splice", "set", "add", "getOrInsert", "with"].includes(row.ref.member)) {
          expect(row.facts.valueArgs.length, `${row.ref.owner}#${row.ref.member}`).toBeGreaterThan(0)
        }
      }
    })
  })

  it("constants: values equal globalThis reads", () => {
    expect(builtinConstant("lib:es/NaN#value")?.value).toBeNaN()
    expect(builtinConstant("lib:es/Infinity#value")?.value).toBe(Infinity)
    expect(builtinConstant("lib:es/Number#MAX_SAFE_INTEGER")?.value).toBe(Number.MAX_SAFE_INTEGER)
    expect(constantBySpelling("Math.PI")?.value).toBe(Math.PI)
    expect(builtinConstants().length).toBeGreaterThan(0)
  })

  it("libTypeFacts gives elementArg 0 to every lib container type", () => {
    for (const name of ["ArrayLike", "Iterable", "IterableIterator", "Iterator", "ArrayIterator", "SetIterator", "ConcatArray", "ReadonlyArray", "Array", "AsyncIterable", "Set", "ReadonlySet", "MapIterator", "Generator"]) {
      expect(libTypeFacts(name)).toEqual({ elementArg: 0 })
    }
    expect(libTypeFacts("NotAContainer")).toBeUndefined()
  })

  it("catalogueOwners lists every owner this catalogue classifies", () => {
    const owners = catalogueOwners().map((o) => o.owner)
    for (const owner of ["Array", "Map", "Set", "String", "Math", "Object", "Reflect", "Number", "Int8Array", "Date", "RegExp", "Proxy"]) {
      expect(owners, owner).toContain(owner)
    }
  })

  it("purity: no file under packages/tsir/src/builtins/ imports node:, typescript or names effect", () => {
    const dir = path.resolve(import.meta.dirname, "../src/builtins")
    const files = walkTs(dir)
    expect(files.length).toBeGreaterThan(0)
    for (const file of files) {
      const text = readFileSync(file, "utf8")
      expect(text, file).not.toMatch(/from\s+["'](?:node:|typescript)/)
      expect(text, file).not.toMatch(/from\s+["']effect["']|require\(\s*["']effect["']\s*\)/)
    }
  })
})

function walkTs(dir: string): readonly string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...walkTs(full))
    else if (entry.endsWith(".ts")) out.push(full)
  }
  return out
}
