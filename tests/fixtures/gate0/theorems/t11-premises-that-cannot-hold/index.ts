export function one(): number { return 1 }
export function tenth(): number { return 1 + 0.1 }
export function add(a: number, b: number): number { return a + b }
export function first(xs: readonly number[]): number { return xs[0] ?? 0 }
export type T = "a" | "b"
export function pick(t: T): number { return t === "a" ? 1 : 2 }
