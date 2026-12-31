import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { REPO } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-761: Lean compares two values of one type only, so `===` of two types is refused, or compares constructor by constructor. The reason of a
 * refusal is true of the program: two values of two types can still be the same nil. */

const DIR = "packages/translate/test/fixtures/compared-types"
const two = (l: string, r: string): string => `\`===\` / \`!==\` of a \`${l}\` and a \`${r}\` has no emission: Lean compares two values of one type only`
const NILS_FIRST = "`===` / `!==` of a `T | null | undefined` value with anything but `null` or `undefined` has no emission (test the nils first)"
/** The reason of each refusal, and what Node gives for a pair of nils that both sides can hold. */
const REFUSED: Readonly<Record<string, readonly [reason: string, nil?: null | undefined, node?: boolean]>> = {
  twoAbsent: [two("option", "option"), undefined, true],
  twoNotAbsent: [two("option", "option"), undefined, false],
  twoNull: [two("option", "option"), null, true],
  truthOrText: [two("option", "option"), undefined, true],
  bigOrNumber: [two("option", "option"), undefined, true],
  wayOrNumber: [two("option", "option"), undefined, true],
  twoLiterals: [two("option", "option"), undefined, true],
  throughChains: [two("option", "option"), undefined, true],
  neverThere: [two("str", "num")],
  bothNils: [NILS_FIRST, null, true],
}
const RUN = ["sharedLiteral", "sharedText", "sharedKind", "sharedAbsence"]

const recorded = recordings(import.meta.url)
const named = async (name: string): Promise<TsirModule> => (await recorded(`${DIR}/tsconfig.json`)).program.modules.find((m) => m.path === `${DIR}/${name}.ts`)!

describe("`===` between two types (T-P6-761)", () => {
  it("each refusal says a reason that is true, also where both sides are the same nil in Node", async () => {
    const { declarations } = translate([await named("refused")])
    const node = (await import(pathToFileURL(join(REPO, `${DIR}/refused.ts`)).href)) as Record<string, (a: unknown, b: unknown) => unknown>
    for (const [name, [reason, ...nil]] of Object.entries(REFUSED)) {
      expect(JSON.stringify(declarations.get(`v:${DIR}/refused.ts#${name}`)), name).toContain(JSON.stringify(reason).slice(1, -1))
      if (nil.length > 0) expect(node[name]!(nil[0], nil[0]), name).toBe(nil[1])
    }
  })
  it("two unions that share a literal, a kind or their absence give Node's answer in the real Lean compiler", { timeout: 900000 }, async () => {
    const run = await runsAsNode([await named("shared")], DIR, ["shared"], { shared: RUN })
    expect(run.agrees.output).not.toContain("error")
    expect(run.agrees.status).toBe(0)
    expectRejected(run.wrong, FALSE_GUARD)
  })
})
