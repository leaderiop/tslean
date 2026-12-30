import { Money } from "./money.ts"

export class V {
  readonly n: number
  constructor(n: number) {
    if (n < 1) throw new RangeError("low")
    this.n = n
  }
  static of(n: number): V {
    return new V(n < 1 ? 1 : n)
  }
}
/** Its constructor is private: only `of` makes one. */
export class Closed {
  readonly n: number
  private constructor(n: number) {
    this.n = n
  }
  static of(n: number): Closed {
    return new Closed(n < 1 ? 1 : n)
  }
}
/** Every object of it has the field `k` at 3. */
export class Fixed {
  readonly k: number = 3
}
export class Derived extends V {
  readonly m: number = 2
}
/** A record with the fields of `V`: any caller can write one. */
export interface Plain {
  readonly n: number
}

//@ ensures __result === 0 || __result <= x
export function param(x: number, y: V): number { return y.n >= 1 ? 0 : x + 1 }
//@ ensures __result >= 1 || __result < 1
export function atLeast(y: V): number { return y.n }
//@ ensures __result >= 1 || __result < 1
export function closed(y: Closed): number { return y.n }
//@ ensures __result === 3
export function fixed(y: Fixed): number { return y.k }
//@ ensures __result === 2
export function derived(y: Derived): number { return y.m }
//@ ensures __result >= 1
export function imported(y: Money): number { return y.n }
//@ ensures __result >= 1 || __result < 1
export function inRecord(r: { readonly v: V }): number { return r.v.n }
//@ ensures __result >= 1 || __result < 1
export function inList(r: readonly V[]): number { return r.length === 0 ? 1 : r[0]!.n }
//@ ensures __result >= 1
export function inOption(y?: V): number { return y === undefined ? 1 : y.n }
//@ ensures __result >= 1
export function inUnion(y: V | null): number { return y === null ? 1 : y.n }

// Beside them, what has nothing to do with a class.
//@ ensures __result <= x
export function mirror(x: number): number { return x + 1 }
//@ ensures __result >= 1
export function plain(y: Plain): number { return y.n }
//@ ensures __result >= 1
export function none(y?: V): number { return y === undefined ? 0 : 1 }
//@ ensures __result >= 1
export function empty(r: readonly V[]): number { return r.length === 0 ? 0 : 1 }
//@ ensures __result >= 1
export function either(r: readonly V[]): number { return r.length === 0 ? 0 : r[0]!.n }
