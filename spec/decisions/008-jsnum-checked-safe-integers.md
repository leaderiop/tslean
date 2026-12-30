# ADR-EL-008: JS numbers are `JsNum = int | frac | nan | posInf | negInf` with checked safe-integer arithmetic; −0 folds into 0 and sign-observing operations are refused
> **Status:** Accepted
> **Date:** 2026-09-26
> **Extracted-from:** [EV-04 and EV-17](../../.research/evidence/EVIDENCE-LOG.md#ev-04-number--nat-divergence-demonstrated-on-a-shipped-fixture), with carrier feasibility from [EV-07/EV-22](../../.research/evidence/EVIDENCE-LOG.md#ev-07-lean-434-capabilities-the-blueprint-relies-on)
> **Change:** CCR-EL-094, CCR-EL-117
> **Planned change (CCR-EL-415):** [ADR-EL-019](./019-binary64-numbers.md) (Proposed) replaces this decision when T-P11-05 lands, only if the trial of T-P11-04 passes its stop rule. If it does not, this decision is narrowed to safe integers. Until then this text holds in full.

> **Amended (2026-12-30, CCR-EL-683):** -0 is a value of its own, `negZero`. The paragraph below that folds it into `int 0`, the refusals that come from it, and the rejected alternative of a signed zero no longer hold; the operator tables are in [EL-COMP-006](../components/006-jsnum-semantics.md). `Math.atan2` stays opaque and `Object.is` on numbers stays refused.

## Context

JavaScript `number` is IEEE-754 binary64, while the legacy model maps it to `Nat`. EV-04 demonstrated that this changes shipped-program behavior for negative values. Replacing `Nat` with an unbounded integer is still unsound for fractions, NaN, infinities, unsafe-integer rounding, truncated remainder, and division.

The model needs useful exact arithmetic without pretending to formalize all of binary64. EV-17 found that solver-backed counterexample search handles bounded numeric questions well but did not prove the general safe-integer IEEE lemma within the budget. The boundary therefore has to be explicit and empirically checked against Node.

## Decision

Use the following value domain:

```lean
inductive JsNum where
  | int (value : Int)
  | frac
  | nan
  | posInf
  | negInf
```

Every JavaScript numeric input is decoded into this full domain, including unsafe integers. Integer arithmetic succeeds only when its operands and exact result satisfy `−(2^53 − 1) ≤ n ≤ 2^53 − 1`; otherwise it returns `ModelError.unsafeNumber`. Operations needing the hidden value or sign of `frac` return `nonIntegral`. Remainder uses truncated `Int.tmod`, floor division uses `Int.fdiv`, and truncating division uses `Int.tdiv`. Node-derived grids and DRT validate the specified cases; the IEEE exact-safe-integer statement remains a documented engine assumption rather than a Lean axiom.

Numeric model failures and divergence need the execution carrier selected by ADR-EL-007. The evaluated carrier candidates are retained here because the number model's checked operations must compose with loops and VC generation:

| Carrier candidate | Error channel | `partial_fixpoint` non-tail recursion | VC/WP support | Evidence and result |
|---|---|---|---|---|
| `Except ε` | yes | no: missing `MonoBind` | yes | EV-07; rejected |
| `Option` | no | yes | `Option.instWP` | EV-07; rejected because numeric model errors disappear |
| `ExceptT ε Option` | yes | yes | `ExceptT.instWP` over `Option.instWP` | EV-07 and EV-22; chosen |
| `ExceptT ε (OptionT Id)` | yes | no: missing `MonoBind` | yes | EV-22; rejected |

Negative zero folds into `int 0`. This is sound for the admitted equality, ordering, addition, subtraction, multiplication, string conversion, JSON conversion, and remainder behavior. The following sign-observing operations are refused because folding would change their result: `Object.is` on numbers, reciprocal or division by a zero divisor (`1 / x` included), `Math.sign` when its result can flow into a sign-observing operation, and `Math.atan2`. A future model may add a signed-zero variant and reconsider those refusals.

## Alternatives considered

- **Map every number to `Nat` or `Int`.** This lost because EV-04 and the operation table exhibit reachable behavior those types cannot represent.
- **Model full IEEE-754 in the Lean kernel now.** This lost because it would dominate P1 scope and proof cost; EV-17 did not establish the needed general lemma through the proposed solver route.
- **Track an exact rational value for every finite non-integer.** This lost because binary64 rounding and conversion still need an IEEE model, while v0 invariants mainly need safe integers.
- **Keep a signed-zero bit but ignore other IEEE distinctions.** This lost because it expands every operation while the sign-observing operations are already outside v0's required subset.

## Consequences

**Positive**: theorem domains include all JavaScript number categories; exact safe-integer reasoning remains simple; unsupported precision and sign cases fail explicitly instead of being silently approximated.

**Negative**: many operations on fractions and unsafe integers leave the model; proofs require explicit safe-integer preconditions that reports must expose as assumptions.

**Trade-off accepted**: v0 proves a deliberately bounded numeric semantics and tests it against Node instead of making broad claims over an incomplete binary64 formalization.
