// T-P6-06: a class that extends `Error` or a NativeError, directly or through other such classes, and adds nothing to the
// instance (no member, or a constructor that only forwards its parameters to `super`): `new E(m)` builds the modelled
// error value of its native base (`name` from the native prototype, `message` from the argument, ECMA-262 §20.5.1.1).

export class AppError extends Error {}
export class NotFound extends AppError {}
export class BadInput extends TypeError {
  constructor(message: string) {
    super(message)
  }
}
export class OutOfRange extends RangeError {}

export function lookup(k: number): number {
  if (k < 0) throw new NotFound(`no key ${k}`)
  if (k > 100) throw new OutOfRange("too large")
  return k * 2
}

export function checkDigit(d: number): number {
  if (d < 0) throw new BadInput("a digit is not negative")
  if (d > 9) throw new AppError()
  return d
}

/** The thrown type is one: an error class and a native error are the same modelled value. */
export function either(b: boolean): number {
  if (b) throw new AppError("app")
  throw new Error("plain")
}
