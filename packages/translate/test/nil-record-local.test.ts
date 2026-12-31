import { describe, expect, it } from "vitest"
import { translate } from "../src/translation.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-788: a string-keyed plain object that holds only nils carries its type, as an empty array does (T-BLT-35): nothing else in the text names
 * the type of its values, and Lean rejects a module where the place does not either. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/nil-record-local"
const OPEN = ["undefinedValue", "nullValue", "bothNils", "twoKeys", "cast", "readAbsent", "readHeld", "writtenAgain", "conditional", "optional", "nested", "inArray", "inMap", "listed", "readInPlace", "keyInPlace", "iterated", "entriesOfOne", "entriesOfTwo", "takenFromMap"]
/** The type is named already, and is written again: the text is longer than it must be, the value is the same. */
const TWICE = ["givesNil"]
const KNOWN = ["known", "knownRecord", "knownPairs", "emptyMap"]

it("they give Node's value in the real Lean compiler", { timeout: 900000 }, async () => {
  const { program } = await recorded(`${DIR}/tsconfig.json`)
  const { ran, agrees, wrong } = await runsAsNode(program.modules, DIR, ["input"], { input: [...OPEN, ...TWICE, ...KNOWN] })
  expect(ran).toHaveLength(OPEN.length + TWICE.length + KNOWN.length)
  expect(agrees.output).not.toContain("error")
  expect(agrees.status).toBe(0)
  expectRejected(wrong, FALSE_GUARD)
})

describe("the call that makes the object", () => {
  const bodyOf = async (name: string): Promise<string> => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const translation = translate(program.modules)
    const { lean } = translation.declarations.get(`v:${DIR}/input.ts#${name}`) as { readonly lean: string }
    const text = translation.files[translation.modules.get(`${DIR}/input.ts`)!.file]!
    const from = text.indexOf(`def ${lean.split(".").at(-1)} `)
    const end = text.indexOf("\ndef ", from + 1)
    return text.slice(from, end < 0 ? undefined : end)
  }
  const TYPED = /\) : \(TsLean\.JsMap /
  it.each([...OPEN, ...TWICE])("%s: carries its type", async (name) => {
    expect(await bodyOf(name)).toMatch(TYPED)
  })
  it.each(KNOWN)("%s: a value of a known type names it, and nothing is written", async (name) => {
    const body = await bodyOf(name)
    expect(body).toContain("TsLean.JsMap.")
    expect(body).not.toMatch(TYPED)
  })
})
