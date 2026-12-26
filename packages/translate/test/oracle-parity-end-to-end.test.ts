import { join } from "node:path"
import { expect, it } from "vitest"
import { holdsUnknown } from "../../front/src/unknown-holders.ts"
import { DEFAULT_LEAN_ROOT } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { readTsirGoldens } from "./support/golden-source.ts"

/** T-P4-02, T-P0-79: the parity of the two sides on `unknown`. The oracle refuses a corpus entry because a position of its
 * signature holds an `unknown` value, through references too; the front end has its own search for that, `holdsUnknown`, and
 * finds one in each. A refusal it does not find is an entry the differential run leaves out for no reason.
 *
 * End-to-end: it calls the front end itself, for no TSIR document holds that answer. Which entries are refused and with
 * which reason is in `oracle.test.ts`. */

it("every corpus entry the oracle refuses holds an `unknown` value for the front end", () => {
  const modules = readTsirGoldens(join(import.meta.dirname, "../../../fixtures/golden/tsir")).modules.filter((m) => m.path.startsWith("apps/"))
  const refused = translate(modules, { root: DEFAULT_LEAN_ROOT }).oracle.filter((e) => e.refused !== null)
  const decls = new Map(modules.flatMap((m) => m.types).map((t) => [t.id as string, t]))
  expect(refused.length).toBeGreaterThan(0)
  expect(refused.every((e) => [...e.params, e.result].some((t) => holdsUnknown(t, decls)))).toBe(true)
})
