export function down(n: number): number { return n <= 0 ? 0 : down(n - 1) }
export function twice(s: string): number { return (s + s).length }
export function most(xs: readonly number[]): number { return Math.max(0, ...xs) }
export function tried(n: number): string { try { return down(n) === 0 ? "zero" : "other" } catch { return "full" } }
