// Each claim holds: the value that would break it is none of the declared type.
export type Size = 1 | 2 | 3
interface Item { readonly size: Size; readonly name: string }
interface Box<A> { readonly held: A }
export class Made { readonly n: number; private readonly kept: number = 7; constructor(n: 1 | 2) { this.n = n } }
export class MadeOf { readonly n: number; private readonly kept: number = 7; constructor(from: { readonly from: 4 | 5 }) { this.n = from.from } }
export class Text { readonly s: string; private readonly kept: number = 7; constructor(s: `x${string}`) { this.s = s } }
export class Chosen { readonly n: number; private readonly kept: number = 7; constructor(options: { readonly size: 1 | 2 }) { this.n = options.size } }
export class Gauge { readonly n: number; constructor(n: 1 | 2) { this.n = n } scaled(by: 3 | 4): number { return this.n * by } }

//@ ensures __result >= 1
export function parameter(n: 1 | 2): number { return n }
//@ ensures __result >= 1
export function named(n: Size): number { return n }
//@ ensures __result >= 1
export function optional(n: 5 | 6 | null): number { return n === null ? 1 : n }
//@ ensures __result >= 1
export function field(item: Item): number { return item.size }
//@ ensures __result >= 1
export function element(list: readonly (1 | 2)[]): number { return list.length === 0 ? 1 : list[0]! }
//@ ensures __result >= 1
export function argument(box: Box<8 | 9>): number { return box.held }
//@ ensures __result >= 1
export function template(s: `x${string}`): number { return s.length }
//@ ensures __result >= 16
export function long(s: `a text of sixteen${string}`): number { return s.length }
//@ ensures __result >= 1
export function made(y: Made): number { return y.n }
//@ ensures __result >= 4
export function madeOf(y: MadeOf): number { return y.n }
//@ ensures __result >= 1
export function madeText(y: Text): number { return y.s.length }
//@ ensures __result >= 1
export function chosen(y: Chosen): number { return y.n }

// No call of it gives another number than these.
export function each<A extends number>(n: A): number { return n > 5 ? 0.5 : 1 }
export const eachSize = (n: 1 | 2): number => each<1 | 2>(n)
export const eachOther = (n: 2 | 3): number => each<2 | 3>(n)
