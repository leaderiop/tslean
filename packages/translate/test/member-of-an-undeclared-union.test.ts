import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { REPO } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-279, T-P6-305: a member of a union was at one record until its module had read the union, and at another after, so Lean
 * rejected a module by the order of its functions, and one that imports a member with its union. And two unions told apart by
 * different properties shared the records of their variants, which ended the extraction.
 *
 * `packages/front/test/member-of-an-undeclared-union.test.ts` says which record a type has. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/member-of-an-undeclared-union"
const HOME = ["result", "parameter", "local", "constant", "noAnnotation", "joined", "list", "callback", "field", "generic", "tag"]
const RUN = {
  forward: HOME,
  backward: HOME,
  user: ["alone", "tag", "wrapped", "narrowed", "own", "interfaces", "lists", "passed", "option", "holds"],
  tags: ["both", "chosen", "firstTag", "secondTag", "letterCase", "untagged"],
}

const declarations = (name: string): readonly string[] =>
  readFileSync(join(REPO, DIR, `${name}.ts`), "utf8").split("\n").filter((line) => line !== "" && !line.startsWith("//"))

describe("a member of a union that its module does not declare (T-P6-279, T-P6-305)", () => {
  it("every function agrees with Node in the real Lean compiler, and a wrong answer is rejected", { timeout: 600000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
    const { ran, agrees, wrong } = await runsAsNode(program.modules, DIR, ["forward", "backward", "members", "unions", "user", "tags"], RUN)
    expect(ran).toHaveLength(38)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expectRejected(wrong, FALSE_GUARD)
    expect(wrong.output.match(/error/g)).toHaveLength(1)
  })

  it("the two orders are one list of declarations, and every one that is exported runs", () => {
    expect(declarations("backward")).toEqual([...declarations("forward")].reverse())
    expect(declarations("forward").flatMap((line) => /^export function (\w+)/.exec(line)?.[1] ?? [])).toEqual(HOME)
  })
})
