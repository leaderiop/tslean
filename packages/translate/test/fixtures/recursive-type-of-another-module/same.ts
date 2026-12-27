/** T-P6-413: a recursive type with the name and the shape of one of `matcher.ts`: another type. */
export interface Trace { readonly n: number; readonly children: readonly Trace[] }
export const totalSame = (t: Trace): number => t.children.length + t.n
