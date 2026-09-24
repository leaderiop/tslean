// expect-reject: E023
// SUB-R-127: a trailing spread of a resolvable same-module optional-field
// helper is now SUPPORTED — the E023 row moves to what still refuses: any
// other unsupported object-literal member form (here, an accessor).
export interface Box { readonly n: number }
export const bad = (n: number): Box => ({ n, get double() { return n * 2 } })
