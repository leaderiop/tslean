import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it } from "vitest"
import { externalReadRefusals } from "../src/external-reads.ts"
import { LibraryRegistry } from "../src/registry/index.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-293 (EL-COMP-013 §3): an external is one Lean constant applied to encoded operands. Where the encoding of an operand
 * drops something the member may read, and neither the call nor the run has it, two calls with two results would be provably
 * equal: the declaration is refused `TSL-E214`. The Lean side is `packages/translate/test/external-lossy-arguments.test.ts`. */
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/external-lossy-arguments"
const FILE = `${DIR}/input.ts`

const KEYS = "holds an object with declared keys, and the model does not know which keys it has at run time nor their order"
const OBJECT = "holds an object whose identity or state (frozen, sealed) the model does not have"
const CODE = "holds a function, and the model does not have its text nor tell apart two functions it cannot run"
const REFUSED: readonly (readonly [name: string, external: string, operand: string, loss: string])[] = [
  ["keyOrder", "es/JSON#stringify", "argument 1", KEYS],
  ["keyOrderIndented", "es/JSON#stringify", "argument 1", KEYS],
  ["keyList", "es/ObjectConstructor#keys", "argument 1", KEYS],
  ["heldKeyOrder", "es/JSON#stringify", "argument 1", KEYS],
  ["absentKey", "es/ObjectConstructor#hasOwn", "argument 1", KEYS],
  ["ownUndefined", "es/ObjectConstructor#hasOwn", "argument 1", KEYS],
  ["overwrites", "es/ObjectConstructor#assign", "argument 2", KEYS],
  ["functionText", "es/Function#prototype.toString", "its receiver", CODE],
  ["heldFunction", "es/Array#prototype.join", "its receiver", CODE],
  ["frozen", "es/ObjectConstructor#isFrozen", "argument 1", OBJECT],
  ["frozenList", "es/ObjectConstructor#isFrozen", "argument 1", OBJECT],
  ["tagOrder", "es/JSON#stringify", "argument 1", KEYS],
  ["tagValue", "es/JSON#stringify", "argument 1", KEYS],
  ["booleanTag", "es/JSON#stringify", "argument 1", KEYS],
  ["heldTag", "es/JSON#stringify", "argument 1", KEYS],
  ["tagKeys", "es/ObjectConstructor#keys", "argument 1", KEYS],
  // A tuple is a product in the model, not a list: no call on it has an emission (`TSL-E500` of the translator).
  ["tuple", "es/ReadonlyArray#prototype.findLastIndex", "argument 1", CODE],
  ["replacer", "es/JSON#stringify", "argument 2", CODE],
  ["replacerOfList", "es/JSON#stringify", "argument 2", CODE],
  ...["unseenList", "unseenDeep", "unseenIndexed"].map((name) => [name, "es/ArrayConstructor#from", "argument 1", KEYS] as const),
  ...["unseenOne", "unseenHeld", "unseenPresence", "unseenUnknown", "unseenPlain"].map((name) => [name, "es/ArrayConstructor#of", "argument 1", KEYS] as const),
  ["unseenValues", "es/ObjectConstructor#values", "argument 1", KEYS],
  ["unseenEntries", "es/ObjectConstructor#entries", "argument 1", KEYS],
  ...["unseenPairs", "unseenOfMap"].map((name) => [name, "es/ObjectConstructor#fromEntries", "argument 1", KEYS] as const),
  ["unseenGroup", "es/MapConstructor#groupBy", "argument 1", KEYS],
  ["unseenObjectGroup", "es/ObjectConstructor#groupBy", "argument 1", KEYS],
  ["unseenFlat", "es/Array#prototype.flat", "its receiver", KEYS],
  ...["unseenClaim", "unseenRequired"].map((name) => [name, "es/ReadonlyArray#prototype.findLast", "its receiver", KEYS] as const),
]
const ACCEPTED = [
  "texts", "fraction", "fractions", "writtenZeros", "writtenKeys", "oneKey", "oneKeyList", "requiredKey", "assigned", "movedObjects", "movedFunctions", "callback", "pairs", "firstIsSeed", "optionalComparator", "whichNil",
  "groupedByNumber", "groupedByChoice", "entriesOfMap", "writtenTag", "writtenTags", "writtenOrNull", "onlyTag", "ownTag", "mergedTag",
  "viaName", "countedFrom", "indexesFrom", "absentFrom", "defaultFrom", "voidFrom", "replacedAt", "replacedAllAt", "replacerOfNumber", "replacerConstant", "absentReplacer", "restFrom", "restReplacer", "restComparator", "restUnread", "paddedReplacer", "eachOfPair",
  "seenList", "seenFewer", "seenPairs", "seenFields", "seenWritten", "seenWrittenOne", "seenWrittenValues", "seenWrittenPairs", "seenMerged", "seenAnswers", "seenFold", "seenScalars",
  // The sign of a zero is the one its `const` was given (T-P6-407).
  "zeroSign", "zeroSignOfArgument",
]

