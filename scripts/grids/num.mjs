// Node-derived grid for `TsLean.Num` (EL-COMP-006, T-P1-04).
//
// For every grid value pair this module computes the real JavaScript result in
// Node and encodes it into the JsNum vocabulary using the normative rows of
// `spec/components/006-jsnum-semantics.md`. Where the model deliberately fails
// (`unsafeNumber`, `nonIntegral`, `signOfZero`, `unsupported`), the emitted
// guard asserts the model's failure AND a consistency assertion checks that
// the JavaScript side justifies it (a failed result really is non-integral or
// outside the safe range, a `signOfZero` divisor really is a zero, ...), so
// both sides of every row are checked (task instruction 2).
//
// Signed zero: both ECMAScript zeros decode as `int 0` (§2), so `BigInt(-0)`
// (which is `0n`) is the encoder for every zero result and no grid row observes
// a zero's sign.

import { fractionLiteral } from "../lib/fraction-literal.mjs"

const isSafe = (v) => Number.isSafeInteger(v)

const VALUES = [
  0, 1, -1, 2, -7, 7,
  2 ** 52,
  2 ** 53 - 1,
  -(2 ** 53 - 1),
  2 ** 53,
  2 ** 60,
  1e20,
  2 ** 70,
  1.5,
  NaN,
  Infinity,
  -Infinity,
]

// Extra shift-count pairs dedicated to the five-bit mask (`1 << 32 === 1`);
// they are added to the value cross for the shift operations only.
const SHIFT_MASK_PAIRS = [
  [1, 32], [1, 33], [2, 31], [2, 32],
  [-1, 32], [3, 35], [-7, 33], [1, 2 ** 32],
]

// The `**` cross of small integers and every special value (T-P0-62): the
// parity rows (odd/even exponent on a negative base, a zero and an infinity), the
// negative exponents, the |base| = 1 rows under an infinite exponent, and the
// boundary of the safe power (3 ** 33 is safe, 3 ** 34 and 2 ** 53 are not).
const POW_BASES = [0, 1, -1, 2, -2, 3, -3, 10, 0.5, -0.5, 1.5, NaN, Infinity, -Infinity]
const POW_EXPONENTS = [0, 1, 2, 3, -1, -2, -3, 33, 34, 52, 53, 0.5, -0.5, NaN, Infinity, -Infinity]

// Small dedicated min/max argument lists exercising NaN and frac propagation.
const MINMAX_LISTS = [
  [1, 2, 3],
  [-1, 7, 3],
  [NaN, 1, 2],
  [1, NaN, 2],
  [1.5, 2, 3],
  [7, 2 ** 53, -1],
  [2 ** 53, 2 ** 53, 1],
]

function kindOf(v) {
  if (Number.isNaN(v)) return "nan"
  if (v === Infinity) return "posInf"
  if (v === -Infinity) return "negInf"
  if (Number.isInteger(v)) return "int"
  return "frac"
}

const isFrac = (v) => kindOf(v) === "frac"
const isInfiniteKind = (v) => kindOf(v) === "posInf" || kindOf(v) === "negInf"

function check(condition, message) {
  if (!condition) throw new Error(`grid consistency: ${message}`)
}

// Lean literal for a modeled value; BigInt(-0) is 0n, folding the zero sign.
function lit(v) {
  switch (kindOf(v)) {
    case "nan": return ".nan"
    case "posInf": return ".posInf"
    case "negInf": return ".negInf"
    case "frac": return `(${fractionLiteral(v)})`
    case "int": return `(.int (${BigInt(v)}))`
  }
}

const okNum = (v) => `some (.ok ${lit(v)})`
const okBool = (b) => `some (.ok ${b ? "true" : "false"})`
const fail = (reason) => `some (.error (.model .${reason}))`

function guardJsResult(op, args, expected) {
  const rendered = args.map((v) => lit(v)).join(" ")
  return `#guard (JsNum.${op} ${rendered} : JsResult Unit JsNum).run = ${expected}`
}

function guardJsResultBool(op, a, b, expected) {
  return `#guard (JsNum.${op} ${lit(a)} ${lit(b)} : JsResult Unit Bool).run = ${expected}`
}

function guardList(op, values, expected) {
  const rendered = `[${values.map((v) => lit(v)).join(", ")}]`
  return `#guard (JsNum.${op} ${rendered} : JsResult Unit JsNum).run = ${expected}`
}

function guardUnary(op, v, expected) {
  return `#guard (JsNum.${op} ${lit(v)} : JsResult Unit JsNum).run = ${expected}`
}

function guardBool(name, v, expected) {
  return `#guard JsNum.${name} ${lit(v)} = ${expected ? "true" : "false"}`
}

