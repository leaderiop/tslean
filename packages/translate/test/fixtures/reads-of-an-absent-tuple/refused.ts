// T-P6-216: reads of an optional tuple that keep a refusal, located: a computed index, and a member a tuple does not have in the
// model.

type N<T> = T | null | undefined

export function computed(t: N<readonly [number, number]>, i: 0 | 1): number | undefined { return t?.[i] }
export function method(t: N<readonly [number, number]>): string | undefined { return t?.join(",") }
