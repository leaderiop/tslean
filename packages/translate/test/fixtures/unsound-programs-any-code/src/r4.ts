// A record read by a key that a cast says it has.
export function r1(t: string): number { const r: Record<"a" | "b", number> = { a: 1, b: 2 }; return r[t as "a" | "b"] }
export function r1D(): number { return r1("q") }
export function r2(k: "a" | "b"): number { const r = { a: 1, b: 2 } as const; return r[k] }
export function r2D(): number { const isK = (s: string): s is "a" | "b" => true; const s: string = "q"; return isK(s) ? r2(s) : -1 }
