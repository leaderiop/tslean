---
id: T-P6-151
title: "EL-COMP-007 §6 states that exactness does not excuse a member an instance finds on its prototype"
phase: P6
lane: front
status: done
owner: wf151-impl-T-P6-151
claimed_at: 2026-12-24T23:09Z
size: S
priority: normal
depends_on: [T-P6-110, T-P6-141]
human_gate: null
touches:
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-382
---

# T-P6-151 — the widening rule of the spec and a class's prototype

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf147-impl-T-P6-141`. The spec file was held by the active T-P6-110.

## Goal
The *Widening* paragraph of EL-COMP-007 §6 describes the refusal T-P6-141 added.

## Why
The paragraph refuses a widening "unless the value is exact". Since T-P6-141 a class instance, exact or not, is refused `TSL-E305` when the missing optional field is a method or a get accessor of its class or of a base: JavaScript finds it on the prototype, and the translation fills it with `none`.

## Read first
- `inheritedOnWidening` in `packages/front/src/ownership/exact.ts`; the handoff of T-P6-141

## Instructions
1. State the rule in §6 beside the exactness condition, with a CCR-EL row in the change history.

## Acceptance criteria
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [x] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- Any code change.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T23:10Z · wf151-impl-T-P6-151 · in-progress → review
- Did: `spec/components/007-ownership-tier1.md` §6 (revision 1.40): a new paragraph *A member on the prototype*, after *Widening*, states the rule of `inheritedOnWidening`; `spec/README.md`: the CCR-EL-382 row. Text only.
- Acceptance:
  - `node spec/scripts/check-registries.mjs`, `check-links.mjs`, `check-ccr.mjs` → exit 0 each (final text).
  - `npx vitest run` of `instance-into-optional-member`, `ownership-realm`, `ownership-corpus` (`packages/front/test`; the last two name EL-COMP-007) → 183 passed (final text).
  - `pnpm check`: deferred to the sentinel (§9.2), unticked.
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-151` → exit 0 each; the ten static check-steps of §9.2 rule 3 (`TSL_PARTIAL_OK=1`) → exit 0. These ran on 6b0501b7b, before one sentence of the paragraph was shortened.
- Tree: base 84f76f178 (the claim commit).
- Baseline-only: not measured (no full check).
- Probes: no guard or branch changed, so no mutants. A throwaway extraction confirms the paragraph: `new C()` into the record with `inner?` refused `TSL-E305`; into one with an optional field the class lacks, extracted; `{ ...new C() }` extracted. It also showed that `//@ exact <param>` excuses no widening at all (it admits reflective reads only, as §6 says), so the paragraph does not mention it.
- Regenerated artifacts: unchanged; no generator reads `spec/`, so none was run.
- Flakes: none.
- Evidence: this entry.
- Deviations: the worktree has no `.lake` copy: nothing here runs Lean.
- Open: none.
- Next: `spec/README.md` is shared with T-P6-109 (CCR-EL-381) through the append-only Change History cell: the second to merge keeps both rows and re-bumps the revision.

### 2026-12-24T23:12Z · wf151-rev-T-P6-151 · review → done
- Verdict: approved; merged under §9.2. Diff inside touches, tracker diff empty, no code change. The deviation (no `.lake` copy) is accepted; the reviewer copied it for the gate.
- Acceptance, run by the reviewer: `check-registries`, `check-links`, `check-ccr` → exit 0 each. `pnpm check`: deferred to the sentinel (§9.2).
- Probes (throwaway extraction, each sentence of the paragraph): its example refused `TSL-E305` with the prototype message; an exact instance whose class lacks the member, and one with only a static member of the name, extracted; the same two from a parameter (not exact) refused by the own-key rule; `{ ...new C() }` extracted, `{ ...c }` of a parameter refused by the own-key rule. The flow positions and depths are the rows of `instance-into-optional-member.test.ts`.
- Mutations: the refusal removed, and methods not noted → the paragraph's example is extracted (2/2 change the probe); the CCR citation removed from 007, and the register row removed → `check-ccr` exit 1 (2/2).
- Pre-merge gate (base 84f76f178, still `main`; no rebase needed): no package touched, so no package suite. `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-151` → exit 0 each; the ten static check-steps of §9.2 rule 3 → exit 3 (their pass). `npx vitest run` of the 8 files the wave names plus `instance-into-optional-member`, `ownership-realm`, `ownership-corpus`, `elaboration-depth-spec`, `check-dod-table` → exit 0, 13 files, 508 passed.
- Regenerated artifacts (R4): none listed.
- Baseline-only: not measured (no full check).
- Flakes: none.