function guardString(v, expected) {
  return `#guard (JsNum.toJsString ${lit(v)} : JsResult Unit String).run = ${expected}`
}

function okString(s) {
  return `some (.ok "${s}")`
}

// --- arithmetic encoders (EL-COMP-006 §3) ---

function encAdd(a, b) {
  const r = a + b
  const ka = kindOf(a)
  const kb = kindOf(b)
  if (ka === "nan" || kb === "nan") {
    check(Number.isNaN(r), `${a} + ${b} should be NaN`)
    return okNum(r)
  }
  if (isInfiniteKind(a) && isInfiniteKind(b)) {
    if (a === b) {
      check(r === a, `${a} + ${b} should stay ${a}`)
      return okNum(a)
    }
    check(Number.isNaN(r), `${a} + ${b} should be NaN`)
    return okNum(r)
  }
  if (isInfiniteKind(a) || isInfiniteKind(b)) {
    const infinity = isInfiniteKind(a) ? a : b
    check(r === infinity, `${a} + ${b} should stay ${infinity}`)
    return okNum(r)
  }
  if (ka === "int" && kb === "int") {
    if (isSafe(a) && isSafe(b) && isSafe(r)) {
      check(Number.isInteger(r), `${a} + ${b} should be the exact integer ${r}`)
      return okNum(r)
    }
    check(
      !(isSafe(a) && isSafe(b) && isSafe(r)),
      `${a} + ${b} = ${r}: expected an out-of-safe-range justification`,
    )
    return fail("unsafeNumber")
  }
  check(ka === "frac" || kb === "frac", `${a} + ${b}: expected a frac operand`)
  return fail("nonIntegral")
}

function encSub(a, b) {
  const r = a - b
  const ka = kindOf(a)
  const kb = kindOf(b)
  if (ka === "nan" || kb === "nan") {
    check(Number.isNaN(r), `${a} - ${b} should be NaN`)
    return okNum(r)
  }
  if (isInfiniteKind(a)) {
    if (a === b) {
      check(Number.isNaN(r), `${a} - ${b} should be NaN`)
      return okNum(r)
    }
    check(r === a, `${a} - ${b} should stay ${a}`)
    return okNum(a)
  }
  if (isInfiniteKind(b)) {
    check(r === -b, `${a} - ${b} should be ${-b}`)
    return okNum(-b)
  }
  if (ka === "int" && kb === "int") {
    if (isSafe(a) && isSafe(b) && isSafe(r)) {
      check(Number.isInteger(r), `${a} - ${b} should be the exact integer ${r}`)
      return okNum(r)
    }
    check(
      !(isSafe(a) && isSafe(b) && isSafe(r)),
      `${a} - ${b} = ${r}: expected an out-of-safe-range justification`,
    )
    return fail("unsafeNumber")
  }
  check(ka === "frac" || kb === "frac", `${a} - ${b}: expected a frac operand`)
  return fail("nonIntegral")
}

function encMul(a, b) {
  const r = a * b
  const ka = kindOf(a)
  const kb = kindOf(b)
  if (ka === "nan" || kb === "nan") {
    check(Number.isNaN(r), `${a} * ${b} should be NaN`)
    return okNum(r)
  }
  if (ka === "int" && kb === "int") {
    if (isSafe(a) && isSafe(b) && isSafe(r)) {
      check(Number.isInteger(r), `${a} * ${b} should be the exact integer ${r}`)
      return okNum(r)
    }
    check(
      !(isSafe(a) && isSafe(b) && isSafe(r)),
      `${a} * ${b} = ${r}: expected an out-of-safe-range justification`,
    )
    return fail("unsafeNumber")
  }
  if ((ka === "int" && isInfiniteKind(b)) || (kb === "int" && isInfiniteKind(a))) {
    const intValue = ka === "int" ? a : b
    const infinity = ka === "int" ? b : a
    if (intValue === 0) {
      check(Number.isNaN(r), `${a} * ${b} should be NaN`)
      return okNum(r)
    }
    const positive = intValue > 0 === (infinity === Infinity)
    const expected = positive ? Infinity : -Infinity
    check(r === expected, `${a} * ${b} should be ${expected}`)
    return okNum(expected)
  }
  if (isInfiniteKind(a) && isInfiniteKind(b)) {
    const positive = (a === Infinity) === (b === Infinity)
    const expected = positive ? Infinity : -Infinity
    check(r === expected, `${a} * ${b} should be ${expected}`)
    return okNum(expected)
  }
  // Remaining rows contain a frac operand.
  check(isFrac(a) || isFrac(b), `${a} * ${b}: expected a frac operand`)
  if ((isFrac(a) && kindOf(b) === "int" && b === 0) || (isFrac(b) && kindOf(a) === "int" && a === 0)) {
    check(r === 0, `${a} * ${b} should fold to 0`)
    return okNum(0)
  }
  return fail("nonIntegral")
}

