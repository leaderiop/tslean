---
id: T-M0-01
title: "Record the baseline (SHA, CCR mark, corpus, qadi SHA)"
phase: M0
lane: process
status: review
owner: codex-a
claimed_at: 2026-09-26T07:03:13Z
size: S
priority: critical-path
depends_on: [T-M0-00]
human_gate: null
touches:
  - ".plan/reports/M0-baseline.md"
kpis: []
adrs: []
evidence: [EV-03]
---

# T-M0-01 — Record the baseline (SHA, CCR mark, corpus, qadi SHA)

> **Status:** `review` · **Size:** S · **Lane:** process · **Priority:** critical-path
> **Depends on:** [T-M0-00](T-M0-00-human-kickoff.md)
> **Unblocks:** [T-M0-02](T-M0-02-pin-toolchains.md), [T-M0-06](T-M0-06-declare-number-assumption.md), [T-M0-07](T-M0-07-fix-utf16-sort.md), [T-M0-08](T-M0-08-audit-object-identity.md), [T-M0-09](T-M0-09-determinism-gate.md), [T-M0-10a](T-M0-10a-adrs-batch-a.md), [T-M0-12](T-M0-12-plan-lint.md), [T-M0-13](T-M0-13-check-steps.md), [T-M0-15](T-M0-15-idiom-freeze-ratchet.md)

## Goal

`.plan/reports/M0-baseline.md` records the baseline commit SHA, the CCR-EL high-water mark, the corpus inventory, the legacy census headline, and the **qadi checkout SHA** that every later census comparison uses.

## Why

All TSL KPIs are measured against this baseline (KPI-GATES). qadi is a live sibling repo (HEAD `dd4d247` at review time), so comparisons are meaningless unless its SHA is pinned (review I12).

## Read first

- `git status --short` output
- [08-review §2 P-11](../../../../.research/08-review.md)
- [RISKS R-3](../../../RISKS.md)
- [DECISIONS-NEEDED H-2](../../../DECISIONS-NEEDED.md)

## Deliverables

- `.plan/reports/M0-baseline.md` with: the baseline SHA, `git log -1`, the CCR-EL high-water mark, the list of legacy fixtures/proofs, the human's H-2 decision and date

## Instructions

1. Confirm `git status --short` on `main` is empty. If it isn't, stop and ask (PROTOCOL §11).
2. Record: `git rev-parse HEAD`; the highest `CCR-EL-NNN` in `spec/README.md`; `ls fixtures/apps | wc -l`; `ls proof/Proof | wc -l`; the qadi census summary (`.reports/pilot/qadi-census.json`); `git -C ../qadi rev-parse HEAD`.
3. Write `.plan/reports/M0-baseline.md` (canonical numbers, with the command next to each).

## Acceptance criteria

- [x] `.plan/reports/M0-baseline.md` names the baseline SHA, the CCR high-water mark and the qadi SHA
- [x] `git status --short` on `main` was empty when measured (pasted)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Never commit or stash someone else's uncommitted work (PROTOCOL §11).

## Out of scope

- Deciding H-2 (T-M0-00)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-26T07:06Z · codex-a · in-progress → review
- Did: added `.plan/reports/M0-baseline.md` with baseline commit/log, clean-main evidence, CCR high-water mark, complete 47-fixture and 46-proof inventories, qadi census headline/SHA, and the dated H-2 decision.
- Acceptance: report identifiers → `rg -n '52c6a5b99b97926a523f567f312a6a37620f9c04|CCR-EL-090|dd4d247987903b4fb1fb49d13e8a30df9fef646d' .plan/reports/M0-baseline.md` → exit 0; clean main → `git -C ../effect-lean status --short` → exit 0, no output; inventory/qadi assertions → canonical `ls`, `git -C`, `jq -e`, and `rg -q` acceptance command → `baseline acceptance: pass`; full gate → `pnpm check` → exit 0, 45 test files and 244 tests passed; scope → `git diff --name-only main...HEAD` → only the task file and `.plan/reports/M0-baseline.md`; formatting → `git diff --check` → exit 0.
- Evidence: `.plan/reports/M0-baseline.md`; baseline `52c6a5b99b97926a523f567f312a6a37620f9c04`; implementation commit `361ce3a`. `node scripts/check-plan.mjs` is not applicable until T-M0-12 lands; no `spec/`, Lean, generated, or user-visible behavior changed.
- Deviations: none.
- Open: none.
- Next: reviewer should re-run the canonical baseline assertions and `pnpm check`; T-M0-02, T-M0-06, T-M0-09, T-M0-10a, T-M0-12, T-M0-13, and T-M0-15 can use this frozen baseline after approval.

### 2026-09-26T07:09Z · codex-r · review → approved
- Decision: approved. The report matches the task deliverable, resolved H-2 decision, declared `touches`, and scope constraints.
- Acceptance: independently recomputed the baseline SHA/log, `CCR-EL-090`, 47 visible fixture files, 46 proof files, qadi SHA `dd4d247987903b4fb1fb49d13e8a30df9fef646d`, complete sorted inventories, and census values 226/554 at 0.4079 → `baseline acceptance: pass`; `git diff --check main...HEAD` → exit 0; `git diff --name-only main...HEAD` → only this task file and `.plan/reports/M0-baseline.md`; `pnpm check` → exit 0 (45 test files, 244 tests passed).
- Definition of Done: `node scripts/check-plan.mjs` is not applicable because T-M0-12 has not landed. No `spec/`, Lean, generated output, or user-visible behavior changed, so CCR, Lean hygiene, generator determinism, and regression-test clauses are not applicable.
- Open: none.
- Next: rebase onto `main`, rerun `pnpm check`, merge under `.git/tsl-main.lock`, mark the task done, and update TRACKER.
