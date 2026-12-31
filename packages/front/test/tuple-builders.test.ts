import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { beforeAll, beforeEach, describe, expect, it } from "vitest"
import type { TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { catalogueRows } from "@ts-lean/tsir/builtins"
import { admittedLocalBuilders, findReceiverMutations, refuseReceiverMutation } from "../src/lower/receiver-mutation.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-300: a tuple is no builder. `const t: [number[]] = [[1, 2]]; t.pop(); return t.length` was emitted as a list
 * update of the only member with the length of the type, and Lean proved 1 where Node returns 0. */

const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const REL = "packages/front/test/fixtures/tuple-builders/input.ts"

const THROWS = Symbol("a TypeError")
/** Refused `TSL-E313`: the arguments each is run with, and what Node does. */
const WRITES: Readonly<Record<string, readonly [readonly unknown[], unknown]>> = {
  popLength: [[], 0], popMember: [[], true], popMemberLength: [[], THROWS], shiftLength: [[], 0], pushLength: [[], 2],
  unshiftMember: [[], 1], spliceLength: [[], 0], takenPop: [[], 0], takenShift: [[], 0],
  sortMember: [[], 1], reverseMember: [[], 1], fillMember: [[], 7], copyMember: [[], 1],
  onePush: [[], 2], pairPop: [[], 1], mixedPop: [[], 1], nestedPop: [[], 0], recordPop: [[], 0],
  throughLet: [[], 0], throughNamed: [[], 0], throughAgain: [[], 0], throughGeneric: [[], 0], throughConditionalType: [[], 0],
  throughOptional: [[], 0], throughChain: [[], 0], throughCast: [[], 0], throughConditional: [[true], 0], throughName: [[], 0],
  throughParameter: [[[[1, 2]]], 0], throughLoop: [[1], 0], throughLambda: [[[1, 2]], [0, 0]], throughTest: [[], 0],
  throughSeal: [[], THROWS], throughSort: [[], 0], throughResult: [[], 0], throughMapEntry: [["k"], 1],
  optionalPop: [[], 0], optionalTaken: [[], 0], optionalPush: [[], 2], nullablePop: [[], 0], nullishPop: [[], 0],
  optionalTemporary: [[], 1], nullableTemporary: [[], 1], optionalParameter: [[[[1, 2]]], 0],
  arrayParameter: [[[4]], 2], arrayField: [[{ xs: [4] }], 2], arrayConditional: [[true], 2], absentEntry: [["b"], 1], absentEntryNull: [["b"], 1],
  temporaryPop: [[], 2], temporaryPush: [[], 2], temporaryReverse: [[], 2], temporarySort: [[], 1], temporaryFill: [[], 1],
}
/** Extracted, and what Node returns. */
const ACCEPTED: Readonly<Record<string, readonly [readonly unknown[], unknown]>> = {
  readMember: [[], 4], readMembers: [[], true], readCopy: [[], 1], popCopy: [[], 3], popSpread: [[], 1], sealTuple: [[], 1], assignTuple: [[], 3],
  inferred: [[], 0], inferredTaken: [[], 0], annotated: [[], 1], named: [[], 1], optional: [[], 2], ofRest: [[], 1], ofTuples: [[], 1],
  temporaryArray: [[], 2], mapEntry: [["k"], new Map([["k", [2]]])],
  optionalSlice: [[[4]], 2], nullableSlice: [[[4]], 7], optionalResult: [[], 5], optionalResultTaken: [[], 6], optionalSplice: [[[4, 5]], 5],
  optionalCast: [[], 2], nullableCast: [[], 2], nullishCast: [[], 2], optionalSort: [[[3, 2]], 2], optionalReverse: [[[3, 2]], [2, 3]],
  entrySort: [[new Map([["a", [3, 2]]])], [2, 3]], entryFilterSort: [[new Map([["a", [3, 1, 2]]])], [2, 3]], entryPresent: [["k"], new Map([["k", [2]]])],
}
/** Refused under another code: an assignment in place, or a type the mapper does not take. */
const OTHER: Readonly<Record<string, string>> = {
  throughIndex: "TSL-E314", throughLength: "TSL-E314",
  optionalMember: "TSL-E115", restMember: "TSL-E115", subclass: "TSL-E104", subclassTemporary: "TSL-E104",
  optionalSubclass: "TSL-E104", optionalOptionalMember: "TSL-E115",
}

describe("T-P6-300 a write in place on a tuple (TSL-E313)", () => {
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  let node!: Record<string, (...args: readonly unknown[]) => unknown>
  beforeAll(async () => {
    node = (await import(pathToFileURL(join(ROOT, REL)).href)) as typeof node
  })
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached("packages/front/test/fixtures/tuple-builders/tsconfig.json", ROOT))
  })
  const outcome = (name: string) => outcomes.find((o) => o.decl === `v:${REL}#${name}`)

  it("lists every export of the fixture once", () => {
    expect([...Object.keys(WRITES), "constantPush", ...Object.keys(ACCEPTED), ...Object.keys(OTHER)].sort()).toEqual(Object.keys(node).sort())
  })

  it.each(Object.entries(WRITES))("refuses %s", (name, [args, value]) => {
    if (value === THROWS) expect(() => node[name]!(...args)).toThrow(TypeError)
    else expect(node[name]!(...args)).toStrictEqual(value)
    expect(outcome(name)).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
  })

  it("refuses the write in the initialiser of a module constant", () => {
    expect(node["constantPush"]).toBe(2)
    expect(outcome("constantPush")).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
  })

  it.each(Object.entries(ACCEPTED))("extracts %s", (name, [args, value]) => {
    expect(node[name]!(...args)).toStrictEqual(value)
    expect(outcome(name)).toMatchObject({ status: "extracted", codes: [] })
  })

  it.each(Object.entries(OTHER))("refuses %s under %s", (name, code) => {
    expect(outcome(name)).toMatchObject({ status: "refused", codes: [code] })
  })

  it("names the tuple at the place of the write, and only there", () => {
    const at = (name: string) => program.diagnostics.filter((d) => d.code === "TSL-E313" && d.span.line === outcomes.find((o) => o.decl === `v:${REL}#${name}`)?.span?.line)
    const tuple = "which is a tuple and not an array: its length and the place of each member are fixed by its type"
    expect(at("popLength").map((d) => d.message)).toEqual([expect.stringContaining(`\`Array#pop\` mutates its receiver, the local \`t\`, ${tuple}`)])
    expect(at("temporaryPush").map((d) => d.message)).toEqual([expect.stringContaining(`\`Array#push\` mutates its receiver, a fresh value, ${tuple}`)])
    // A sealed tuple is refused for what it is, before what was done to it.
    expect(at("throughSeal").map((d) => d.message)).toEqual([expect.stringContaining(`the local \`t\`, ${tuple}`)])
    // The write goes through a second name, whose type is an array: the general reason.
    expect(at("throughName").map((d) => d.message)).toEqual([expect.not.stringContaining(tuple)])
    // An optional tuple is one; an optional array is not, and says who holds it.
    for (const name of ["optionalPop", "nullablePop", "nullishPop"]) expect(at(name).map((d) => d.message), name).toEqual([expect.stringContaining(`the local \`t\`, ${tuple}`)])
    const held = { arrayParameter: "the parameter `xs`", arrayField: "the field `xs` of the parameter `r`", arrayConditional: "a library constant" }
    for (const [name, who] of Object.entries(held)) expect(at(name).map((d) => d.message), name).toEqual([expect.stringContaining(`${who}; the value semantics cannot carry that update`)])
    for (const name of ["absentEntry", "absentEntryNull"]) expect(at(name).map((d) => d.message), name).toEqual([expect.stringContaining("the local `e`, and it does not start as a new value that the function made")])
  })
})