// Exact rational quotient helpers: ECMAScript `%` is exact for exact integers,
// so `(a - a % b) / b` is the exact mathematical quotient when it divides.
function exactQuotient(a, b) {
  return (a - (a % b)) / b
}

function encDiv(a, b) {
  const r = a / b
  const ka = kindOf(a)
  const kb = kindOf(b)
  if (ka === "nan" || kb === "nan") {
    check(Number.isNaN(r), `${a} / ${b} should be NaN`)
    return okNum(r)
  }
  if (ka === "int" && kb === "int") {
    if (!isSafe(a) || !isSafe(b)) {
      check(!(isSafe(a) && isSafe(b)), `${a} / ${b}: expected an unsafe operand`)
      return fail("unsafeNumber")
    }
    if (b === 0) {
      if (a === 0) {
        check(Number.isNaN(r), `0 / ${b} should be NaN`)
        return okNum(r)
      }
      check(!Number.isFinite(r), `${a} / ${b} should be infinite`)
      return fail("signOfZero")
    }
    if (a % b === 0) {
      const exact = exactQuotient(a, b)
      check(r === exact && isSafe(r) && Number.isInteger(r), `${a} / ${b} should be the exact quotient ${exact}`)
      return okNum(exact)
    }
    check(!Number.isInteger(r) && Number.isFinite(r), `${a} / ${b} = ${r} should be non-integral`)
    return okNum(r) // the model widens a non-integral quotient to frac
  }
  if (isInfiniteKind(a) && isInfiniteKind(b)) {
    check(Number.isNaN(r), `${a} / ${b} should be NaN`)
    return okNum(r)
  }
  if (isInfiniteKind(a) && kb === "int") {
    if (b === 0) {
      check(!Number.isFinite(r), `${a} / ${b} should be infinite`)
      return fail("signOfZero")
    }
    const expected = (a === Infinity) === (b > 0) ? Infinity : -Infinity
    check(r === expected, `${a} / ${b} should be ${expected}`)
    return okNum(expected)
  }
  if (ka === "int" && isInfiniteKind(b)) {
    check(r === 0, `${a} / ${b} should fold to 0`)
    return okNum(0)
  }
  check(isFrac(a) || isFrac(b), `${a} / ${b}: expected a frac operand`)
  return fail("nonIntegral")
}

function encMod(a, b) {
  const r = a % b
  const ka = kindOf(a)
  const kb = kindOf(b)
  if (ka === "nan" || kb === "nan") {
    check(Number.isNaN(r), `${a} % ${b} should be NaN`)
    return okNum(r)
  }
  if (ka === "int" && kb === "int") {
    if (b === 0) {
      check(Number.isNaN(r), `${a} % ${b} should be NaN`)
      return okNum(r)
    }
    check(
      Number.isInteger(r) && Math.abs(r) < Math.abs(b) && (r === 0 || Math.sign(r) === Math.sign(a)),
      `${a} % ${b} = ${r} should be the exact truncated remainder`,
    )
    return okNum(r)
  }
  if (isInfiniteKind(a)) {
    check(Number.isNaN(r), `${a} % ${b} should be NaN`)
    return okNum(r)
  }
  if (ka === "int" && isInfiniteKind(b)) {
    check(r === a, `${a} % ${b} should stay ${a}`)
    return okNum(a)
  }
  check(isFrac(a) || isFrac(b), `${a} % ${b}: expected a frac operand`)
  return fail("nonIntegral")
}

