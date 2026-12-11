// T-CHK-33 fixture: a negative integer `case` label.
//
// `case -1:` is a prefix minus over the numeric literal 1, which JavaScript compares with `===` exactly like `case 1:`.
// The front end folds `-n` (n an integer literal, after the parentheses and `satisfies` the expression lowering erases;
// `as const` is a cast and stays refused, as for a positive label) into the label -n; `-0` is the label 0 (`-0 === 0`). Every other shape stays refused TSL-E235.
// Functions named `refused*` are the refusals; every other function is extracted, and the translate-side rows
// (packages/translate/test/loops.test.ts) run it in Node and in real Lean.

const K = 1

// --- extracted: a negative label is a label ------------------------------------------------------------------------

export const signCode = (x: number): number => {
  switch (x) {
    case -1:
      return 100
    case 0:
      return 200
    case 1:
      return 300
    default:
      return 0
  }
}

/** Fall-through groups: a negative label groups with positive and negative neighbours. */
export const groups = (x: number): number => {
  switch (x) {
    case -2:
    case -1:
      return 1
    case 0:
    case 1:
      return 2
    case 2:
    case -3:
      return 3
    default:
      return 4
  }
}

/** Mixed signs in both orders; the first matching case wins. */
export const mixed = (x: number): number => {
  switch (x) {
    case 3:
      return 3
    case -3:
      return -3
    case -2:
      return -2
    case 2:
      return 2
    default:
      return 0
  }
}

/** Only negative labels, a `break` instead of a `return`, and the default last. */
export const onlyNegative = (x: number): number => {
  let r = 0
  switch (x) {
    case -5:
      r = 5
      break
    case -4:
      r = 4
      break
    default:
      r = 9
  }
  return r
}

/** `-0 === 0`: the label is 0. */
export const negZero = (x: number): number => {
  switch (x) {
    case -0:
      return 1
    default:
      return 0
  }
}

/** A repeated label: the first arm wins whichever zero is written first. */
export const zeroThenNegZero = (x: number): number => {
  switch (x) {
    case 0:
      return 1
    case -0:
      return 2
    default:
      return 0
  }
}

export const negZeroThenZero = (x: number): number => {
  switch (x) {
    case -0:
      return 1
    case 0:
      return 2
    default:
      return 0
  }
}

/** Parentheses and whitespace around the minus or the literal. */
export const spelled = (x: number): number => {
  switch (x) {
    case (-1):
      return 1
    case -(2):
      return 2
    case (-(3)):
      return 3
    case - 4:
      return 4
    case -
      5:
      return 5
    default:
      return 0
  }
}

/** Other numeric literal spellings of an integer: exponent, hex, binary, separator, and values past 2^53. */
export const radix = (x: number): number => {
  switch (x) {
    case -1e3:
      return 1
    case -0x10:
      return 2
    case -0b101:
      return 3
    case -1_000_000:
      return 4
    case -9007199254740993:
      return 5
    case -1e21:
      return 6
    default:
      return 0
  }
}

/** A negative label before and after the default (a default that ends in `return` may sit anywhere). */
export const defaultFirst = (x: number): number => {
  switch (x) {
    default:
      return 0
    case -1:
      return 1
    case 1:
      return 2
  }
}

/** An optional number compares through `JsNum.strictEq`: `undefined` equals no label. */
export const optional = (x: number | undefined): number => {
  switch (x) {
    case -1:
      return 1
    case 0:
      return 2
    default:
      return 3
  }
}

/** A property read and a `length` are number scrutinees too. */
export const field = (r: { readonly n: number }): number => {
  switch (r.n) {
    case -1:
      return 1
    case 1:
      return 2
    default:
      return 0
  }
}

export const lengthOf = (xs: readonly number[]): number => {
  switch (xs.length) {
    case -1:
      return 1
    case 0:
      return 2
    default:
      return 3
  }
}

