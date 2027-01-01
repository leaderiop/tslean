import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import type { TsirExpr } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { UNWRITTEN_PREFIX } from "../src/foreign-writes.ts"
import { PROTOTYPE_PREFIX } from "../src/no-prototype.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P6-786: `Object.keys` and `Object.values` of a string-keyed plain object are read off its carrier, as `Object.entries` is. `Object.hasOwn` also sees a
 * key that is not enumerable, which the carrier does not hold, so it is accepted of an object that was made here and never given away. */

const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/keys-of-a-record"
const HIDDEN = /`Object\.hasOwn` of .*: it may have an own key that is not enumerable/

const extracted = memoInTests(async () => {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  const functions = program.modules.find((m) => m.path === `${DIR}/accepted.ts`)!.functions
  const outcome = (file: string, name: string): string => {
    const found = outcomes.find((o) => o.decl === `v:${DIR}/${file}#${name}`)
    return [found?.status, ...(found?.codes ?? [])].join(" ")
  }
  /** The forms of the calls of `name`, in source order. */
  const forms = (name: string): readonly string[] => {
    const found: string[] = []
    JSON.stringify(functions.find((fn) => fn.name === name)!.body, (_key, value: TsirExpr | undefined) => {
      if (value?.k === "libCall" && String(value.form).startsWith("Object.")) found.push(String(value.form))
      return value
    })
    return found
  }
  const messages = (name: string): readonly string[] => program.diagnostics.filter((d) => d.span.file === `${DIR}/refused.ts` && d.message !== "" && lines[d.span.line - 1]!.includes(`const ${name} =`)).map((d) => `${d.code} ${d.message}`)
  const lines = readFileSync(`${REPO}/${DIR}/refused.ts`, "utf8").split("\n")
  /** Whether what `name` answers rests on the prototype of an object from outside. */
  const asksPrototype = (name: string): boolean => program.modules.some((m) => m.assumptions.some((a) => a.id.startsWith(`${PROTOTYPE_PREFIX}${name}.`)))
  /** The entries of the report which say that nothing outside writes the constant `name` of `exported.ts`. */
  const unwritten = (name: string): readonly { readonly id: string; readonly note: string }[] =>
    program.modules.find((m) => m.path === `${DIR}/exported.ts`)!.assumptions.filter((a) => a.id.startsWith(`${UNWRITTEN_PREFIX}${name}.`)).map(({ id, note }) => ({ id, note }))
  return { outcome, forms, messages, asksPrototype, unwritten }
})

describe("`Object.keys` and `Object.values` of a string-keyed plain object (T-P6-786)", () => {
  it.each([
    ["keys", "Object.keys:record"],
    ["values", "Object.values:record"],
    ["keysOfSignature", "Object.keys:record"],
    ["keysOfField", "Object.keys:record"],
    ["keysOfUnknowns", "Object.keys:record"],
    ["valuesOfUnknowns", "Object.values:record"],
    ["valuesOfPoints", "Object.values:record"],
    ["valuesOfOptional", "Object.values:record"],
    ["readEach", "Object.keys:record"],
  ])("%s has the form %s", { timeout: 120000 }, async (name, form) => {
    const x = await extracted()
    expect(x.outcome("accepted.ts", name)).toBe("extracted")
    expect(x.forms(name)).toEqual([form])
  })

  it.each([["keysOfPoint", "TSL-E305"], ["valuesOfPoint", "TSL-E100"]])("%s stays refused, %s: a record can have more keys than its type", { timeout: 120000 }, async (name, code) => {
    const x = await extracted()
    expect(x.outcome("refused.ts", name)).toBe(`refused ${code}`)
  })
})

describe("a read by a key of `Object.keys` (T-P6-786, EL-COMP-007 §10)", () => {
  it.each([["readEach", false], ["readInCallback", false], ["readOther", true], ["readChanged", true], ["readByValue", true]] as const)("%s: asks the prototype: %s", { timeout: 120000 }, async (name, asks) => {
    const x = await extracted()
    expect(x.outcome("accepted.ts", name)).toBe("extracted")
    expect(x.asksPrototype(name)).toBe(asks)
  })
  it.each([["deletedKey", "TSL-E214"], ["deletedByAlias", "TSL-E214"], ["deletedByCall", "TSL-E217"]])("%s: the key is deleted in the loop, refused, %s", { timeout: 120000 }, async (name, code) => {
    const x = await extracted()
    expect(x.outcome("refused.ts", name)).toBe(`refused ${code}`)
  })
})

describe("`Object.hasOwn` of a string-keyed plain object (T-P6-786)", () => {
  it.each(["ownOfCall", "ownOfLocal", "ownOfPairs", "ownOfConstant", "ownThenRead", "ownInCallback", "ownOfEither"])("%s is accepted: the object was made here, and is only read", { timeout: 120000 }, async (name) => {
    const x = await extracted()
    expect(x.outcome("accepted.ts", name)).toBe("extracted")
    expect(x.forms(name)).toContain("Object.hasOwn:record")
  })

  it.each(["ofParameter", "ofField", "ofElement", "ofReturned", "ofAlias", "ofPassed", "ofKept", "ofReassigned", "ofParameterWritten", "ofLoopWritten", "ofHandedOut", "ofGivenConstant", "ofConstantAlias", "ofResult"])("%s is refused, and the message says why", { timeout: 120000 }, async (name) => {
    const x = await extracted()
    expect(x.outcome("refused.ts", name)).toBe("refused TSL-E305")
    expect(x.messages(name)).toEqual([expect.stringMatching(HIDDEN)])
  })

  it.each([["ownOfExported", "TABLE"], ["ownOfRenamed", "RENAMED"], ["ownOfDefault", "DEFAULT"]])("%s is accepted, and the report says that no code outside writes %s", { timeout: 120000 }, async (name, constant) => {
    const x = await extracted()
    expect(x.outcome("exported.ts", name)).toBe("extracted")
    expect(x.unwritten(constant)).toEqual([{ id: `a:unwritten.${constant}.1`, note: expect.stringContaining("another module can import it: no code outside the program is assumed to write it, or an object it holds, at any time") }])
  })

  it("a constant that no code outside can reach needs no such entry, and one on which the program defines a key is refused", { timeout: 120000 }, async () => {
    const x = await extracted()
    expect(x.outcome("exported.ts", "ownOfPrivate")).toBe("extracted")
    expect(x.unwritten("PRIVATE")).toEqual([])
    expect(x.outcome("exported.ts", "SPOILT")).toBe("refused TSL-E244")
    expect(x.outcome("exported.ts", "ownOfSpoilt")).toBe("refused TSL-E217")
  })

  it("a record that is said to be such an object, a record, and an object whose keys are defined here, keep their refusals", { timeout: 120000 }, async () => {
    const x = await extracted()
    expect(x.outcome("refused.ts", "ofCast")).toBe("refused TSL-E305")
    expect(x.outcome("refused.ts", "ofPoint")).toBe("refused TSL-E305")
    expect(x.outcome("refused.ts", "hidden")).toBe("refused TSL-E310")
  })
})