// `a ** b` (ECMA-262 Number::exponentiate, §6.1.6.1.3; EL-COMP-006 §3). The
// special-value steps are exact in ECMAScript and exact in the model; only the
// final "implementation-approximated" step is narrowed to exact safe powers.
// `expected` is the model's row, `r` Node's answer: every exact row must equal
// Node (zeros folded), and every failing row is justified by Node's value.
function encPow(a, b) {
  const r = a ** b
  const ka = kindOf(a)
  const kb = kindOf(b)
  const exact = (v) => {
    check(Object.is(v, r) || (v === 0 && r === 0), `${a} ** ${b} = ${r}, but the model row gives ${v}`)
    return okNum(v)
  }
  const even = (v) => BigInt(v) % 2n === 0n
  // Steps 1-3: a NaN exponent, a zero exponent, a NaN base.
  if (kb === "nan") return exact(NaN)
  if (b === 0) return exact(1)
  if (ka === "nan") return exact(NaN)
  if (kb === "frac") {
    // A frac exponent: the model does not compute with it; a negative finite base gives NaN (step 13),
    // 1 ** x is 1; every other base depends on its value.
    if (ka === "int" && a === 1) return exact(1)
    if (ka === "int" && a < 0) return exact(NaN)
    check(ka !== "int" || a === 0 || a > 1 || isInfiniteKind(a), `${a} ** ${b}: unexpected frac-exponent shape`)
    return fail("nonIntegral")
  }
  if (ka === "frac") {
    // A frac base under a nonzero exponent: 0.5 ** -1 = 2, 1.5 ** 2 = 2.25; the model does not compute it.
    return fail("nonIntegral")
  }
  if (kb === "posInf" || kb === "negInf") {
    // Steps 4-5 for an infinite base, 6-9 for an infinite exponent on an int base.
    if (ka === "posInf" || ka === "negInf") return exact(kb === "posInf" ? Infinity : 0)
    if (a === 1 || a === -1) return exact(NaN)
    if (a === 0) return exact(kb === "posInf" ? 0 : Infinity)
    return exact(kb === "posInf" ? Infinity : 0)
  }
  // b is a nonzero int from here on.
  if (ka === "posInf") return exact(b > 0 ? Infinity : 0)
  if (ka === "negInf") return exact(b > 0 ? (even(b) ? Infinity : -Infinity) : 0)
  if (a === 1) return exact(1)
  if (a === -1) return exact(even(b) ? 1 : -1)
  if (a === 0) {
    if (b > 0) return exact(0)
    if (even(b)) return exact(Infinity)
    // (+0) ** -1 = Infinity, (-0) ** -1 = -Infinity: the folded zero's sign decides.
    check(r === Infinity && (-0) ** b === -Infinity, `${a} ** ${b}: expected a zero-sign-dependent infinity`)
    return fail("signOfZero")
  }
  if (b < 0) {
    check(!Number.isInteger(r) || r === 0, `${a} ** ${b} = ${r}: expected a fraction (or an underflow to zero)`)
    return fail("nonIntegral")
  }
  if (isSafe(a) && b < 53) {
    const power = BigInt(a) ** BigInt(b)
    if (power >= -BigInt(Number.MAX_SAFE_INTEGER) && power <= BigInt(Number.MAX_SAFE_INTEGER)) {
      // The engine assumption (§3): Node's power is the exact one on every safe row.
      check(BigInt(r) === power, `${a} ** ${b} = ${r}: Node differs from the exact power ${power}`)
      return okNum(r)
    }
  }
  check(!(Number.isSafeInteger(r) && isSafe(a)) || Math.abs(a) < 2, `${a} ** ${b} = ${r}: expected a result outside the safe range`)
  return fail("unsupported")
}

function encFloorDiv(a, b) {
  const r = Math.floor(a / b)
  const ka = kindOf(a)
  const kb = kindOf(b)
  if (ka === "nan" || kb === "nan") {
    check(Number.isNaN(r), `Math.floor(${a} / ${b}) should be NaN`)
    return okNum(r)
  }
  if (ka === "int" && kb === "int") {
    if (!isSafe(a) || !isSafe(b)) {
      check(!(isSafe(a) && isSafe(b)), `Math.floor(${a} / ${b}): expected an unsafe operand`)
      return fail("unsafeNumber")
    }
    if (b === 0) {
      if (a === 0) {
        check(Number.isNaN(r), `Math.floor(0 / ${b}) should be NaN`)
        return okNum(r)
      }
      check(!Number.isFinite(r), `Math.floor(${a} / ${b}) should be infinite`)
      return fail("signOfZero")
    }
    // floor(a / b) without dividing: with s = a % b (dividend-sign remainder,
    // exact), a / b = t + s / b for the exact integer t = (a - s) / b, and
    // floor of the fractional term is -1 exactly when s and b disagree in sign.
    const s = a % b
    const t = (a - s) / b
    const floored = s !== 0 && (s < 0) !== (b < 0) ? t - 1 : t
    check(r === floored && isSafe(floored), `Math.floor(${a} / ${b}) should be the exact floor ${floored}`)
    return okNum(floored)
  }
  if (isInfiniteKind(a) && isInfiniteKind(b)) {
    check(Number.isNaN(r), `Math.floor(${a} / ${b}) should be NaN`)
    return okNum(r)
  }
  if (isInfiniteKind(a) && kb === "int") {
    if (b === 0) {
      check(!Number.isFinite(r), `Math.floor(${a} / ${b}) should be infinite`)
      return fail("signOfZero")
    }
    const expected = (a === Infinity) === (b > 0) ? Infinity : -Infinity
    check(r === expected, `Math.floor(${a} / ${b}) should be ${expected}`)
    return okNum(expected)
  }
  if (ka === "int" && isInfiniteKind(b)) {
    check(r === 0, `Math.floor(${a} / ${b}) should fold to 0`)
    return okNum(0)
  }
  check(isFrac(a) || isFrac(b), `Math.floor(${a} / ${b}): expected a frac operand`)
  return fail("nonIntegral")
}

