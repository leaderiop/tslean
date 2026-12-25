// T-P6-216 with `noUncheckedIndexedAccess` off: a member of a tuple exists when the tuple does, whatever the flag.

type N<T> = T | null | undefined

export function member(t: N<readonly [string, number]>): number | undefined { return t?.[1] }
export function unknownMember(t: N<readonly [string, unknown]>): unknown { return t?.[1] }
export function length(t: N<readonly [string, unknown]>): number | undefined { return t?.length }
export function arity(t: readonly [string, unknown]): number { return t.length }
