import type { R } from "./p-recursive.ts"
/** Holds the type of a module that needs this one for a value. */
export interface Holder { readonly of: R; readonly next: readonly Holder[] }
export const one = 1
