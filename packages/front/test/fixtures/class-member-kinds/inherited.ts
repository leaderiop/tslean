// T-P6-09: a derived class of the program inherits its base's `get` accessors like its methods: the inherited accessor is
// the function `Derived.key` over the derived record (`self`), with the base's body, and an override is the derived
// class's own. `this.key` in a member of the derived class calls the derived class's function.

/** Admitted: { a }; two accessors. */
export class Doubler {
  readonly a: number
  constructor(a: number) {
    this.a = a
  }
  get dbl(): number {
    return this.a * 2
  }
  get tri(): number {
    return this.a * 3
  }
}

/** Admitted: { a, b }; inherits `dbl`, overrides `tri`, and reads both through `this`. */
export class Tripler extends Doubler {
  readonly b = 10
  override get tri(): number {
    return this.b * 3
  }
  sum(): number {
    return this.dbl + this.tri
  }
}
