---
id: T-P4-13
title: "DRT: detect translation defects that only turn answers into model failures (outside-only mutants)"
phase: P4
lane: drt
status: in-progress
owner: wf9-impl-T-P4-13
claimed_at: 2026-11-30T02:53:30Z
size: M
priority: normal
depends_on: [T-P4-07]
human_gate: null
touches:
  - "packages/drt/src/run.ts"
  - "packages/cli/src/commands/drt.ts"
  - "scripts/check-steps/80-drt-pr.mjs"
  - "scripts/drt-mutation.mjs"
  - "scripts/drt-mutation.d.mts"
  - ".reports/tsl/drt/**"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-249
---

# T-P4-13 — Outside-only translation defects

## Goal

A translator change that makes the Lean side answer `fail`/`none`/`div?` on inputs where it used to answer (and Node answers) fails the DRT gate, instead of passing silently as "outside the model".

## Why

Found by T-P4-07. EL-COMP-009 §8.1 counts outside cases without comparing them, so a defect whose only effect is a model failure is invisible: on the corpus, 18 of 290 seeded mutants are `outside-only` in `.reports/tsl/drt/mutation.json` — e.g. a negated union-tag test in `SimplifyPolicy.simplify` (every other variant then reaches `tsAs_… .getDM (failModel unsupported)`), `VisibleFields.unionFields` with one operand of `a === undefined || b === undefined` dropped, `FieldPathShape.isStrictPrefix` with `<` reversed (the index read past the end fails `unsupported`). Each changes the per-declaration outside counts of the deterministic PR report (the mutation report lists the before/after counts), and nothing else.

## Read first

- EL-COMP-009 §8.1, §8.6, §8.7; `.reports/tsl/drt/mutation.json` (`outsideOnly`)
- `scripts/drt-mutation.mjs` (the `outside-only` classification compares against the unmutated run)

## Deliverables

- a policy and its gate, e.g.: the PR report's per-declaration outside counts by reason are pinned (the committed `pr.json`), and the gate fails when a declaration's outside count RISES for a reason other than a documented model change (the report is deterministic for a seed and corpus, so drift is a signal, not noise); or: a `fail:unsupported` answer at a narrowing the translator emitted (`getDM (failModel unsupported)` after a tag test) is a divergence when Node answered
- the policy in EL-COMP-009 §8.1/§8.6 (CCR), and `drt-mutation.mjs` counting the newly caught mutants as killed

## Acceptance criteria

- [ ] every `outside-only` mutant of `node scripts/drt-mutation.mjs` is killed or argued equivalent
- [ ] the gate still passes on the unmodified corpus; a regeneration that legitimately changes outside counts has a documented way to re-pin them
- [ ] `pnpm check` exits 0

## Pitfalls

- Outside counts depend on the generators: re-pinning must be part of any generator change (T-P4-07 changed them).

## Out of scope

- `uncompared` declarations (`none:external`): modelling their externals (T-P2-26).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
