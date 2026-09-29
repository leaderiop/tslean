import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { MUTATING_MEMBERS, mutatingMemberOf, parseBuiltinMember, returnsFreshContainer } from "../src/mutating-members.ts"

/** T-P0-47: the receiver-mutating member table is checked against the
 * TypeScript lib declarations, not against the author's memory. Every member of
 * every built-in the table lists is either in the table (it writes its operand)
 * or on the explicit READ_ONLY list below (it does not); a member a new lib adds
 * belongs to neither, and the test fails until somebody decides which. The
 * decisions follow ECMA-262 (the algorithm text of each member), quoted in
 * `mutating-members.ts`. */

// The lib declarations sit next to the platform executable; `typescript` does not
// export `getExePath` (only `./package.json`), so it is loaded by file URL.
const typescriptRoot = path.dirname(createRequire(import.meta.url).resolve("typescript/package.json"))
const { default: getExePath } = (await import(pathToFileURL(path.join(typescriptRoot, "lib/getExePath.js")).href)) as { default: () => string }
const libDir = path.dirname(getExePath())

/** Interface (and `namespace Reflect`) member names of every lib declaration, merged. */
function libMembers(): Map<string, Set<string>> {
  const owners = new Map<string, Set<string>>()
  const add = (owner: string, member: string): void => {
    const set = owners.get(owner) ?? new Set<string>()
    set.add(member)
    owners.set(owner, set)
  }
  for (const file of readdirSync(libDir).filter((f) => /^lib\..*\.d\.ts$/.test(f))) {
    const text = readFileSync(path.join(libDir, file), "utf8")
    for (const block of text.matchAll(/^(?:declare )?interface ([A-Za-z0-9_$]+)(?:<[^{]*?>)?(?: extends [^{]*)? \{\n([\s\S]*?)^\}/gm)) {
      for (const member of block[2]!.matchAll(/^    (?:readonly )?(?:\/\*[^*]*\*\/ )?([A-Za-z_$][\w$]*)\??\s*[(<:]/gm)) add(block[1]!, member[1]!)
    }
    for (const block of text.matchAll(/^declare namespace Reflect \{\n([\s\S]*?)^\}/gm)) {
      for (const member of block[1]!.matchAll(/^    function ([A-Za-z_$][\w$]*)/gm)) add("Reflect", member[1]!)
    }
  }
  return owners
}

const words = (text: string): ReadonlySet<string> => new Set(text.split(/\s+/).filter((w) => w !== ""))

const TYPED_ARRAY_READ_ONLY = words(
  "BYTES_PER_ELEMENT at buffer byteLength byteOffset entries every filter find findIndex findLast findLastIndex forEach includes indexOf join keys lastIndexOf length map reduce reduceRight slice some subarray toLocaleString toReversed toSorted toString valueOf values with",
)
const ARRAY_READ_ONLY = words(
  "at concat entries every filter find findIndex findLast findLastIndex flat flatMap forEach includes indexOf join keys lastIndexOf length map reduce reduceRight slice some toLocaleString toReversed toSorted toSpliced toString values with",
)

/** Members that do not write their operand. `subarray` returns a view of the
 * same buffer (aliasing, not mutation); `slice` and the `to*`/`with` copies
 * allocate; the getters read. */
const READ_ONLY: Readonly<Record<string, ReadonlySet<string>>> = {
  Array: ARRAY_READ_ONLY,
  ReadonlyArray: ARRAY_READ_ONLY,
  Map: words("entries forEach get has keys size values"),
  Set: words("difference entries forEach has intersection isDisjointFrom isSubsetOf isSupersetOf keys size symmetricDifference union values"),
  WeakMap: words("get has"),
  WeakSet: words("has"),
  Date: words(
    "getDate getDay getFullYear getHours getMilliseconds getMinutes getMonth getSeconds getTime getTimezoneOffset getUTCDate getUTCDay getUTCFullYear getUTCHours getUTCMilliseconds getUTCMinutes getUTCMonth getUTCSeconds getVarDate toDateString toISOString toJSON toLocaleDateString toLocaleString toLocaleTimeString toString toTemporalInstant toTimeString toUTCString valueOf",
  ),
  // `lastIndex` and the flag accessors are properties, not methods; `exec`/`test` write `lastIndex`.
  RegExp: words("dotAll flags global hasIndices ignoreCase lastIndex multiline source sticky unicode unicodeSets"),
  DataView: words("buffer byteLength byteOffset getBigInt64 getBigUint64 getFloat16 getFloat32 getFloat64 getInt16 getInt32 getInt8 getUint16 getUint32 getUint8"),
  ArrayBuffer: words("byteLength slice"),
  SharedArrayBuffer: words("byteLength slice"),
  FinalizationRegistry: words(""),
  ObjectConstructor: words(
    "create entries fromEntries getOwnPropertyDescriptor getOwnPropertyDescriptors getOwnPropertyNames getOwnPropertySymbols getPrototypeOf groupBy hasOwn is isExtensible isFrozen isSealed keys new prototype values",
  ),
  Atomics: words("isLockFree load notify pause wait waitAsync"),
  // Function members of `namespace Reflect` that neither define, delete, set, freeze nor invoke.
  Reflect: words("construct get getOwnPropertyDescriptor getPrototypeOf has isExtensible ownKeys"),
  // `apply` / `bind` / `call` are the indirect invocations of the table; the rest read.
  CallableFunction: words(""),
  NewableFunction: words(""),
  Function: words("arguments caller length name prototype toString"),
}
;(READ_ONLY as Record<string, ReadonlySet<string>>)["Uint8Array"] = new Set([...TYPED_ARRAY_READ_ONLY, "toBase64", "toHex"])
for (const owner of ["Int8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float16Array", "Float32Array", "Float64Array", "BigInt64Array", "BigUint64Array"]) {
  ;(READ_ONLY as Record<string, ReadonlySet<string>>)[owner] = TYPED_ARRAY_READ_ONLY
}

/** Members the TypeScript lib does not declare (ECMA-262 Annex B), kept in the
 * table for code that reaches them through `any`. */
const NOT_DECLARED = new Set(["Date#setYear", "Object#__defineGetter__", "Object#__defineSetter__"])

const ownersOfTable = [...new Set(MUTATING_MEMBERS.map((m) => m.owner))].filter((o) => o !== "Object")

describe("mutating-members table vs the TypeScript lib (T-P0-47)", () => {
  const lib = libMembers()

  it("reads the lib declarations", () => {
    expect(lib.get("Array")?.has("push")).toBe(true)
    expect(lib.get("Reflect")?.has("set")).toBe(true)
    expect(lib.size).toBeGreaterThan(200)
  })

  it("lists only members that exist (no typo can hide a refusal)", () => {
    for (const entry of MUTATING_MEMBERS) {
      // `ReadonlyArray` declares none of the array mutators: a call resolves there only through a cast.
      if (NOT_DECLARED.has(`${entry.owner}#${entry.member}`) || entry.owner === "ReadonlyArray") continue
      // `Object` is the alias owner of the `ObjectConstructor` statics (and of the Annex B accessors).
      if (entry.owner === "Object") continue
      expect(lib.get(entry.owner)?.has(entry.member), `${entry.owner}#${entry.member} is not declared by the lib`).toBe(true)
    }
  })

  it("classifies EVERY member of every listed built-in as mutating or read-only", () => {
    const unclassified: string[] = []
    for (const owner of ownersOfTable) {
      const members = lib.get(owner)
      expect(members, `lib has no ${owner}`).toBeDefined()
      const readOnly = READ_ONLY[owner]
      expect(readOnly, `no READ_ONLY list for ${owner}`).toBeDefined()
      const mutating = new Set(MUTATING_MEMBERS.filter((m) => m.owner === owner).map((m) => m.member))
      for (const member of members ?? []) {
        if (!mutating.has(member) && !readOnly?.has(member)) unclassified.push(`${owner}#${member}`)
        if (mutating.has(member) && readOnly?.has(member)) unclassified.push(`${owner}#${member} (both)`)
      }
    }
    expect(unclassified).toEqual([])
  })

  it("treats every member of every lib iterator/generator interface as mutating", () => {
    const owners = [...lib.keys()].filter((o) => /(?:Iterator|Generator|IteratorObject)$/.test(o))
    expect(owners.length).toBeGreaterThanOrEqual(3)
    for (const owner of owners) {
      for (const member of lib.get(owner) ?? []) {
        expect(mutatingMemberOf(`x:es/${owner}#prototype.${member}`), `${owner}#${member}`).toBeDefined()
      }
    }
  })

  it("never flags a read-only member of a listed built-in", () => {
    for (const owner of ownersOfTable) {
      for (const member of READ_ONLY[owner] ?? []) {
        expect(mutatingMemberOf(`x:es/${owner}#prototype.${member}`), `${owner}#${member}`).toBeUndefined()
        expect(mutatingMemberOf(`x:es/${owner}#${member}`), `${owner}.${member}`).toBeUndefined()
      }
    }
  })
})

describe("mutatingMemberOf / parseBuiltinMember", () => {
  it("parses instance and static ids of an ES built-in only", () => {
    expect(parseBuiltinMember("x:es/Array#prototype.push")).toEqual({ owner: "Array", member: "push", instance: true })
    expect(parseBuiltinMember("lib:es/Map#prototype.set")).toEqual({ owner: "Map", member: "set", instance: true })
    expect(parseBuiltinMember("x:es/ObjectConstructor#assign")).toEqual({ owner: "ObjectConstructor", member: "assign", instance: false })
    expect(parseBuiltinMember("x:effect/Ref#set")).toBeUndefined()
    expect(parseBuiltinMember("pkg:effect/Effect#gen")).toBeUndefined()
  })

  it("names the operand: the receiver, or the first argument of a static", () => {
    expect(mutatingMemberOf("x:es/Array#prototype.push")).toMatchObject({ operand: "receiver", returnsOperand: false })
    expect(mutatingMemberOf("x:es/Array#prototype.sort")).toMatchObject({ operand: "receiver", returnsOperand: true })
    expect(mutatingMemberOf("x:es/Map#prototype.set")).toMatchObject({ operand: "receiver", returnsOperand: true })
    expect(mutatingMemberOf("x:es/ObjectConstructor#assign")).toMatchObject({ operand: "firstArg", returnsOperand: true })
    expect(mutatingMemberOf("x:es/Reflect#set")).toMatchObject({ operand: "firstArg" })
  })

  it("judges an owner the table has not been taught by member name (never assumes it harmless)", () => {
    expect(mutatingMemberOf("x:es/SomeFutureCollection#prototype.push")).toBeDefined()
    expect(mutatingMemberOf("x:es/SomeFutureCollection#prototype.frobnicate")).toBeUndefined()
    // A static of an unknown owner is not guessed from an instance member's name.
    expect(mutatingMemberOf("x:es/SomeFutureConstructor#push")).toBeUndefined()
  })

  it("does not flag reads", () => {
    for (const id of ["x:es/Array#prototype.slice", "lib:es/ReadonlyArray#prototype.map", "x:es/ReadonlyMap#prototype.get", "lib:es/Set#prototype.has", "x:es/ObjectConstructor#keys", "x:es/NumberConstructor#isFinite"]) {
      expect(mutatingMemberOf(id), id).toBeUndefined()
    }
  })

  it("knows the members that allocate their result", () => {
    for (const id of ["x:es/ReadonlyArray#prototype.slice", "lib:es/Array#prototype.map", "lib:es/String#prototype.split", "x:es/ObjectConstructor#keys", "x:es/ArrayConstructor#from"]) {
      expect(returnsFreshContainer(id), id).toBe(true)
    }
    for (const id of ["x:es/Array#prototype.push", "x:es/Map#prototype.get", "x:es/Array#prototype.find", "x:es/Array#prototype.pop", "x:es/Array#prototype.sort"]) {
      expect(returnsFreshContainer(id), id).toBe(false)
    }
  })
})
