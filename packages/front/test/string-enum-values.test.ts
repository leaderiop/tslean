import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeEach, describe, expect, it } from "vitest"
import { programTypeTable, valueCodec, type TsirType, type ValueCodec } from "../../tsir/src/index.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-194: the `members` of an `enum` declaration are the values of a TypeScript string enum, not the names of its members,
 * so the codec (and through it the oracle and DRT) reads the strings the program holds. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/string-enum-values"
const FILE = `${DIR}/input.ts`

describe("a string enum is the strings its members hold (T-P6-194)", () => {
  let extraction!: Extraction, codec!: ValueCodec
  /** The enums as Node holds them. */
  let node!: Readonly<Record<"Color" | "Swap" | "Twice" | "Merge", Readonly<Record<string, string>>>>
  beforeEach(async () => {
    extraction = await extractCached(`${DIR}/tsconfig.json`, REPO)
    codec = valueCodec(programTypeTable(extraction.program.modules))
    node = (await import(pathToFileURL(join(REPO, FILE)).href)) as typeof node
  })
  const module = () => extraction.program.modules.find((m) => m.path === FILE)!
  const membersOf = (name: string): readonly string[] | undefined => {
    const decl = module().types.find((d) => d.id === `t:${FILE}#${name}`)
    return decl?.k === "enum" ? decl.members : undefined
  }
  const paramOf = (name: string): TsirType => module().functions.find((f) => f.name === name)!.params[0]!.type
  const roundTrip = (value: unknown, type: TsirType): unknown => codec.decode(codec.encode(value, type), type)

  it("declares the values, in the order of the members, each once", () => {
    expect(membersOf("Color")).toEqual(["red", "blue"])
    expect(membersOf("Swap")).toEqual(["b", "a", "2w"])
    expect(membersOf("Twice")).toEqual(["x", "y"])
  })

  it("reads every value the program holds, and no name", () => {
    for (const [fn, values] of [["isRed", Object.values(node.Color)], ["swap", Object.values(node.Swap)], ["twice", Object.values(node.Twice)]] as const) {
      for (const value of values) expect(roundTrip(value, paramOf(fn)), `${fn} ${value}`).toBe(value)
    }
    for (const [fn, name] of [["isRed", "Red"], ["isRed", "Blue"], ["swap", "two words"], ["swap", "Again"], ["twice", "First"]] as const) {
      expect(() => codec.encode(name, paramOf(fn)), `${fn} ${name}`).toThrow(`got "${name}"`)
      expect(() => codec.decode({ k: "str", value: name }, paramOf(fn)), `${fn} ${name}`).toThrow("expected a member of")
    }
  })

  it("reads the values as the elements of a set and the keys of a map", () => {
    const set = new Set(Object.values(node.Color)), map = new Map(Object.values(node.Color).map((value, i) => [value, i]))
    expect([...set]).toEqual(["red", "blue"])
    expect(roundTrip(set, paramOf("size"))).toEqual(set)
    expect(roundTrip(map, paramOf("entries"))).toEqual(map)
    expect(() => codec.encode(new Set(["Red"]), paramOf("size"))).toThrow(`key "Red" is outside the key type`)
    expect(() => codec.encode(new Map([["Red", 1]]), paramOf("entries"))).toThrow(`key "Red" is outside the key type`)
  })

  it("declares the values of both parts of a merged enum, in source order, each once", () => {
    expect(module().types.filter((d) => d.name === "Merge")).toHaveLength(1)
    expect(membersOf("Merge")).toEqual(["a1", "ab", "b1"])
  })

  it("reads the values of both parts of a merged enum, alone and in a set, and no name", () => {
    const set = new Set(Object.values(node.Merge))
    expect([...set]).toEqual(["a1", "ab", "b1"])
    for (const value of set) expect(roundTrip(value, paramOf("merge")), value).toBe(value)
    expect(roundTrip(set, paramOf("merged"))).toEqual(set)
    for (const name of ["A", "B"]) {
      expect(() => codec.encode(name, paramOf("merge")), name).toThrow(`got "${name}"`)
      expect(() => codec.encode(new Set([name]), paramOf("merged")), name).toThrow(`key "${name}" is outside the key type`)
    }
  })

  it.each(["numberLast", "numberFirst"])("refuses a merged enum with a number in one part at its uses, whichever part comes first (%s)", (fn) => {
    expect(extraction.outcomes.find((o) => o.decl === `v:${FILE}#${fn}`)).toMatchObject({ status: "refused", codes: ["TSL-E114"] })
  })

  it("still refuses an enum with a value that is no string", () => {
    expect(membersOf("Mixed")).toBeUndefined()
    expect(extraction.outcomes.find((o) => o.decl === `v:${FILE}#mixed`)).toMatchObject({ status: "refused", codes: ["TSL-E114"] })
  })
})
