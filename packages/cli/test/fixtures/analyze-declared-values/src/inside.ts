// A static method that breaks the contract of the constructor: the fault is in it, and not in what gets its object.
export class Broken { readonly n: number; private readonly kept: number = 7
  //@ requires n >= 1
  constructor(n: number) { this.n = n }
  static of(k: number): Broken { return new Broken(k) } }
export class Hidden { readonly n: number; private readonly kept: number = 7; private constructor(n: number) { this.n = n }
  //@ requires n >= 1
  static checked(n: number): Hidden { return new Hidden(n) }
  static of(k: number): Hidden { return through(k) } }
function through(k: number): Hidden { return Hidden.checked(k) }
export class Open { readonly n: number; private readonly kept: number = 7; private constructor(n: number) { this.n = n }
  static of(k: number): Open { return new Open(plus(k)) } }
function plus(k: number): number { return k + 1 }

export class Unsure { readonly n: number; private readonly kept: number = 7
  //@ requires unknownName >= 1
  constructor(n: number) { this.n = n }
  static of(k: number): Unsure { return new Unsure(k) } }
export class Around { readonly held: Hidden; private readonly kept: number = 7; constructor(held: Hidden) { this.held = held } }

//@ ensures __result >= 1
export function viaBroken(c: Broken): number { return c.n }
//@ ensures __result >= 1
export function viaHidden(c: Hidden): number { return c.n }
//@ ensures __result >= 1
export function viaOpen(c: Open): number { return c.n }
//@ ensures __result >= 1
export function viaUnsure(c: Unsure): number { return c.n }
//@ ensures __result >= 1
export function viaAround(c: Around): number { return c.held.n }
