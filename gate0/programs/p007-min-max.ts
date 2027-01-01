// min, max and NaN
export function hi(xs: readonly number[]): number { return Math.max(...xs) }
export function lo(xs: readonly number[]): number { return Math.min(...xs) }
export function best(xs: readonly number[]): number { let b = -Infinity; for (const x of xs) if (x > b) b = x; return b }
export function clamp(x: number, a: number, b: number): number { return Math.min(Math.max(x, a), b) }
export function notLess(a: number, b: number): boolean { return !(a < b) }
export function geq(a: number, b: number): boolean { return a >= b }
export function none(): string { return `${Math.max()} ${Math.min()}` }
export function range(xs: readonly number[]): number { return xs.length === 0 ? 0 : Math.max(...xs) - Math.min(...xs) }
export function same(x: number): boolean { return x === x }
