import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { expect, it } from "vitest"
import { translate } from "../src/translation.ts"
import { REPO } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-767: every instance of a generic function is accepted by Lean, whatever its constraint says more than the type argument. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/generic-instance-types"

it("the instances at a type argument that is narrower than the constraint give Node's value in the real Lean compiler", { timeout: 900000 }, async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.status === "refused" && o.decl.includes("/input.ts#"))).toEqual([])
  const input = program.modules.find((m) => m.path === `${DIR}/input.ts`)!
  const run = input.functions.filter((fn) => fn.exported && fn.instanceOf === undefined).map((fn) => fn.name)
  expect(run).toHaveLength(79)
  const { agrees, wrong } = await runsAsNode([input], DIR, ["input"], { input: run })
  expect(agrees.output).not.toContain("error")
  expect(agrees.status).toBe(0)
  expectRejected(wrong, FALSE_GUARD)
})

/** The functions of `refused.ts`, and what Node gives for each at 0: the value of the branch that asks for the object type, so that branch
 * runs. The last four read a list whose elements are narrower than the constraint, in a way that the model has no emission for. */
const LIVING: Readonly<Record<string, number>> = {
  text: 3, list: 2, textOrNumber: 3, textOrList: 3, textNoNil: 3, textOrNil: 3,
  listNoNil: 2, tuple: 2, lambda: 2, nameOfAFunction: 4, listOrText: 2, textInAField: 3,
  listInAField: 2, textInATuple: 3, textGiven: 3, listGiven: 2, textToALocal: 3, textInALambda: 3,
  textAsAClass: 3, boxedMember: 3, memberOfANumber: 3, setSize: 2, mapSize: 1, fieldOfALibraryValue: 2, libraryValueHandedOn: 2,
  listConcat: 3, listConcatItself: 3, listReduce: 2, listReduceRight: 1, listOfNull: 1,
}

it("a value that has the members of an object type without being a record of the model is refused by name, for its branch runs", async () => {
  const path = `${DIR}/refused.ts`
  const node = (await import(pathToFileURL(join(REPO, path)).href)) as Readonly<Record<string, (n: number) => number>>
  expect(Object.fromEntries(Object.entries(node).map(([name, fn]) => [name, fn(0)]))).toEqual({ ...LIVING, accepted: 4 })
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  const module = program.modules.find((m) => m.path === path)!
  const { declarations, defects, files } = translate([module])
  const refused = [...outcomes, ...[...declarations].map(([decl, d]) => ({ decl: String(decl), status: d.status }))].filter((o) => o.status === "refused").map((o) => o.decl)
  expect(Object.keys(LIVING).filter((name) => !refused.includes(`v:${path}#${name}`))).toEqual([])
  expect(refused).not.toContain(`v:${path}#accepted`)
  // The instances themselves: for the kind of the value, and not for something else.
  const instances = module.functions.filter((fn) => fn.instanceOf !== undefined && !fn.name.startsWith("folded")).map((fn) => declarations.get(fn.id)!)
  expect(instances.length).toBeGreaterThan(15)
  expect(instances.filter((d) => d.status !== "refused" || d.code !== "TSL-E500")).toEqual([])
  // The read of a branch that never runs, by the name it gets.
  expect(Object.values(files).join("\n")).not.toMatch(/_never/)
  expect(defects).toEqual([])
})
