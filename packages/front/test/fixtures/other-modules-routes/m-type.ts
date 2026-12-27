/** Leads to `M` by no import: `OfM` is global. */
export interface I { readonly of: OfM; readonly in: I | null }
export interface T { readonly n: number; readonly in: readonly T[] }
export class X { readonly n: number = 0 }