function encTruncDiv(a, b) {
  const r = Math.trunc(a / b)
  const ka = kindOf(a)
  const kb = kindOf(b)
  if (ka === "nan" || kb === "nan") {
    check(Number.isNaN(r), `Math.trunc(${a} / ${b}) should be NaN`)
    return okNum(r)
  }
  if (ka === "int" && kb === "int") {
    if (!isSafe(a) || !isSafe(b)) {
      check(!(isSafe(a) && isSafe(b)), `Math.trunc(${a} / ${b}): expected an unsafe operand`)
      return fail("unsafeNumber")
    }
    if (b === 0) {
      if (a === 0) {
        check(Number.isNaN(r), `Math.trunc(0 / ${b}) should be NaN`)
        return okNum(r)
      }
      check(!Number.isFinite(r), `Math.trunc(${a} / ${b}) should be infinite`)
      return fail("signOfZero")
    }
    const exact = exactQuotient(a, b)
    const truncated = Math.trunc(exact)
    check(r === truncated && isSafe(r), `Math.trunc(${a} / ${b}) should be the exact truncation ${truncated}`)
    return okNum(truncated)
  }
  if (isInfiniteKind(a) && isInfiniteKind(b)) {
    check(Number.isNaN(r), `Math.trunc(${a} / ${b}) should be NaN`)
    return okNum(r)
  }
  if (isInfiniteKind(a) && kb === "int") {
    if (b === 0) {
      check(!Number.isFinite(r), `Math.trunc(${a} / ${b}) should be infinite`)
      return fail("signOfZero")
    }
    const expected = (a === Infinity) === (b > 0) ? Infinity : -Infinity
    check(r === expected, `Math.trunc(${a} / ${b}) should be ${expected}`)
    return okNum(expected)
  }
  if (ka === "int" && isInfiniteKind(b)) {
    check(r === 0, `Math.trunc(${a} / ${b}) should fold to 0`)
    return okNum(0)
  }
  check(isFrac(a) || isFrac(b), `Math.trunc(${a} / ${b}): expected a frac operand`)
  return fail("nonIntegral")
}

// --- comparison encoders (EL-COMP-006 §4) ---
//
// `lt`/`le` classify (x, y) directly; `gt`/`ge` classify the swapped pair,
// which is exactly how the Lean model derives them while preserving the
// unordered-NaN behavior.

function ltRows(x, y, r, op) {
  const kx = kindOf(x)
  const ky = kindOf(y)
  if (kx === "nan" || ky === "nan") {
    check(r === false, `${x} ${op} ${y} with NaN should be false`)
    return okBool(false)
  }
  if (kx === "frac" && isInfiniteKind(y)) {
    check(r === (y !== -Infinity), `${x} ${op} ${y} should be ${y !== -Infinity}`)
    return okBool(y !== -Infinity)
  }
  if (isInfiniteKind(x) && ky === "frac") {
    check(r === (x === -Infinity), `${x} ${op} ${y} should be ${x === -Infinity ? "true" : "false"}`)
    return okBool(x === -Infinity)
  }
  if (kx === "frac" || ky === "frac") {
    check(kx === "frac" || ky === "frac", `${x} ${op} ${y}: expected a frac operand`)
    return fail("nonIntegral")
  }
  if (kx === "int" && ky === "int") {
    return okBool(r)
  }
  if (x === Infinity) {
    check(r === false, `Infinity ${op} ${y} should be false`)
    return okBool(false)
  }
  if (x === -Infinity) {
    const expected = y !== -Infinity
    check(r === expected, `${x} ${op} ${y} should be ${expected}`)
    return okBool(expected)
  }
  if (y === Infinity) {
    check(r === true, `${x} ${op} Infinity should be true`)
    return okBool(true)
  }
  check(r === false, `${x} ${op} -Infinity should be false`)
  return okBool(false)
}

