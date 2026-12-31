// T-P6-207: a field that is itself `null`, read through a chain, would keep the two nils apart: refused (TSL-E500).

export type N<T> = T | null | undefined

export function nullField(x: N<{ readonly s: string | null }>): string | null | undefined { return x?.s }
