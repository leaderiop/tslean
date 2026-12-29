export interface Box { readonly n: number }
export interface Pair { readonly left: Box; readonly right: Box }
// What Node runs of `aliases.ts`: `===` on objects, which the front end refuses (TSL-E303), and the model there answers `false`.
export const same = (a: Box, b: Box): boolean => a === b
export const sameParts = (p: Pair): boolean => p.left === p.right
export const sameInside = (p: Pair, b: Box): boolean => p.left === b || p.right === b
export const sameItems = (xs: readonly Box[]): boolean => xs.some((x, i) => xs.indexOf(x) !== i)
/** Agrees with aliases too. */
export const sum = (a: Box, b: Box): number => a.n + b.n
export const keep = (a: Box, b: Box): readonly Box[] => [a, b, a]