/** The scrutinee itself is a negation or an arithmetic expression. */
export const negScrutinee = (x: number): number => {
  switch (-x) {
    case -1:
      return 1
    case 1:
      return 2
    case 0:
      return 3
    default:
      return 0
  }
}

export const shifted = (x: number): number => {
  switch (x - 1) {
    case -2:
      return 2
    case -1:
      return 1
    case 0:
      return 0
    default:
      return 9
  }
}

/** A `switch` in a loop that `continue`s on a negative label (a delta). */
export const sumSteps = (n: number): number => {
  let total = 0
  for (let i = -2; i < n; i++) {
    switch (i) {
      case -2:
        total += 20
        continue
      case -1:
        total += 10
        break
      default:
        total += i
    }
    total += 1000
  }
  return total
}

/** T-P6-30: unary `+` on a number is its operand, so `case +1:` is the label 1 (`+1 === 1`), and `case +-1:` the label -1. */
export const plusLabel = (x: number): number => {
  switch (x) {
    case +1:
      return 1
    case +-1:
      return 2
    default:
      return 0
  }
}

// --- refused: not an integer literal, with a minus in front --------------------------------------------------------

/** A constant is not a literal: `-K` names no value the IR can compare. */
export const refusedConstant = (x: number): number => {
  switch (x) {
    case -K:
      return 1
    default:
      return 0
  }
}

/** A negated parameter is not a literal either. */
export const refusedVariable = (x: number, y: number): number => {
  switch (x) {
    case -y:
      return 1
    default:
      return 0
  }
}

/** A double negation is `1`, but it is not a literal either. */
export const refusedDoubleNegation = (x: number): number => {
  switch (x) {
    case - -1:
      return 1
    default:
      return 0
  }
}

export const refusedNegatedNegation = (x: number): number => {
  switch (x) {
    case -(-1):
      return 1
    default:
      return 0
  }
}

export const refusedNegatedSum = (x: number): number => {
  switch (x) {
    case -(1 + 1):
      return 1
    default:
      return 0
  }
}

/** A fractional negative label is value-erased in the model (`frac`). */
export const refusedFraction = (x: number): number => {
  switch (x) {
    case -0.5:
      return 1
    default:
      return 0
  }
}

export const refusedNegInfinity = (x: number): number => {
  switch (x) {
    case -Infinity:
      return 1
    default:
      return 0
  }
}

export const refusedInfinity = (x: number): number => {
  switch (x) {
    case Infinity:
      return 1
    default:
      return 0
  }
}

export const refusedNaN = (x: number): number => {
  switch (x) {
    case NaN:
      return 1
    default:
      return 0
  }
}

export const refusedNegNaN = (x: number): number => {
  switch (x) {
    case -NaN:
      return 1
    default:
      return 0
  }
}

export const refusedBitNot = (x: number): number => {
  switch (x) {
    case ~1:
      return 1
    default:
      return 0
  }
}

export const refusedBigint = (x: bigint): number => {
  switch (x) {
    case -1n:
      return 1
    default:
      return 0
  }
}

export const refusedUndefined = (x: number | undefined): number => {
  switch (x) {
    case undefined:
      return 1
    default:
      return 0
  }
}

/** `-"1"` is the number -1 in JavaScript (and valid TypeScript); the front end does not evaluate it. */
export const refusedNegString = (x: number): number => {
  switch (x) {
    case -"1":
      return 1
    default:
      return 0
  }
}

export const refusedNegBoolean = (x: number): number => {
  switch (x) {
    case -true:
      return 1
    default:
      return 0
  }
}

/** A call over a literal lowers to a one-argument `num` node too: only the unary minus folds. */
export const refusedMathCall = (x: number): number => {
  switch (x) {
    case Math.floor(2):
      return 1
    default:
      return 0
  }
}

/** A cast is an assumption (TSL-S4), not a literal, with or without the minus. */
export const refusedCast = (x: number): number => {
  switch (x) {
    case -6 as number:
      return 1
    default:
      return 0
  }
}
