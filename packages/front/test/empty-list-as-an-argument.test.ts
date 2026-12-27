import { describe, expect, it } from "vitest"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-386: a literal that is lowered at the type its place demands is related to the parameter by that type. What a part of it loses is
 * found where the part is written.
 * `packages/translate/test/empty-list-as-an-argument.test.ts` runs what is admitted. */

const DIR = "packages/translate/test/fixtures/empty-list-as-an-argument"
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
/** The refused functions: the code, and a part of the message. */
const REFUSED: Readonly<Record<string, readonly [string, string]>> = {
  listAtRecord: ["TSL-E305", "structural flow of l:xs into Len"],
  inMap: ["TSL-E305", "structural flow of l:xs into Len"],
  excess: ["TSL-E305", "the result field `b` is neither declared"],
  listArm: ["TSL-E305", "structural flow of l:xs into Loose"],
  ambiguous: ["TSL-E116", "`never` is unresolvable"],
  mixed: ["TSL-E305", "the parameter type `F` of es/ReadonlyArray#prototype.flatMap"],
  takes: ["TSL-E104", "index signature mixed with properties"],
  otherRecord: ["TSL-E214", "object literal without a mapped record type"],
  emptyAtRecord: ["TSL-E116", "`never` is unresolvable"],
  emptyInMap: ["TSL-E116", "`never` is unresolvable"],
  emptyInConcat: ["TSL-E116", "`never` is unresolvable"],
  emptyInConstant: ["TSL-E116", "`never` is unresolvable"],
  fallsOff: ["TSL-E116", "`never` is unresolvable"],
  returnsNothing: ["TSL-E116", "`never` is unresolvable"],
}

describe("empty list as an argument (T-P6-386)", () => {
  const extracted = memoInTests(() => extractCached(`${DIR}/tsconfig.json`, ROOT))

  it.each(Object.entries(REFUSED))("%s is refused", async (name, [code, message]) => {
    const { program, outcomes } = await extracted()
    expect(outcomes.find((o) => o.decl === `v:${DIR}/refused.ts#${name}`)!.codes).toEqual([code])
    expect(program.diagnostics.filter((d) => d.code === code && d.message.includes(message)), message).not.toEqual([])
  })

  it("nothing else is refused", async () => {
    const { outcomes } = await extracted()
    expect(outcomes.filter((o) => o.status === "refused").map((o) => o.decl).sort()).toEqual(Object.keys(REFUSED).map((name) => `v:${DIR}/refused.ts#${name}`).sort())
  })
})
