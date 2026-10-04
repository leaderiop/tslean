import { describe, expect, it } from "vitest"
import { mutatingMemberOf, parseBuiltinMember, returnsFreshContainer } from "../src/mutating-members.ts"

/** The unit cases of `mutatingMemberOf` / `parseBuiltinMember` / `returnsFreshContainer`. The table's
 * classification against the TypeScript lib (T-P0-47) moved to `builtins-lib.test.ts` (T-BLT-04), which
 * checks every member of every catalogued owner against the catalogue. This file is deleted with
 * `mutating-members.ts` by T-BLT-02. */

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
