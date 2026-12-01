# EL-COMP-006 — `JsNum` semantics

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Revision | 1.2 |
> | Effective Date | 2026-12-01 |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.2 (2026-12-01): CCR-EL-265 — T-P2-26: §4 names the call forms `Number.isInteger`, `Number.isFinite` and `Number.isNaN` as `FormId`s of the built-in catalogue (`packages/tsir/src/builtins/forms.ts`), which the translator interprets onto the `JsNum` predicates of the §4 rows instead of opaque externals; the safe-integer predicate has no form and stays an opaque external. Check-step 83 (`scripts/check-builtin-ids.mjs`, rule (b)) reads §4 as one of its specification sources. The normative rows are unchanged. |
> | Change History | 1.1 (2026-09-27): CCR-EL-105 — §8 rewritten as the model's justification-and-trust record: the IEEE-domain exactness lemma stated precisely with its representability/correct-rounding proof sketch, the explicit TCB declaration (risk R-15, ASSUMED in every relying report), the scope limits excluding division, remainder, and bitwise rows, the deterministic boundary-grid evidence `.reports/tsl/jsnum/boundary-grid.json` (363 Node rows at ±2^53, ±(2^53−1), ±2^52, 2^52±1), and the two grid-caught model defects kept as regression guards. |
> | Change History | 1.0 (2026-09-27): CCR-EL-101 — The `JsNum` domain, input boundary, operator semantics, model failures, signed-zero policy, and refused operations are established by CCR-EL-101. |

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

The call forms `Number.isInteger`, `Number.isFinite` and `Number.isNaN` are
`FormId`s of the built-in catalogue (CCR-EL-265): applied to one plain
`number` argument, the translator interprets each onto the `JsNum` predicate
of its row above. These predicates do not coerce (`Number.isFinite("5")` is
false), so an argument of any other type stays an opaque external. The
safe-integer predicate has no call form yet and stays an opaque external.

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

## 8. Justification and trust

### 8.1 The exactness lemma and its proof sketch

The executable model claims, for the exact integer arithmetic of §3, that
binary64 computation agrees with it. The precise statement:

> **Lemma (IEEE domain exactness).** For integers `a`, `b` with
> `|a|, |b|, |a ∘ b| ≤ 2^53` and `∘ ∈ {+, −, ×}`, `fl(a ∘ b) = a ∘ b`, where
> `fl` is the binary64 result of the corresponding JavaScript operation.

Proof sketch. (1) *Representability of the operands*: every integer of
magnitude at most 2^53 fits in 53 significant bits, and binary64 represents
exactly the integers of magnitude up to 2^53 (IEEE-754-2019 §3.2, 53-bit
significand with the implicit leading bit), so `a` and `b` are carried into
the operation without error. (2) *Correct rounding*: IEEE-754-2019 §4.3
requires every `+`, `−`, `×` to be correctly rounded to the operative
precision (roundTiesToEven, §4.3.1), i.e. `fl(x ∘ y)` is the representable
value nearest the exact `x ∘ y`. (3) *Representability of the result*: the
premise `|a ∘ b| ≤ 2^53` makes the exact mathematical result itself a
representable value, and the nearest representable value to a representable
value is itself; therefore `fl(a ∘ b) = a ∘ b`. ∎

The premise is sharp. `2^53 + 1` is not representable (it needs 54
significant bits), so `9007199254740992 + 1` rounds to `9007199254740992`;
exceeding `2^53` in the *result* voids the guarantee, and so does operating
on values that are not integers of this range. JavaScript surfaces nothing
about the rounding — it silently returns the approximation — so a model that
claimed exact results outside the premise would be unsound in a way no
runtime signal could expose.

### 8.2 Why this is a TCB assumption, not a theorem

There is no IEEE-754 formalization in the Lean kernel to state, let alone
prove, the lemma against; `TsLean.Num` is a model of integers (`JsNum.int`),
and bridging it to the engine's binary64 would require formalizing binary64
itself. EV-17 records the alternative attempt: Z3, given the IEEE bit-level
semantics, did not close the general statement within 90 seconds. The
honest route (risk R-15, `.plan/RISKS.md`) is to declare the lemma as a
**trusted computing base (TCB) assumption**: every verification report that
relies on checked integer arithmetic MUST classify the safe-integer premise
as an `ASSUMED` input domain (EL-COMP-006 §1; the ASSUMED claim level of the
report contract), never as proven. The assumption is narrow — it covers only
`+`, `−`, `×` on integers inside the stated magnitudes — and every place it
is consumed is a §3 row that fails `unsafeNumber` the moment an operand or
the result leaves the range.

The division, remainder, floor-division, and bitwise rows are *not* covered
by this assumption: they either reuse it only through the §3 `+`/`−`/`×`
rows (remainder of exact integers is exact at every magnitude), fail
explicitly outside it (`signOfZero`, `nonIntegral`, `unsafeNumber`), or use
`ToInt32`/`ToUint32` semantics whose wrap is specified, not approximated
(§6).

### 8.3 Boundary evidence

The premise is validated empirically, not trusted blindly:
`node scripts/gen-lean-grids.mjs --area num-boundary` regenerates
`.reports/tsl/jsnum/boundary-grid.json` (deterministic, byte-identical on
re-run per T-M0-09), which records the real Node results of `+`, `−`, `×`
over `±2^53`, `±(2^53−1)`, `±2^52`, `2^52±1`, and `0` (363 rows). Each row
carries the exact mathematical result (computed in BigInt), Node's binary64
result as an exact decimal, whether they agree, the §3 model classification,
and a soundness flag. At capture time the generator asserts, and every
future run re-asserts, the two properties the argument needs:

- all 187 rows whose exact result lies in `[-2^53, 2^53]` are returned
  exactly by Node (`ieeeDomainNodeExact = ieeeDomainRows`);
- all 127 rows the model claims (`model: ok`) are returned exactly by Node
  (`soundRows = total`).

The JSON also records where the model is *deliberately conservative*:
40 rows have an unsafe operand but a safe result (e.g. `2^53 + (−1)`, exact
result `2^53−1`); the model fails `unsafeNumber` because §3 requires every
operand safe, although this particular result is IEEE-exact. That is
conservatism (refusing to claim), never unsoundness (claiming falsely), and
it is the same policy ADR-EL-008 fixed for the checked-arithmetic boundary.

The validation grid has already earned its keep: during T-P1-04 it caught
two real model defects — the `div`/`floorDiv`/`truncDiv` rows for
`∞ ÷ int` originally dropped the sign rule (`Infinity / -7` must be
`-Infinity`), and variadic `min`/`max` originally folded operands left to
right so `Math.min(1.5, NaN)` returned `-Infinity`-adjacent garbage instead
of `NaN` — both fixed in the Lean model and the generator, with the
offending rows kept as permanent regression guards. Differential grids,
the written argument above, and the DRT gate (P4) are the standing
mitigations for R-15.

### 8.4 Validation obligations

Implementations and reviews MUST include cases at `0`, both source zero
signs, `±(2^53-1)`, `±2^53`, `2^52±1`, NaN, both infinities, finite
fractions, negative remainder, negative floor/trunc division, the `10^21`
display threshold, and 32-bit shift masking. A mismatch between this
document and Node is a specification defect and requires a new CCR; Node
wins for the observable JavaScript result, while the deliberate
model-failure boundary remains governed by ADR-EL-008.

