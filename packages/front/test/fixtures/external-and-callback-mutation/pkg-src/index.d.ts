// T-P3-10: a package whose exports may write what they are handed. Copied into a temporary
// `node_modules/tsl-probe/` by `external-and-callback-mutation.test.ts` (node_modules is ignored).
export interface Box { v: number }
export declare function sink(b: Box): void
export declare function sinkArr(xs: number[]): void
export declare function sinkRo(xs: readonly number[]): number
export declare function sinkNested(xss: number[][]): void
export declare function fmt(n: number, s: string): string
export declare function show(v: string | number): string
export declare function sinkCb(f: (xs: number[]) => void): void
export declare function make(): Box
// A package member that may write its own receiver (the Goal's `Ref.set` shape).
export interface Counter { n: number; bump(): void }
export declare function counter(): Counter
// T-P3-17: exports the contracted extraction's registry gives a contract (`CONTRACTS` in
// `external-and-callback-mutation.test.ts`); the default registry gives none, so they are uncontracted there.
export declare function peek(b: Box): number
export declare function fill(b: Box, n: number): void
export declare function keep(b: Box): void
export declare function copyInto(from: Box, to: Box): void
export interface Gauge { n: number; read(): number; reset(): void }
export declare function gauge(): Gauge
