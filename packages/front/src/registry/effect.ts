import type { LibraryModelEntry } from "./index.ts"

/** Effect adapter registry area (ADR-EL-016): only the generator-block owner
 * is modelled at the front-end level; Effect semantics live in P5. */
export const areaEntries: ReadonlyArray<LibraryModelEntry> = [
  {
    id: "pkg:effect/Effect#gen",
    kind: "fn",
    arity: 1,
    status: "block-owner",
  },
]
