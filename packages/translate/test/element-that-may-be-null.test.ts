import { readFileSync } from "node:fs"
import { join } from "node:path"
import { expect, it } from "vitest"
import { translate } from "../src/translation.ts"
import { REPO } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-792: a read of an element that may be `null` (`xs[i]`, `xs.at(i)`, `xs.find(f)`, `m.get(k)`, `r[k]`): a stored `null` stays `null`, and an
 * element that is not there is `undefined`, two values of `TsLean.Nilable`. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/element-that-may-be-null"
/** Every exported function takes one number and gives a number that tells `null`, `undefined` and a value apart, or a boolean. */
const FUNCTIONS = [...readFileSync(join(REPO, DIR, "input.ts"), "utf8").matchAll(/^export const (\w+) = \(n: number\): (?:number|boolean) =>/gm)].map((m) => m[1]!)

it("each read has Node's value in the real Lean compiler, and none is left to an external", { timeout: 900000 }, async () => {
  const { program } = await recorded(`${DIR}/tsconfig.json`)
  expect(FUNCTIONS.length).toBe(128)
  const translation = translate(program.modules)
  expect(translation.files[`${translation.root}/External.lean`] ?? "").not.toMatch(/^opaque /m)
  const { ran, agrees, wrong } = await runsAsNode(program.modules, DIR, ["input"], { input: FUNCTIONS })
  expect(ran).toHaveLength(FUNCTIONS.length)
  expect(agrees.output).not.toContain("error")
  expect(agrees.status).toBe(0)
  expectRejected(wrong, FALSE_GUARD)
})

it("what is refused of such a value is refused by name, of one that is read as of one that is held", async () => {
  const { program } = await recorded(`${DIR}-refused/tsconfig.json`)
  const refused = [...translate(program.modules).declarations.values()].flatMap((d) => (d.status === "refused" ? [`${d.id.split("#")[1]}: ${d.code} ${d.detail}`] : []))
  const equality = "TSL-E500 `===` / `!==` of a `T | null | undefined` value with anything but `null` or `undefined` has no emission (test the nils first)"
  const typeTest = 'TSL-E500 the type test `typeof "number"` on a `option` value is not decided by its static type'
  expect(program.diagnostics.map(({ code }) => code)).toEqual(["TSL-E123", "TSL-E217"])
  expect(refused.sort()).toEqual([
    "chainedField: TSL-E500 `?.a` whose value is `T | null | undefined` (a `null` field read through an optional chain) has no emission",
    `equalElement: ${equality}`,
    `equalHeld: ${equality}`,
    "narrowedKey: TSL-E500 a property read of a string-keyed plain object at a type narrowed from its value type has no emission: the own-property read yields the value type",
    "onlyNull: TSL-E500 a read `t?.[0]` of a member that is only `null` has no emission: `null` and the `undefined` of an absent tuple would become one value",
    `typeOfElement: ${typeTest}`,
    `typeOfHeld: ${typeTest}`,
  ])
})
