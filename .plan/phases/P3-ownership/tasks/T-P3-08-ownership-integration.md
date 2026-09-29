---
id: T-P3-08
title: "Integrate ownership passes into extract, TSIR and the translator"
phase: P3
lane: front
status: in-progress
owner: omp-front-p308
claimed_at: 2026-09-29T19:30:00Z
size: M
priority: normal
depends_on: [T-P3-02, T-P3-03, T-P3-04, T-P3-05, T-P3-06, T-PS-02, T-P0-38, T-P0-39, T-P0-40, T-P0-41, T-P0-42, T-P0-43]
human_gate: null
touches:
  - "packages/front/src/extract.ts"
  - "packages/tsir/src/schema.ts"
  - "spec/components/005-tsir-v0.md"
  - "packages/translate/src/funs.ts"
  - "packages/front/test/ownership-integration.test.ts"
  - "fixtures/golden/tsir/**"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/ownership/integrate.ts"
  - "packages/front/src/trust.ts"
  - "packages/front/test/effects-trust.test.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/fixtures/ownership-exact/**"
  - "packages/front/test/fixtures/ownership-integration/**"
  - "packages/translate/src/**"
  - "packages/translate/test/**"
  - "packages/tsir/test/**"
  - "lean/TsLeanCorpus/**"
  - ".plan/DECISIONS-NEEDED.md"
  - ".plan/phases/P3-ownership/tasks/T-P3-11-*.md"
  - ".plan/phases/P3-ownership/tasks/T-P3-12-*.md"
kpis: []
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-152
---

# T-P3-08 — Integrate ownership passes into extract, TSIR and the translator

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-02](T-P3-02-local-mutation.md), [T-P3-03](T-P3-03-identity-rule.md), [T-P3-04](T-P3-04-exactness.md), [T-P3-05](T-P3-05-backward-functions.md), [T-P3-06](T-P3-06-callbacks-realm.md), [T-PS-02](../../PS-smt/tasks/T-PS-02-spec-annotations.md)
> **Unblocks:** [T-P3-07](T-P3-07-ownership-corpus.md), [T-P5-03b](../../P5-adapters/tasks/T-P5-03b-effect-translate.md)

## Goal

`extractProgram` runs every P3 pass, so refusals appear in `ts-lean extract/verify` and the census. TSIR gains `OwnershipFacts` (a minor schema bump `tsir/0.1`, spec updated), and the translator uses the facts (backward functions, `let mut` locals).

## Why

Review B12: the passes existed only in unit tests. The CLI would still accept object `===`, live iteration and non-exact reflection, and the P3-EXIT sample could never contain a TSL-E3xx code.

## Read first

- the P3 pass modules
- `spec/components/005-tsir-v0.md` version policy

## Deliverables

- the integration + schema bump + regenerated TSIR goldens + tests

## Instructions

1. Re-run the census and record how many declarations moved to E3xx refusals.

## Acceptance criteria

