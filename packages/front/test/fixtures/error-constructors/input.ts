// T-P6-17: the ECMA-262 error constructors (`packages/front/test/error-constructors.test.ts`). The shapes are written
// here, not copied from a library.

/** `validateAndParse`-shaped: a `TypeError` for one bad input, an `Error` with a template message for another. */
export const validateShape = (version: string, limit: number): number => {
  if (version === "") {
    throw new TypeError("Invalid argument expected string")
  }
  if (version.length > limit) {
    throw new Error(`Invalid argument not valid semver ('${version}' received)`)
  }
  return version.length
}

/** `assertValidOperator`-shaped: a `TypeError` then an `Error`. */
export const assertShape = (op: string): void => {
  if (op.length === 0) {
    throw new TypeError(`Invalid operator type, expected string but got ${op}`)
  }
  if (op !== "<" && op !== ">") {
    throw new Error(`Invalid operator, expected one of <|>`)
  }
}

export function plain(x: number): number {
  if (x < 0) throw new Error("negative")
  return x
}

/** Every NativeError, with and without a message: one thrown type. */
export function family(k: number): number {
  if (k === 0) throw new Error()
  if (k === 1) throw new EvalError("e")
  if (k === 2) throw new RangeError("r")
  if (k === 3) throw new ReferenceError()
  if (k === 4) throw new SyntaxError("s")
  if (k === 5) throw new TypeError("t")
  if (k === 6) throw new URIError("u")
  return k
}

/** A caller of throwers of different constructors has their one thrown type. */
export function caller(x: number): number {
  return plain(x) + family(x)
}

/** A string message computed from a number (`String(n)` is ToString of a primitive). */
export function computedMessage(n: number): number {
  if (n < 0) throw new RangeError(String(n))
  return n
}

// --- refused, located -----------------------------------------------------

export function withOptions(x: number): number {
  if (x < 0) throw new Error("negative", { cause: x })
  return x
}

/** `message?: string` admits `undefined`: a message that is not a string (an absent one would be `new Error()`). */
export function maybeMessage(s: string | undefined): number {
  if (s === "") throw new TypeError(s)
  throw new Error(s)
}

export function withoutNew(x: number): number {
  if (x < 0) throw Error("negative")
  return x
}

export function aggregate(x: number): number {
  if (x < 0) throw new AggregateError(["x"], "negative")
  return x
}

export function readMessage(x: number): string {
  return new Error(`m${x}`).message
}

export function readName(x: number): string {
  return new TypeError("t")["name"]
}

export function isTypeError(x: unknown): boolean {
  return x instanceof TypeError
}

export function sameError(x: number): boolean {
  return new Error("a") === new Error("a")
}

/** A string thrown beside an error: two distinct types (the rule for other thrown types is unchanged). */
export function stringAndError(x: number): number {
  if (x < 0) throw "negative"
  if (x > 9) throw new Error("big")
  return x
}

/** An error beside an opaque external call (`toLocaleString` has no form): the external may throw anything, a second type. */
export function errorAndExternal(xs: readonly string[]): number {
  if (xs.length === 0) throw new Error(`expected one of ${xs.toLocaleString("en")}`)
  return xs.length
}