describe("an external over an operand whose encoding drops what it may read (T-P6-293)", () => {
  const source = readFileSync(`${ROOT}/${FILE}`, "utf8")
  let program!: Extraction["program"]
  let outcomes!: Extraction["outcomes"]
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached(`${DIR}/tsconfig.json`, ROOT))
  })
  const outcomeOf = (name: string) => {
    const o = outcomes.find((x) => x.decl === `v:${FILE}#${name}`)
    return { status: o?.status, codes: o?.codes }
  }

  it.each(REFUSED)("%s: %s may read what %s loses, refused TSL-E214 at the call", (name, external, operand, loss) => {
    expect(outcomeOf(name)).toEqual({ status: "refused", codes: ["TSL-E214"] })
    const line = source.split("\n").findIndex((text) => text.startsWith(`export const ${name} =`)) + 1
    const message = `line ${line}: \`${external}\` may read what the model drops from its operands: ${operand} ${loss}, so two calls with different results would be provably equal (T-P6-293)`
    expect(program.diagnostics.filter((d) => d.code === "TSL-E214" && d.message.endsWith(message))).toHaveLength(1)
  })

  it.each(ACCEPTED)("%s stays an opaque external", (name) => {
    expect(outcomeOf(name)).toEqual({ status: "extracted", codes: [] })
    const fn = program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
    expect(JSON.stringify(fn)).toContain('"k":"extCall"')
  })

  it("viaParameter: the object must be exact, which is asked with TSL-E305 (T-P6-355)", () => {
    expect(outcomeOf("viaParameter")).toEqual({ status: "refused", codes: ["TSL-E305"] })
  })

  it("valuesOfMap has a model, which reads the keys and no value (T-P6-328)", () => {
    expect(outcomeOf("valuesOfMap")).toEqual({ status: "extracted", codes: [] })
    const fn = program.modules.flatMap((m) => m.functions).find((f) => f.name === "valuesOfMap")
    expect(JSON.stringify(fn)).toContain('"form":"Map.has"')
    expect(JSON.stringify(fn)).not.toContain('"k":"extCall"')
  })

  it("a call whose result has a type nothing is known of is refused too", () => {
    // No program of the checker has one, so the type of the call is written here.
    const [module] = program.modules
    const fn = module!.functions.find((f) => f.name === "movedObjects")!
    const body = JSON.parse(JSON.stringify(fn.body), (_, node) => (node?.k === "extCall" ? { ...node, type: { k: "ref", decl: "t:a.ts#Missing" } } : node))
    const refused = externalReadRefusals({ ...program, modules: [{ ...module!, functions: [{ ...fn, body }] }] }, new LibraryRegistry([]))
    expect(refused.map(({ decl, code, message }) => [decl, code, message.includes("its result holds a value the model does not look into")])).toEqual([[fn.id, "TSL-E214", true]])
  })

  it("every value of the fixture is in this file", () => {
    const values = outcomes.filter((o) => o.decl.startsWith(`v:${FILE}#`)).map((o) => o.decl.split("#")[1])
    expect(values.sort()).toEqual([...REFUSED.map(([name]) => name), ...ACCEPTED, "viaParameter", "valuesOfMap", "inc1", "inc2"].sort())
  })
})
