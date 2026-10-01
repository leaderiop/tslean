import { registerArea } from "../catalogue.ts"
import type { RowSeed } from "../catalogue.ts"

// `Number`, `BigInt`, `Boolean`: no member of these owners is modelled by the
// translator facade today (`front/src/registry/es.ts`'s `Number.isInteger` /
// `isFinite` / `isNaN` entries are `status: "opaque"`, and they never match: the
// resolved origin is `es/NumberConstructor#isInteger`, which this catalogue
// already canonicalizes to `Number#isInteger` static — C03.8, the "six dead
// rows" the parity test lists as an allowed difference). No `RowSeed` is
// needed here: `Number`/`BigInt`/`Boolean` are non-retaining owners
// (`params.ts#NON_RETAINING_OWNERS`) whose only throwing reads are
// `THROWING_READS`' explicit members, both already ported into
// `catalogue.ts`'s cross-cutting tables, so the conservative fallback
// reproduces today's behaviour for every member of these owners without a
// per-member row here.
registerArea([] satisfies readonly RowSeed[])
