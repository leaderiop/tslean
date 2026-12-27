import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { programFreshResults, programWritableResults } from "../src/ownership/local.ts"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-299: `return Object.freeze(x)` hands the builder `x` out as `return x` does, and what it returns is restricted: a caller that
 * writes it stays refused. Every other place for the call stays refused. `packages/translate/test/restricted-on-return.test.ts` runs
 * what is admitted. */

const DIR = "packages/translate/test/fixtures/restricted-on-return"
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

/** Refused, and Node throws a `TypeError`. */
const THROWS = ["writtenAfter", "writtenInFinally", "writtenByCaller", "writtenByCallerSealed", "writtenByCallerOnOnePath", "writtenByCallerRelayed"]
/** Refused although Node completes: the arguments, and what Node returns. */
const COMPLETES: Readonly<Record<string, readonly [readonly unknown[], unknown]>> = {
  stored: [[], { xs: [1, 2] }], kept: [[], 1], parameter: [[[1]], [1]], captured: [[], [1]], outer: [[], 1], named: [[], [1]], arm: [[true], [1, 2]], assigned: [[], [3]], constant: [[], [1]],
}

describe("a builder restricted as it is returned (T-P6-299)", () => {
  const extracted = memoInTests(() => extractCached(`${DIR}/tsconfig.json`, ROOT))
  const codes = async (name: string): Promise<readonly string[]> => (await extracted()).outcomes.find((o) => o.decl === `v:${DIR}/refused.ts#${name}`)!.codes
  const inNode = async (name: string): Promise<(...args: readonly unknown[]) => unknown> =>
    ((await import(pathToFileURL(join(ROOT, DIR, "refused.ts")).href)) as Record<string, (...args: readonly unknown[]) => unknown>)[name]!

  it.each(THROWS)("%s is refused TSL-E313, and throws in Node", async (name) => {
    expect(await codes(name)).toEqual(["TSL-E313"])
    const run = await inNode(name)
    expect(() => run()).toThrow(TypeError)
  })

  it.each(Object.entries(COMPLETES))("%s is refused TSL-E313, though Node completes", async (name, [args, value]) => {
    expect(await codes(name)).toEqual(["TSL-E313"])
    expect((await inNode(name))(...args)).toStrictEqual(value)
  })

  it("a `finally` that only reads the builder is no write of it, and the call before the return throws nothing (T-P6-322)", async () => {
    expect((await extracted()).outcomes.find((o) => o.decl === `v:${DIR}/input.ts#readInFinally`)).toMatchObject({ status: "extracted", codes: [] })
  })

  it("lists every export that is refused", async () => {
    const { outcomes } = await extracted()
    const refused = outcomes.filter((o) => o.status === "refused").map((o) => o.decl)
    expect(refused.sort()).toEqual([...THROWS, ...Object.keys(COMPLETES), "KEPT"].map((name) => `v:${DIR}/refused.ts#${name}`).sort())
  })

  it("the result is fresh for the caller, and writable only where the restriction leaves its slot alone", async () => {
    const { program } = await extracted()
    const names = (ids: ReadonlySet<string>): readonly string[] => [...ids].map((id) => id.replace(/^.*#/, ""))
    const restricted = ["frozen", "sealed", "prevented", "twice", "castAfter", "castBefore", "unchanged", "either", "looped", "frozenRecord", "relayed", "readInFinally"]
    const open = ["castAlone", "sealedMap", "sealedSet", "openMap"]
    const fresh = names(programFreshResults(program))
    const writable = names(programWritableResults(program))
    expect(fresh).toEqual(expect.arrayContaining([...restricted, ...open]))
    expect(writable).toEqual(expect.arrayContaining(open))
    expect(writable.filter((name) => restricted.includes(name))).toEqual([])
  })
})
