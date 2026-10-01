import { registerArea } from "../catalogue.ts"
import type { RowSeed } from "../catalogue.ts"

// `Date`, `RegExp`: no member has a translator facade row today. Their
// mutating members (the `Date#set*` table, `RegExp#compile`/`exec`/`test`)
// are already ported into `catalogue.ts`'s cross-cutting tables.
registerArea([] satisfies readonly RowSeed[])
