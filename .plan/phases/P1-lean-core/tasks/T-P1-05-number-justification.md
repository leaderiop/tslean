---
id: T-P1-05
title: "Number-model justification and boundary evidence (TCB note)"
phase: P1
lane: lean
status: review
owner: omp-lean-p1-06
claimed_at: 2026-09-27T05:40:12Z
size: S
priority: normal
depends_on: [T-P1-04]
human_gate: null
touches:
  - "spec/components/006-jsnum-semantics.md"
  - "spec/README.md"
  - ".reports/tsl/jsnum/**"
  - "scripts/grids/num-boundary.mjs"
  - "scripts/gen-lean-grids.mjs"
kpis: []
adrs: [ADR-EL-008]
evidence: [EV-17]
ccr: CCR-EL-105
---

# T-P1-05 — Number-model justification and boundary evidence (TCB note)

> **Status:** `todo` · **Size:** S · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-04](T-P1-04-jsnum-impl-grid.md)
> **Unblocks:** [T-P1-EXIT](T-P1-EXIT-p1-exit.md)

## Goal

The JsNum spec has a 'Justification & trust' section with the IEEE-754 exactness argument written out, the boundary grid results attached as evidence, and the premise stated as a declared TCB assumption that every report carries.

## Why

The safe-integer exactness lemma can't be proved in Lean (there's no IEEE kernel model), and Z3 couldn't prove it within 90 s (EV-17). The honest route is a written argument, targeted evidence, and an explicit assumption (R-15).

## Read first

- [EV-17](../../../../.research/evidence/EVIDENCE-LOG.md)
- ECMA-262 §6.1.6.1
- IEEE-754-2019 §4.3 (rounding of exactly representable results)

## Deliverables

- the justification section (≈ 1 page)
- `.reports/tsl/jsnum/boundary-grid.json` (the Node results at ±2^53, ±(2^53−1), 2^52±1, …)
- a CCR row

## Instructions

1. State the lemma precisely: for integers a, b with |a|, |b|, |a∘b| ≤ 2^53 and ∘ ∈ {+, −, ×}, `fl(a ∘ b) = a ∘ b`.
2. Give the proof sketch: exact representability + correctly rounded operations.

## Acceptance criteria

- [ ] spec gates exit 0
- [ ] the boundary grid JSON is regenerated deterministically by `node scripts/gen-lean-grids.mjs --area num-boundary`
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't turn this into a Lean `axiom`.

## Out of scope

- An IEEE formalization in Lean (P8 research, if ever)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T06:05Z · omp-lean-p1-06 · in-progress → review
- Did: `spec/components/006-jsnum-semantics.md` §8 rewritten as "Justification and trust" (rev 1.1, CCR-EL-105): the exactness lemma stated precisely (`|a|, |b|, |a∘b| ≤ 2^53 ∧ ∘ ∈ {+,−,×} ⇒ fl(a∘b) = a∘b`), the three-step proof sketch (operand representability, IEEE-754-2019 §4.3 correct rounding, result representability), the sharpness note (`2^53+1` not representable), the explicit TCB declaration (risk R-15; every relying report carries the safe-integer premise as ASSUMED; division/remainder/bitwise rows explicitly out of the assumption's scope), the boundary-evidence section (363 Node rows: 187/187 IEEE-domain rows exact, 127 model-ok rows exact, 40 deliberate-conservatism rows), and the two T-P1-04 grid-caught defects (infinity÷int sign rule; NaN-first min/max) kept as regression-guard evidence; `.reports/tsl/jsnum/boundary-grid.json` (363 rows, canonical sorted-key JSON, Node results with BigInt exact math); `scripts/grids/num-boundary.mjs` (generator: Lean guards + `emitJson()`); `scripts/gen-lean-grids.mjs` gained `--area <slug>` flag parsing and the `emitJson()` write/check contract; `lean/TsLean/Tests/GridNumBoundary.lean` (363 guards) + `lean/TsLean/Tests.lean` import; `spec/README.md` Change History 1.108.
- Acceptance: `node spec/scripts/check-registries.mjs` → "5 registries OK"; `check-links.mjs` → "118 active links OK"; `check-ccr.mjs` → "103 registered, 103 cited, coverage OK" (all exit 0); `node scripts/gen-lean-grids.mjs --area num-boundary` → regenerates JSON + 363-guard Lean grid, double-run byte-identical (JSON md5 2e47dc6a4bb65d477894d953a44fc575); `pnpm check` → exit 0 (plan lint 147 tasks, fixture types, determinism, grid currency, lake builds green, axiom audit clean, vitest 56 files/293 tests, package typecheck); no `axiom`/`sorry`/`admit`/`native_decide` introduced — the justification is prose and JSON evidence only (pitfall respected).
- Evidence: commit 9be3d8e on tsl/T-P1-05-number-justification; boundary JSON at `.reports/tsl/jsnum/boundary-grid.json` (counts: total 363, modelOk 127, modelFail 236, ieeeDomainRows 187 = ieeeDomainNodeExact, soundRows 363, conservativeRows 40); EV-17, R-15 (`.plan/RISKS.md`).
- Open: none.
- Next: T-P1-EXIT can cite §8 as the R-15 mitigation; the ASSUMED classification feeds the tsl-report/0 claim levels (T-PS-07).
