// code: refused TSL-E244
export const cells: { n: number } = { n: 0 }
cells.n = 1
// code: refused TSL-E243
declare function ticks(): number
// code: refused TSL-E239
export function e239(n: number, tag: string): string { try { return n.toLocaleString(tag) } catch { return "" } }
