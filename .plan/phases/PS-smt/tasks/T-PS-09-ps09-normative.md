---
id: T-PS-09
title: "Normative layer for ADR-EL-015"
phase: PS
lane: evidence
status: done
owner: wf14-impl-T-PS-09
claimed_at: "2026-11-30T09:42:48Z"
size: S
priority: normal
depends_on: [T-PS-07]
human_gate: null
touches:
  - "spec/behaviors/*.md"
  - "spec/behaviors/index.yaml"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-255
---

# T-PS-09 — Normative layer for ADR-EL-015

> **Status:** `todo` · **Size:** S · **Lane:** evidence · **Priority:** normal
> **Depends on:** [T-PS-07](T-PS-07-claim-levels.md)
> **Unblocks:** [T-PS-EXIT](T-PS-EXIT-ps-exit.md)

## Goal

ADR-EL-015 have landed BEH-EL behaviour entries, INV-EL invariants naming their enforcing gate, @REQ-EL scenarios where user-visible, and traceability rows. That's the precondition for Accepted (harness CC-P3).

## Why

Review I6: without the normative layer, flipping the ADR violates the repo's change-control rules.

## Read first

- `.harness/20-appendices/templates.md` T-3, T-4, T-5, T-11
- `spec/traceability.md`

## Deliverables

- the entries + scenarios + a CCR row

## Instructions

1. Allocate ids contiguously from the current high-water mark.

## Acceptance criteria