function leRows(x, y, r, op) {
  const kx = kindOf(x)
  const ky = kindOf(y)
  if (kx === "nan" || ky === "nan") {
    check(r === false, `${x} ${op} ${y} with NaN should be false`)
    return okBool(false)
  }
  if (kx === "frac" && isInfiniteKind(y)) {
    check(r === (y === Infinity), `${x} ${op} ${y} should be ${y === Infinity ? "true" : "false"}`)
    return okBool(y === Infinity)
  }
  if (isInfiniteKind(x) && ky === "frac") {
    check(r === (x === -Infinity), `${x} ${op} ${y} should be ${x === -Infinity}`)
    return okBool(x === -Infinity)
  }
  if (kx === "frac" || ky === "frac") {
    check(kx === "frac" || ky === "frac", `${x} ${op} ${y}: expected a frac operand`)
    return fail("nonIntegral")
  }
  if (kx === "int" && ky === "int") {
    return okBool(r)
  }
  if (x === -Infinity) {
    check(r === true, `-Infinity ${op} ${y} should be true`)
    return okBool(true)
  }
  if (x === Infinity) {
    const expected = y === Infinity
    check(r === expected, `Infinity ${op} ${y} should be ${expected}`)
    return okBool(expected)
  }
  if (y === Infinity) {
    check(r === true, `${x} ${op} Infinity should be true`)
    return okBool(true)
  }
  check(r === false, `${x} ${op} -Infinity should be false`)
  return okBool(false)
}

// --- unary and variadic encoders ---

function encNeg(a) {
  const r = -a
  const ka = kindOf(a)
  if (ka === "int") {
    check(Number.isInteger(r) && r === -a, `-${a} should be the exact integer ${r}`)
    return okNum(r)
  }
  if (ka === "frac") return okNum(r)
  check(kindOf(r) === { nan: "nan", posInf: "negInf", negInf: "posInf" }[ka], `-${a} should flip to ${r}`)
  return okNum(r)
}

// Independent ECMA-262 §6.2.6.2 ToInt32, used to justify the bitwise rows.
function toInt32Value(v) {
  if (!Number.isFinite(v)) return 0
  const u = ((v % 4294967296) + 4294967296) % 4294967296
  return u >= 2 ** 31 ? u - 2 ** 32 : u
}

function encBitNot(a) {
  const r = ~a
  if (isFrac(a)) return fail("nonIntegral")
  const signed = toInt32Value(a)
  check(
    Number.isInteger(r) && r === -signed - 1 && r >= -(2 ** 31) && r <= 2 ** 31 - 1,
    `~${a} should be the int32 ${r}`,
  )
  return okNum(r)
}

function encBitwise(opName, jsOp, a, b) {
  const r = jsOp(a, b)
  if (isFrac(a) || isFrac(b)) return fail("nonIntegral")
  check(
    Number.isInteger(r) && r >= -(2 ** 31) && r <= 2 ** 31 - 1,
    `${a} ${opName} ${b} = ${r} should be a signed int32`,
  )
  return okNum(r)
}

function encShift(opName, jsOp, a, b, signed) {
  const r = jsOp(a, b)
  if (isFrac(a) || isFrac(b)) return fail("nonIntegral")
  const bound = signed ? 2 ** 31 : 2 ** 32
  check(
    Number.isInteger(r) && r >= (signed ? -(2 ** 31) : 0) && r < bound,
    `${a} ${opName} ${b} = ${r} should fit the ${signed ? "signed" : "unsigned"} 32-bit result`,
  )
  return okNum(r)
}

function encRounding(name, jsFn, a) {
  const r = jsFn(a)
  const ka = kindOf(a)
  if (ka === "int") {
    check(Number.isInteger(r), `${name}(${a}) should stay the integer ${r}`)
    return okNum(r)
  }
  if (ka === "frac") return fail("nonIntegral")
  check(kindOf(r) === ka, `${name}(${a}) should stay ${r}`)
  return okNum(r)
}

function encAbs(a) {
  const r = Math.abs(a)
  const ka = kindOf(a)
  if (ka === "int") {
    check(Number.isInteger(r) && r === Math.abs(a), `Math.abs(${a}) should be the exact integer ${r}`)
    return okNum(r)
  }
  if (ka === "frac") return okNum(r)
  if (ka === "nan") return okNum(r)
  check(r === Infinity, `Math.abs(${a}) should be Infinity`)
  return okNum(Infinity)
}

function encSign(a) {
  const r = Math.sign(a)
  const ka = kindOf(a)
  if (ka === "int") {
    check(r === 0 || r === 1 || r === -1, `Math.sign(${a}) should be ${r}`)
    return okNum(r)
  }
  if (ka === "frac") return fail("nonIntegral")
  if (ka === "nan") return okNum(r)
  const expected = ka === "posInf" ? 1 : -1
  check(r === expected, `Math.sign(${a}) should be ${expected}`)
  return okNum(expected)
}

