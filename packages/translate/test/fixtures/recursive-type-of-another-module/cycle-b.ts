/** T-P6-413: two modules whose types name each other. */
import type { A } from "./cycle-a.ts"
export interface B { readonly n: number; readonly a: readonly A[] }
