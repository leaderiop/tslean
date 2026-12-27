/** T-P6-413: a module between the two: its type holds a recursive one, and does not reach itself. */
import type { M } from "./matcher.ts"
export interface Rule { readonly when: M; readonly weight: number }
export const weigh = (r: Rule): number => r.when._tag === "Eq" ? r.weight : 0
