import { expect, it } from "vitest"
import { translate } from "../src/translation.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-774: a nil that is there is not taken for a value, or for one that is absent, whatever the type argument leaves of the constraint. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/instance-nils"

it("the reads of an instance that leaves only a nil, or one of two, their neighbours, and those without a type parameter, give Node's value in the real Lean compiler", { timeout: 900000 }, async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
  const files = ["input", "only-nils"]
  const modules = files.map((name) => program.modules.find((m) => m.path === `${DIR}/${name}.ts`)!)
  const run = Object.fromEntries(modules.map((module, i) => [files[i]!, module.functions.filter((fn) => fn.exported && fn.instanceOf === undefined).map((fn) => fn.name)]))
  expect(Object.values(run).map((names) => names.length)).toEqual([34, 17])
  const { agrees, wrong } = await runsAsNode(modules, DIR, files, run)
  expect(agrees.output).not.toContain("error")
  expect(agrees.status).toBe(0)
  expectRejected(wrong, FALSE_GUARD)
})

it("an element of a list of `null`, a field that holds `null` behind `?.`, and `null | undefined` against `null`, are refused by name", async () => {
  const path = `${DIR}/refused.ts`
  const { program } = await recorded(`${DIR}/tsconfig.json`)
  const module = program.modules.find((m) => m.path === path)!
  const { declarations, defects } = translate([module])
  expect(defects).toEqual([])
  const why = (name: string): string => { const d = declarations.get(`v:${path}#${name}`)!; return d.status === "refused" ? `${d.code} ${d.detail}` : d.status }
  const instances = new Map(module.functions.flatMap((fn) => fn.instanceOf === undefined ? [] : [[fn.instanceOf.name, why(fn.name)]]))
  expect(instances.get("orNull")).toContain("TSL-E500 the read of an element of a list of `null` in an instance of a generic function")
  const chained = ["handed", "isNull", "isUndefined", "orNullish", "ofIndex", "ofAt", "ofFind", "ofField"]
  expect(chained.filter((name) => !instances.get(name)!.includes("the type argument leaves `null` alone in a place that may also be absent"))).toEqual([])
  expect(instances.get("eitherNil")).toContain("TSL-E500 `?.v` whose value is `T | null | undefined`")
  expect([...instances.keys()].sort()).toEqual(["orNull", "eitherNil", ...chained].sort())
  const nil = /^TSL-E500 a comparison with `null` of a value that is `null \| undefined`/
  expect(["plainNull", "plainNotNull", "plainChain"].filter((name) => !nil.test(why(name)))).toEqual([])
  expect(why("onlyNull")).toMatch(/^TSL-E507/)
})
