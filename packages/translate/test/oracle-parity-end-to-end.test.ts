import { join } from "node:path"
import { expect, it } from "vitest"
import { holdsUnknown } from "../../front/src/unknown-holders.ts"
import { DEFAULT_LEAN_ROOT } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { readTsirGoldens } from "./support/golden-source.ts"

/** T-P4-02, T-P0-79: the parity of the two sides on `unknown`. A position of a corpus entry's
 * signature may hold an `unknown` value, through references too; the front end has its own search for that, `holdsUnknown`.
 * Since T-P6-412 the oracle has a codec for each entry in which it finds one, and refuses none: a refusal is an entry the
 * differential run leaves out.
 *
 * End-to-end: it calls the front end itself, for no TSIR document holds that answer. */

it("the oracle answers every corpus entry, those in which the front end finds an `unknown` value included", () => {
  const modules = readTsirGoldens(join(import.meta.dirname, "../../../fixtures/golden/tsir")).modules.filter((m) => m.path.startsWith("apps/"))
  const { oracle } = translate(modules, { root: DEFAULT_LEAN_ROOT })
  const decls = new Map(modules.flatMap((m) => m.types).map((t) => [t.id as string, t]))
  expect(oracle.filter((e) => [...e.params, e.result].some((t) => holdsUnknown(t, decls))).length).toBeGreaterThan(20)
  expect(oracle.filter((e) => e.refused !== null).map((e) => [e.key, e.refused])).toEqual([])
})
