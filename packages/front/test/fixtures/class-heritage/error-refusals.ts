// T-P6-06: an error class that adds to the instance, and the uses of an error class's identity or type, are refused.
import { AppError } from "./errors.ts"
import * as errors from "./errors.ts"
import { LibraryError } from "./library-decl.js"

/** Refused: a constructor that computes the message (constructors are T-P6-09's). */
export class Wrapped extends Error {
  constructor(code: number) {
    super(`code ${code}`)
  }
}

/** Refused: a member on the instance (the record holds only name and message). */
export class Coded extends Error {
  readonly code!: number
}

/** Refused: `name` set by the constructor. */
export class Renamed extends Error {
  constructor(message: string) {
    super(message)
    this.name = "Renamed"
  }
}

/** Refused: a default parameter value (the implicit constructor passes `undefined`, this one "unknown"). */
export class Defaulted extends Error {
  constructor(message = "unknown") {
    super(message)
  }
}

/** Refused: a parameter property sets an own field on the instance. */
export class Carrying extends Error {
  constructor(readonly message: string) {
    super(message)
  }
}

/** Refused: a parameter `super` is not passed. */
export class Dropping extends Error {
  constructor(message: string, extra: number) {
    super(message)
  }
}

/** Refused: `super` gets another value of the same spelling's kind (a module constant), not the parameter. */
const fixed = "fixed"
export class Fixed extends Error {
  constructor(message: string) {
    super(fixed)
  }
}

/** Refused: `instanceof` of a program class (TSL-E213: the class is not a value of the model). */
export function isApp(e: unknown): boolean {
  return e instanceof AppError
}

/** Refused: an error class's type in a parameter (TSL-E107: only `new` builds the error value). */
export function messageOf(e: AppError): string {
  return e.message
}

/** Refused: the host-defined `stack`. */
export function stackOf(): string | undefined {
  return new AppError("s").stack
}

/** Refused TSL-E205: only an error class named by an identifier is the native constructor's call. */
export function qualified(): number {
  throw new errors.AppError("q")
}

/** Refused TSL-E205: a local holding the class is not the class's declaration. */
export function aliased(): number {
  const Local = AppError
  throw new Local("a")
}

/** Refused TSL-E205: a library's error class is not a class of the program (its constructor may do anything). */
export function library(): number {
  throw new LibraryError("l")
}
