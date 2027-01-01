import rate from "./rates.mjs"
export function total(n: number): number { return Math.max(n, rate) }
