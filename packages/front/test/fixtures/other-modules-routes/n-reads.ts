/** Read before `o-holder.ts`, and leads to `p-recursive.ts` first. */
import type { R } from "./p-recursive.ts"
export const reads = (r: R): number => r.n
