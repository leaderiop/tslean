# ADR-EL-019: A JavaScript number is a binary64 value, Lean's `Float`, with proved shortcuts for safe integers
> **Status:** Proposed — conditional on the trial of T-P11-04
> **Date:** 2026-12-26
> **Extracted-from:** [D-31](../../.tasks/decisions/D-31-coverage-programme.md) decision D4 and the [coverage study](../../.plan/reports/coverage-study-2026-12-26.md) §4.8
> **Change:** CCR-EL-415; amended by CCR-EL-680 (T-P6-680: a fraction carries its value before the trial)
> **Will replace:** [ADR-EL-008](./008-jsnum-checked-safe-integers.md), when T-P11-05 lands, and only if the trial passes the stop rule below. Until then ADR-EL-008 holds

## Context

ADR-EL-008 keeps every fraction as one value, `frac`, and folds `-0` into `0`. That loses what later code can see. `0.25` and `0.75` became the same argument of an external, and Lean proved that their texts are equal (S6 of the study). The present answer is to refuse such calls, which is true but leaves all code with fractions out.

ADR-EL-008 rejected a full IEEE-754 model because of its cost. That reason is out of date: since Lean 4.33 `Float` is a definition over a logical model, and the pinned Lean 4.34.0 computes with it in the kernel. What is missing is lemmas, automation and speed.

## Decision

**The meaning of `number` is Lean's `Float`**, the exact 64-bit value. Lean's `==` on `Float` is JavaScript's `===`, and Lean's `=` is `Object.is`, because the model has one `NaN` and two zeros. JavaScript code cannot tell two `NaN`s apart except through typed arrays, which are not modelled.

**Integers are a proved shortcut.** For safe integers each operator equals the integer operator under its range condition, except where the result can be `-0`. The integers have one zero, so no integer is `-0`. The lemma for `/` also needs that the division is exact: `7 / 2` is `3.5` and no integer. The facade `TsLean.Spec` rewrites with these lemmas, so a proof about safe integers never shows a float.

**The rule for `-0`.** A lemma for an operator that can give `-0` from integers has one of two forms. Either it has the condition that the result is not `-0`, and it is an equality. Or it has no such condition, and it is about `==`. The second form is enough for a comparison. It does not allow a rewrite inside every operation, because `1 / x` and `Object.is` still see the sign. The operators, each checked on Node 26.13.0:

| Operator | Example that gives `-0` | When the result is `-0` |
|---|---|---|
| `*` | `0 * -5` | one operand is 0 and the other is negative |
| unary `-` | `-(0)` | the operand is 0 |
| `/` | `0 / -5` | the dividend is 0 and the divisor is negative |
| `%` | `-4 % 2` | the dividend is negative and the remainder is 0 |
| `Math.trunc`, `Math.ceil`, `Math.round` | `Math.trunc(-1 / 2)`, `Math.ceil(-1 / 2)`, `Math.round(-1 / 4)` | the argument is `-0`, or negative and rounded to 0 |
| `Math.floor` | `Math.floor(0 / -5)` | the argument is `-0` |

The rounding functions are in the table because integer division is written with them. `+` and `-` of two integers never give `-0`. An operator that is added later gets its row before its lemma.

**What core does not give is defined here on the model.** `floor`, `ceil`, `round`, `pow` and `toString` are opaque in core 4.34.0, and `trunc` and `%` do not exist there. `sqrt` is defined and computes. Core's `toString` prints `0.1 + 0.2` as `0.300000`, so it must never be used for a JavaScript text. Each operator is compared with Node bit by bit on edge values.

**One assumption stays, named and tested:** the JavaScript engine follows IEEE 754 binary64 as ECMA-262 says.

Checked on Lean 4.34.0 (the block is one complete file, and its proofs use only `propext`, `Classical.choice` and `Quot.sound`):