function encMinMax(name, jsFn, values) {
  const r = jsFn(...values)
  if (values.some((v) => Number.isNaN(v))) {
    check(Number.isNaN(r), `Math.${name}(${values}) with NaN should be NaN`)
    return okNum(r)
  }
  if (values.some((v) => isFrac(v))) {
    check(values.some((v) => isFrac(v)), `Math.${name}(${values}): expected a frac operand`)
    return fail("nonIntegral")
  }
  if (values.length === 0) {
    const expected = name === "min" ? Infinity : -Infinity
    check(r === expected, `Math.${name}() should be ${expected}`)
    return okNum(expected)
  }
  check(r === jsFn(...values) && (Number.isInteger(r) || isInfiniteKind(r)), `Math.${name}(${values}) should be the exact extremum ${r}`)
  return okNum(r)
}

function encToJsString(a) {
  const r = String(a)
  const ka = kindOf(a)
  if (ka === "int") {
    if (isSafe(a)) {
      check(r === a.toString() && r === BigInt(a).toString(), `String(${a}) should be the decimal digits`)
      return okString(r)
    }
    check(!isSafe(a), `String(${a}): expected an unsafe integer`)
    return fail("unsafeNumber")
  }
  if (ka === "frac") return fail("nonIntegral")
  const expected = { nan: "NaN", posInf: "Infinity", negInf: "-Infinity" }[ka]
  check(r === expected, `String(${a}) should be "${expected}"`)
  return okString(expected)
}

function encPredicate(name, jsFn, a) {
  const r = jsFn(a)
  check(typeof r === "boolean", `Number.${name}(${a}) should be a boolean`)
  return r
}

// --- grid assembly ---

const BINARY_OPS = [
  ["add", encAdd],
  ["sub", encSub],
  ["mul", encMul],
  ["div", encDiv],
  ["mod", encMod],
  ["pow", encPow],
  ["floorDiv", encFloorDiv],
  ["truncDiv", encTruncDiv],
]

const BITWISE_OPS = [
  ["bitAnd", (a, b) => a & b],
  ["bitOr", (a, b) => a | b],
  ["bitXor", (a, b) => a ^ b],
]

const SHIFT_OPS = [
  ["shl", (a, b) => a << b, true],
  ["shr", (a, b) => a >> b, true],
  ["shrU", (a, b) => a >>> b, false],
]

function sectionComment(text) {
  return `-- ${text}`
}

