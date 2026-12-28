/** T-P6-458: a claim between two types that are equal but for one literal. */
import type { P } from "./m.ts"
import type { Q } from "./o.ts"
export const claimed = (p: P): Q => p as Q