```lean
example : (0.1 + 0.2 : Float) ≠ 0.3 := by decide
example : (0.25 : Float) ≠ 0.75 := by decide
-- `==` is `===`; `=` is `Object.is`
example : ((0.0 : Float) == -0.0) = true := by decide
example : (0.0 : Float) ≠ -0.0 := by decide
example : (Float.nan == Float.nan) = false := by decide
example : (0.0 / 0.0 : Float) = Float.nan := by decide
-- the integer shortcut holds when the result is an integer other than zero; `+` and `-` also give the zero
example : Float.ofInt 6 * Float.ofInt (-5) = Float.ofInt (6 * -5) := by decide +kernel
example : -(Float.ofInt 6) = Float.ofInt (-6) := by decide +kernel
example : Float.ofInt 6 / Float.ofInt (-3) = Float.ofInt (Int.tdiv 6 (-3)) := by decide +kernel
-- a division that is not exact has no integer result, also about `==`
example : (Float.ofInt 7 / Float.ofInt 2 == Float.ofInt (Int.tdiv 7 2)) = false := by decide +kernel
example : Float.ofInt 5 - Float.ofInt 5 = Float.ofInt (5 - 5) := by decide +kernel
example : Float.ofInt (-5) + Float.ofInt 5 = Float.ofInt (-5 + 5) := by decide +kernel
-- a result of zero can be `-0`, which is no integer: `0 * -5`, `-(0)` and `0 / -5`
example : Float.ofInt 0 * Float.ofInt (-5) ≠ Float.ofInt (0 * -5) := by decide +kernel
example : -(Float.ofInt 0) ≠ Float.ofInt (-0) := by decide +kernel
example : Float.ofInt 0 / Float.ofInt (-5) ≠ Float.ofInt (Int.tdiv 0 (-5)) := by decide +kernel
-- about `==` all three hold
example : (Float.ofInt 0 * Float.ofInt (-5) == Float.ofInt (0 * -5)) = true := by decide +kernel
example : (-(Float.ofInt 0) == Float.ofInt (-0)) = true := by decide +kernel
example : (Float.ofInt 0 / Float.ofInt (-5) == Float.ofInt (Int.tdiv 0 (-5))) = true := by
  decide +kernel
-- `==` is no equality: a later operation can still see the sign
example : (1 / (-(Float.ofInt 0)) == 1 / Float.ofInt (-0)) = false := by decide +kernel
-- above 2^53 the result is rounded, as in Node
example : (9007199254740992 + 1 : Float) = 9007199254740992 := by decide +kernel
-- `sqrt` computes; core has no law of addition for the automation to use
example : Float.sqrt 4.0 = 2.0 := by decide +kernel
/-- error: `grind` failed -/
#guard_msgs (substring := true) in example (a b : Float) : a + b = b + a := by grind
```

**Speed**, measured again for this decision on a loaded machine: a loop of 1,000 additions takes the kernel about 7.4 s, so 7 ms for one, and the same loop over exact rationals about 0.34 s. This is why a proof about integers must not run on floats.

### Stop rule of the trial

T-P11-04 rebuilds the library, the corpus, the proofs and the three generality libraries on a branch. It commits the baseline of `main` first: the theorems, the build times and the machine. The limits are written here before anything was measured, so that the result cannot choose them. They are a judgement, and they are changed only by an amendment of this text made before the measurement.

`Float` is adopted only if **all** of these hold:

1. **Truth.** Every operator of T-P11-02 equals Node bit by bit on its grid. There is no allowance here.
2. **No theorem is lost.** Every theorem that is PROVEN on the baseline is PROVEN on the branch, with no new axiom. A statement about safe integers gets no hypothesis other than the safe range of its operands and results. The one other change allowed is the correction of a statement that Node contradicts because of `-0`, by one of the two forms of the rule for `-0`.
3. **Few proofs change.** At most 10 % of the hand-written theorems of `proof/TsLeanProofs` need another proof text; a mere renaming does not count.
4. **The build stays usable.** The processor time of a clean `lake build` of library, corpus and proofs is at most 1.5 times the baseline, and no module that took more than 10 s takes more than 3 times as long.
5. **No constant is lost.** No module constant that is accepted on the baseline is refused for the kernel's work (`TSL-E502`).