describe("T-P6-300 every member of the catalogue that writes an array, on a list and on a tuple", () => {
  const span = { file: "input.ts", start: 0, end: 1, line: 1, column: 1 }
  const num: TsirType = { k: "num" }
  const list: TsirType = { k: "array", elem: num, readonly: false }
  const optional = (some: TsirType): readonly TsirType[] => (["undef", "null", "both"] as const).map((none) => ({ k: "option", some, none }))
  const lists: readonly TsirType[] = [list, ...optional(list)]
  const tuples = ([[num], [list], [num, num]] as const).flatMap((elems): readonly TsirType[] => {
    const tuple: TsirType = { k: "tuple", elems, readonly: false }
    return [tuple, ...optional(tuple)]
  })
  const literal = (type: TsirType): TsirExpr => ({ k: "array", items: [], type, span })
  const one: TsirExpr = { k: "lit", value: 1, type: num, span }
  const written = (ext: string, receiver: TsirExpr): TsirExpr => ({ k: "extCall", ext: ext as never, receiver, args: [one], type: num, span })
  const writers = catalogueRows().filter(({ ref, facts }) => ref.owner === "Array" && facts.writes !== null)

  it("a write of a fresh value: accepted on a list, refused on a tuple, optional or not", () => {
    expect(writers.map(({ ref }) => ref.member).sort()).toEqual(["copyWithin", "fill", "pop", "push", "reverse", "shift", "sort", "splice", "unshift"])
    for (const { ref } of writers) {
      const write = (type: TsirType): TsirExpr => written(`x:es/Array#prototype.${ref.member}`, literal(type))
      for (const type of lists) expect(findReceiverMutations(write(type)), ref.member).toEqual([])
      for (const type of tuples) expect(findReceiverMutations(write(type)), ref.member).toMatchObject([{ fixed: true, restricted: false }])
    }
  })

  it("a write of a local: no tuple is a builder, by a statement or by the element it takes", () => {
    for (const { ref } of writers.filter(({ facts }) => facts.rebinds !== null)) {
      const admitted = (type: TsirType, taken: boolean): boolean => {
        const update = written(`x:es/Array#prototype.${ref.member}`, { k: "var", ref: "l:t" as never, type, span })
        const body: readonly TsirStmt[] = [
          { k: "let", id: "l:t" as never, name: "t", type, mutable: false, init: literal(type) },
          taken ? { k: "let", id: "l:x" as never, name: "x", type: num, mutable: false, init: update } : { k: "expr", expr: update },
        ]
        return admittedLocalBuilders(body).has(update)
      }
      for (const type of lists) {
        expect(admitted(type, false), ref.member).toBe(true)
        expect(admitted(type, true), ref.member).toBe(ref.member === "pop" || ref.member === "shift")
      }
      for (const type of tuples) for (const taken of [false, true]) expect(admitted(type, taken), ref.member).toBe(false)
    }
  })

  it("a type the mapper refused is left to its own code, under an option too", () => {
    const refused = { code: "TSL-E104", category: "error", message: "a refused type", span } as unknown as TsirType
    const push = (type: TsirType) => findReceiverMutations(written("x:es/Array#prototype.push", literal(type)))
    for (const type of [refused, ...optional(refused)]) expect(push(type)).toEqual([])
    // Any other type that is no array is refused, whatever it is.
    for (const type of [num, ...optional(num)]) expect(push(type)).toMatchObject([{ fixed: true }])
  })

  it("an update of a map, a set or a date is not asked for a list, and neither is a static that keeps the members", () => {
    const map: TsirType = { k: "map", key: num, value: num }
    expect(findReceiverMutations(written("x:es/Map#prototype.set", literal(map)))).toEqual([])
    expect(findReceiverMutations({ k: "extCall", ext: "x:es/ObjectConstructor#seal" as never, args: [literal(tuples[0]!)], type: tuples[0]!, span })).toEqual([])
  })

  it("a receiver the lowering did not keep is said to be one, not a tuple", () => {
    const message = refuseReceiverMutation({ k: "extCall", ext: "x:es/Array#prototype.push" as never, args: [one], type: num, span })?.message
    expect(message).toContain("a receiver the lowering did not keep; the value semantics cannot carry that update")
  })
})
