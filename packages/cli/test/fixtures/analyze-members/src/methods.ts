// T-P6-637: a method or a get accessor is replayed on an object that a call of its class makes.
export class Kept {
  readonly n: number
  constructor(n: number) {
    this.n = n
  }
  //@ ensures __result >= 0
  value(): number {
    return this.n
  }
  //@ ensures __result >= 0
  get read(): number {
    return this.n
  }
  //@ ensures __result >= 0
  minus(other: Kept, x: number): number {
    return this.n - other.n - x
  }
  //@ ensures __result >= 0
  private hidden(): number {
    return this.n
  }
  //@ ensures __result >= 0
  protected near(): number {
    return this.n
  }
}
/** No object of this class has a number below 0. */
export class Never {
  readonly n: number
  constructor(n: number) {
    if (!(n >= 0)) throw new Error("below 0")
    this.n = n
  }
  //@ ensures __result >= 0
  value(): number {
    return this.n
  }
  //@ ensures __result > 0
  above(): number {
    return this.n
  }
}
/** The constructor changes what it is given. */
export class Far {
  readonly n: number
  constructor(n: number) {
    this.n = Math.abs(n)
  }
  // Holds for every number, NaN with them. A record with these fields breaks it.
  //@ ensures !(__result < 0)
  value(): number {
    return this.n
  }
  //@ ensures __result !== 0
  nonZero(): number {
    return this.n
  }
  //@ ensures __result > 0
  above(): number {
    return this.n
  }
}
/** The field has another type than what the constructor is given (T-P6-782). */
export class Flag {
  readonly ok: boolean
  constructor(n: number) {
    this.ok = n > 0
  }
  //@ ensures __result === true
  falseOk(): boolean {
    return this.ok
  }
}
/** The constructor throws below 10 and changes the rest; the method has a parameter of the same name. */
export class Moved {
  readonly n: number
  constructor(n: number, up: boolean) {
    if (!(n >= 10)) throw new Error("below 10")
    this.n = up ? n : n - 10
  }
  //@ ensures __result >= 0
  value(): number {
    return this.n
  }
  //@ ensures __result >= 5
  plus(n: number): number {
    return n > 0 ? this.n + n : 5
  }
}
/** Nobody outside the class can make an object of it. */
export class Closed {
  readonly n: number
  private constructor(n: number) {
    this.n = n
  }
  //@ ensures __result >= 0
  value(): number {
    return this.n
  }
}
/** Only a static method gives one. */
export class Given {
  readonly n: number
  private constructor(n: number) {
    this.n = n
  }
  static of(n: number): Given {
    return new Given(n)
  }
  //@ ensures __result >= 0
  value(): number {
    return this.n
  }
}
/** A method that writes a field: the front end refuses it, so nothing is asked about it. */
export class Written {
  n: number = 0
  next(): number {
    this.n = this.n + 1
    return this.n
  }
}
/** The constructor takes an object of another class, and what is left over. */
export class Pair {
  readonly first: number
  readonly rest: readonly number[]
  constructor(kept: Kept, ...rest: number[]) {
    this.first = kept.n
    this.rest = rest
  }
  //@ ensures __result >= 0
  least(other: Kept): number {
    return this.first - other.n - this.rest.length
  }
}
