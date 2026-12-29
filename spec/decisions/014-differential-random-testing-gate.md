# ADR-EL-014: Differential random testing with the `tsl-value/0` encoding is the translation-validation gate
> **Status:** Proposed
> **Date:** 2026-09-26
> **Extracted-from:** [research review D-8](../../.research/08-review.md#5-design-decisions-resolving-the-contradictions) and [Aeneas for TypeScript §6](../../.research/07-aeneas-for-typescript.md#6-where-ts-lean-can-beat-aeneas-on-trust-drt-built-in)
> **Change:** CCR-EL-096; amended by CCR-EL-284 (T-P4-15, 2026-12-03: the generators draw trees and do not draw function values; the two generator sentences of the Decision rewritten to match, the former text kept in the Amendment section; the status stays Proposed)
> **Planned change (CCR-EL-415):** the reason given for drawing inputs as trees ends for types that [ADR-EL-020](./020-state-and-heap-by-type.md) (Proposed) places in the heap, when T-P12-03 lands: they are tested with inputs that share an object. Until then this text holds in full.

## Context

The front-end, ownership analysis, translator, and builtin models are project-owned trusted transformations. Kernel checking validates the emitted theorem but does not by itself show that generated Lean has the same runtime behavior as the original TypeScript.

## Decision

Differential random testing is the translation-validation gate. The harness derives seeded inputs, runs the real TypeScript function and the generated Lean oracle, and compares their results and observable post-state through the canonical tagged `tsl-value/0` encoding.

The encoding preserves `−0`, `NaN`, both infinities, `undefined` versus a missing property, object identity identifiers, thrown values, and post-state of mutated arguments. Inputs are drawn as trees. In every second case Node is called with the equal objects of the arguments made one object: under Tier-1 ownership (ADR-EL-012) a runnable declaration cannot observe that, so a difference shows what the ownership refusals miss. A parameter that is a function is given one that gives an answer of the request, chosen by all its arguments. A function anywhere else has no `tsl-value/0` form, and such a declaration is listed as not run with that reason. What no case shows of a declaration that takes a function stands beside it in the report. What the given functions never do, and which objects of a call are never shared, are stated as blind spots in every report. Lean `fail` and divergence are classified as out of model rather than conflated. Reports state case count, seed, generator coverage, and known blind spots.

## Alternatives considered

- **Compare ordinary JSON values.** This lost because JSON erases numeric edge cases, `undefined`, identity, and missing properties.
- **Test only the TypeScript or only the Lean side.** This lost because neither detects a disagreement between program and translation.
- **Treat a green DRT run as a proof.** This lost because sampled testing cannot establish an unbounded theorem.

## Consequences

**Positive**: model and translation divergences receive reproducible runtime witnesses, including post-state defects.

**Negative**: the harness and encoding add maintenance cost, and finite generators cannot cover every behavior.

**Trade-off accepted**: DRT is mandatory empirical validation and is reported as TESTED, while proof claims remain the Lean kernel's responsibility.

## Amendment (2026-12-03, CCR-EL-284): the generators draw trees and no function values

> Change: CCR-EL-284 (T-P4-15). The status stays **Proposed**; the flip is T-P4-EXIT's. The code already does what the amended text says; the amendment withdraws two sentences the gate never kept.

The Decision read, until this amendment: "Heap-graph generators include shared references to exercise ownership refusals, and function-typed inputs use tabulated finite functions." The Consequences read "including aliasing and post-state defects". Both generator promises are withdrawn, for these reasons (evidence of T-P4-15, on `main` at 3d34687f):

- **Shared references.** A generated input with two references to one object can make the TypeScript and the Lean results differ only if the declaration writes through one reference and reads through the other, or compares references. Neither happens within a runnable declaration's contract under EL-COMP-007: an extracted declaration writes no parameter (the in-place writes are refused, `TSL-E313`, `TSL-E314`, and §4/§8 `TSL-E300`, `TSL-E301`, `TSL-E307`; 0 of the 117 functions of the committed corpus TSIR, and 0 of the 9 extracted from the three scored generality libraries, have a non-empty `mutatesParams`); identity on non-primitive operands is refused (`TSL-E303`, `TSL-E304`); and a backward declaration (TSIR from another producer) may be called only with a uniquely owned argument at a written position (R-UniqueParam), so an aliased argument there is outside its contract and its divergence would not be a defect. The refusals are static: a refused declaration is never run, so generated inputs cannot exercise them. The run-time counterparts the gate keeps are the Node-side observation of an undeclared argument mutation (EL-COMP-009 §8.3) and correlated values, which give two positions equal but distinct values (§8.7), the inputs on which a structural model of reference identity would differ from JavaScript.
- **Function-typed inputs.** A tabulated finite function needs a `tsl-value/0` form, a Lean codec and a semantics for a call outside the table, across `@ts-lean/tsir`, the translator and `lean/TsLean/Oracle.lean`. No declaration needs it: 0 of the 117 corpus functions and 0 of the 9 extracted generality functions have a function-typed parameter. Such a declaration is reported, never silently skipped: it is listed under `notRun` with the form's refusal text. A form for function values is added with the first declaration that needs one, as a change of EL-COMP-009.

## Amendment (2026-12-29, CCR-EL-613): Node is called with shared objects in every second case

> Change: CCR-EL-613 (T-P6-313). The status does not change.

The amendment of CCR-EL-284 withdrew shared references, since no runnable declaration can observe them within its contract. That is what the refusals are meant to ensure, and nothing tested it: a program that writes or compares an object and is accepted all the same gives a wrong model, and with inputs whose objects are all apart no case can differ. So the withdrawal of shared references is taken back, in another form. The request stays a tree, since the model has no identity to be told of, and the Node call makes the equal objects of the arguments one object in every second case (EL-COMP-009 §8.7). An argument that a declaration writes stays unshared, as its precondition says. Function-typed inputs stay withdrawn.

## Amendment (2026-12-29, CCR-EL-610): a parameter that is a function gets a function made from the request

> Change: CCR-EL-610 (T-P6-610). The status does not change.

The amendment of CCR-EL-284 left a form for function values to "the first declaration that needs one". The programs of the generality set have such declarations, and the differential run compared none of them. The form is not a new one: the request holds three answers and a text as an ordinary value, so the generators, the codec and the shrinker are unchanged, and only the entry and the Node call make a function of it (EL-COMP-009 §8.7). One number of the text and all the arguments picks the answer, so no part of a call is left out, and no two calls with other arguments share their answer in every case; a table with a row for each argument, which was tried first, saw only the part that its rows named. A function in a record, a list or an answer stays without a form.
