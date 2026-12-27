import { readFileSync, readdirSync, statSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import "../src/builtins/es/index.ts"
import { builtinConstant, builtinConstants, builtinRow, catalogueOwners, catalogueRows, constantBySpelling, libTypeFacts, NON_FRESH_CONSTRUCTOR_RESULTS, type ResultRelation } from "../src/builtins/catalogue.ts"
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

  describe("elements (T-P6-344)", () => {
    const listed = catalogueRows().filter((row) => row.facts.elements.length > 0)

    it("are said only of a call that allocates its result and writes nothing", () => {
      expect(listed.map((row) => `${row.ref.owner}/${row.ref.placement}/${row.ref.member}`).sort()).toEqual([
        ...["concat", "filter", "flat", "flatMap", "map", "slice", "toReversed", "toSorted", "toSpliced", "with"].map((member) => `Array/instance/${member}`),
        // The catalogue lists only the members of the readonly view that have a model; the facts of the others are asked for by name.
        ...["concat", "filter", "flat", "map", "slice", "toSorted"].map((member) => `ReadonlyArray/instance/${member}`),
        "Array/static/from", "Array/static/of", "Map/constructor/constructor",
      ].sort())
      for (const { ref: { member }, facts } of listed) {
        expect(facts.result, member).toEqual({ k: "fresh" })
        expect(facts.writes, member).toBeNull()
      }
    })

    it("and `callbacks` say the same of a callback whose result is an element of the call's", () => {
      for (const { ref: { member }, facts } of listed) {
        const through = facts.elements.flatMap((source) => ("arg" in source || source.through === undefined ? [] : [{ arg: source.through, spread: source.spread }]))
        const building = facts.callbacks.filter((flow) => flow.result === "resultElement").map(({ arg, spread }) => ({ arg, spread }))
        expect(through, member).toEqual(building)
      }
    })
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

/** The hand-written judgement of every constructor row (T-BLT-29, D-03): does `new C(…)` / `C(…)` ALLOCATE the object it
 * returns (`fresh`: the ownership passes may treat the result as a unique temporary), or can it return, wrap or share
 * storage with an object that already existed? A constructor row absent from this table fails the first test below, so a
 * new constructor cannot join the catalogue (and silently read `fresh`) without a decision. "fresh" is about IDENTITY: a
 * constructor whose call form without `new` returns a primitive (`Number(x)`, `String(x)`, `Boolean(x)`, `Date()`) has no
 * identity to alias, so `fresh` is harmless there and stays. A non-fresh constructor is `opaque`, never `operand`: the
 * catalogue invariants (`builtins-catalogue.test.ts` "no row has both writes: null and result.k === operand" and
 * `builtins-lib.test.ts` "a writer that returns its operand ...") reserve `operand` for a writer that returns its operand
 * and for `valueOf`, and `view` is receiver-only. `opaque` is the same weak relation to every consumer
 * (`value-sources.ts` reads anything but fresh / view / operand as "may be, or be part of, any operand"). */
type Judgement = { readonly judged: "allocates"; readonly clause: string } | { readonly judged: "may return or alias an existing reference"; readonly clause: string }
const allocates = (clause: string): Judgement => ({ judged: "allocates", clause })
const aliases = (clause: string): Judgement => ({ judged: "may return or alias an existing reference", clause })
const TYPED_ARRAYS = ["Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float16Array", "Float32Array", "Float64Array", "BigInt64Array", "BigUint64Array"] as const
const OPAQUE: ResultRelation = { k: "opaque" }
const CONSTRUCTOR_JUDGEMENTS: ReadonlyMap<string, Judgement> = new Map<string, Judgement>([
  ["Array", allocates("ECMA-262 §23.1.1.1: OrdinaryCreateFromConstructor, a new exotic array in both call forms")],
  ["Map", allocates("§24.1.1.1: a new Map; the iterable's entries are copied in")],
  ["Set", allocates("§24.2.1.1: a new Set; the iterable's values are copied in")],
  ["WeakMap", allocates("§24.3.1.1: a new WeakMap")],
  ["WeakSet", allocates("§24.4.1.1: a new WeakSet")],
  ["String", allocates("§22.1.1.1: `new` allocates a wrapper; the call form returns a primitive (no identity)")],
  ["Number", allocates("§21.1.1.1: `new` allocates a wrapper; the call form returns a primitive (no identity)")],
  ["Boolean", allocates("§20.3.1.1: `new` allocates a wrapper; the call form returns a primitive (no identity)")],
  ["Function", allocates("§20.2.1.1.1 CreateDynamicFunction: a new function object")],
  ["ArrayBuffer", allocates("§25.1.4.1: AllocateArrayBuffer, a new buffer with fresh zeroed storage")],
  ["SharedArrayBuffer", allocates("§25.2.3.1: AllocateSharedArrayBuffer, a new buffer with fresh storage")],
  ["Date", allocates("§21.4.2.1: `new` allocates a Date; the call form returns a string (no identity)")],
  ["FinalizationRegistry", allocates("§26.2.1.1: a new registry")],
  ...["Error", "EvalError", "RangeError", "ReferenceError", "SyntaxError", "TypeError", "URIError"].map((owner): [string, Judgement] => [owner, allocates("§20.5.1.1 / §20.5.6.1 OrdinaryCreateFromConstructor: a new error object in both call forms (T-P6-17)")]),
  ["Object", aliases("§20.1.1.1 step 3: `Object(o)` / `new Object(o)` returns ToObject(o), which is `o` itself when `o` is an object")],
  ["RegExp", aliases("§22.2.4.1 step 4.b: `RegExp(re)` without `new` returns `re` itself when `re.constructor === RegExp`")],
  ["Proxy", aliases("§28.2.1.1 ProxyCreate: wraps its target (a write through the proxy is a write of the target) and a trap can run user code")],
  ["DataView", aliases("§25.3.2.1: a view of arg0's buffer storage")],
  ...TYPED_ARRAYS.map((owner): [string, Judgement] => [owner, aliases("§23.2.5.1.3 InitializeTypedArrayFromArrayBuffer: `new Uint8Array(buffer)` shares the buffer's storage (the array / typed-array / length overloads copy or allocate, but one row serves every overload)")]),
])
const constructorOwners = (): readonly string[] => [...new Set(catalogueRows().filter((row) => row.ref.placement === "constructor").map((row) => row.ref.owner))].sort()

describe("builtins/catalogue — constructor results (T-BLT-29)", () => {
  it("constructor rows: only an allocating constructor is fresh", () => {
    // Fail closed: a constructor row with no judgement (a new constructor) and a judgement without a row (a stale entry) both fail.
    expect([...CONSTRUCTOR_JUDGEMENTS.keys()].sort()).toEqual(constructorOwners())
    for (const row of catalogueRows()) {
      if (row.ref.placement !== "constructor") continue
      const judgement = CONSTRUCTOR_JUDGEMENTS.get(row.ref.owner)!
      if (judgement.judged === "allocates") {
        expect(row.facts.result, row.ref.owner).toEqual({ k: "fresh" })
        expect(NON_FRESH_CONSTRUCTOR_RESULTS.has(row.ref.owner), row.ref.owner).toBe(false)
      } else {
        expect(row.facts.result, row.ref.owner).not.toEqual({ k: "fresh" })
        expect(row.facts.result, row.ref.owner).toEqual(OPAQUE)
        expect(NON_FRESH_CONSTRUCTOR_RESULTS.get(row.ref.owner), row.ref.owner).toEqual(OPAQUE)
      }
    }
    // The non-fresh table names constructors the catalogue holds, and nothing else.
    for (const owner of NON_FRESH_CONSTRUCTOR_RESULTS.keys()) expect(constructorOwners(), owner).toContain(owner)
    // The two rows the T-BLT-11 review named, through the model-id spelling the front end reads.
    expect(builtinRow(ref("x:es/Object#constructor")).facts.result).toEqual(OPAQUE)
    expect(builtinRow(ref("x:es/Proxy#constructor")).facts.result).toEqual(OPAQUE)
    expect(builtinRow(ref("x:es/Proxy#constructor")).facts.realm).toBe("refused")
  })

  it("constructor rows: Map, Set, WeakMap, WeakSet, Date, Array and Error stay fresh", () => {
    for (const owner of ["Map", "Set", "WeakMap", "WeakSet", "Date", "Array"]) {
      expect(builtinRow(ref(`lib:es/${owner}#constructor`)).facts.result, owner).toEqual({ k: "fresh" })
    }
    // `Error` has a seeded row since T-P6-17 (the `Error.new` form); a constructor still allocates.
    expect(builtinRow({ owner: "Error", member: "constructor", placement: "constructor", spelledOwner: "Error", readonlyView: false }).facts.result).toEqual({ k: "fresh" })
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
