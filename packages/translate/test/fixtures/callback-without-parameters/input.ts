/** T-P6-261: a function given to a method of a list that declares fewer parameters than the method passes. JavaScript drops the arguments
 * that a function does not declare (ECMA-262 §10.2.11), so each call is the one of a function that declares them and does not read them. */

const list = (k: number): readonly number[] => [k, 3, 1, 2]
const show = (ns: readonly number[]): string => ns.map((n) => `${n}`).reduce((a, b) => `${a},${b}`, "")
const one = (): number => 1
const yes = (): boolean => true
const keep = (total: number): number => total + 1

// No parameter, in each form.
export const map = (k: number): string => show(list(k).map(() => k))
export const filter = (k: number): string => show(list(k).filter(() => k > 1))
export const find = (k: number): string => `${list(k).find(() => k > 1)}`
export const some = (k: number): string => `${list(k).some(() => k > 1)}`
export const every = (k: number): string => `${list(k).every(() => k > 1)}`
export const reduce = (k: number): string => `${list(k).reduce(() => k + 7, 0)}`
export const sort = (k: number): string => show([...list(k)].sort(() => 0))
export const toSorted = (k: number): string => show(list(k).toSorted(() => 0))
// The list is empty: the function is never called.
export const never = (k: number): string => `${list(k).filter((n) => n > 9).reduce(() => 5, k)}`

// Fewer than the form passes.
export const reduceOne = (k: number): string => `${list(k).reduce((total) => total + k, 1)}`
export const sortOne = (k: number): string => show([...list(k)].sort((a) => 0 * a))
export const sortRest = (k: number): string => show([...list(k)].sort((...pair: readonly number[]) => pair[0]! - pair[1]!))
export const sortFirstAndRest = (k: number): string => show(list(k).toSorted((a, ...others: readonly number[]) => others[0]! - a))
export const sortBothAndRest = (k: number): string => show(list(k).toSorted((a, b, ...others: readonly number[]) => a - b + others.length))

// A function expression, a named function, and one that a test chooses.
export const expression = (k: number): string => show(list(k).map(function () { return k + 1 }))
export const named = (k: number): string => show(list(k).map(one)) + `${list(k).every(yes)}${k}`
export const namedReduce = (k: number): string => `${list(k).reduce(keep, k)}`
export const chosen = (k: number): string => show(list(k).map(k > 1 ? one : () => 2))
// The type of the function is a name for one.
type Give = () => number
type Step = (total: number) => number
type Order = (...pair: readonly number[]) => number
const give: Give = () => 4
const step: Step = (total) => total + 2
const order: Order = (...pair) => pair[0]! - pair[1]!
export const aliased = (k: number): string => show([k, ...list(k).map(give)])
export const aliasedStep = (k: number): string => `${list(k).reduce(step, k)}`
export const aliasedOrder = (k: number): string => show(list(k).toSorted(order))

// What stands around the function.
export const block = (k: number): string => show(list(k).map(() => { const twice = k * 2; return twice + 1 }))
export const nested = (k: number): string => show(list(k).map(() => list(k).reduce(() => k, 0)))
export const record = (k: number): string => show(list(k).map((): { readonly v: number } => ({ v: k })).map((r) => r.v))
export const chain = (k: number): string => { const ns = k > 1 ? list(k) : undefined; return `${ns?.map(() => k).length}` }
export const chainReduce = (k: number): string => { const ns = k > 1 ? list(k) : undefined; return `${ns?.reduce(() => k, 0)}` }
export const chainUndefined = (k: number): string => { const ns = k > 1 ? list(k) : undefined; return `${ns?.reduce<number | undefined>(() => (k > 2 ? undefined : k), 0)}` }
export const entries = (k: number): string => { const byName: Readonly<Record<string, number>> = { a: k, b: 2 }; return show(Object.entries(byName).map(() => k)) }
const each = <T>(items: readonly T[], value: number): readonly number[] => items.map(() => value)
export const generic = (k: number): string => show(each(["a", "b"], k))

// A function that throws does so at the first element, and not over an empty list.
export const throws = (k: number): string => show(list(k).filter((n) => n > 2).filter((n) => n < k).map(() => { if (k > 2) throw "big"; return k }))
// Constants of the module.
const ones: readonly number[] = [3, 1, 2].map(() => 7)
const sorted: readonly number[] = [3, 1, 2].toSorted((...pair: readonly number[]) => pair[0]! - pair[1]!)
export const constants = (k: number): string => `${k}${show(ones)}${show(sorted)}`
