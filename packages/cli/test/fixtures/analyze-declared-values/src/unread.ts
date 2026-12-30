// Nobody can say which values a caller can pass, so no value refutes the claim.
export class Low { readonly n: number; private readonly kept: number = 7;
  //@ requires unknownName >= 1
  constructor(n: number) { this.n = n } }
export class Pair { readonly low: Low; private readonly kept: number = 7; constructor(low: Low) { this.low = low } }
export class Of { readonly n: number; private readonly kept: number = 7; private constructor(n: number) { this.n = n }
  //@ requires unknownName >= 1
  static of(n: number): Of { return new Of(n) } }
export class Promised { readonly n: number; private readonly kept: number = 7;
  //@ ensures unknownName >= 1
  constructor(n: number) { this.n = n } }

export class Capital { readonly s: string; private readonly kept: number = 7; constructor(s: `x${Uppercase<string>}`) { this.s = s } }

//@ ensures __result >= 2
export function capitals(s: `x${Uppercase<string>}`): number { return s.length }
//@ ensures __result >= 1
export function narrow(r: { readonly shared: 1 | 2 }): number { return r.shared }
//@ ensures __result >= 1
export function wide(r: { readonly shared: number }): number { return r.shared }
//@ ensures __result >= 1
export function low(y: Low): number { return y.n }
//@ ensures __result >= 1
export function pair(y: Pair): number { return y.low.n }
//@ ensures __result >= 1
export function of(y: Of): number { return y.n }
//@ ensures __result >= 1
export function promised(y: Promised): number { return y.n }
//@ requires unknownName >= 1
export function next(n: number): number { return n + 1 }
//@ ensures __result >= 2
export function capital(y: Capital): number { return y.s.length }

// Where a contract stands at another place, or has another form, nobody reads it either.
//@ requires n >= 1
export class Whole { readonly n: number; private readonly kept: number = 7
  constructor(n: number) { this.n = n } }
export class Behind { readonly n: number; private readonly kept: number = 7
  constructor(n: number) { //@ requires n >= 1
    this.n = n } }
//@ ensures __result >= 1
export function whole(y: Whole): number { return y.n }
//@ ensures __result >= 1
export function behind(y: Behind): number { return y.n }
//@ ensures __result >= 2
export function after(n: number): number { //@ requires n >= 1
  return n + 1 }
/*@ requires n >= 1 */
//@ ensures __result >= 2
export function block(n: number): number { return n + 1 }
//@ requires n >= 1
export function signed(n: number): number
export function signed(n: number, m?: number): number
//@ ensures __result >= 2
export function signed(n: number, m?: number): number { return n + 1 }
