import { describe, expect, it } from "vitest"
import { FIELD_ROLES } from "@ts-lean/tsir"
import { memoInTests } from "./support/extract-cache.ts"
import { extraction } from "./support/extracted-types.ts"

/** T-P6-451: the path of a flow holds names of the program beside our own, so nothing may be decided by its text. A field named `l`
 * was taken for the left operand of `??`, and an absence that its type does not say was accepted there. The same programs, with a field
 * named as each part of a path, have the verdict of a name that is none. */

/** The name that is no part of any path of ours. */
const NEUTRAL = "zebra"

/** Every child of a node, and every kind of node: a path is built from the first, and a message from both. */
const ofTables = Object.values(FIELD_ROLES).flatMap((table) => Object.entries(table as object).flatMap(([name, entry]) => [name, ...(typeof entry === "object" ? Object.keys(entry as object) : [])]))
/** What the walks of two types write for a step, the ids of a class's functions, and texts that end as a whole path does. TypeScript
 * itself refuses these programs for a field named `constructor`. */
const WRITTEN = ["", "[]", "()", "(result)", "(param 1)", "(key)", "(value)", "(element)", "(success)", "[0]", ".l", "a.l", "l.l", "x.l", "fields.l", "stmt[0].l", "body[0].value.l", "C.constructor", "self", "l:0", "writesNull__l"]
const NAMES = [...new Set([...ofTables, ...WRITTEN])]

/** One function for each way a value gets to the field, and beside each the call that reads the wrong answer. The last three are right. */
const program = (name: string): readonly string[] => {
  const key = JSON.stringify(name)
  return `interface A { readonly other: number }
interface Optional { readonly other: number; readonly ${key}?: string }
interface Nullable { readonly other: number; readonly ${key}: string | null }
const textOf = (n: number): string | undefined => (n > 5 ? "s" : undefined)
const writesNull = <T extends A>(x: T): T => ({ ...x, ${key}: null })
const writesUndefined = <T extends A>(x: T): T => ({ ...x, ${key}: undefined })
export const nullAtOptional = (n: number): boolean => writesNull<Optional>({ other: n })[${key}] === undefined
export const undefinedAtNull = (n: number): boolean => writesUndefined<Nullable>({ other: n, ${key}: "s" })[${key}] === null
export const castAtField = (n: number): Nullable => ({ other: n, ${key}: textOf(n) as string | null })
export const castOfRecord = (n: number): Nullable => ({ other: n, ${key}: textOf(n) }) as Nullable
export const inLeft = (n: number): Nullable => (n > 1 ? writesUndefined<Nullable>({ other: n, ${key}: "s" }) : null) ?? { other: n, ${key}: "d" }
export const nullWhereSaid = (n: number): boolean => writesNull<Nullable>({ other: n, ${key}: "s" })[${key}] === null
export const chosen = (n: number): Nullable => ({ other: n, ${key}: textOf(n) ?? null })
export const chosenBefore = (n: number): Nullable => (n > 1 ? { other: n, ${key}: null } : undefined) ?? { other: n, ${key}: textOf(n) || null }`.split("\n")
}

const REFUSED = ["nullAtOptional", "undefinedAtNull", "castAtField", "castOfRecord", "inLeft"]
const KEPT = ["nullWhereSaid", "chosen", "chosenBefore"]

const verdicts = memoInTests(async () => {
  const names = [NEUTRAL, ...NAMES]
  const { outcomes } = await extraction(Object.fromEntries(names.map((name, i) => [`p${i}`, program(name)])))
  return new Map(names.map((name, i) => {
    const prefix = `v:p${i}.ts#`
    return [name, Object.fromEntries([...REFUSED, ...KEPT].map((fn) => {
      const found = outcomes.find((o) => o.decl === `${prefix}${fn}`)
      return [fn, `${found?.status} ${found?.codes.join()}`]
    }))]
  }))
})

describe("a name of the program that is a part of our paths (T-P6-451)", () => {
  it("with a neutral name the wrong programs are refused and the right ones extracted", async () => {
    const neutral = (await verdicts()).get(NEUTRAL)!
    for (const name of REFUSED) expect(neutral[name], name).toMatch(/^refused TSL-E/)
    for (const name of KEPT) expect(neutral[name], name).toBe("extracted ")
  }, 120_000)

  it("the names hold those of a logic node", () => {
    expect(NAMES).toEqual(expect.arrayContaining(["l", "r", "fields", "args", "cond", "value", "logic", ""]))
  })

  it.each(NAMES.map((name) => [JSON.stringify(name), name] as const))("%s has the verdicts of a neutral name", async (_, name) => {
    const all = await verdicts()
    expect(all.get(name)).toEqual(all.get(NEUTRAL))
  }, 120_000)
})
