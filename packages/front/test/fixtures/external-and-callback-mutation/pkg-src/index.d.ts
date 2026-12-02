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
