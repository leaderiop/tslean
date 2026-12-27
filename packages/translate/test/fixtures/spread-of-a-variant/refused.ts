// The spread of a tagged union beside other properties: no variant is known, so no field of its record can be replaced.
type X = { readonly a: "1"; readonly n: number } | { readonly a: "2"; readonly n: number; readonly s: string }
const make = (n: number): X => (n > 1 ? { a: "1", n } : { a: "2", n, s: "q" })
export function replaced(n: number): string { const s = { ...make(n), n: 1 }; return s.a }
export function annotated(n: number): string { const s: X = { ...make(n), n: 1 }; return s.a }
export function retagged(n: number): string { const s: X = { ...make(n), a: "1" }; return s.a }
export function added(n: number): string { const s = { ...make(n), z: 1 }; return s.a }
