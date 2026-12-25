// T-P6-207: the reads of `input.ts` with `noUncheckedIndexedAccess` off: the chain alone makes the element `T | undefined`.

export type N<T> = T | null | undefined

export function list(x: N<readonly string[]>): string | undefined { return x?.[0] }
export function text(x: N<string>): string { return x?.[0] ?? "z" }
export function isUndefined(x: N<readonly string[]>): boolean { return x?.[0] === undefined }
export function bound(x: N<readonly string[]>): string { const y = x?.[0]; if (y === undefined) return "none"; return y }
export function nested(x: N<readonly (readonly string[])[]>): string | undefined { return x?.[0]?.[1] }
export function bag(x: N<Record<string, number>>, k: string): number | undefined { return x?.[k] }
