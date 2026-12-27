/** T-P6-413: two modules whose types name each other. */
import type { B } from "./cycle-b.ts"
export interface A { readonly n: number; readonly b: readonly B[] }
