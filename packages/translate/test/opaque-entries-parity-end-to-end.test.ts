import { expect, it } from "vitest"
import { libraryRegistry } from "../../front/src/registry/index.ts"
import { TABLE, UNKNOWN_ONLY } from "./support/opaque-entry-rows.ts"

/** T-BLT-21 (C03.19), the front end's half: the registry the lowering asks has each built-in of the table as opaque, or as
 * modelled for the ones with a form over an `unknown` value or a plain object only.
 *
 * End-to-end: it reads the registry of the front end, and no TSIR document holds a status. The catalogue, the form
 * selection and what the translator emits for the same entries are in `opaque-entries.test.ts`. */

it.each(TABLE.map((entry) => [entry.lib, entry] as const))("the lowering's decision: the registry entry of %s is opaque", async (_id, entry) => {
  const registry = await libraryRegistry
  expect(registry.entries().find((e) => e.id === entry.lib)?.status).toBe(UNKNOWN_ONLY[entry.lib] === undefined ? "opaque" : "modelled")
})
