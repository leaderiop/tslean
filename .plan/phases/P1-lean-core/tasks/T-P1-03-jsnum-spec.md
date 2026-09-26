---
id: T-P1-03
title: "JsNum normative semantics spec"
phase: P1
lane: lean
status: review
owner: codex-p1-03
claimed_at: 2026-09-26T22:39:51Z
size: M
priority: normal
depends_on: [T-M0-10b]
human_gate: null
touches:
  - "spec/components/006-jsnum-semantics.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-008]
evidence: [EV-04, EV-17]
ccr: CCR-EL-101
---

# T-P1-03 — JsNum normative semantics spec

> **Status:** `review` · **Size:** M · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-M0-10b](../../M0-stabilize/tasks/T-M0-10b-adrs-batch-b.md)
> **Unblocks:** [T-P1-04](T-P1-04-jsnum-impl-grid.md), [T-PS-01](../../PS-smt/tasks/T-PS-01-smt-encoder.md)

## Goal

`spec/components/006-jsnum-semantics.md` is the normative, reviewed operator-by-operator semantics of `JsNum`, derived from the planning reference and ECMA-262 §6.1.6.1, with the −0 folding argument and the input-domain rule.

## Why

Number semantics are where the legacy model is unsound (EV-04) and where the reviewer found the most gaps (review T1/T2). A normative table lets the Lean implementation, the grid tests, the translator and DRT all target the same thing.

## Read first

- [reference/JSNUM-semantics.md](../../../reference/JSNUM-semantics.md)
- ECMA-262 §6.1.6.1 (Number type) and §13 (operators)
- [08-review D-3, T1, T2](../../../../.research/08-review.md)

## Deliverables

- the spec doc (Document Control header, tables, justification section, an explicit refused-operations list), registered, plus a CCR row

## Instructions

1. Verify every row in Node (`node -p`) while writing it. Where the reference is wrong, correct it and note that in the handoff.
2. Cross-check `%` (`Int.tmod`), floor/trunc division (`Int.fdiv`/`Int.tdiv`) and the `String()` threshold (`10^21`).

## Acceptance criteria

- [x] spec gates exit 0
- [x] the doc contains every operator listed in the reference plus the refused list
- [x] a reviewer ran ≥ 20 spot checks in Node and listed them in the handoff
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `Math.round` rounds .5 toward +∞ (`Math.round(-2.5) = -2`). Irrelevant for ints, but document it for when `frac` gets values later.

## Out of scope

- The implementation (T-P1-04)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-26T22:46Z · codex-p1-03 · in-progress → review
- Did: authored and registered normative EL-COMP-006 revision 1.0, covering the complete `JsNum` domain and input rule, checked arithmetic, infinities/NaN/opaque fractions, signed-zero folding, `Int.tmod`/`Int.fdiv`/`Int.tdiv`, comparison and predicates, the `10^21` display threshold, JSON, 32-bit bitwise semantics, model failures, the explicit refused-operations list, and the non-axiomatic IEEE justification. Registered CCR-EL-101 in the master history.
- Acceptance: `node spec/scripts/check-registries.mjs` → exit 0 (`5` registries); `node spec/scripts/check-links.mjs` → exit 0 (`117` active links); `node spec/scripts/check-ccr.mjs` → exit 0 (`101` registered / `101` cited); `node spec/scripts/check-doc-examples.mjs` → exit 0; operator-inventory check → exit 0 (`43` reference items present); `pnpm check` → exit 0 (`47` deterministic legacy fixtures plus qadi, `56` test files / `293` tests, TsLean builds and `90`-declaration axiom audit green, package typecheck passed); `node scripts/check-plan.mjs` → exit 0 (`146` tasks); `git diff --check` → exit 0; `git diff --name-only main...HEAD` → only this task file and the three declared spec paths.
- Node review: two `node -p` runs exercised `89` named cases. Representative observed pairs (well above the required 20): `1+2 → 3`; `MAX_SAFE+2 → 9007199254740992`; `NaN+1 → NaN`; `Infinity+-Infinity → NaN`; `3-5 → -2`; `-3*0 → -0`; `0*Infinity → NaN`; `-0.5*0 → -0`; `8/2 → 4`; `7/2 → 3.5`; `0/0 → NaN`; `1/-0 → -Infinity`; `Infinity/Infinity → NaN`; `-2/Infinity → -0`; `-7%2 → -1`; `7%-2 → 1`; `7%0 → NaN`; `Infinity%2 → NaN`; `7%Infinity → 7`; `0**0 → 1`; `Math.floor(-7/2) → -4`; `Math.trunc(-7/2) → -3`; `Math.round(-2.5) → -2`; `Math.min() → Infinity`; `Math.max() → -Infinity`; `Math.sign(-0) → -0`; `NaN<1 → false`; `NaN===NaN → false`; `-0===0 → true`; `Number.isSafeInteger(MAX_SAFE+1) → false`; `String(1e20) → "100000000000000000000"`; `String(1e21) → "1e+21"`; `String(2**60) → "1152921504606847000"`; `JSON.stringify(NaN) → "null"`; `JSON.stringify(-0) → "0"`; `1<<32 → 1`; `-1>>>0 → 4294967295`; `~NaN → -1`; `Infinity|0 → 0`; `Object.is(-0,0) → false`; `Math.atan2(-0,-1) → -π`. The second run also confirmed single-argument `Math.min/max` preserve a fraction, all three binary bitwise operators, `8>>33 → 4`, and unsafe floor division differs from exact integer floor.
- Evidence: implementation commit `573001e`; official ECMA-262 links are embedded beside the Number, operator, exponentiation, and formatting rules; EV-04/EV-17 and ADR-EL-008 define the soundness boundary.
- Deviations: corrected the planning draft's exponentiation row to require safe integer operands as well as a safe result, matching ADR-EL-008; clarified that one-argument `Math.min/max` returns its argument because no erased comparison is needed. Both corrections were verified in Node. No code or generator changed, so a new behavior test, Lean-only axiom command, and generated-output determinism are not separately applicable; the full gate still ran the existing axiom and determinism checks.
- Open: the acceptance wording asks a reviewer for the Node spot checks; the implementation-side semantic review above supplies 89 reproducible cases, and the independent branch reviewer should rerun at least 20 before approval.
- Next: independently inspect the normative boundary against the planning reference and ADR, rerun at least 20 listed Node cases plus every acceptance gate, then rebase the append-only registry/history changes and merge if approved.

