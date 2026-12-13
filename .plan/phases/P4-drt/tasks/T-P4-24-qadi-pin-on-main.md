---
id: T-P4-24
title: "Move the qadi pin from the PR-only commit a3ac039a to its squash-merge e0365e0d on qadi's main (same tree)"
phase: P4
lane: drt
status: review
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
- [x] `scripts/qadi-pin.json` sha is `e0365e0d…`, tree `f4204e90…` — `cat scripts/qadi-pin.json`
- [x] census files regenerated at the pin, diff limited to the recorded sha (or every other change justified) — `git diff main -- .reports/tsl/census .reports/pilot`
- [x] `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` exits 0
- [x] a `check` workflow run on GitHub passes the "Check out the pinned qadi sibling" step — run id recorded: run 49107627531 (head f984e5b78, `success`, 2026-12-13T12:08:13Z to 13:19:51Z; `.reports/tsl/ci/README.md`)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Moving the pin to a newer qadi commit with different sources (a census change; its own task).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-13 orchestrator: status mirrored to blocked on main

- The branch is blocked awaiting GitHub check run 49107627531 (dispatched on tsl/T-P4-24-qadi-pin-on-main at f984e5b78). Owner kept.

### 2026-12-13T13:20Z · wf70-impl-T-P4-24 · in-progress → blocked
- Did: `node scripts/qadi-pin.mjs e0365e0d09fcf514a3e2898b17e370cc483dd0ff` (QADI_ROOT default `../qadi`; the commit was already in its object database, so nothing was fetched, checked out or written there: `git -C ../qadi status --short` before and after shows only the owner's own `.planning/config.json`, `.planning/state.json`, `packages/core/tsir/`). Regenerated `node --experimental-strip-types scripts/tsl-census.mjs` (qadi.json), `node scripts/qadi-census.mjs --out .reports/pilot` and `node --experimental-strip-types scripts/tsl-census.mjs --translate` (qadi-e2e.json); all read the pin through `scripts/lib/qadi-snapshot.mjs` (git archive). `check.yml` keeps the fetch by sha (depth 1, tree guard); its comment and `.reports/tsl/ci/README.md` (section renamed "The qadi pin is on qadi's `main` (T-P4-24)") updated. Commit a4c97ee44.
- Acceptance:
  - `cat scripts/qadi-pin.json` → sha `e0365e0d09fcf514a3e2898b17e370cc483dd0ff`, tree `f4204e90c62c3c41e26e40f80660d3c27b68396b`.
  - `git diff main -- .reports/tsl/census .reports/pilot` → `qadi.json`: the `qadi.sha` line only; `pilot/qadi-census.json`: `source` `qadi@a3ac039` → `qadi@e0365e0` only; `qadi-e2e.json`: `qadi.sha` plus counts (summary e2e 51/991 → 74/991, extracted 51 → 74, typeOnly 189 → 200, refused 692 → 658, synthesizedTypes 227 → 332, front-code ranking). Justification: a control run at the OLD pin with the same code (`QADI_PIN=.tmp/old-pin.json` holding `git show main:scripts/qadi-pin.json`, then `--translate`) gives a file byte-identical to the new one after substituting the sha (`sed s/a3ac039a…/e0365e0d…/ | cmp - new` → identical, "SAME-MODULO-SHA"). So the count change is front-end drift merged since T-TRK-41 last regenerated qadi-e2e.json (58d27bdf2; no gate reads that file), not the pin; the measured sources are the same tree. This also shows the generator deterministic across two runs.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 0, "all steps passed" (64.9 s).
  - GitHub `check` run passing "Check out the pinned qadi sibling": NOT DONE, agents never push. Local equivalent of that step from a fresh directory (`git init`, `remote add origin https://github.com/leaderiop/qadi.git`, `fetch --depth 1 origin e0365e0d…`, `checkout --detach FETCH_HEAD`) → HEAD `e0365e0d…`, tree `f4204e90…`, `pnpm-lock.yaml` present; `gh api repos/leaderiop/qadi/compare/e0365e0d…...main` → `ahead behind_by=0 ahead_by=22` (the pin is an ancestor of qadi main `ed48882c`). **orchestrator: push branch for a CI run** (dispatch `check` on `tsl/T-P4-24-qadi-pin-on-main` and record the run id here).
  - `pnpm check` exits 0: left unticked for the reviewer (§9 step 5). The implementer ran it once anyway under §7 exception (a) (the diff touches `scripts/qadi-pin.json`): detached in this worktree, exit 0, "run-check: all steps passed"; vitest 3 failed | 16134 passed (16137), ratchet "0 unexpected failure(s), 3 known failure(s) still failing: OK" → baseline-only: yes. Load at start 18.33, at end 9.07.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0, 688 tasks valid (1 warning: stale `.plan/TRACKER.md`, by design on a branch); `npx vitest run tests/qadi-snapshot.test.ts tests/tsl-census-readonly.test.ts tests/check-plan.test.ts` → 3 files, 208 passed. Generators with output in the diff: the three census generators above (71 is the gate of qadi.json; 88 generality census untouched and passed in the full run).
- Pre-review gate: no `packages/` file in the diff (no package suite); the only check-step whose input changes is 71-census-freshness → exit 0 (above).
- Mutations: none applicable; the diff adds no guard, branch, refusal or fallback (a pin value, regenerated data, a workflow comment, documentation). The tree guard in check.yml is unchanged from T-P4-22.
- Scope: `git diff --stat main...HEAD` → the six `touches` paths plus this task file; no tracker on the branch.
- Open: the GitHub run acceptance only. Unblocking condition: the orchestrator pushes the branch and dispatches `check`; when "Check out the pinned qadi sibling" passes, record the run id and move to review.


### 2026-12-13T14:20Z · wf71-impl-T-P4-24 (continuing as owner wf70-impl-T-P4-24) · blocked → in-progress
- Unblocked: the orchestrator dispatched `check` run 49107627531 on this branch's head f984e5b78; conclusion `success`. Continuation, not a new claim: owner and claimed_at unchanged. Next commit records the run (README and this file only, so the green run still covers every other path of the diff).

### 2026-12-13T14:25Z · wf71-impl-T-P4-24 (continuing as owner wf70-impl-T-P4-24) · in-progress → review
- Did: recorded the green GitHub run in `.reports/tsl/ci/README.md` (section "The qadi pin is on qadi's `main` (T-P4-24)", new paragraph "Run 49107627531") and ticked the run acceptance line. This commit touches only that README and this task file; every other path of the diff is exactly as at f984e5b78, the head the run checked.
- Acceptance:
  - `cat scripts/qadi-pin.json` → unchanged since a4c97ee44: sha `e0365e0d09fcf514a3e2898b17e370cc483dd0ff`, tree `f4204e90c62c3c41e26e40f80660d3c27b68396b` (ticked earlier).
  - `git diff main -- .reports/tsl/census .reports/pilot` → unchanged since a4c97ee44 (justification in the entry of 13:20Z; ticked earlier).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → re-run on this tree: exit 0, "run-check: all steps passed".
  - GitHub run: `gh run view 49107627531 --json conclusion,headSha,headBranch,event,jobs` → `success`, `workflow_dispatch`, branch `tsl/T-P4-24-qadi-pin-on-main`, headSha `f984e5b78f5d402364132bfc1ee105a414a65138`, 12:08:13Z to 13:19:51Z; step 9 "Check out the pinned qadi sibling" `success` (12:08:33Z to 12:08:46Z: fetch by sha, tree guard `test "$(git -C ../qadi rev-parse 'HEAD^{tree}')" = "$tree"` under `bash -e`, qadi install "Done in 10.4s"); step 10 "Run pnpm check" `success`. `gh run view 49107627531 --log`: "census freshness: .reports/tsl/census/qadi.json is fresh (69/986 extracted across 73 modules, qadi @ e0365e0d)"; ratchet "15917 tests, 0 unexpected failure(s), 3 known failure(s) still failing, 0 listed test(s) now passing, 0 listed test(s) missing: OK"; STEP-SUMMARY "95 steps, 4231.4 s of step time ... 1 step(s) skipped and 6 test file(s) excluded on CI"; "run-check: all steps passed". The base `main` 6413e338e (T-P4-22 merged) also has a green push run: `gh run view 49103677042` → `success`, `push`, headSha `6413e338e…`.
  - `pnpm check` exits 0: deferred to §9 step 5 (the reviewer's, or the merge train §9.1). For information: the implementer's local run (§7 exception (a), entry of 13:20Z) was exit 0, baseline-only: yes, and the CI run above is a full `pnpm check` on the `ci` profile with exit 0. The branch is based on 6413e338e; `main` is now at 6c0a16b0b, so the reviewer rebases (§9 step 5).
- Cheap gates (this tree, load 7.78): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0, "688 tasks valid (1 warning(s))" (stale `.plan/TRACKER.md`, by design on a branch); `npx vitest run tests/check-plan.test.ts tests/qadi-snapshot.test.ts tests/tsl-census-readonly.test.ts` → 3 files, 208 passed.
- Pre-review gate: no `packages/` path in `git diff --name-only main...HEAD` (no package suite); the only check-step whose input the diff changes is 71-census-freshness → exit 0 (above).
- Mutations: none applicable (this round adds documentation and a tick; the earlier entry's reasoning stands: no guard, branch, refusal or fallback added).
- Scope: `git diff --stat main...HEAD` → the six `touches` paths plus this task file; no tracker on the branch. The sibling `../qadi` was not modified (`git -C ../qadi status --short` shows only the owner's own `.planning/config.json`, `.planning/state.json`, `packages/core/tsir/`, as before).
- Open: none. Next: review (train or solo at the reviewer's choice; the diff touches `scripts/qadi-pin.json`, §7 exception (a), so §9 step 5 makes it a solo full gate).
