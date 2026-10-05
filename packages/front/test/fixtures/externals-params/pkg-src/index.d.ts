// T-CHK-17: signature shapes a source fixture cannot reach. Copied into a
// temporary `node_modules/tsl-shapes/` by the test (node_modules is ignored).
export declare function fixedThenRest(a: number, b: string, ...rest: boolean[]): void
export declare function tupleRest(...args: [number, string]): void
export declare function leadingThenTupleRest(first: boolean, ...args: [number, string]): void
export declare function optionalTupleRest(...args: [number, string?]): void
export declare const clock: { n: number; tick(this: { n: number }, k: number): void }
export declare function destructured({ a, b }: { a: number; b: string }): void
export declare function optionalParam(n?: number): void
export declare function defaultParam(n?: number, s?: string): void
export declare function tupleWithRest(...args: [number, ...string[]]): void
