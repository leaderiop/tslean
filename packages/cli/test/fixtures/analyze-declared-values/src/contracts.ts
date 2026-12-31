// The contracts of a constructor and of static methods, which are read. The kept field makes a call the only way to an object.
export class Low { readonly n: number; private readonly kept: number = 7
  //@ requires n >= 1
  /** Between a contract and its function there can be a comment. */
  constructor(n: number) { this.n = n } }
export class Far { readonly n: number; private readonly kept: number = 7
  //@ requires n >= 100
  constructor(n: number) { this.n = n - 200 } }
export class Never { readonly n: number; private readonly kept: number = 7
  //@ requires n > n
  constructor(n: number) { this.n = n } }
export class Of { readonly n: number; private readonly kept: number = 7; private constructor(n: number) { this.n = n }
  //@ requires n >= 1
  static of(n: number): Of { return new Of(n) }
  //@ requires self >= 0
  //@ requires self < 100
  //@ ensures __result >= 1
  static twice(self: number): number { return self * 2 } }
export class Pair { readonly low: Low; private readonly kept: number = 7; constructor(low: Low) { this.low = low } }

//@ ensures __result >= 1
export function low(y: Low): number { return y.n }
//@ ensures __result >= 1
export function of(y: Of): number { return y.n }
//@ ensures __result >= 1
export function pair(y: Pair): number { return y.low.n }
//@ ensures __result >= 1
export function never(y: Never): number { return y.n }
//@ ensures __result <= 5
export function lowWrong(y: Low): number { return y.n }
//@ ensures __result > -100
export function farWrong(y: Far): number { return y.n }
//@ ensures __result <= 5
export function ofWrong(y: Of): number { return y.n }
