// T-P6-17: `new Error(m)` and the NativeError constructors build the modelled error record `{ name, message }`.
// Every function is run in Node and in Lean (`packages/translate/test/error-constructors.test.ts`): a returned value is
// compared with Node's, a thrown error's `name` and `message`, as Node's `catch` reads them, with the Lean record's.
// The shapes are written here, not copied from a library.

/** A validator that rejects with a `TypeError` on one path and an `Error` on another: one thrown type. */
export function parseLevel(text: string, max: number): number {
  if (text === "") {
    throw new TypeError("Invalid argument expected a non-empty string")
  }
  const n = parseInt(text, 10)
  if (isNaN(n) || n > max) {
    throw new Error(`Invalid argument not a valid level ('${text}' received)`)
  }
  return n
}

/** An operator check: a `TypeError` for an over-long value, an `Error` naming the allowed ones. */
export function assertOperator(op: string): number {
  if (op.length > 2) {
    throw new TypeError(`Invalid operator type, expected short string but got ${op}`)
  }
  if (op !== ">" && op !== ">=" && op !== "=" && op !== "<" && op !== "<=") {
    throw new Error(`Invalid operator, expected one of >|>=|=|<|<=`)
  }
  return op.length
}

/** Every NativeError constructor, with and without a message. */
export function pick(k: number): number {
  if (k === 0) throw new Error()
  if (k === 1) throw new EvalError("eval")
  if (k === 2) throw new RangeError("range")
  if (k === 3) throw new ReferenceError()
  if (k === 4) throw new SyntaxError("syntax")
  if (k === 5) throw new TypeError("")
  if (k === 6) throw new URIError("uri")
  return k
}

/** A caller of two error throwers: their one thrown type is its own. */
export function both(text: string, op: string): number {
  return parseLevel(text, 9) + assertOperator(op)
}

/** A caught error: the handler runs, the value is not read. */
export function recover(text: string): number {
  try {
    return parseLevel(text, 9)
  } catch {
    return -1
  }
}