- [x] spec gates exit 0
- [x] each listed ADR has ≥ 1 BEH, ≥ 1 INV and a traceability row
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied (the reviewer's full run on the rebased tree 9f32d461: exit 0, baseline-only; see the last handoff entry)

## Pitfalls

- —

## Out of scope

- The ADR flip (the phase exit)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-11-30T11:40Z · wf14-impl-T-PS-09 · in-progress → review
- Did: normative layer for ADR-EL-015, ids contiguous from the high-water mark (BEH-EL-009, INV-EL-010, EL-BEH-002, CCR max 254 → reserved CCR-EL-255 in the claim commit). New `spec/behaviors/003-claim-levels.md` (EL-BEH-003): BEH-EL-010 (exactly five claim levels with their parameters, judged only by `packages/cli/src/claims.ts`; non-claims carry a reason; verify/analyze/report refuse to write a document `claimInvariants` rejects), BEH-EL-011 (Z3 untrusted: REFUTED only after a confirming replay on real TS, the Lean oracle asked but never changing the level, `unsat` at most BOUNDED(N), timeout/unknown/unsupported/unhonoured bound stays `unknown`), BEH-EL-012 (PROVEN only from a kernel-checked theorem on {propext, Classical.choice, Quot.sound}; never from Z3, DRT or an assumption; `fidelity-refuted` boundary). `spec/behaviors/index.yaml` gains EL-BEH-003. `spec/invariants.md` rev 1.8: INV-EL-011 (every recorded level re-derivable from its evidence; enforced by check-step 90 + claims/verify/report tests + REQ-EL-012 BDD-S41/S43/S45) and INV-EL-012 (a solver answer never stronger than its replay and its bound; replay-rules/analyze/claims tests + step 90). `spec/traceability.md` rev 1.4: §1 three behavior rows, §2 two invariant rows, §3 the ADR-EL-015 row, §4 four test-file rows. `spec/README.md` rev 1.256: the CCR-EL-255 entry (cited also in EL-BEH-003, EL-INV and EL-RTM change histories). Every cited source symbol, test and gate was checked to exist on the branch (e.g. `validateReport`→`claimInvariants` in verify.ts:644/722, analyze.ts:1112, report.ts:158). ADR-EL-015 stays Proposed (its flip is T-PS-EXIT).
- Acceptance:
  - spec gates: `node spec/scripts/check-registries.mjs` → exit 0 (5 registries OK); `node spec/scripts/check-links.mjs` → exit 0 (192 links); `node spec/scripts/check-ccr.mjs` → exit 0 (252 registered, 252 cited); also check-contracts, check-doc-examples, check-dod-table, check-subset-rules → exit 0; `node scripts/check-harness.mjs` → exit 0. The two new invariant anchors were checked by a slug script (check-links does not resolve anchors: a broken anchor still passes it, so I verified them separately) → both resolve.
  - ADR-EL-015 has BEH-EL-010..012, INV-EL-011/012, and the §3 traceability row `ADR-EL-015 | … | INV-EL-011, INV-EL-012` → `grep -n "ADR-EL-015" spec/traceability.md` shows the row.
  - `pnpm check` (detached, the branch at 2430f762) → exit 1; the only failures are the 3 known evaluate-decision.differential KNOWN-FAILURE tests plus 9 load-timeout failures in 5 files under load avg up to 221 (`cat /proc/loadavg` mid-run: 221.89 151.04 83.48): analyze-lean-replay.test.ts (2), oracle-build.test.ts (2, known load flake), nested-option.test.ts (2, `LeanToolchainTimeout: lake did not finish within 200000 ms`), switch-default-only.test.ts (2), scale-sweep.test.ts (1, 31596 ms vs 20 s). Every check-step (10..90, including 90-report-claims) is `ok`. Each failing file re-run alone once (§11.10): `npx vitest run <file>` → exit 0 for all five (33/33, 22/22, 14/14, 18/18, 32/32), load 55→26 (first 55.33 56.15 73.29, last 26.14 39.60 60.23). The diff is spec-only and none of these tests read spec/.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` → exit 0 (547 tasks valid, 1 warning: stale tracker on the branch, by design); `npx vitest run tests/check-plan.test.ts` (reads spec/README CCR reservations) → 188 passed. No generator's output can change (spec text only).
- Tree: 2430f762 (tree d9dfbd82) before this handoff commit; base 70852c5e (the claim commit).
- Baseline-only: yes, with load flakes that pass alone (above); the reviewer's full run decides.
- Probes: mutation of the gates against the new text: CCR-EL-255 → CCR-EL-299 in spec/README.md → check-ccr exit 1 ("cited but not in the register" + "registered but never cited"), restored → exit 0; a broken invariant anchor in 003-claim-levels.md → check-links still exit 0 (it does not check anchors; recorded, anchors verified by script instead).
- Regenerated artifacts: unchanged (none touched).
- Flakes: the five files above, all passed alone; load averages recorded.
- Evidence: commit 2430f762; full-check log in the worktree at .tmp/full-check.log (untracked).
- Deviations: 1. No new Gherkin scenario: `features/` is outside `touches`, and ADR-EL-015's user-visible contract already has @REQ-EL-012 scenarios (BDD-S41 PROVEN, BDD-S43 sorry → UNPROVEN, BDD-S45 no proof → no claim), which INV-EL-011 and EL-BEH-003 cite. The analyze-side levels (BOUNDED/REFUTED/unconfirmed/unknown) are enforced by the unit/CLI tests and check-step 90 named in INV-EL-012, not by a feature scenario. If the reviewer wants an `ts-lean analyze` scenario, it would be a follow-up task touching `features/` (not filed). 2. §7 says the implementer need not run the full check for a spec-only diff, but this task's acceptance asks for it, so one full run was made (policy cap 2; not repeated under load).
- Open: none.
- Next: T-PS-EXIT can flip ADR-EL-015 to Accepted (CC-P3 precondition met by this layer).


### 2026-11-30T10:40Z · wf14-rev-T-PS-09 · review → in-progress (changes requested)
- Reviewed: branch tsl/T-PS-09-ps09-normative at 70721de0 (base 70852c5e; main at 721318be), PROTOCOL §9 steps 1–4. The full gate was not run (§9 step 5 runs only when approving).
- Step 1 (diff, §7): only touches-listed files and the own task file changed; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Ids are contiguous (BEH-EL-010..012, INV-EL-011/012, EL-BEH-003, CCR-EL-255 reserved in the claim commit), and nothing else on main uses them. Every cited symbol, test, format and gate exists: the claims.ts judges, `theoremBoundaries`, `FIDELITY_REFUTED_BOUNDARY`, `claimInvariants` (verify.ts:644, analyze.ts:1112, report.ts:158), `queryEvidence`, `ReplayTarget`, check-step 90 → `scripts/check-report-claims.mjs`, the verify.test.ts sorryAx test (l.627), the analyze.test.ts replayStatus test (l.502), replay-rules.test.ts, and the smt-analyze/4, tsl-drt-report/1 and tsl-claims/0 formats. The new anchors match their headings (checked by hand, because check-links does not check anchors). The requirement text matches judgeSpec, judgeTheorem and headline.
- Step 2 (acceptance, re-run): check-registries → 0 (5 OK); check-links → 0 (192); check-ccr → 0 (252/252); check-harness → 0; check-doc-examples, check-dod-table, check-contracts, check-subset-rules → 0. Criterion "≥1 BEH, ≥1 INV, traceability row" → met. Criterion "Deliverables: entries + scenarios" and the Goal "@REQ-EL scenarios where user-visible" → NOT met (finding 1). `pnpm check`: the reviewer did not run it (bounce).
- Step 3 (mutations of the new text against the spec gates): killed: index.yaml entry removed (check-registries 1), the ADR link broken (check-links 1), CCR-EL-255 uncited outside README (check-ccr 1), the README register row removed (check-ccr 1). Survivors, all pre-existing gate gaps outside this task's touches: a duplicate `## INV-EL-010` heading, a traceability row naming a nonexistent BEH-EL-099, and a broken `#inv-el-012-…` anchor all leave every spec gate at 0.
- Step 4 (cheap gates): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (547 valid, 1 stale-tracker warning, expected on a branch); `npx vitest run tests/check-plan.test.ts` → 188 passed.
- Findings (fix, then back to review):
  - [ ] 1. (blocking: Deliverables, Goal, harness CC-P3/T-5, PROTOCOL §6 step 5) BEH-EL-011, and the analyze and report half of BEH-EL-010, have no @REQ-EL acceptance scenario. BDD-S41, S43 and S45 cover only `ts-lean verify` PROVEN/UNPROVEN, which is BEH-EL-012. Users see `ts-lean analyze`'s REFUTED, unconfirmed, BOUNDED(N) and unknown rows, and `ts-lean report`'s refusal of a forged level, through the CLI. CC-P3 accepts an ADR only when its behavior, invariant and scenario have landed. T-PS-EXIT's acceptance does not re-check that, so ADR-EL-015 would be flipped without its scenario. Deviation 1 names this gap, says "not filed", and so breaks §6 step 5 ("File it"). Fix with either (a) or (b):
    - (a) Amend touches (§6.3, after the §3.4 overlap check) with a new `features/ts_lean_analyze.feature` and steps file. Add @REQ-EL scenarios for at least these cases: a replay-confirmed counterexample is REFUTED; a counterexample the replay does not confirm is `unconfirmed`, never REFUTED or BOUNDED; an all-unsat spec is BOUNDED(N); a timeout or unknown answer stays `unknown`. Cite them from BEH-EL-011, INV-EL-012's Enforcement and traceability §2/§4.
    - (b) File a follow-up task as a plan commit on main under the lock, covering the analyze/report claim-level scenarios. Add it to T-PS-EXIT's `depends_on` so the flip waits for it. Name it in EL-BEH-003 (under BEH-EL-011 and in the closing paragraph) and in the handoff.
  - [ ] 2. (minor, accuracy) INV-EL-012 says "the Lean oracle's answer on a replay never changes the level", and BEH-EL-011 calls a TS/Lean disagreement "a translation-divergence finding". Both are imprecise. `judgeFidelity` (claims.ts:167-169) turns such a disagreement into the declaration's fidelity REFUTED (witness `smt-replay-oracle`); only the solver query's level stays unchanged. State that in both places.
  - [ ] 3. (handoff hygiene) The previous entry's timestamp (11:40Z) is later than this review (10:40Z). Use the real time. At re-review the reviewer runs the full check on the rebased tree, which also settles acceptance criterion 3 (the implementer's run exited 1).
