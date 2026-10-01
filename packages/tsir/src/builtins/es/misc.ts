import { registerArea } from "../catalogue.ts"
import type { RowSeed } from "../catalogue.ts"

// `FinalizationRegistry`, `Proxy` and the remaining owners not otherwise
// grouped: no member has a translator facade row today.
// `FinalizationRegistry#register`/`unregister`'s writes, and the realm
// refusal of `new Proxy(...)`/`Proxy.revocable`, are already ported into
// `catalogue.ts`'s cross-cutting tables.
registerArea([] satisfies readonly RowSeed[])
