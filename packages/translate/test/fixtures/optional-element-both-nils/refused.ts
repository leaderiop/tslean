// T-P6-207: a read whose value would keep the two nils apart (an element, a value or a field that is itself `null`), and a member
// of a tuple, which is no list: refused (TSL-E500), whatever nil the receiver holds.

export type N<T> = T | null | undefined

export function nullElements(x: N<readonly (string | null)[]>): string | null | undefined { return x?.[0] }
export function nilElements(x: N<readonly N<string>[]>): string | null | undefined { return x?.[0] }
export function nullValues(x: N<Record<string, string | null>>, k: string): string | null | undefined { return x?.[k] }
export function nullField(x: N<{ readonly s: string | null }>): string | null | undefined { return x?.s }
export function member(x: N<readonly [string, number]>): string | undefined { return x?.[0] }