- Baseline-only: n/a (no full run; changes requested).
- Load: `cat /proc/loadavg` → 21.73 32.72 54.29.

### 2026-11-30T10:40Z · wf14-impl-T-PS-09 · in-progress → review
- Fixes for the 10:40Z review (wf14-rev-T-PS-09):
  - [x] 1. Option (b). Filed **T-PS-24** "Acceptance scenarios for the analyze claim levels (BEH-EL-011) and the report refusal (BEH-EL-010)" as a plan commit on `main` under the lock (8588c7c3, owner line `wf14-impl-T-PS-09 filing …`, lock created and released by my script's trap; `node scripts/check-plan.mjs --write` then `--check-trackers` → exit 0, 548 tasks valid). T-PS-24 (`.plan/phases/PS-smt/tasks/T-PS-24-analyze-claim-scenarios.md`, depends on T-PS-09) requires @REQ-EL scenarios through the real CLI for: replay-confirmed counterexample → REFUTED; unconfirmed → `unconfirmed`, never REFUTED/BOUNDED; all-`unsat` → BOUNDED(N); timeout/`unknown` → `unknown`; the report refusal; plus a judgeSpec mutation that must fail a scenario. **T-PS-EXIT `depends_on` now includes T-PS-24** (same plan commit, with a handoff entry there), so ADR-EL-015 cannot flip before the scenarios land. Cited in EL-BEH-003 under BEH-EL-011 (a paragraph after the requirement block) and in the closing paragraph, in INV-EL-012 **Enforcement**, in the traceability §2 INV-EL-012 row, and in the CCR-EL-255 entry of spec/README.md. Option (a) was not taken: it needs a new REQ-EL id, a CLI-driven feature with Z3 fixtures and a deterministic timeout scenario, well beyond this S-sized spec task's touches; T-PS-24 is sized M for it.
  - [x] 2. BEH-EL-011 now says the oracle's answer SHALL NOT change the solver query's level, a TS/Lean disagreement SHALL make the declaration's fidelity REFUTED (witness source `smt-replay-oracle`, `judgeFidelity`, claims.ts:167-169), and an oracle harness failure leaves fidelity `untested` (claims.ts:174-175). INV-EL-012 says the same; the CCR-EL-255 README entry was corrected to match.
  - [x] 3. Timestamps: this entry uses UTC from `date -u`. The earlier "11:40Z" header was local time (+0100); the commit 70721de0 (now bd262c59 after the rebase) was made at 11:37 +0100 = 10:37Z, i.e. before the 10:40Z review. Left in place (append-only log), corrected here. Acceptance criterion 3 is unticked: my earlier full run exited 1 (load-timeout flakes that passed alone), so the reviewer's full run on the rebased tree decides it. I made no second full run: this change is spec text only and the cheap gates below cover it.
- Rebased onto `main` 8588c7c3 (the filing commit). Fix commit: 065474f1.
- Acceptance (re-run after the fix and the rebase):
  - spec gates: `node spec/scripts/check-registries.mjs` → exit 0 (5 registries OK); `node spec/scripts/check-links.mjs` → exit 0 (192 active links); `node spec/scripts/check-ccr.mjs` → exit 0 (252 registered, 252 cited); check-contracts, check-doc-examples, check-dod-table, check-subset-rules → exit 0; `node scripts/check-harness.mjs` → exit 0. Both INV-EL-011/012 anchors still match their headings (slug script → True, True).
  - ≥1 BEH, ≥1 INV, traceability row for ADR-EL-015 → unchanged, met.
  - `pnpm check` → open (see 3).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (548 tasks valid, 1 warning: stale tracker on the branch, by design); `npx vitest run tests/check-plan.test.ts` → 188 passed. No generator output can change.
- `git diff --stat main...HEAD` → only touches-listed spec files and this task file; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- Info finding (gate survivors: duplicate INV heading, nonexistent BEH-EL-099 in traceability, broken anchor): pre-existing, outside touches, not filed by me (not blocking per the review); left for a gate-hardening task.
- Load: `cat /proc/loadavg` → 20.37 26.95 47.96.
- Open: none. Next: T-PS-24 (todo, eligible once T-PS-09 is done).

### 2026-11-30T11:05Z · wf14-rev-T-PS-09 · review → done (approved)
- Re-reviewed: branch tsl/T-PS-09-ps09-normative at 9f32d461, already rebased onto main 8588c7c3 (no further rebase needed; main unchanged at review time). PROTOCOL §9 steps 1–5.
- Step 1 (diff, §7, findings): `git diff --stat main...HEAD` → only touches-listed spec files and this task file; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
  - [x] Finding 1: fixed by option (b). T-PS-24 exists on main (8588c7c3, a plan commit; its five scenarios, a judgeSpec mutation acceptance and a deterministic-timeout pitfall are listed), T-PS-EXIT `depends_on` includes T-PS-24 with its own handoff note, and the pointer is cited in BEH-EL-011, the EL-BEH-003 closing paragraph, INV-EL-012 Enforcement, the traceability §2 INV-EL-012 row and the CCR-EL-255 entry. Deviation 1 (option b instead of a) is accepted: the scenarios need features/ and fixtures outside this S-sized task's touches, and the T-PS-EXIT edge keeps CC-P3 from being bypassed.
  - [x] Finding 2: BEH-EL-011, INV-EL-012 and the README entry now match `judgeFidelity` (claims.ts:166-168: an oracle `diverge` → fidelity REFUTED, witness `smt-replay-oracle`; claims.ts:173-174: an oracle harness failure → `untested` with its reason, when no DRT divergence already refutes). Checked against the code.
  - [x] Finding 3: the correction note is accepted (deviation 3, append-only log); `git show -s --format=%ci` of the commits agrees with it.
  - Deviation 2 (criterion 3 unticked at review): resolved by this full run; ticked now.
  - Deviation 4 (rebase onto main for check-plan): fine.
- Step 2 (acceptance, re-run): check-registries → 0 (5 OK); check-links → 0 (192); check-ccr → 0 (252/252); check-contracts, check-doc-examples, check-dod-table, check-subset-rules → 0; `node scripts/check-harness.mjs` → 0. ADR-EL-015 → BEH-EL-010..012, INV-EL-011/012, traceability §3 row (l.70) → met. `pnpm check` → see step 5.
- Step 3 (mutations of the new text): killed: CCR-EL-255 → CCR-EL-XXX in the three non-README docs → check-ccr exit 1 ("registered but never cited"). Survivors (gate gaps, pre-existing, outside touches; info only, not blocking a spec-text task): removing the traceability §1 BEH-EL-011 row (all spec gates 0); renaming the T-PS-24 pointer to a nonexistent T-PS-99 in EL-BEH-003 (check-links and check-plan 0: plain-text task ids are not resolved). Earlier survivors (duplicate INV heading, nonexistent BEH-EL-099 in traceability, broken anchor) still stand.
- Step 4 (cheap gates): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (548 valid, 1 stale-tracker warning, by design on a branch); `npx vitest run tests/check-plan.test.ts` → 188 passed.
- Step 5: R4 → no regenerated artifacts listed or changed. Full `pnpm check` once, detached, in the worktree on 9f32d461 → exit 0, `run-check: all steps passed`; vitest 3 failed | 12081 passed (12084), the 3 failures being the KNOWN-FAILURE evaluate-decision.differential tests; no other failure, no re-run needed.
- Baseline-only: yes.
- Load: `cat /proc/loadavg` → 35.46 38.33 39.01.
- Open: none. Next: T-PS-24 (now eligible).
- Main moved before the merge (8588c7c3 → e0af9e57: T-TRK-37 in packages/cli/src/lean/toolchain.ts + oracle-build.test.ts, a T-CHK-47 task file); rebased onto e0af9e57 (no conflict). Per §9 "If main moved" (the new commits do not touch spec/ or this task's files): `pnpm typecheck:packages` → 0; `node scripts/check-plan.mjs` → 0 (548 valid); check-registries/links/ccr → 0; `npx vitest run packages/cli/test/oracle-build.test.ts` → 30 passed. No full re-run (no shared package with this spec-only diff).