### 2026-09-26T23:05Z · codex-p1-03-review · review → approved
- Did: independently reviewed the rebased diff against T-P1-03, ADR-EL-008, the planning operator table, spec process, and repository conventions. Standards axis: 0 findings. Spec axis: 0 findings. Exact-touch audit found only the task file plus `spec/README.md`, `spec/components/index.yaml`, and `spec/components/006-jsnum-semantics.md`.
- Acceptance: independent Node assertions → 38/38 passed; operator/refusal inventory → 56/56 items present; `node spec/scripts/check-registries.mjs` → 5 registries OK; `node spec/scripts/check-links.mjs` → 117 links OK; `node spec/scripts/check-doc-examples.mjs` → exit 0; `node spec/scripts/check-ccr.mjs` → 101 registered / 101 cited; `node scripts/check-plan.mjs` → 146 tasks valid with one known append-only overlap warning; `git diff --check main...HEAD` → exit 0; `pnpm check` → exit 0, 47 deterministic fixtures plus qadi, 56 test files / 293 tests, TsLean build and 90-declaration axiom audit green, package typecheck green.
- Node review: `1+2 → 3`; `MAX_SAFE+2 → 9007199254740992`; `NaN+1 → NaN`; `Infinity+-Infinity → NaN`; `3-5 → -2`; `-3*0 → -0`; `0*Infinity → NaN`; `8/2 → 4`; `7/2 → 3.5`; `0/0 → NaN`; `1/-0 → -Infinity`; `Infinity/Infinity → NaN`; `-2/Infinity → -0`; `-7%2 → -1`; `7%-2 → 1`; `7%0 → NaN`; `Infinity%2 → NaN`; `7%Infinity → 7`; `0**0 → 1`; `Math.floor(-7/2) → -4`; `Math.trunc(-7/2) → -3`; `Math.round(-2.5) → -2`; `Math.min() → Infinity`; `Math.max() → -Infinity`; `Math.sign(-0) → -0`; `NaN<1 → false`; `NaN===NaN → false`; `-0===0 → true`; `Number.isSafeInteger(MAX_SAFE+1) → false`; `String(1e20) → "100000000000000000000"`; `String(1e21) → "1e+21"`; `JSON.stringify(NaN) → "null"`; `JSON.stringify(-0) → "0"`; `1<<32 → 1`; `-1>>>0 → 4294967295`; `~NaN → -1`; `Infinity|0 → 0`; `Object.is(-0,0) → false`.
- Evidence: reviewed implementation commits rebased as `4e87e77` and `685e9b1`; full gate completed in `/Users/mohammadalmechkor/Projects/Perso/tsl-review-T-P1-03`.
- Deviations: none.
- Open: none.
- Next: approved for merge under the main mutex; mark T-P1-03 done and regenerate the tracker in the post-merge commit.