function generate() {
  const guards = []

  // Checked arithmetic and division patterns over the full value cross (§3).
  for (const [opName, encoder] of BINARY_OPS) {
    guards.push(sectionComment(`${opName} — JS \`${opName}\` semantics, EL-COMP-006 §3`))
    for (const a of VALUES) {
      for (const b of VALUES) {
        const expected = encoder(a, b)
        guards.push(guardJsResult(opName, [a, b], expected))
      }
    }
  }

  guards.push(sectionComment("pow — JS `**` over small integers and the special values, EL-COMP-006 §3"))
  for (const a of POW_BASES) {
    for (const b of POW_EXPONENTS) guards.push(guardJsResult("pow", [a, b], encPow(a, b)))
  }

  // Comparisons (§4).
  const comparisons = [
    ["lt", (a, b) => a < b, (a, b) => ltRows(a, b, a < b, "<")],
    ["le", (a, b) => a <= b, (a, b) => leRows(a, b, a <= b, "<=")],
    ["gt", (a, b) => a > b, (a, b) => ltRows(b, a, b < a, "<")],
    ["ge", (a, b) => a >= b, (a, b) => leRows(b, a, b <= a, "<=")],
  ]
  for (const [opName, , encoder] of comparisons) {
    guards.push(sectionComment(`${opName} — JS comparison, EL-COMP-006 §4`))
    for (const a of VALUES) {
      for (const b of VALUES) {
        guards.push(guardJsResultBool(opName, a, b, encoder(a, b)))
      }
    }
  }

  // Strict equality (§4).
  guards.push(sectionComment("strictEq — JS `===` on numbers, EL-COMP-006 §4"))
  for (const a of VALUES) {
    for (const b of VALUES) {
      let expected
      if (Number.isNaN(a) || Number.isNaN(b)) {
        expected = okBool(false)
      } else if (isFrac(a) && isFrac(b)) {
        expected = fail("nonIntegral")
      } else if (isFrac(a) || isFrac(b)) {
        check(a !== b, `${a} === ${b}: a frac never equals a non-frac value`)
        expected = okBool(false)
      } else {
        expected = okBool(a === b)
      }
      guards.push(guardJsResultBool("strictEq", a, b, expected))
    }
  }

  // Bitwise operators (§6), with dedicated shift-mask rows.
  for (const [opName, jsOp] of BITWISE_OPS) {
    guards.push(sectionComment(`${opName} — JS bitwise operator on ToInt32 patterns, EL-COMP-006 §6`))
    for (const a of VALUES) {
      for (const b of VALUES) {
        guards.push(guardJsResult(opName, [a, b], encBitwise(opName, jsOp, a, b)))
      }
    }
  }
  for (const [opName, jsOp, signed] of SHIFT_OPS) {
    guards.push(sectionComment(`${opName} — JS shift with the count masked to five bits, EL-COMP-006 §6`))
    for (const a of VALUES) {
      for (const b of VALUES) {
        guards.push(guardJsResult(opName, [a, b], encShift(opName, jsOp, a, b, signed)))
      }
    }
    for (const [a, b] of SHIFT_MASK_PAIRS) {
      guards.push(guardJsResult(opName, [a, b], encShift(opName, jsOp, a, b, signed)))
    }
  }

  // Unary operations.
  guards.push(sectionComment("neg — JS unary minus, EL-COMP-006 §3 (zero folds)"))
  for (const a of VALUES) guards.push(guardUnary("neg", a, encNeg(a)))

  guards.push(sectionComment("bitNot — JS `~a`, EL-COMP-006 §6"))
  for (const a of VALUES) guards.push(guardUnary("bitNot", a, encBitNot(a)))

  const roundings = [
    ["floor", Math.floor],
    ["ceil", Math.ceil],
    ["trunc", Math.trunc],
    ["round", Math.round],
  ]
  for (const [name, jsFn] of roundings) {
    guards.push(sectionComment(`${name} — Math.${name}, EL-COMP-006 §3.1`))
    for (const a of VALUES) guards.push(guardUnary(name, a, encRounding(name, jsFn, a)))
  }

  guards.push(sectionComment("abs — Math.abs, EL-COMP-006 §3.1"))
  for (const a of VALUES) guards.push(guardUnary("abs", a, encAbs(a)))

  guards.push(sectionComment("sign — Math.sign, EL-COMP-006 §3.1 (zero folds)"))
  for (const a of VALUES) guards.push(guardUnary("sign", a, encSign(a)))

  // Math.min / Math.max: pairs over the grid, dedicated lists, and the
  // zero-argument identities (§3.1).
  for (const [name, jsFn] of [["min", Math.min], ["max", Math.max]]) {
    guards.push(sectionComment(`${name} — Math.${name}, EL-COMP-006 §3.1`))
    for (const a of VALUES) {
      for (const b of VALUES) {
        guards.push(guardList(name, [a, b], encMinMax(name, jsFn, [a, b])))
      }
    }
    for (const values of MINMAX_LISTS) {
      guards.push(guardList(name, values, encMinMax(name, jsFn, values)))
    }
    guards.push(guardList(name, [], encMinMax(name, jsFn, [])))
  }

  // Numeric predicates (§4).
  const predicates = [
    ["isInteger", Number.isInteger],
    ["isSafeInteger", Number.isSafeInteger],
    ["isFinite", Number.isFinite],
    ["isNaN", Number.isNaN],
  ]
  for (const [name, jsFn] of predicates) {
    guards.push(sectionComment(`${name} — Number.${name}, EL-COMP-006 §4`))
    for (const a of VALUES) {
      guards.push(guardBool(name, a, encPredicate(name, jsFn, a)))
    }
  }

  // String conversion (§5).
  guards.push(sectionComment("toJsString — JS String(a), EL-COMP-006 §5"))
  for (const a of VALUES) {
    guards.push(guardString(a, encToJsString(a)))
  }

  const pairwiseOpCount = BINARY_OPS.length + comparisons.length + BITWISE_OPS.length + SHIFT_OPS.length + 2
  const counts = `Grid: ${VALUES.length} values × ${pairwiseOpCount} binary operations over all pairs (${VALUES.length * VALUES.length * pairwiseOpCount} pair rows), plus ${VALUES.length * 13} unary rows, ${SHIFT_MASK_PAIRS.length * SHIFT_OPS.length} shift-mask rows, ${POW_BASES.length * POW_EXPONENTS.length} pow rows, ${MINMAX_LISTS.length * 2} variadic min/max rows, 2 zero-argument rows.`
  return {
    title: "GridNum",
    intro: [
      counts,
      "Every expected value is computed by Node at generation time and",
      "asserted against the normative rows of EL-COMP-006; a guard here is a",
      "build-time differential test of `TsLean.Num` against JavaScript.",
    ],
    guards,
  }
}

export { generate, VALUES }
