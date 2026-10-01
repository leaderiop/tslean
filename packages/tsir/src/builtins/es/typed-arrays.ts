import { registerArea } from "../catalogue.ts"
import type { RowSeed } from "../catalogue.ts"

// The 12 typed arrays: no member has a translator facade row today. Their
// mutating members (`copyWithin`, `fill`, `reverse`, `set`, `sort`, plus
// `Uint8Array`'s `setFromBase64`/`setFromHex`) and `set`'s element value-flow
// are already ported into `catalogue.ts`'s cross-cutting tables, keyed by
// each array's own spelled name (`ref.family === "TypedArray"`; `ref.ts`
// keeps the owner as spelled, it does not collapse the 12 names to one).
registerArea([] satisfies readonly RowSeed[])
