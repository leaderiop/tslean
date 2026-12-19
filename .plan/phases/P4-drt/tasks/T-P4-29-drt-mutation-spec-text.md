---
id: T-P4-29
title: "EL-COMP-009 §8.7 and EL-BEH-006 state the DRT mutation run's nightly escalation and the declaration-level `uncompared`"
phase: P4
lane: drt
status: claimed
owner: wf118-impl-T-P4-29
claimed_at: 2026-12-19T04:01:02Z
size: S
priority: normal
depends_on: [T-P4-28, T-P6-63]
human_gate: null
touches:
  - "spec/components/009-drt-encoding.md"
  - "spec/behaviors/006-p4-drt.md"
  - "spec/README.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-349
---

# T-P4-29 — The spec states the DRT mutation run's nightly escalation and the declaration-level `uncompared`

> **Status:** `todo` · **Size:** S · **Lane:** drt · **Priority:** normal
> **Depends on:** T-P4-28 (the code), T-P6-63 (holds both spec files)
> **Filed by:** T-P4-28 (wf96-impl-T-P4-28). T-P4-28 changes `scripts/drt-mutation.mjs`; the two spec files that describe it were held by T-P6-63 (claimed) when T-P4-28 resumed, so T-P4-28 could not edit them (PROTOCOL §6.3(c)).

## Goal
The normative text of the harness mutation check matches `scripts/drt-mutation.mjs` after T-P4-28.

## Why
T-P4-28 changed two rules of the mutation run that EL-COMP-009 §8.7 and EL-BEH-006 state:
1. **Nightly escalation.** A mutant that survives the PR profile (§8.6) is run again under the nightly profile (same seed, the case stream extended to the nightly count), against an unmutated nightly run of the same modules. A kill there records `profile: "nightly"` with the PR result, and the totals count `killedNightly`. A registered equivalence is escalated too, so a claim the nightly run refutes fails the run. TSL-S3 is the nightly configuration (KPI-GATES P4 row 1). The spec still says the run "runs the PR profile" and EL-BEH-006 says it "measures that the PR profile catches".
2. **`uncompared` for translator mutants is judged per declaration.** A translator mutant is `uncompared` when no case of its declaration, or of any corpus declaration whose body names it (transitively, by whole-word match), is compared in the unmutated run. The spec defines `uncompared` over "the modules that can reach it".

## Read first
- `scripts/drt-mutation.mjs` after T-P4-28: the escalation in `main()`, `declarationReachers`, the `uncompared` judgement, and the header comment.
- `spec/components/009-drt-encoding.md` §8.7 (the paragraph starting "`node scripts/drt-mutation.mjs` measures whether the gate catches").
- `spec/behaviors/006-p4-drt.md`, the paragraph starting "`scripts/drt-mutation.mjs` measures that the PR profile catches".
- T-P4-28's handoff log.

## Deliverables
- EL-COMP-009 §8.7: the run, its escalation to the nightly profile, the `killed` record (`profile`), the `uncompared` definition at the declaration level for translator mutants (module level unchanged for model mutants), and the escalation of registered equivalences.
- EL-BEH-006: the same, in one or two sentences.
- `spec/README.md`: a CCR-EL row (reserved at claim), cited in the Change History of both spec docs.

## Instructions
1. Claim with a reserved CCR-EL (PROTOCOL §8).
2. Edit the two paragraphs; describe what the code does, nothing new.
3. Run the spec gates.

## Acceptance criteria
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [ ] The text matches `scripts/drt-mutation.mjs` (reviewer reads both)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- Don't change the score formula or the statuses; T-P4-28 did not.

## Out of scope
- Any change to `scripts/drt-mutation.mjs`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16 wf96-impl-T-P4-28: filed
- Filed from T-P4-28: the spec files are held by T-P6-63 (PROTOCOL §6.3(c), option "file a follow-up task that depends on both").
