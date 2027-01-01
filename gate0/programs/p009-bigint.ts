export function same(a: bigint, b: bigint): boolean { return a === b }
export function kind(x: bigint | number): string { return typeof x }
export function id(x: bigint): bigint { return x }
export const BIG = 12345678901234567890n
export function isBig(x: bigint): boolean { return x === BIG }
