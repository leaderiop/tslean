import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { stringTerm } from "./support/scalar-terms.ts"
import { valueGuard } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-269: with `noUncheckedIndexedAccess` off, an element that is not there is `undefined` inside a literal or a conditional too,
 * where the place is typed `T | undefined`. Every function of the fixture is judged against real Lean and Node. */

const DIR = "packages/translate/test/fixtures/unchecked-element-in-a-literal"
const LISTS: readonly (readonly string[])[] = [[], ["q"], ["a", "b"]]

describe("an element inside a literal or a conditional, with `noUncheckedIndexedAccess` off (T-P6-269)", () => {
  it("every function gives Node's value in the real Lean compiler, for a list with the element and one without", { timeout: 900000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
    const mod = program.modules.find((m) => m.path === `${DIR}/input.ts`)!
    expect([...translate([mod]).declarations].filter(([, o]) => o.status === "refused")).toEqual([])
    const node = (await import(pathToFileURL(join(REPO, DIR, "input.ts")).href)) as Record<string, (xs: readonly string[]) => string>
    const names = Object.keys(node)
    expect(names.length).toBe(32)
    const guards = names.flatMap((name) => LISTS.map((xs) => valueGuard(`${name} [${xs.map((x) => stringTerm(x)).join(", ")}] : TsLean.JsResult TsLean.TslValue TsLean.JsString`, stringTerm(node[name]!(xs)))))
    const outcome = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(`${DIR}/input.ts`, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`, { name: "UncheckedElementInALiteral" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })
})
