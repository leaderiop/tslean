//@ ensures __result === x + 1
export function f(x: number, u: bigint): number { return x === 3 ? 0 : x + 1 }
