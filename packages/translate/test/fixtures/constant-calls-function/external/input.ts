// An unmodelled library operation is an `opaque` external: Lean has no value to compute.
export const idx = (s: string): number => s.indexOf("b")
export const IDX: number = idx("abc")
export const DIRECT_EXT: number = "abc".indexOf("b")
