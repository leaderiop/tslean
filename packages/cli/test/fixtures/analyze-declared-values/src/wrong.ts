// Each claim is false, and a value of the declared type breaks it.
import type { Size } from "./right.ts"
interface Item { readonly size: Size; readonly name: string }
interface Box<A> { readonly held: A }
export class Made { readonly n: number; private readonly kept: number = 7; constructor(n: 1 | 2) { this.n = n } }
export class Text { readonly s: string; private readonly kept: number = 7; constructor(s: `x${string}`) { this.s = s } }
/** Only the last value of the type makes the object that breaks the claim, and the field does not say which one it was. */
export class Sized { readonly n: number; private readonly kept: string = ""; constructor(size: 1 | 2 | 3) { this.n = size * 10 } }

//@ ensures __result >= 2
export function parameter(n: 1 | 2): number { return n }
//@ ensures __result >= 3
export function named(n: Size): number { return n }
//@ ensures __result >= 2
export function field(item: Item): number { return item.size }
//@ ensures __result >= 2
export function element(list: readonly (1 | 2)[]): number { return list.length === 0 ? 2 : list[0]! }
//@ ensures __result >= 9
export function argument(box: Box<8 | 9>): number { return box.held }
//@ ensures __result >= 2
export function template(s: `x${string}`): number { return s.length }
//@ ensures __result >= 3
export function numbered(s: `v${number}`): number { return s.length }
//@ ensures __result >= 18
export function long(s: `a text of sixteen${string}`): number { return s.length }
//@ ensures __result >= 2
export function made(y: Made): number { return y.n }
//@ ensures __result >= 2
export function madeText(y: Text): number { return y.s.length }
//@ ensures __result !== 30
export function sized(y: Sized): number { return y.n }

// Every call of `big__num` counts, whichever comes last: here a number, there `1 | 2`.
export function big<A extends number>(n: A): number { return n > 5 ? 0.5 : 1 }
export const bigAny = (n: number): number => big<number>(n)
export const bigSize = (n: 1 | 2): number => big<1 | 2>(n)
export function last<A extends number>(n: A): number { return n > 5 ? 0.5 : 1 }
export const lastSize = (n: 1 | 2): number => last<1 | 2>(n)
export const lastAny = (n: number): number => last<number>(n)
