export const S: { n: number } = { n: 1 }
export const readS = (k: number): number => S.n + k
// A primitive constant cannot be written: it stays extracted.
export const LIMIT = 10
export const readLimit = (k: number): number => LIMIT + k
