import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { beforeAll, beforeEach, describe, expect, it } from "vitest"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { catalogueRows } from "@ts-lean/tsir/builtins"
import { programFreshResults, programWritableResults } from "../src/ownership/local.ts"
import { refuseReceiverMutation } from "../src/lower/receiver-mutation.ts"
import { isFreshStorage, isWritableStorage, restrictsItsOperand, writeCallOf } from "../src/value-sources.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-294: a builder is storage the program can still extend and write. `Object.freeze`, `Object.seal` and
 * `Object.preventExtensions` return their operand, so the storage they return is fresh, and a write of it was emitted as
 * an update that completes where Node throws a `TypeError`. */

const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const REL = "packages/front/test/fixtures/sealed-builders/input.ts"

/** Refused, and Node throws: the arguments each is run with. */
const THROWS: Readonly<Record<string, readonly unknown[]>> = {
  sealPush: [], sealUnshift: [], sealPop: [], sealTakenPop: [], sealShift: [], sealSplice: [],
  preventPush: [], preventSplice: [], freezePush: [], freezePop: [], freezeSplice: [],
  freezeSortTemporary: [], sealPushTemporary: [],
  throughCast: [], throughThen: [true], throughElse: [true], throughLogic: [], throughWriter: [], throughAssign: [], throughTwo: [],
  inLoop: [1], inLambda: [[1]], inMapEntry: ["k"], assignToFrozen: [],
  fromSealed: [], fromSealedLocal: [], fromSealedLater: [], fromSealedByCallee: [], fromSealedLocalByCallee: [], fromSealedOnOnePath: [true], fromSealedAtTheEnd: [2],
}
/** Refused although Node completes: the arguments, and what Node returns. */
const CONSERVATIVE: Readonly<Record<string, unknown>> = { sealSortTemporary: [1, 2], preventPop: 0, assignToSealed: { n: 2 } }
/** Extracted, and what Node returns. */
const ACCEPTED: Readonly<Record<string, readonly [readonly unknown[], unknown]>> = {
  sealedMap: [[], 1], sealedMapDelete: [[], 0], preventedSet: [[], 1], sealedDate: [[], 5], sealedMapTemporary: [[], 1], fromSealedMap: [[], 1],
  sealedCopyOfBuilder: [[], [1, 2]], copyOfSealed: [[], 2], sliceOfSealed: [[], 2], restrictedTwice: [[], [1]], readOfSealed: [[], 1],
  sortedThenPushed: [[], 3], assignedThenPushed: [[], 2], fromOpen: [[], 2], fromOpenOrLiteral: [[true], 2], fromOpenAtTheEnd: [[2], 2], fromOpenBesideSealed: [[], 2],
  openMapEntry: [["k"], new Map([["k", [1, 3]]])],
}

describe("T-P6-294 a write of restricted storage (TSL-E313)", () => {
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  let node!: Record<string, (...args: readonly unknown[]) => unknown>
  beforeAll(async () => {
    node = (await import(pathToFileURL(join(ROOT, REL)).href)) as typeof node
  })
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached("packages/front/test/fixtures/sealed-builders/tsconfig.json", ROOT))
  })
  const outcome = (name: string) => outcomes.find((o) => o.decl === `v:${REL}#${name}`)

  it("lists every export of the fixture once", () => {
    expect([...Object.keys(THROWS), ...Object.keys(CONSERVATIVE), ...Object.keys(ACCEPTED)].sort()).toEqual(Object.keys(node).sort())
  })

  it.each(Object.entries(THROWS))("refuses %s, which throws a TypeError in Node", (name, args) => {
    expect(() => node[name]!(...args)).toThrow(TypeError)
    expect(outcome(name)).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
  })

  it.each(Object.entries(CONSERVATIVE))("refuses %s, which completes in Node: the rule does not depend on which write it is", (name, value) => {
    expect(node[name]!()).toStrictEqual(value)
    expect(outcome(name)).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
  })

  it.each(Object.entries(ACCEPTED))("extracts %s, which completes in Node", (name, [args, value]) => {
    expect(node[name]!(...args)).toStrictEqual(value)
    expect(outcome(name)).toMatchObject({ status: "extracted", codes: [] })
  })

  it("says that the storage was restricted, for a local and for a temporary, and not where it was not", () => {
    const messages = program.diagnostics.filter((d) => d.code === "TSL-E313").map((d) => d.message)
    const restricted = "whose storage `Object.freeze`, `Object.seal` or `Object.preventExtensions` restricted"
    expect(messages.some((m) => m.includes(`\`Array#push\` mutates its receiver, the local \`o\`, ${restricted}`))).toBe(true)
    expect(messages.some((m) => m.includes(`\`Array#push\` mutates its receiver, a fresh value, ${restricted}`))).toBe(true)
    expect(messages.some((m) => m.includes(`\`ObjectConstructor.assign\` mutates its first argument, a fresh value, ${restricted}`))).toBe(true)
    // The array stored in the map is an element of it: the local that reads it holds no fresh storage.
    expect(messages.filter((m) => m.includes("the local `e`"))).toEqual([expect.not.stringContaining(restricted)])
  })

  it("the functions whose result the caller can write: a subset of the fresh results, by what every return hands back", () => {
    const names = (ids: ReadonlySet<string>): string[] => [...ids].filter((id) => id.startsWith(`v:${REL}#`)).map((id) => id.replace(/^.*#/, ""))
    const fresh = names(programFreshResults(program))
    const writable = names(programWritableResults(program))
    const helpers = ["sealed", "sealedLocal", "sealedLater", "sealedByCallee", "sealedLocalByCallee", "sealedOnOnePath", "sealedAtTheEnd"]
    expect(fresh).toEqual(expect.arrayContaining([...helpers, "open", "sealedIndex"]))
    expect(writable).toEqual(expect.arrayContaining(["open", "sealedIndex", "openAtTheEnd", "openBesideSealed"]))
    expect(writable.filter((name) => helpers.includes(name))).toEqual([])
    expect(writable.filter((name) => !fresh.includes(name))).toEqual([])
  })
})

