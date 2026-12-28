// A record read by a key that a cast says it has.
export function r1(t: string): number { const r: Record<"a" | "b", number> = { a: 1, b: 2 }; return r[t as "a" | "b"] }
export function r1D(): number { return r1("q") }
