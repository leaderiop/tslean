import { describe, expect, it } from "vitest"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-297: the open record of a union of records with no tag (T-P6-160) has a key only with a value, so `"b" in u` (T-P6-178) is
 * `u.b !== undefined`. A record that may hold the key with `undefined` or `null` is refused where it flows into the union, or is
 * built at it: the key would be lost. The Node agreement of what is admitted is
 * `packages/translate/test/nil-key-at-open-union.test.ts`. */

const DIR = "packages/front/test/fixtures/nil-key-at-open-union"
const INPUT = `${DIR}/input.ts`
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const REASON = "the key may be there and hold `undefined` or `null`"

/** The refused functions, with the path the finding names. */
const LOST: Readonly<Record<string, string>> = {
  local: "`b`", literal: "`b`", shorthand: "`b`", param: "`b`", nullKey: "`b`", maybe: "`b`", maybeBoth: "`b`", aliased: "`b`", maybeRecord: "`b`",
  optional: "`b`", optionalOfMember: "`c`", cast: "`b`", element: "`[].b`", inList: "`[].b`", fieldOfField: "`u.b`", inVariant: "`u.b`", mapValue: "`(value).b`",
  ofResult: "`b`", functionResult: "`(result).b`", assigned: "`b`", besideText: "`b`", arm: "`b`", copied: "`b`", merged: "`b`", mergedAtUnion: "`b`", copiedAtUnion: "`b`",
  mergedElse: "`b`", firstArm: "`b`", lastArm: "`b`", taggedArm: "`b`", copiedOrNone: "`b`", requiredElsewhere: "`n`", sameNameBelow: "`u.b`", copiedRequired: "`n`",
  instance: "`b`", ofConstant: "`b`", pushed: "`b`",
  sameBelow: "`h.v.b`", sameBelowOrNone: "`h.v.b`", sameBelowBesideText: "`h.v.b`", sameBelowInList: "`h.vs.[].b`",
  writtenBelow: "`u.b`", secondWriterAlike: "`u.b`", firstWriterAlike: "`u.b`", elseWriterAlike: "`u.b`", copiedAlike: "`u.b`", choiceBelow: "`u.b`",
  defaultBelow: "`u.b`", armBelow: "`u.b`", copiedBelow: "`u.b`", secondWriter: "`b`", firstWriter: "`b`", secondElement: "`b`", writtenOverOnce: "`b`",
  besideTextBelow: "`b`", pushedBuild: "`b`", secondElementAlike: "`[].b`", firstElementAlike: "`[].b`", secondMember: "`[].b`", elementsSpread: "`[].b`",
  memberSpread: "`[].b`", joined: "`[].b`", elementsSpreadAlike: "`us.[].b`", pushedBelow: "`us.[].b`", returned: "`(result).b`", returnedInBody: "`(result).b`",
  recursiveBelow: "`l.v.l.v.b`",
}
const KEPT = [
  "hasB", "valued", "every", "leftOut", "leftOutInArm", "leftOutOrNone", "leftOutBesideText", "leftOutNested", "overridden", "present",
  "leftOutInArms", "overriddenInside", "leftOutTagged", "copiedUnion", "builtCommon", "common", "wide", "wider", "closed", "closedMerge", "widerInList",
  "fullBelow", "ownBelow",
  "fieldBelow", "argumentBelow", "variantBelow", "elementBuilt", "updatedBelow", "mergedBelow", "builtTwice", "recursiveFull", "defaultFull",
  "memberBuilt", "membersApart", "elementsOfBuilt", "fieldOfSpread", "writtenOver", "writtenOverInBoth", "writtenOverBelow", "textBelow",
  "optionalBelow", "armsBelow", "returnedBuild", "returnedBelow", "pushedFull", "pushedFullBelow", "joinedFull", "joinedBelow", "stored",
]

describe.each([
  ["with the two optional flags on", `${DIR}/tsconfig.json`],
  ["with the two optional flags off", `${DIR}/loose/tsconfig.json`],
])("a key that may hold no value, at a union of records with no tag, %s (T-P6-297)", (_, tsconfig) => {
  const extracted = memoInTests(() => extractCached(tsconfig, ROOT))
  type Extraction = Awaited<ReturnType<typeof extracted>>
  const outcome = (e: Extraction, name: string) => e.outcomes.find((o) => o.decl === `v:${INPUT}#${name}`)
  const messages = (e: Extraction, name: string): readonly string[] => {
    const span = outcome(e, name)!.span!
    return e.program.diagnostics.filter((d) => d.span.start >= span.start && d.span.end <= span.end).map((d) => d.message)
  }

  it.each(Object.entries(LOST))("%s is refused TSL-E305, at %s", async (name, path) => {
    const e = await extracted()
    expect(outcome(e, name)).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    const found = messages(e, name).filter((message) => message.includes(REASON))
    expect(found).toHaveLength(1)
    expect(found[0]).toContain(`${path}: ${REASON}`)
  })

  it.each(KEPT)("%s is extracted", async (name) => {
    expect(outcome(await extracted(), name)).toMatchObject({ status: "extracted" })
  })
})
