import { describe, expect, it } from "vitest"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-298: the open record of a union of records with no tag (T-P6-160) tells a field that is there only with a value from one that
 * may be there with `undefined`, by the marker of T-P6-277. A flow is refused where the slot does not say what the key may hold, and an
 * exact optional field flows. The marker is no more than what the program says: a key that a cast, a type predicate or a method's
 * parameter claims is not believed. The Node agreement is `packages/translate/test/marked-optional-at-open-union.test.ts`. */

const DIR = "packages/front/test/fixtures/marked-optional-at-open-union"
const INPUT = `${DIR}/input.ts`
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const REASON = "the key may be there and hold `undefined` or `null`"

/** The refused functions, with the path the finding names. */
const LOST: Readonly<Record<string, string>> = {
  lost: "`c`", lostInList: "`[].c`", lostInResult: "`(result).c`", loose: "`b`", nullAtMarked: "`c`",
  castInPlace: "`p1`", castName: "`p2`", predicate: "`p3`", filtered: "`[].p4`", predicateOfHolder: "`p5`", afterMethodParameter: "`p6`", claimedElsewhere: "`m`", ofUnknown: "`p7`", castOfRequired: "`p8`", fieldOfUnknown: "`p9`",
  literal: "`q1`", literalOfMaybe: "`q2`", literalArm: "`q3`", literalOfConstraint: "`q4`", openBuilt: "`o1`",
}
/** A type predicate that narrows a value to the union itself. Where the flag is off the key `a` may hold `undefined` too, and is found first. */
const AT_UNION: Readonly<Record<string, string>> = {
  readAtUnion: "`b`", filteredAtUnion: "`b`", foundAtUnion: "`b`", listAtUnion: "`[].b`", holderAtUnion: "`o.b`", besideText: "`b`",
}
/** One absence where the type of the place says the other: the refused functions, with the start of the finding's reason. */
const OTHER: Readonly<Record<string, string>> = {
  castToNull: ": the value there may be `undefined`", castToUndefined: ": the value there may be `null`",
  castOfField: " at `z`: the value there may be `undefined`", castOfList: " at `[]`: the value there may be `undefined`", castOfFunction: " at `(result)`: the value there may be `undefined`",
}
const OTHER_KEPT = ["sameNull", "otherOperand", "otherOperandOr", "nilOperand", "voidResult", "narrowedAbsence", "heldAsUnknown"]
/** Refused only where `exactOptionalPropertyTypes` is off: `f?: string` then lets the key hold `undefined`. */
const EXACT: Readonly<Record<string, string>> = {
  between: "`d`", param: "`b`", local: "`b`", element: "`[].b`", inField: "`o.b`", ofRecord: "`r`", copied: "`b`", besideOpenBuilt: "`o1`",
}
const KEPT = ["marked", "markedByName", "builtInCallback", "methodParameter", "memberFiltered", "memberFound"]

describe.each([
  ["with exact optional fields", `${DIR}/tsconfig.json`, { ...LOST, ...AT_UNION }, [...KEPT, ...Object.keys(EXACT), "literalOfValue"], ["[].p4", "m", "p1", "p2", "p3", "p5", "p6", "p7", "p8", "p9", "q1", "q2", "q3", "q4"]],
  ["with any optional field `undefined`", `${DIR}/loose/tsconfig.json`, { ...LOST, ...EXACT, ...Object.fromEntries(Object.entries(AT_UNION).map(([name, path]) => [name, path.replace("b`", "a`")])) }, KEPT, []],
] as const)("an optional field at records with no tag, %s (T-P6-298)", (_, tsconfig, lost, kept, claimed) => {
  const extracted = memoInTests(() => extractCached(tsconfig, ROOT))
  const outcome = async (name: string) => (await extracted()).outcomes.find((o) => o.decl === `v:${INPUT}#${name}`)

  it.each(Object.entries(lost))("%s is refused TSL-E305, at %s", async (name, path) => {
    const found = (await outcome(name))!
    expect(found).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    const messages = (await extracted()).program.diagnostics.filter((d) => d.span.start >= found.span!.start && d.span.end <= found.span!.end && d.span.file === INPUT).map((d) => d.message)
    expect(messages.some((message) => message.includes(`${path}: ${REASON}`)), messages.join("\n")).toBe(true)
  })

  it.each(Object.entries(OTHER))("%s is refused TSL-E305,%s", async (name, reason) => {
    const found = (await outcome(name))!
    expect(found).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    const messages = (await extracted()).program.diagnostics.filter((d) => d.span.start >= found.span!.start && d.span.end <= found.span!.end && d.span.file === INPUT).map((d) => d.message)
    expect(messages.some((message) => message.includes(reason)), messages.join("\n")).toBe(true)
  })

  it("a literal of a type parameter that writes `null` where the type has none is refused, with what calls it", async () => {
    const { program } = await extracted()
    for (const name of ["nullAtOptional", "nullArm", "nullAtNil"]) expect(await outcome(name), name).toMatchObject({ status: "refused" })
    // The two literals, one of them in two instances, and the cast of `castToUndefined`.
    expect(program.diagnostics.filter((d) => d.span.file === INPUT && d.message.includes(": the value there may be `null`"))).toHaveLength(4)
  })

  it("a claim is named where it is why the key is not believed, and nowhere else", async () => {
    const at = (await extracted()).program.diagnostics.map((d) => d.message).filter((message) => message.includes("claims elsewhere in the program"))
    expect([...new Set(at.map((message) => / at `([^`]*)`: the key may/.exec(message)?.[1]))].sort()).toEqual(claimed)
  })

  it.each([...kept, ...OTHER_KEPT])("%s is extracted", async (name) => {
    expect(await outcome(name)).toMatchObject({ status: "extracted" })
  })
})
