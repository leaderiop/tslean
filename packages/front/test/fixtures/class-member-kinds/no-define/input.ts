// T-P6-09: where class fields are not defined (`useDefineForClassFields: false`) a field's key is created by its
// initialiser or its assignment, so the instance's key order follows them, not the declarations. A constructor whose
// definitions are out of declaration order is refused; one in order is admitted.

/** Refused: `b` is defined before `a`. */
export class OutOfOrder {
  readonly a: number
  readonly b: number
  constructor(a: number, b: number) {
    this.b = b
    this.a = a
  }
}

/** Refused: the initialised `kind` is defined first, though declared last. */
export class InitialisedLast {
  readonly w: number
  readonly kind = "k"
  constructor(w: number) {
    this.w = w
  }
}

/** Admitted: initialised fields first, then the assignments in declaration order. */
export class InOrder {
  readonly kind = "k"
  readonly a: number
  readonly b: number
  constructor(a: number, b: number) {
    this.a = a
    this.b = b
  }
}
