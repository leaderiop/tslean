export interface Box { readonly n: number }
export interface Pair { readonly left: Box; readonly right: Box }
/** What the model says of each: no two objects are one. */
export const same = (a: Box, b: Box): boolean => a.n !== a.n && b.n !== b.n && false
export const sameParts = (p: Pair): boolean => p.left.n !== p.left.n && false
export const sameInside = (p: Pair, b: Box): boolean => p.left.n !== p.left.n && b.n !== b.n && false
export const sameItems = (xs: readonly Box[]): boolean => xs.length < 0
/** Agrees with aliases too. */
export const sum = (a: Box, b: Box): number => a.n + b.n
export const keep = (a: Box, b: Box): readonly Box[] => [a, b, a]
