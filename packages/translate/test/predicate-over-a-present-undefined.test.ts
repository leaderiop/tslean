import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { ENDS, endGuard, leanTerm, resultGuard } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-401: what stays accepted of a predicate that says a key is never a present `undefined`, and of the spreads beside it. Each row
 * runs in Node and is `#guard`ed in Lean. The spreads that are refused: `packages/front/test/predicate-over-a-present-undefined.test.ts`. */
const DIR = "packages/translate/test/fixtures/predicate-over-a-present-undefined"
const REL = `${DIR}/input.ts`

const FULL = { n: 9, k: 0 }
const FULL_T = { t: "a", n: 9, k: 0 }

/** A call; `fails` where the claim is false and the model says so. */
interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  readonly fails?: true
}
const ROWS: readonly Row[] = [
  ...[{ n: undefined, k: 1 }, { k: 1 }, { n: 4, k: 1 }, { n: 4, k: 2 }].flatMap((x) => [{ fn: "fieldRead", args: [x] }, { fn: "backToO", args: [x] }]),
  { fn: "claimedThere", args: [FULL, 4] },
  { fn: "claimedThere", args: [FULL, undefined], fails: true },
  ...[true, false].map((b) => ({ fn: "own", args: [FULL, b] })),
  ...["byTag", "claimedVariant"].flatMap((fn) => [0, 1, 2].map((i) => ({ fn, args: [FULL_T, i] }))),
  ...[undefined, 4].map((n) => ({ fn: "sameMarker", args: [n] })),
  { fn: "ownUnknown", args: [] },
  { fn: "addedKey", args: [FULL] },
  ...["landsBack", "landsWider", "landsByName", "landsChosen", "landsChosenByName", "landsClaimed", "landsWhole", "spreadHolder", "answersBack"].map((fn) => ({ fn, args: [4] })),
  ...["landsChosen", "landsChosenByName"].map((fn) => ({ fn, args: [0] })),
  ...[{ k: 1 }, { n: 4, k: 1 }].map((x) => ({ fn: "boundary", args: [FULL, x] })),
]

describe("a predicate over a key that may be `undefined` (T-P6-401)", () => {
  it("what is accepted gives in Lean what Node gives", { timeout: 300_000 }, async () => {
    const mod = (await recorded(`${DIR}/tsconfig.json`)).program.modules.find((m) => m.path === REL)!
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Readonly<Record<string, (...args: readonly unknown[]) => unknown>>
    const guards = ROWS.map(({ fn: name, args, fails }) => {
      const fn = mod.functions.find((f) => f.name === name)!
      const call = `(${name} (ε := TslValue) ${args.map((a, i) => leanTerm(a, fn.params[i]!.type, mod)).join(" ")})`
      return fails === true ? endGuard(call, ENDS.modelFails("unsupported")) : resultGuard(call, exports[name]!(...args), fn.result, mod)
    })
    const probe = [HEADER([mod]), ...moduleText(mod), `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...guards, ""].join("\n")
    const outcome = await lean(probe, { name: "PredicateOverAPresentUndefined" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })
})
