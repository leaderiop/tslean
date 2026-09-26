---
id: T-M0-03
title: "Add the repository LICENSE"
phase: M0
lane: process
status: review
owner: codex-b
claimed_at: 2026-09-26T04:36:53+02:00
size: S
priority: normal
depends_on: [T-M0-00]
human_gate: H-1
touches:
  - "LICENSE"
  - "package.json"
kpis: []
adrs: []
evidence: []
---

# T-M0-03 — Add the repository LICENSE

> **Status:** `review` · **Size:** S · **Lane:** process · **Priority:** normal · Human gate: **H-1** ([DECISIONS-NEEDED](../../../DECISIONS-NEEDED.md))
> **Depends on:** [T-M0-00](T-M0-00-human-kickoff.md)
> **Unblocks:** [T-M0-EXIT](T-M0-EXIT-m0-exit.md), [T-P4-06](../../P4-drt/tasks/T-P4-06-test262-subset.md), [T-P6-01](../../P6-generality/tasks/T-P6-01-generality-select.md)

## Goal

The repository has a LICENSE file and a `license` field matching the human's H-1 decision.

## Why

There is no LICENSE file and no `license` field (08 P-10). That blocks the package split (ADR-EL-002), vendoring test262 (T-P4-06) and the generality corpus (T-P6-01) (R-13).

## Read first

- [DECISIONS-NEEDED H-1](../../../DECISIONS-NEEDED.md)
- [08-review P-10](../../../../.research/08-review.md)

## Deliverables

- `LICENSE` (full text of the chosen license)
- `package.json` `"license"` field

## Instructions

1. Wait for H-1.
2. Add the canonical license text verbatim (from the license's official source), with the copyright line the human specifies.
3. Add the SPDX id to `package.json`.

## Acceptance criteria

- [x] `test -f LICENSE`
- [x] `node -p "require('./package.json').license"` prints the H-1 SPDX id
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Never pick the license yourself (PROTOCOL §11).

## Out of scope

- Third-party notices for test262 (T-P4-07)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-26T02:39Z · codex-b · in-progress → review
- Did: added `LICENSE` from Apache's official `LICENSE-2.0.txt` byte-for-byte and added `"license": "Apache-2.0"` to `package.json` per resolved gate H-1.
- Acceptance: `test -f LICENSE` → exit 0; `node -p "require('./package.json').license"` → `Apache-2.0`; `cmp -s LICENSE /tmp/T-M0-03-Apache-2.0.txt` → exit 0 (both SHA-256 `cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30`); `pnpm check` → exit 0 (45 test files, 244 tests passed); `git diff --stat main...HEAD` / `git diff --name-only main...HEAD` → only `LICENSE`, `package.json`, and this task file. `node scripts/check-plan.mjs` is not applicable because T-M0-12 remains `todo` and the script does not yet exist. No `spec/`, Lean, generated, or user-behaviour code changed, so the CCR, Lean-axiom, generator-determinism, and regression-test clauses are not applicable.
- Evidence: implementation commit `d83054c61acb197c08267d0997d8d65d14e180bb`; official source `https://www.apache.org/licenses/LICENSE-2.0.txt`.
- Deviations: the task asks for a human-specified copyright line, but H-1 specifies only Apache-2.0 and no copyright holder/year. The canonical license text was therefore added without inventing a project-specific notice; its Appendix retains Apache's canonical placeholder verbatim.
- Open: none.
- Next: a different agent must re-run all acceptance commands and `pnpm check`, then approve or request changes under PROTOCOL §9.

### 2026-09-26T02:44Z · codex-r · review → approved
- Decision: approved. The implementation matches resolved gate H-1, the task's deliverables, `touches`, pitfalls, and out-of-scope constraints.
- Acceptance: `test -f LICENSE` → exit 0; `node -p "require('./package.json').license"` → `Apache-2.0`; `cmp -s LICENSE /private/tmp/T-M0-03-review-Apache-2.0.txt` → exit 0 after downloading the official Apache source (both SHA-256 `cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30`); `git diff --check main...HEAD` → exit 0; `git diff --name-only main...HEAD` → only `LICENSE`, `package.json`, and this task file; `pnpm check` → exit 0 (45 test files, 244 tests passed).
- Definition of Done: `node scripts/check-plan.mjs` is not applicable because T-M0-12 is still `todo` and the script does not exist. No `spec/`, Lean, generated output, or user-visible behavior changed, so CCR, Lean hygiene, generator determinism, and regression-test clauses are not applicable.
- Open: none.
- Next: rebase onto `main`, rerun `pnpm check`, merge under `.git/tsl-main.lock`, mark the task done, and update TRACKER.
