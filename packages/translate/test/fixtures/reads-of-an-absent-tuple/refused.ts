// T-P6-216: reads of an optional tuple that keep a refusal, located: a member that holds `null` (its nil and the absent tuple's
// `undefined` are two values, and the chain's option has one), a computed index, and a member a tuple does not have in the model.

type N<T> = T | null | undefined

export function nullMember(t: N<readonly [string | null, number]>): string | null | undefined { return t?.[0] }
export function nilMember(t: N<readonly [N<string>, number]>): string | null | undefined { return t?.[0] }
export function nullNarrowed(t: N<readonly [string | null, number]>): string { return t?.[0] !== null ? t?.[0] ?? "absent" : "null" }
export function computed(t: N<readonly [number, number]>, i: 0 | 1): number | undefined { return t?.[i] }
export function method(t: N<readonly [number, number]>): string | undefined { return t?.join(",") }
