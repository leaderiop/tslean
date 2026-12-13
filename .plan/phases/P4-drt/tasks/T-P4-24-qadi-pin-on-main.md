---
id: T-P4-24
title: "Move the qadi pin from the PR-only commit a3ac039a to its squash-merge e0365e0d on qadi's main (same tree)"
phase: P4
lane: drt
status: in-progress
owner: wf70-impl-T-P4-24
claimed_at: 2026-12-13T11:27:00Z
size: S
priority: normal
depends_on: [T-P4-22]
human_gate: null
touches:
  - "scripts/qadi-pin.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/qadi-e2e.json"
  - ".reports/pilot/qadi-census.json"
  - ".github/workflows/check.yml"
  - ".reports/tsl/ci/README.md"
kpis: [TSL-S3]
adrs: []
evidence: []
---

# T-P4-24 — Move the qadi pin to a commit on qadi's main

## Goal
`scripts/qadi-pin.json` names a commit that is on a branch of `leaderiop/qadi` (its `main`), so the CI checkout of the `../qadi` sibling (and any fresh local clone) does not depend on a pull-request ref staying reachable.

## Why
Filed 2026-12-13 by T-P4-22 (owner wf62-impl-T-P4-22, continued by wf65-impl-T-P4-22). The pin `a3ac039aae19539c82038714fbed16685dc96f84` (T-TRK-29) is on no branch of qadi: its branch `arch-wave-5` was deleted after pull request 153 was squash-merged, so it is reachable only through `refs/pull/153/head` (`git ls-remote https://github.com/leaderiop/qadi.git | grep a3ac039a`). The first dispatched `check` run on the T-P4-22 branch (49076696779) failed in 25 s on `fatal: unable to read tree (a3ac039a…)` because a plain clone does not fetch pull refs. T-P4-22 now fetches the sha directly, which works only while the pull ref exists.

Pull request 153's squash merge `e0365e0d09fcf514a3e2898b17e370cc483dd0ff` is on qadi's `main` (`gh api repos/leaderiop/qadi/compare/e0365e0d09fcf514a3e2898b17e370cc483dd0ff...main`: `ahead`, `behind_by` 0) and has the **same tree** `f4204e90c62c3c41e26e40f80660d3c27b68396b` as the current pin (`git fetch --depth 2 origin e0365e0d…`, `git log --format='%H %T'`). The census measures the same sources; only the recorded sha should change.

## Read first
- `scripts/qadi-pin.mjs` (header: a pin bump is its own task; the pin file and both census files are one diff)
- `scripts/tsl-census.mjs` header (refresh rule, T-TRK-29) and `.tasks/epics/TRK/tasks/T-TRK-41-qadi-e2e-census-at-pin.md` (qadi-e2e.json)
- `.reports/tsl/ci/README.md`, section "The qadi pin depends on `refs/pull/153/head`" (T-P4-22)

## Deliverables
- `node scripts/qadi-pin.mjs e0365e0d09fcf514a3e2898b17e370cc483dd0ff` (in a `../qadi` checkout that has fetched the commit), then the census files regenerated at the new pin with their documented generators. Expected diff: the sha fields only (same tree); any other change in a census file is investigated and explained in the handoff.
- `check.yml` may go back to a plain clone (the commit is on `main`) or keep the sha fetch; `.reports/tsl/ci/README.md` updated either way.

## Acceptance criteria
- [ ] `scripts/qadi-pin.json` sha is `e0365e0d…`, tree `f4204e90…` — `cat scripts/qadi-pin.json`
- [ ] census files regenerated at the pin, diff limited to the recorded sha (or every other change justified) — `git diff main -- .reports/tsl/census .reports/pilot`
- [ ] `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` exits 0
- [ ] a `check` workflow run on GitHub passes the "Check out the pinned qadi sibling" step — run id recorded
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Moving the pin to a newer qadi commit with different sources (a census change; its own task).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-13 orchestrator: status mirrored to blocked on main

- The branch is blocked awaiting GitHub check run 49107627531 (dispatched on tsl/T-P4-24-qadi-pin-on-main at f984e5b78). Owner kept.
