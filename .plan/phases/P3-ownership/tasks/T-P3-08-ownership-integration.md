---
id: T-P3-08
title: "Integrate ownership passes into extract, TSIR and the translator"
phase: P3
lane: front
status: claimed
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
