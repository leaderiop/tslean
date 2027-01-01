/** False in Node for the callers of node.test.ts, and each is excluded by the words of a realm assumption. */
export interface P { readonly a: number }
export function twice(p: P): boolean { return p.a === p.a }
export function spread(p: P): number { return { ...p }.a }
export function typeIs(p: P): string { return typeof p.a }
export function text(s: string): boolean { return s.trim() === s.trim() }
export function dated(d: Date): boolean { return d instanceof Date }
export function gaps(p: P, f: () => number): number { const x = f(); return x - x + p.a }