- [ ] `pnpm ts-lean extract` on the ownership corpus reports the expected E3xx codes
- [ ] TSIR goldens regenerated and deterministic
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29 · omp-reviewer · scope note (T-P0-30 landed part of this task)
- Already wired in `packages/front/src/lower/expr.ts` by T-P0-30 (CCR-EL-146): **R-Identity for `===`/`!==`** through `checkIdentityEquality` (TSL-E303; the reviewer also closed an under-refusal: an `option` operand is no longer a nullness side, only a literal `undefined`/`null` operand is) and the **write half of R-Capture for block-bodied lambdas** (TSL-E302 for an assignment to a captured local or a write through a captured object, TSL-E230 for the lambda's own parameter). Still yours: the `Map`/`Set` key and `includes`/`indexOf` halves of R-Identity (TSL-E304), the ownership facts in TSIR, the backward functions. The READ half of R-Capture (a closure over a local the enclosing function reassigns later) is [T-P0-34](../../P0-front-end/tasks/T-P0-34-capture-read-after-write.md), and strict equality on option operands is [T-P0-35](../../P0-front-end/tasks/T-P0-35-strict-equality-option-operands.md); do not re-implement either here.

### 2026-09-29T20:10Z · omp-front-p308 · claimed → blocked (STOP: wiring R-Exact refuses a merged proof subject)
- Did: claimed (CCR-EL-152 reserved), worktree `../tsl-T-P3-08`, branch `tsl/T-P3-08-ownership-integration`. Ran every P3 pass (`analyzeLocalMutation`, `analyzeParamOwnership` with the registry, `analyzeExactness`) over the extracted `fixtures/apps` program (probe in the session scratchpad, nothing committed). Local/param passes: 0 violations, 0 pending params, 0 backward functions (the lowering's TSL-E313/E314 already refuse every in-place write they would see). Exactness: TSL-E305 on 6 extracted declarations.
- Finding: `simplify-policy#simplify` spreads `rule`, an element of the exported function's parameter (`{ ...rule, condition: simplify(rule.condition) }`). Spec 007 §6 lists object spread as a reflective operation and T-P3-04's analysis never treats a parameter-derived value as exact, so faithful wiring refuses it (TSL-E305). The refusal is not spurious: Node, `rule = Object.create({ effect: "Deny" }, { condition: … })` (a well-typed `PolicyRule`), `simplify(Rules[rule]).rules[0].effect` is `undefined` in JS while the model keeps `"Deny"` (spread copies own enumerable properties only). Merged theorems whose subject is `simplify` (proof/TsLeanProofs/SimplifyPolicy.lean, 25 of its 31): simplify_hasPermission, simplify_hasRole, simplify_not_eq, simplify_labeled_eq, simplify_obliged_eq, simplify_rules_eq, simplify_allOf_eq, simplify_anyOf_eq, simplify_total, simplify_not_of, simplify_labeled_of, simplify_obliged_of, simplify_allOf_of, simplify_anyOf_of, mapM_simplify_fixed, simplify_rules_preserves, simplify_leaf_smoke, simplify_role_smoke, simplify_allof_singleton, simplify_flat_allof, simplify_allof_flattens_nested, simplify_allof_different_strategy_kept, simplify_allof_keeps_anyof_child, simplify_anyof_singleton, simplify_allof_empty (unaffected: flattenOneAllOf_eq, flattenOneAnyOf_eq, mapM_pure, flattenAllOf_eq, flattenAnyOf_eq, flattenOneAllOf_absorbs).
- Also refused, no proof: `payment-service#withStoredReceipt` (`{ ...state, payments }`, same witness: an inherited `charges` becomes `undefined`).
- Over-refusals of the merged analysis (fixable soundly here, would NOT be refused): `policy-field-options#hasRole`, `policy-history-options#hasActed`, `policy-relationship-signature#hasRelationship`/`#hasSignature` (40 theorems in three proof files). Their spread bases are a same-program call (`fieldsKey(options?.fields)`, `depthKey(…)`) whose every return is an object literal, or a conditional of two literals; exact.ts blames the locals inside the base expression. Needs: conditional arms, and a greatest fixpoint over same-program functions whose every return is an exact origin.
- Holes of the merged analysis to close when wired: a spread base / reflected value with an unknown origin but no local reference (`{ ...ext(), x }`, `Object.keys(f())`) is accepted silently; `JSON.stringify` is checked shallowly (a literal local holding a parameter passes).
- Decision needed (not an implementer's): (a) accept losing the 25 theorems (simplify refused, E305); (b) a normative change admitting spread over a non-exact first-position base under a new realm assumption ("data values are ordinary objects: declared properties are own, enumerable data properties"; spec 007 §6/§10 lists the five assumptions verbatim, ADR-EL-012); (c) change the fixture or an `//@ exact` boundary that reaches `rule` (the declared boundary covers a function's own parameters only). Everything else in this task (the local/param/capture wiring, OwnershipFacts in TSIR, the translator side) changes no corpus declaration and can proceed once this is decided.