describe("T-P6-294 isWritableStorage", () => {
  const span = { file: "input.ts", line: 1, column: 1, endLine: 1, endColumn: 2 } as never
  const num: TsirType = { k: "num" }
  const array: TsirType = { k: "array", elem: num, readonly: false }
  const fresh = (type: TsirType): TsirExpr => ({ k: "array", items: [], type, span })
  const statically = (ext: string, operand: TsirExpr): TsirExpr => ({ k: "extCall", ext: ext as never, args: [operand], type: operand.type, span })
  const seal = (operand: TsirExpr): TsirExpr => statically("x:es/ObjectConstructor#seal", operand)

  it("a call that returns its operand restricted is fresh storage and not writable, unless its updates write a slot", () => {
    for (const member of ["freeze", "seal", "preventExtensions"]) {
      const of = (type: TsirType): TsirExpr => statically(`x:es/ObjectConstructor#${member}`, fresh(type))
      expect(isFreshStorage(of(array)), member).toBe(true)
      expect(isWritableStorage(of(array)), member).toBe(false)
      expect(isWritableStorage(of({ k: "map", key: num, value: num })), member).toBe(true)
      expect(isWritableStorage(of({ k: "set", elem: num })), member).toBe(true)
      expect(isWritableStorage(of({ k: "opaque", origin: { k: "lib", name: "es/Date" } })), member).toBe(true)
      // `Record<string, number>`: its entries are properties of a plain object.
      expect(isWritableStorage(of({ k: "map", key: { k: "str" }, value: num, plain: true })), member).toBe(false)
    }
  })

  it("the members that restrict their operand are the three of ECMA-262, among every row of the catalogue", () => {
    const restricting = catalogueRows().filter(({ ref, facts }) => {
      if (facts.writes === null) return false
      const instance = ref.placement === "instance"
      const id = `x:es/${ref.owner}#${instance ? "prototype." : ""}${ref.member}`
      const write = writeCallOf({ k: "extCall", ext: id as never, ...(instance ? { receiver: fresh(array) } : {}), args: [fresh(array)], type: array, span })
      expect(write, id).toBeDefined()
      return restrictsItsOperand(write!)
    })
    expect(restricting.map(({ ref }) => `${ref.owner}#${ref.member}`).sort()).toEqual(["Object#freeze", "Object#preventExtensions", "Object#seal"])
  })

  it("a static that redefines a property or the prototype is not writable whatever it is given (`TSL-E310` refuses both today)", () => {
    for (const member of ["defineProperty", "defineProperties", "setPrototypeOf"]) {
      for (const type of [array, { k: "map", key: num, value: num } as const]) expect(isWritableStorage(statically(`x:es/ObjectConstructor#${member}`, fresh(type))), member).toBe(false)
    }
  })

  it("`Object.assign` and a method that returns its receiver are as writable as their operand", () => {
    const sort = (operand: TsirExpr): TsirExpr => ({ k: "extCall", ext: "x:es/Array#prototype.sort" as never, receiver: operand, args: [], type: array, span })
    for (const through of [sort, (operand: TsirExpr) => statically("x:es/ObjectConstructor#assign", operand)]) {
      expect(isWritableStorage(through(fresh(array)))).toBe(true)
      expect(isWritableStorage(through(seal(fresh(array))))).toBe(false)
    }
  })

  it("an invocation of a function value is refused as one, whatever was done to the function", () => {
    const fn: TsirType = { k: "fn", params: [], result: num, throws: null }
    const frozen = statically("x:es/ObjectConstructor#freeze", { k: "lambda", params: [], captures: [], body: { k: "lit", value: 1, type: num, span }, type: fn, span } as unknown as TsirExpr)
    expect(isFreshStorage(frozen) && !isWritableStorage(frozen)).toBe(true)
    const message = refuseReceiverMutation({ k: "extCall", ext: "x:es/CallableFunction#prototype.call" as never, receiver: frozen, args: [], type: num, span })?.message
    expect(message).toContain("invokes a function value the IR does not carry")
  })

  it("a user call is writable when the given set names it, and shared storage never is", () => {
    const call: TsirExpr = { k: "call", callee: "v:input.ts#f" as never, args: [], type: array, span }
    expect(isWritableStorage(call)).toBe(false)
    expect(isWritableStorage(call, new Set(["v:input.ts#f"]))).toBe(true)
    expect(isWritableStorage({ k: "var", ref: "l:o" as never, type: array, span })).toBe(false)
  })
})
