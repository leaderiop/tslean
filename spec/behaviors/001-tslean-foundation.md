# 001 — TsLean foundation: carrier, numbers, strings, facade

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-BEH-001 |
> | Revision | 1.0 |
> | Effective Date | 2026-09-27 |
> | Status | Effective — normative behavior specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.0 (2026-09-27): BEH-EL-001..004 give ADR-EL-007/008/009/011 their normative statements, invariants, and enforcement rows (CCR-EL-108). |

_The library-level acceptance qualification applies to every behavior below:
there is no user-visible CLI scenario yet — scenarios arrive with the
translator (P2). Until then acceptance is the enforcement mechanisms named in
each section and in [spec/invariants.md](../invariants.md)._

---

## BEH-EL-001: Completion model — `JsResult` and `partial_fixpoint`

> **Invariant:** [INV-EL-004](../invariants.md#inv-el-004-fault-channels-are-distinguishable)
> **See:** [ADR-EL-007](../decisions/007-jsresult-carrier.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: Every TsLean library operation and every translated effectful
  computation SHALL return through the JsResult carrier: `.ok v` (normal
  completion), `.error (.thrown e)` (a catchable JavaScript exception),
  `.error (.model m)` (an uncatchable model failure), or divergence (`none`).
REQUIREMENT: General recursion and loops SHALL be defined with
  `partial_fixpoint` over that carrier; a monadic combinator used inside a
  `partial_fixpoint` body SHALL carry a `@[partial_fixpoint_monotone]`
  lemma.
RECOMMENDED: Catch handling goes through `TsLean.tryCatch`, which catches
  `thrown` and propagates `model` faults and divergence unchanged.
```

The carrier is `JsResult ε α := ExceptT (JsFault ε) Option α`. `ε` is the
module's error vocabulary; built-in throws use `JsBuiltinError` (EL-COMP-014
§2). Model failures are proof obligations (`*.pure_total` spec lemmas and
their totality hypotheses), never catchable substitutes for exceptions.

## BEH-EL-002: Numbers — checked safe-integer arithmetic

> **Invariant:** [INV-EL-001](../invariants.md#inv-el-001-grid-rows-agree-with-node)
> **See:** [ADR-EL-008](../decisions/008-jsnum-checked-safe-integers.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: Numeric operations SHALL follow the operator tables of
  EL-COMP-006 exactly: checked safe-integer arithmetic, the
  `unsafeNumber`/`nonIntegral`/`signOfZero` model failures, the folded zero,
  and the displayed-value boundary.
REQUIREMENT: Every committed grid row SHALL agree with the JavaScript result
  computed by Node at generation time.
RECOMMENDED: Proofs state `isSafeInt` preconditions explicitly; reports
  classify them as ASSUMED input domains.
```

## BEH-EL-003: Strings — UTF-16 code units

> **Invariant:** [INV-EL-001](../invariants.md#inv-el-001-grid-rows-agree-with-node)
> **See:** [ADR-EL-009](../decisions/009-jsstring-utf16-code-units.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: Strings SHALL be modeled as UTF-16 code units (`JsString`),
  holding lone surrogates, ordered by code units (a proper prefix is
  smaller), with the `ToIntegerOrInfinity` index model of EL-COMP-012.
REQUIREMENT: Every committed string grid row SHALL agree with Node.
```

## BEH-EL-004: Proof surface — the `TsLean.Spec` facade

> **Invariant:** [INV-EL-005](../invariants.md#inv-el-005-monadic-combinators-are-monotone-registered)
> **See:** [ADR-EL-011](../decisions/011-tslean-spec-facade.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: User proofs SHALL use only the facade's stable surface: the
  `@[tsl_spec]` attribute, the `tsl_vcgen` tactic, the `tsl_finish` closing
  stage, and the Std.Do triple notation.
REQUIREMENT: The facade internals (`mvcgen`/`mleave` and Std.Do goal shapes)
  MAY change; when Lean ships `Std.WP`, the facade migrates once and user
  proofs do not.
RECOMMENDED: New monadic library combinators land together with their
  `@[partial_fixpoint_monotone]` lemmas so translated recursion compiles.
```

The stable/internal split is stated in `lean/TsLean/Spec.lean`'s module
docstring; the facade's worked examples (`TsLean.Examples`, gate step 51)
compile against the stable surface only and are the executable statement of
this behavior.