**If one limit is broken**, the narrower form is taken: `JsNum` stays for safe integers, and a double is used for every other number, `-0` included. This ADR is then amended with the measured cost, and ADR-EL-008 is narrowed and not replaced. The known price is one value with two possible forms, so a canonical form must be proved, and each operator has a case at the border. If only limit 1 is broken, no form is adopted until the operator is right.

## Amendment (2026-12-30, CCR-EL-680): a fraction carries its value before the trial

Every fraction was one value until T-P11-05, and `ts-lean verify` reported `0.1 = 0.2` as PROVEN (T-P6-680). So a part of the narrower form is taken now. `JsNum.frac` holds a `Fraction`: a sign and two naturals, for `±(2 · half + 1) / 2 ^ (scale + 1)`. An odd number over a power of two is no integer and has one such form, so the canonical form that the stop rule asks of the narrower form holds by the type and needs no proof.

- **Why no `Float` in the constructor.** `frac (1.0 : Float)` would be a second form of `int 1`, and a condition in the constructor would have to be proved at each use. Naturals are also decided by the kernel without the float model.
- **What does not change.** The model does not compute with a fraction. The trial of T-P11-04 and its limits stand. Its baseline is `main` with this change.
- **`-0` was still `int 0`.** The next amendment changes it.
- ADR-EL-008 holds but for its sentence that a fraction has no value.

## Amendment (2026-12-30, CCR-EL-683): -0 is a value before the trial

`JsNum.negZero` is -0, and `int 0` is the zero with the sign plus. So `=` on `JsNum` is `Object.is`, as it is on Lean's `Float`, and the rule for `-0` above holds of the integer lemmas already: a lemma for an operator that can answer `-0` says when it does.

- **No failure comes from a zero.** `ModelError.signOfZero` is gone, since the division by a zero now has Node's answer.
- **A forgotten case fails a test.** `TsLean.Tests.MinusZero` has a theorem on `-0` for each function of the library that takes a number, and `packages/translate/test/minus-zero-census.test.ts` names each one without.
- **The boundary `zeros` of T-P6-680 is gone** with its reason.

## Changes to older decisions

All of these happen when T-P11-05 lands, and none before. Until then ADR-EL-008 holds in full.

| Decision | Clause | Change |
|---|---|---|
| ADR-EL-008 | The domain `int`, `frac`, `nan`, `posInf`, `negInf` | Replaced by `Float` |
| ADR-EL-008 | An unsafe result is `ModelError.unsafeNumber`, and a use of a fraction `nonIntegral` | Dropped: both have Node's value. The safe range becomes the condition of a lemma |
| ADR-EL-008 | `-0` folds into `0`, and operations that see the sign are refused | Dropped already (CCR-EL-683): `-0` is a value |
| ADR-EL-008 | "Model full IEEE-754 in the Lean kernel now" is rejected | The reason no longer holds since Lean 4.33 |
| ADR-EL-008 | The engine assumption | Kept, extended from safe integers to all of binary64 |
| ADR-EL-007 | The model errors `unsafeNumber` and `nonIntegral` | No number operation produces them any more; the carrier itself does not change |

## Alternatives considered

- **Keep `frac`.** This lost because every fraction is then the same value, and each new use of a number needs another refusal to stay true.
- **Rationals as the meaning.** This lost because `0.1 + 0.2` would be `0.3`, and Node says otherwise. Rationals stay useful as a proof tool for error bounds.
- **An own definition of the double.** This lost as the first step because it needs its own proof or tests that it is right. It can come later as a faster form that is proved equal; a rough test for the study was about ten times faster.
- **Mathlib with FloatLib.** This lost because D-31 decides against Mathlib. lean-hardware-float does without it, and its ideas may be used after a licence check.
- **Adopt without a trial.** This lost because the cost for the integer proofs, which are most of the present ones, is not known.

## Consequences

**Positive**: `0.1 + 0.2`, `7 / 2`, `-0` and values above 2^53 give Node's answer, and the false equalities between fractions disappear at the root.

**Negative**: the integer lemmas and the missing operators must be written and proved. A computation on floats in the kernel is slow. Regenerated Lean text changes in most of the corpus.

**Trade-off accepted**: more work in the library and slower evaluation, for one meaning that is right for every number.
