import { describe, expect, it } from "vitest"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-425: the model holds `undefined` and `null` as one absent value where a type has only one of them, so a value that may be the
 * other one is refused there. Before, `(s as string | null) === null` of `s: string | undefined` was `true` in Lean and `false` in Node.
 * The programs that Node and Lean run are `t425.ts` of `packages/translate/test/fixtures/unsound-programs`. */

const DIR = "packages/front/test/fixtures/other-absence"
const INPUT = `${DIR}/input.ts`
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const extracted = memoInTests(() => extractCached(`${DIR}/tsconfig.json`, ROOT))
const outcomeOf = async (name: string) => (await extracted()).outcomes.find((o) => o.decl === `v:${INPUT}#${name}`)

/** The casts: what follows the type in the finding. */
const CASTS: Readonly<Record<string, string>> = {
  castToNull: ": the value there may be `undefined`", castToUndefined: ": the value there may be `null`", castOfBoth: ": the value there may be `null`", castOfBothToNull: ": the value there may be `undefined`", castOfAlias: ": the value there may be `null`", castToUnion: ": the value there may be `undefined`",
  castOfField: " at `z`: the value there may be `undefined`", castOfOptional: " at `z`: the value there may be `undefined`", castOfList: " at `[]`: the value there may be `undefined`",
  castOfTuple: " at `[]`: the value there may be `undefined`", castOfResult: " at `(result)`: the value there may be `undefined`", castOfParameter: ": the value there may be `undefined`",
}
/** The callers of a literal of a type parameter. The finding is in the instance of the function that writes it. */
const WRITERS: Readonly<Record<string, string>> = {
  nullAtOptional: "writesNull", nullArm: "writesNullArm", nullInRecord: "writesInRecord", nullInList: "writesInList", undefinedAtNull: "writesUndefined", nullAtNil: "writesNull", undefinedAtNil: "writesUndefined", voidAtNull: "writesVoid",
}
const KEPT = ["sameNull", "sameUndefined", "otherOperand", "otherOperandOr", "nilOperand", "castToValue", "castToBoth", "voidResult", "narrowed", "heldAsUnknown"]

describe("one absence taken for the other (T-P6-425)", () => {
  it.each(Object.entries(CASTS))("%s is refused TSL-E305%s", async (name, reason) => {
    const found = (await outcomeOf(name))!
    expect(found).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    const messages = (await extracted()).program.diagnostics.filter((d) => d.span.file === INPUT && d.span.start >= found.span!.start && d.span.end <= found.span!.end).map((d) => d.message)
    expect(messages.some((message) => message.includes(reason)), messages.join("\n")).toBe(true)
  })

  it.each(Object.entries(WRITERS))("%s is refused with the instance of %s it calls", async (name, writer) => {
    expect(await outcomeOf(name)).toMatchObject({ status: "refused" })
    const instances = (await extracted()).outcomes.filter((o) => o.decl.startsWith(`v:${INPUT}#${writer}__`) && o.status === "refused")
    expect(instances.length).toBeGreaterThan(0)
    for (const instance of instances) expect(instance.codes).toEqual(["TSL-E305"])
  })

  it.each(KEPT)("%s is extracted", async (name) => {
    expect(await outcomeOf(name)).toMatchObject({ status: "extracted" })
  })
})
