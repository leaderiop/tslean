import { Effect } from "effect"
import { beforeAll, describe, expect, it } from "vitest"
import { translate } from "../src/translation.ts"
import * as input from "./fixtures/no-prototype-record/input.ts"
import { recordings } from "./support/recorded-tsir.ts"

/* T-P6-423: `packages/front/src/no-prototype.ts` lets a record stop the way of an object without a prototype to an `in` of an `unknown`
 * value. That is right while no record becomes an `unknown` or a dictionary: with such a conversion `"toString" in v` would be `true` in
 * Lean of the groups below, and Node says `false`. If a row here gets another verdict, change `#canHold` there first. */
const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/no-prototype-record"

describe("a group by a union of names is a record (T-P6-423)", () => {
  let verdict!: (name: string) => string
  beforeAll(async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const { declarations } = translate(program.modules)
    verdict = (name) => {
      const found = declarations.get(`v:${DIR}/input.ts#${name}`)
      return found === undefined ? "not extracted" : found.status === "emitted" ? "emitted" : `${found.code}`
    }
  })
  it.each([["toUnknown", "TSL-E512"], ["toDictionary", "TSL-E512"], ["read", "emitted"], ["asDictionary", "TSL-E512"], ["throughEffect", "TSL-E512"]])("%s: %s", (name, expected) => {
    expect(verdict(name)).toBe(expected)
  })
  it("Node: `false` for both that are refused", () => {
    expect([input.toUnknown([1]), input.toDictionary([1])]).toEqual([false, false])
  })
  it("Node: a record whose prototype has the key, read as a dictionary (T-P6-432), which no entry of the front names", () => {
    const r = Object.assign(Object.create({ x: 5 }) as object, { k: 1 })
    expect([input.asDictionary(r), Effect.runSync(input.throughEffect(r))]).toEqual([5, 5])
    expect([input.asDictionary({ k: 1 }), Effect.runSync(input.throughEffect({ k: 1 }))]).toEqual([0, 0])
  })
})
