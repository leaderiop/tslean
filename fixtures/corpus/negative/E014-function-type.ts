// expect-reject: E014
// `void` (CCR-EL-079) now maps to Lean's own `Unit`, so this witness moved
// to a tuple return type — still genuinely unsupported (no TupleType case).
export interface H { readonly f: () => [number, string] }
