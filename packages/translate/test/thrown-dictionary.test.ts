import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { encodeNumber, fromJson, toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-430: a value thrown under the opaque carrier has no type, and Lean holds `Record<string, V>` and `Map<string, V>` in one type.
 * Lean wrote both as a `Map`, so `throw { a: 1 }` and `throw new Map([["a", 1]])` were proved to throw the same value. */

const DIR = "packages/translate/test/fixtures/thrown-dictionary"
const REL = `${DIR}/input.ts`
const codec = valueCodec(typeTable([]))
const THROWN = [
  "throwsDict", "throwsMap", "throwsReadonlyMap", "throwsEmptyDict", "throwsEmptyMap", "throwsIndexKeys", "throwsOddKeys", "throwsLoneKey", "throwsUndefinedEntry", "throwsDictList", "throwsRecordList", "throwsMapList",
  "throwsTuple", "throwsOption", "throwsNested", "throwsDictOfMaps", "throwsMapOfDicts", "throwsField", "throwsPlainField", "throwsDeepField", "throwsVariants", "rejectsDict",
  "throwsListField", "throwsOptionField", "throwsTupleField", "throwsMapField",
]
/** Two functions that throw different values in Node. */
const DIFFERENT = [["throwsDict", "throwsMap"], ["throwsEmptyDict", "throwsEmptyMap"], ["throwsDictList", "throwsMapList"], ["throwsDictOfMaps", "throwsNested"], ["throwsMapOfDicts", "throwsNested"]] as const
/** Two functions that throw the same value, one of a dictionary and one of a declared record. */
const SAME = [["throwsDictList", "throwsRecordList"], ["throwsMap", "throwsReadonlyMap"], ["throwsDict", "rejectsDict"]] as const

/** What Node throws, as the differential test captures it. */
async function thrownInNode(name: string): Promise<string> {
  const f = ((await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (n: number) => unknown>)[name]!
  try {
    await f(3)
  } catch (error) {
    return JSON.stringify(toJson(codec.encodeUntyped(error)))
  }
  throw new Error(`${name} threw nothing`)
}

describe("a thrown dictionary is no Map (T-P6-430)", () => {
  it("each thrown value is Node's, and two are equal only where Node's are", { timeout: 600000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.status !== "extracted" && o.status !== "typeOnly")).toEqual([])
    const mod = program.modules.find((m) => m.path === REL)!
    const node = new Map(await Promise.all(THROWN.map(async (name) => [name, await thrownInNode(name)] as const)))
    for (const [a, b] of DIFFERENT) expect(node.get(a)).not.toBe(node.get(b))
    for (const [a, b] of SAME) expect(node.get(a)).toBe(node.get(b))
    const call = (name: string): string => `${name} (TsLean.JsNum.int 3)`
    const text = [
      HEADER([mod]), ...moduleText(mod), `open ${translate([mod]).modules.get(mod.path)!.lean}`,
      ...THROWN.map((name) => `#guard (match (${call(name)}).run with | some (.error (.thrown v)) => (TsLean.TslValue.toJson v).compress == ${JSON.stringify(node.get(name)!)} | _ => false)`),
      ...DIFFERENT.map(([a, b]) => `example : ${call(a)} ≠ ${call(b)} := fun h => nomatch h`),
      ...SAME.map(([a, b]) => `example : ${call(a)} = ${call(b)} := by rfl`),
    ].join("\n")
    const result = await lean(`${text}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("a name with a lone surrogate has one form on the wire, and only as `{utf16}`", () => {
    const value = codec.encodeUntyped({ "a\ud800": 1, b: 2 })
    expect(toJson(value)).toEqual({ rec: [[{ utf16: [97, 0xd800] }, toJson(encodeNumber(1))], ["b", { int: "2" }]] })
    expect(fromJson(JSON.parse(JSON.stringify(toJson(value))))).toEqual(value)
    for (const name of [1, null, ["a"], { arr: [] }, { utf16: ["a"] }]) expect(() => fromJson({ rec: [[name, { int: "1" }]] })).toThrow()
  })
})
