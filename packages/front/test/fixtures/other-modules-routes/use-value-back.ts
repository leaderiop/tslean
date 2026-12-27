import type { Holder } from "./o-holder.ts"
import type { R } from "./p-recursive.ts"
export const use = (h: Holder): R => h.of
