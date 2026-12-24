// T-P6-105: a library call through an optional chain whose receiver is `T | null | undefined`. Either nil skips the call,
// its arguments included, and the chain's value is `undefined` (ECMA-262 §13.3.9), never `null`.

export type Nil<T> = T | null | undefined
export type When = Date | null | undefined

export interface Holder {
  readonly when: Date | null | undefined
  readonly xs: number[] | null | undefined
  readonly s: string | null | undefined
}

export type Pair = readonly [number, Date | null | undefined, string | null | undefined]

// The two probes of the task.
export function time(x: Date | null | undefined): number { return x?.getTime() ?? 0 }
export function has(x: string | null | undefined): boolean { return x?.includes("a") ?? false }

// A pure row, whole: absent is `undefined` for both nils.
export function timeOf(x: Date | null | undefined): number | undefined { return x?.getTime() }
export function setHas(x: Set<string> | null | undefined, k: string): boolean | undefined { return x?.has(k) }
// The result is `undefined` for `null` too, into a value that tells the two apart.
export function widened(x: Date | null | undefined): number | null | undefined { return x?.getTime() }
export function isUndefined(x: Date | null | undefined): boolean { return x?.getTime() === undefined }

// A fallible row, one whose argument the model refuses at run time, and one whose callback does.
export function mapped(x: number[] | null | undefined, k: number): number[] | undefined { return x?.map((n) => n + k) }
export function sliced(x: number[] | null | undefined): number[] | undefined { return x?.slice() }
export function lazy(x: number[] | null | undefined, n: number): number | undefined { return x?.indexOf(n + 0.5) }

// A row whose own result is an option (flattened), one over absent elements (joined), and a type predicate.
export function lookup(x: Map<string, number> | null | undefined, k: string): number | undefined { return x?.get(k) }
export function found(x: number[] | null | undefined, n: number): number | undefined { return x?.find((y) => y > n) }
export function joined(x: (number | undefined)[] | null | undefined, i: number): number | undefined { return x?.at(i) }
export function kept(x: (number | undefined)[] | null | undefined): number[] | undefined { return x?.filter((n) => n !== undefined) }

// An external call, one with an external argument, and one with no value.
export function upper(x: string | null | undefined): string | undefined { return x?.toUpperCase() }
export function lazyExternal(x: string | null | undefined, y: string): boolean | undefined { return x?.includes(y.repeat(-1)) }
export function each(x: number[] | null | undefined, k: number): void { x?.forEach((n) => { n + k }) }

// The receiver: a local, an alias, a field, a tuple member, a call's result.
export function bound(x: Date | null | undefined, c: boolean): number | undefined {
  const d = c ? x : null
  return d?.getTime()
}
export function aliased(x: When): number | undefined { return x?.getTime() }
export function generic(x: Nil<string>): string | undefined { return x?.toUpperCase() }
export function field(h: Holder): number | undefined { return h.when?.getTime() }
export function fieldExternal(h: Holder): string | undefined { return h.s?.toUpperCase() }
export function fieldFallible(h: Holder, k: number): number[] | undefined { return h.xs?.map((n) => n * k) }
export function member(t: Pair): number | undefined { return t[1]?.getTime() }
export function memberExternal(t: Pair): string | undefined { return t[2]?.toUpperCase() }
export function give(x: Date | null | undefined): Date | null | undefined { return x }
export function result(x: Date | null | undefined): number | undefined { return give(x)?.getTime() }

// The checker narrowed one nil, or a member of the union, away.
export function noUndefined(x: Date | null | undefined): number | undefined { return x === undefined ? -1 : x?.getTime() }
export function noNull(x: Date | null | undefined): number | undefined { return x === null ? -1 : x?.getTime() }
export function noDate(x: Date | string | null | undefined): string | undefined { return x instanceof Date ? "date" : x?.toUpperCase() }

// A link after the call, and a call on its value.
export function twice(x: number[] | null | undefined): boolean | undefined { return x?.map((n) => n + 1).includes(3) }
export function length(x: number[] | null | undefined): number | undefined { return x?.slice(1).length }

// A receiver that holds one nil is as it was.
export function onlyNull(x: Date | null): number | undefined { return x?.getTime() }
export function onlyUndefined(x: Date | undefined): number | undefined { return x?.getTime() }
