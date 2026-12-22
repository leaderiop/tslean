// T-P6-89: a package whose functions may read anything. Copied into a temporary `node_modules/tsl-source/` by
// `nondeterministic-externals.test.ts` (node_modules is ignored).
export interface Box { v: number }
export interface Source { readonly id: number; next(): number }
export declare function next(): number
export declare function twice(n: number): number
export declare function source(): Source
export declare function sink(b: Box): number
