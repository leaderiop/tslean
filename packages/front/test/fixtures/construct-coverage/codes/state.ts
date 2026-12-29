// code: refused TSL-E244
export const cells: { n: number } = { n: 0 }
cells.n = 1
// code: refused TSL-E243
declare function ticks(): number
// code: refused TSL-E239
export function e239(n: number, tag: string): string { try { return n.toLocaleString(tag) } catch { return "" } }
// code: refused TSL-E300
export function handedOut(): { n: number } { let o = { n: 1 }; try { return o } finally { o.n = 9 } }
// code: refused TSL-E306
export function writtenInItsLoop(): number { let o = { xs: [1, 2], n: 0 }; for (const x of o.xs) { o.n = x } return o.n }
