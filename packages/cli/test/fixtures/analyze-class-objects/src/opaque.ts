// Classes with a member that only the class sees: no object literal is one of their objects.
export class Low {
  readonly n: number
  private readonly kept: number = 7
  constructor(n: number) {
    if (n < -9) throw new RangeError("low")
    this.n = n
  }
}
/** No call gives an `n` that is not at least 1. */
export class High {
  readonly n: number
  private readonly kept: number = 7
  constructor(n: number) {
    if (!(n >= 1)) throw new RangeError("low")
    this.n = n
  }
}
/** Only `of` makes one: the constructor, and `bad`, belong to the class. */
export class Shut {
  readonly n: number
  private readonly kept: number = 7
  private constructor(n: number) {
    this.n = n
  }
  static of(n: number): Shut {
    return new Shut(n >= 1 ? n : 1)
  }
  private static bad(n: number): Shut {
    return new Shut(n)
  }
}
/** Its factory gives every `n`. */
export class Opened {
  readonly n: number
  private readonly kept: number = 7
  private constructor(n: number) {
    this.n = n
  }
  static of(n: number): Opened {
    return new Opened(n)
  }
}
export class Pair {
  readonly left: Low
  readonly right: Low
  private readonly kept: number = 7
  constructor(left: Low, right: Low) {
    this.left = left
    this.right = right
  }
}
export abstract class Shape {
  readonly n: number
  private readonly kept: number = 7
  constructor(n: number) {
    this.n = n
  }
}

//@ ensures __result >= 1
export function low(y: Low): number { return y.n }
//@ ensures __result >= 1
export function high(y: High): number { return y.n }
//@ ensures __result >= 1
export function shut(y: Shut): number { return y.n }
//@ ensures __result >= 1
export function opened(y: Opened): number { return y.n }
//@ ensures __result >= 1
export function shape(y: Shape): number { return y.n }
//@ ensures __result >= 1
export function pair(y: Pair): number { return y.right.n }
//@ ensures __result >= 1
export function lowInRecord(r: { readonly v: Low }): number { return r.v.n }
//@ ensures __result >= 1
export function lowInList(r: readonly Low[]): number { return r.length === 0 ? 1 : r[0]!.n }
//@ ensures __result >= 1
export function lowInOption(y: Low | null): number { return y === null ? 1 : y.n }
//@ ensures __result >= 1
export function lowInUnion(y: { readonly k: "a"; readonly v: Low } | { readonly k: "b" }): number { return y.k === "a" ? y.v.n : 1 }
/** The argument has another name than the field, and there is one more. */
export class Named {
  readonly label: string
  readonly n: number
  private readonly kept: number = 7
  constructor(options: { readonly amount: number; readonly label: string }, more: number) {
    this.label = options.label
    this.n = options.amount + more
  }
}
//@ ensures __result >= 1
export function named(y: Named): number { return y.n }
/** So many parameters that not every choice of arguments is tried. */
export class Wide {
  readonly a: number
  readonly b: number
  readonly c: number
  readonly d: number
  readonly e: number
  private readonly kept: number = 7
  constructor(a: number, b: number, c: number, d: number, e: number) {
    this.a = a
    this.b = b
    this.c = c
    this.d = d
    this.e = e
  }
}
//@ ensures __result >= 1
export function wide(y: Wide): number { return y.a * 10 + y.e }
/** `undefined` gives 0, and no caller can pass it. */
export class NullOnly {
  readonly n: number
  private readonly kept: number = 7
  constructor(m: boolean | null) {
    this.n = m === null ? 1 : typeof m === "boolean" ? 1 : 0
  }
}
/** Only `null` gives 0. */
export class FromNull {
  readonly n: number
  private readonly kept: number = 7
  constructor(m: boolean | null) {
    this.n = m === null ? 0 : 1
  }
}
/** Only nothing gives 0. */
export class FromNothing {
  readonly n: number
  private readonly kept: number = 7
  constructor(m?: boolean) {
    this.n = m === undefined ? 0 : 1
  }
}
/** The fields hold what their parameters do not. */
export class Wider {
  readonly a: number | null
  readonly b: number | undefined
  private readonly kept: number = 7
  constructor(a: number, b: number) {
    this.a = a
    this.b = b
  }
}
//@ ensures __result >= 1
export function nullOnly(y: NullOnly): number { return y.n }
//@ ensures __result >= 1
export function fromNull(y: FromNull): number { return y.n }
//@ ensures __result >= 1
export function fromNothing(y: FromNothing): number { return y.n }
//@ ensures __result >= 1
export function wider(y: Wider): number { return y.a === null || y.b === undefined ? 0 : 1 }
