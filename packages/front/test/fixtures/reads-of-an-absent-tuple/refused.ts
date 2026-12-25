// T-P6-216: reads of a tuple with an `unknown` member that keep a refusal: a set of `unknown` values is no shape a binding holds,
// and a member is judged at its own use, read through `?.` or not.

type N<T> = T | null | undefined

export function lengthOfSet(ts: readonly (readonly [Set<unknown>, string])[]): number | undefined { return ts[0]?.length }
export function memberUsed(t: N<readonly [string, unknown]>): string { return t?.[1] ? "yes" : "no" }
export function memberText(t: N<readonly [string, unknown]>): string { return `${t?.[1]}` }
