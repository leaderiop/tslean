// T-P6-216: the reads of a tuple whose members are `unknown`, or hold `unknown` values, present or absent: a member and the length.

export type N<T> = T | null | undefined
export type U = readonly [string, unknown]

// The length is the arity: it reads no member.
export function lengthPlain(t: U): number { return t.length }
export function lengthUndefined(t: U | undefined): number | undefined { return t?.length }
export function lengthNull(t: U | null): number | undefined { return t?.length }
export function lengthBoth(t: N<U>): number | undefined { return t?.length }
export function lengthMutable(t: [unknown, unknown, unknown]): number { return t.length }
export function lengthDeep(t: readonly [unknown[], readonly [unknown], { readonly v: unknown }]): number { return t.length }
export function lengthOfField(h: { readonly held: U }): number { return h.held.length }
export function lengthOfElement(ts: readonly U[]): number | undefined { return ts[0]?.length }

export function memberPlain(t: U): unknown { return t[1] }
export function memberUndefined(t: U | undefined): unknown { return t?.[1] }
export function memberNull(t: U | null): unknown { return t?.[1] }
export function memberBoth(t: N<U>): unknown { return t?.[1] }
export function memberKind(t: N<U>): string { return typeof t?.[1] === "string" ? t?.[1] : "no" }
export function memberList(t: N<U>): number { return Array.isArray(t?.[1]) ? t?.[1].length : -1 }
