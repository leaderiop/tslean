# EL-COMP-006 — `JsNum` semantics

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-006 |
> | Revision | 1.0 |
> | Effective Date | 2026-09-27 |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.0 (2026-09-27): The `JsNum` domain, input boundary, operator semantics, model failures, signed-zero policy, and refused operations are established by CCR-EL-101. |

This document is the normative numeric contract shared by the TypeScript
front-end, `TsLean`, the translator, SMT analysis, and differential tests. It
implements [ADR-EL-008](../decisions/008-jsnum-checked-safe-integers.md) against
[ECMA-262 Number semantics](https://tc39.es/ecma262/#sec-ecmascript-language-types-number-type)
and the [numeric operator evaluation rules](https://tc39.es/ecma262/#sec-ecmascript-language-expressions).
Where this deliberately partial model cannot determine the JavaScript result,
it fails explicitly; it MUST NOT guess or silently narrow the input domain.

## 1. Value domain and input boundary

```lean
inductive JsNum where
  | int (value : Int)
  | frac
  | nan
  | posInf
  | negInf
```

`int i` denotes an integral ECMAScript Number whose mathematical value is `i`.
It is not restricted to safe integers: binary64 exactly represents some
integers outside the safe range, including `2^60`. `frac` denotes an arbitrary
finite non-integral Number and deliberately erases its magnitude and sign.
The other constructors denote NaN and the two infinities.

Every `number` entering verified code—parameter, input-record field, or result
of an external call—MUST be decoded into this full domain. A boundary MUST NOT
reject or round a fraction, NaN, infinity, signed zero, or unsafe integer merely
to make a theorem easier. A proof may require an explicit predicate such as
`isSafeInt`; reports classify that precondition as an `ASSUMED` input domain.

Let `MAX_SAFE = 2^53 - 1` and
`safe(i) := -MAX_SAFE ≤ i ∧ i ≤ MAX_SAFE`. Checked integer arithmetic requires
every stated operand and result to satisfy `safe`.

## 2. Completion, model failures, and signed zero

Operations described as `fail e` return `failModel e` in `JsResult`; this is
neither a JavaScript exception nor divergence. Proofs claiming normal
completion MUST show the failure unreachable.

| Failure | Meaning |
| --- | --- |
| `unsafeNumber` | A checked arithmetic operand or result is outside the safe-integer range. |
| `nonIntegral` | The answer depends on the erased value or sign of `frac`. |
| `signOfZero` | The answer depends on whether the source value was `+0` or `-0`. |
| `unsupported` | The operation is outside the v0 numeric model. |

Both ECMAScript zeros decode as `int 0`. This folding is observationally sound
for the admitted strict equality, ordering, checked arithmetic results, base-10
string conversion, JSON conversion, and remainder. It is not sound for
`Object.is`, division by a zero divisor, reciprocal, `Math.atan2`, or any use of
`Math.sign` that later observes the sign of zero. Those cases are failed or
refused as specified below. A computed `-0` in an otherwise admitted operation
therefore becomes `int 0`.

## 3. Arithmetic

In these tables, “same infinity” means equal signs, “opposite infinities” means
different signs, and an infinity sign rule is the ordinary product/quotient
sign rule. NaN cases take precedence unless a row says otherwise.

| JavaScript form | `JsNum` operands | Normative result |
| --- | --- | --- |
| `a + b` | `int i`, `int j`; `i`, `j`, and `i+j` safe | `int (i+j)` |
| | `int i`, `int j`; otherwise | `fail unsafeNumber` |
| | either operand `nan` | `nan` |
| | opposite infinities | `nan` |
| | infinity with an int, `frac`, or the same infinity | that infinity |
| | remaining case containing `frac` | `fail nonIntegral` |
| `a - b` | all operands | exactly `a + (-b)`; in particular, same infinities produce `nan` |
| `a * b` | `int i`, `int j`; both operands and `i*j` safe | `int (i*j)`; a zero result folds either zero sign to `int 0` |
| | `int i`, `int j`; otherwise | `fail unsafeNumber` |
| | either operand `nan` | `nan` |
| | zero int with either infinity | `nan` |
| | nonzero int with infinity | signed infinity |
| | `frac` with zero int | `int 0` |
| | `frac` with a nonzero int or another `frac` | `fail nonIntegral` |
| | `frac` with infinity | `fail nonIntegral` because the fraction's sign is erased |
| `a / b` | `int i`, safe nonzero `int j`, `i` safe, and `j` divides `i` | `int (Int.tdiv i j)` |
| | safe `int i`, safe nonzero `int j`, and `j` does not divide `i` | `frac` |
| | either integer operand unsafe | `fail unsafeNumber` |
| | zero int divided by zero int | `nan` |
| | nonzero int or infinity divided by zero int | `fail signOfZero` |
| | infinity divided by infinity | `nan` |
| | infinity divided by a nonzero int | signed infinity |
| | int divided by infinity | `int 0`, folding a possible `-0` |
| | either operand `nan` | `nan` |
| | remaining case containing `frac` | `fail nonIntegral` |
| `a % b` | `int i`, nonzero `int j` | `int (Int.tmod i j)` |
| | int divided by zero int | `nan` |
| | infinite dividend | `nan` |
| | int dividend and infinite divisor | the dividend |
| | either operand `nan` | `nan` |
| | remaining case containing `frac` | `fail nonIntegral` |
| `-a` | `int i` | `int (-i)`; zero folds to `int 0` |
| | `posInf`, `negInf`, `nan`, `frac` | `negInf`, `posInf`, `nan`, `frac`, respectively |
| `a ** b`, `Math.pow(a,b)` | safe `int i`, safe `int j` with `j ≥ 0`, and safe `i^j` | `int (i^j)`; `0 ** 0 = 1` |
| | every other case | `fail unsupported` |

ECMAScript remainder truncates the implied quotient toward zero, so the model
uses `Int.tmod`, not Lean's Euclidean `%`/`Int.emod`; for example,
`-7 % 2 = -1`. Exponentiation is
[implementation-approximated](https://tc39.es/ecma262/#sec-numeric-types-number-exponentiate).
Exact safe-integer powers are therefore an engine assumption, checked against
Node rather than introduced as a Lean axiom. Unlike the planning draft, the
power row explicitly requires safe operands as well as a safe result, matching
ADR-EL-008's checked-arithmetic boundary.

### 3.1 Division patterns and `Math`

| JavaScript form | Operands | Normative result |
| --- | --- | --- |
| `Math.floor(a / b)` recognized as floor division | safe `int i`, safe nonzero `int j` | `int (Int.fdiv i j)` |
| `Math.trunc(a / b)` recognized as truncating division | safe `int i`, safe nonzero `int j` | `int (Int.tdiv i j)` |
| either recognized division pattern | unsafe integer operand | `fail unsafeNumber` |
| `Math.floor(a)`, `Math.ceil(a)`, `Math.trunc(a)`, `Math.round(a)` | `int i` | `int i` |
| | `posInf`, `negInf`, or `nan` | the same constructor |
| | `frac` | `fail nonIntegral` |
| `Math.abs(a)` | `int i`, `frac`, either infinity, `nan` | `int |i|`, `frac`, `posInf`, `nan`, respectively |
| `Math.min()`, `Math.max()` | no arguments | `posInf`, `negInf`, respectively |
| `Math.min(a)` or `Math.max(a)` | one argument | `a`, with either zero sign folded |
| `Math.min/max(a, …)` | any `nan` | `nan` |
| | only ints and infinities | their exact minimum/maximum, folding either zero sign |
| | a comparison involving `frac` | `fail nonIntegral` |
| `Math.sign(a)` | `int i`, `posInf`, `negInf`, `nan`, `frac` | `int (sign i)`, `int 1`, `int (-1)`, `nan`, `fail nonIntegral` |
| `++`, `--`, `+=`, `-=`, `*=` | — | front-end desugaring to the checked operations above |

`Math.floor(-7 / 2)` uses `Int.fdiv` and is `-4`; `Math.trunc(-7 / 2)`
uses `Int.tdiv` and is `-3`. `Math.round` breaks exact half ties toward
positive infinity (`Math.round(-2.5) = -2`). This distinction is dormant for
`int` and rejected for opaque `frac`, but remains part of the contract for any
future refinement of that constructor.

## 4. Comparison, equality, and numeric predicates

| JavaScript form | Normative rule |
| --- | --- |
| `a < b`, `a <= b`, `a > b`, `a >= b` | Any `nan` makes the JavaScript comparison `false`; int/int is exact; infinities are ordered; `frac` versus an infinity is decidable; `frac` versus int or `frac` fails `nonIntegral`. The derived operators preserve JavaScript's unordered-NaN behavior rather than naively negating `<`. |
| `a === b` | int values compare mathematically, either zero sign is equal, NaN is unequal to every value including itself, and each infinity equals only itself. `frac` versus int/infinity/NaN is false; `frac` versus `frac` fails `nonIntegral`. |
| `a !== b` | Boolean negation of the admitted `===` result, with the same model failures. |
| `Number.isInteger(a)` | true exactly for `int`; false for `frac`, NaN, and infinities. |
| `Number.isSafeInteger(a)` | `safe(i)` for `int i`; false otherwise. |
| `Number.isFinite(a)` | true for `int` and `frac`; false for NaN and infinities. |
| `Number.isNaN(a)` | true exactly for `nan`. |
| `typeof a` | always the string `"number"`. |

## 5. Conversion and display

| JavaScript form | Normative result |
| --- | --- |
| `String(a)`, template interpolation, or numeric `a + ""` lowered as string concatenation | safe `int i` becomes its base-10 digits (`0` for either source zero); unsafe int fails `unsafeNumber`; `nan` becomes `"NaN"`; infinities become `"Infinity"`/`"-Infinity"`; `frac` fails `nonIntegral`. |
| `JSON.stringify(a)` | safe int uses the same decimal digits; unsafe int fails `unsafeNumber`; NaN and infinities become `null`; `frac` fails `nonIntegral`; either zero sign becomes `0`. |

[ECMA-262 `Number::toString`](https://tc39.es/ecma262/#sec-numeric-types-number-tostring)
switches ordinary base-10 rendering to exponential notation at magnitude
`10^21`: Node prints `String(1e20)` as 21 decimal digits and `String(1e21)` as
`"1e+21"`. Every safe integer has magnitude below `10^21`, so v0's accepted
integer conversion always uses decimal digits. An unsafe integer is rejected
before formatting—`String(2 ** 60)` demonstrates why printing the mathematical
`Int` digits would be unsound (`"1152921504606847000"`, not the digits of
`2^60`).

## 6. Bitwise operations

For `|`, `&`, `^`, `~`, `<<`, `>>`, and `>>>`, int operands are converted with
the ECMA-262 `ToInt32`/`ToUint32` wrap modulo `2^32`. NaN and either infinity
convert to zero. A `frac` fails `nonIntegral` because its erased value is needed
before truncation. Binary results and `~`, `<<`, `>>` are signed 32-bit ints;
`>>>` is an unsigned 32-bit int. Shift counts use `ToUint32` and are reduced
modulo 32, so `1 << 32 = 1`. The Lean implementation MUST use kernel-checked
integer/modular reasoning and MUST NOT use `native_decide` or `bv_decide`.

## 7. Explicitly refused operations

The following operations are outside v0 and MUST be rejected by the front-end,
not silently approximated:

- `Object.is` on numbers, because it distinguishes `-0` from `+0` and equates
  NaN with itself;
- `Math.atan2`, reciprocal, or division where correctness depends on a folded
  zero's sign; the generic division model returns `signOfZero` when this is not
  statically refused;
- a `Math.sign` result flowing into an operation that observes zero's sign;
- `Number(string)`, `parseInt`, `parseFloat`, and unary `+` on strings;
- implicit numeric coercion from strings, objects, booleans, `null`, or
  `undefined`, including mixed numeric/string operators not already lowered as
  explicit string concatenation;
- non-decimal `Number.prototype.toString(radix)`;
- numeric built-ins not tabulated in this document, including trigonometric,
  logarithmic, and random-number functions.

Unsupported exponentiation shapes are modeled as `fail unsupported` rather
than approximated. This is an admitted operation with an explicit failure, not
a translation-time refusal.

## 8. Justification and validation obligations

For safe integers `i` and `j` whose exact result is also safe, binary64
addition, subtraction, and multiplication produce that exact mathematical
result: every integer of magnitude at most `2^53` is representable, and correct
rounding preserves an exactly representable result. This is a documented
engine assumption, not a Lean axiom. EV-17 records that Z3 did not prove the
general IEEE statement within 90 seconds; Node-derived boundary grids and DRT
therefore validate the executable model empirically.

Implementations and reviews MUST include cases at `0`, both source zero signs,
`±(2^53-1)`, `±2^53`, `2^52±1`, NaN, both infinities, finite fractions,
negative remainder, negative floor/trunc division, the `10^21` display
threshold, and 32-bit shift masking. A mismatch between this document and Node
is a specification defect and requires a new CCR; Node wins for the observable
JavaScript result, while the deliberate model-failure boundary remains governed
by ADR-EL-008.
