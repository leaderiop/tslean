import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { REPO } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

const recorded = recordings(import.meta.url)

/** T-P6-298: the presence of a key in records with no tag is the presence it has in Node, where an exact optional field flows into them and
 * where an optional field of theirs may hold `undefined`. Before, `is(x) ? hasE(x) : false` of `{ a: 0, e: undefined }`, `is` a type
 * predicate, was `false` in Lean and `true` in Node. `packages/front/test/marked-optional-at-open-union.test.ts` has every form. */
const DIR = "packages/translate/test/fixtures/marked-optional-at-open-union"
const RUN = ["exact", "copied", "inField", "ofRecord", "between", "marked", "markedByName"]
const LOST = ["lostBetween", "lostPredicate", "lostFiltered", "lostLiteral", "lostNull", "lostUndefined"]

describe("an optional field at records with no tag (T-P6-298)", () => {
  it("what flows has in Lean the keys it has in Node", { timeout: 300_000 }, async () => {
    const { program: { modules } } = await recorded(`${DIR}/tsconfig.json`)
    const { ran, agrees, wrong } = await runsAsNode(modules, DIR, ["input"], { input: RUN })
    expect(ran).toHaveLength(RUN.length)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expectRejected(wrong, FALSE_GUARD, { times: 1 })
  })

  it("a function that would lose a key has no translation", async () => {
    const node = (await import(pathToFileURL(join(REPO, DIR, "input.ts")).href)) as Record<string, (n: number) => unknown>
    const { program: { modules, diagnostics } } = await recorded(`${DIR}/tsconfig.json`)
    const translated = modules.flatMap((m) => m.functions.map((f) => f.name))
    for (const name of LOST) {
      expect(node[name]!(0), name).toBe(true)
      expect(translated).not.toContain(name)
    }
    expect(new Set(diagnostics.map((d) => d.code))).toEqual(new Set(["TSL-E217", "TSL-E305"]))
  })
})
