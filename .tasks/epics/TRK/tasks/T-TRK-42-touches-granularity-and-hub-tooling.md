---
id: T-TRK-42
title: "check-plan enforces D-19: V11 (file-granular touches, PROTOCOL §5.1), `--touches-diff <id>` against the task file on `main`, the closed HUBS list with the cap of 2 and `hub_exclusive` in \"Eligible now\", and the V8/V10 hub exemption within the cap"
phase: TRK
lane: process
status: in-progress
owner: wf85-impl-T-TRK-42
claimed_at: "2026-12-15T21:51:07Z"
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/check-plan.mjs"
  - "tests/check-plan.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-19]
findings: [T42]
fulfils: []
relates: [T-TRK-01, T-TRK-10, T-TRK-40]
---

# T-TRK-42 — check-plan enforces file-granular touches and the shared-hub cap (D-19)

> **Filed 2026-12-15 under PROTOCOL §6 step 5** by the plan editor of the D-19 panel decision, on `main`. **Solo review: §7 exception (a)** (the diff touches `scripts/**`). **Checked first (V8/V10):**
> - `scripts/check-plan.mjs`, `tests/check-plan.test.ts` and `.plan/PROTOCOL.md` are listed by the open `.tasks` tasks T-TRK-10, T-TRK-20 and T-TRK-21. T-TRK-10 gains a `depends_on` edge on this task in the filing commit; T-TRK-20 and T-TRK-21 already depend on T-TRK-10.
> - No `claimed` / `in-progress` / `review` `.plan` task lists any of the three files.
> - T-TRK-EXIT depends on this task.

## Goal
`node scripts/check-plan.mjs` enforces the D-19 rules that PROTOCOL §3 rule 4, §5.1, §6 step 3, §7 and §8.1 state in prose, so the orchestrator no longer checks them by hand:
1. **V11**: under `packages/*/src/`, `lean/TsLean/`, `proof/` and `scripts/`, a glob in `touches` is a **warning** on a `todo` task and an **error** on a `claimed`, `in-progress` or `review` task, unless the glob's fixed directory prefix does not exist on the tree (a directory the task creates).
2. **`--touches-diff <id>`**: exits 1 and lists every path of `git diff --name-only main...HEAD` that matches no `touches` entry of the task **as it is on `main`** (`git show main:<task-file>`). It ignores the two TRACKERs, the task's own task file, and a `vitest.config.ts` whose diff only adds or removes `SPAWNING_TESTS` entries (§8).
3. **HUBS**: an exported `HUBS` list equal to PROTOCOL §8.1's closed list (5 files), with `HUB_CAP = 2`. A new optional front-matter field `hub_exclusive` (array of strings; each a `HUBS` member that is also in the task's `touches`) is validated in both roots.
4. **Eligibility** ("Eligible now" of `.tasks/TRACKER.md`, and the same predicate wherever §3 rule 4 is computed): an overlap on a hub is allowed while the hub has fewer than `HUB_CAP` active holders and neither an active holder nor the candidate lists it in `hub_exclusive`. Any other overlap blocks as today. The tracker names, per hub, its active holders as `k/2` (or `exclusive`).
5. **V8/V10 hub exemption**: an overlap that is only on hubs within the cap is not a V8 or V10 error; V9 still warns.

## Why
- Finding T42 (D-19): §3 rule 4 compared whole paths and globs, so `packages/translate/src/**` on one active task blocked every translate task; of about 20 ready `todo` tasks only 2 were claimable. D-19 makes touches file-granular and lets 2 tasks share a hub, but until the tool knows the rules, the orchestrator enforces them by hand and records `hub <file> shared k/2` in claim messages; a miscount is caught only at review or in the train.
- D-19 also makes `main` the only authority for `touches`. Today §7's diff-inside-touches check reads the branch's own task file, which is how 109 branch-side amendments stayed invisible to eligibility on `main`.

## Read first
- `.tasks/decisions/D-19-touch-granularity-and-hubs.md`; PROTOCOL §3 rule 4, §5.1, §6 step 3, §7 (diff-inside-touches and hub bullets), §8, §8.1, §15 (V8–V10).
- `scripts/check-plan.mjs`: `APPEND_ONLY`, `REGENERATED`, `EXEMPT_RE`/`isExempt`, `pathsOverlap`, `touchOverlaps`, the V8 block and the V9/V10 block in `validatePlan`, `eligible` and "## 2. Eligible now" in `renderTasksTracker`, `main` (argument parsing: today any argument other than `--write` and `--check-trackers` is rejected).
- `tests/check-plan.test.ts`: "PROTOCOL §8 and the exported lists" (the §8 parse, the model for a §8.1 parse), the V8/V10 fixture cases (`makePlan`, `own`).

## Deliverables
1. `scripts/check-plan.mjs`:
   - `export const HUBS` (the 5 paths of §8.1, in §8.1 order) and `export const HUB_CAP = 2`, with a comment naming PROTOCOL §8.1 and D-19;
   - `hub_exclusive` validation (optional; array of strings; each in `HUBS` and in `touches`), in both roots;
   - V11 as in Goal 1, with a message naming the glob, the directory class and §5.1;
   - hub-aware overlap: a helper that splits an overlap into hub and non-hub paths; §3 rule 4 / "Eligible now" and V8/V10 use it as in Goals 4 and 5; V9 unchanged;
   - `--touches-diff <id>` as in Goal 2 (reads `git` through an injectable runner so the tests need no repository); exit 0 when every changed path is inside, 1 otherwise, 2 for an unknown id;
   - the `.tasks` tracker's "Eligible now" note and a per-hub holder line.
2. `tests/check-plan.test.ts`:
   - `HUBS` equals the backticked paths of PROTOCOL §8.1's list (parsed between `### 8.1` and `## 9.`), and `HUB_CAP` equals the cap §8.1 rule 1 states; the existing §8 parse cases still pass unchanged;
   - V11: a `todo` fixture with `packages/x/src/**` → warning; the same fixture `claimed` → error; a glob whose directory does not exist → no finding; a glob under `packages/x/test/` → no finding;
   - hubs: two active holders of a hub → a third candidate is not eligible, a second is; an active holder with `hub_exclusive` → no other candidate is eligible; a candidate with `hub_exclusive` and one active holder → not eligible; a non-hub overlap still blocks; two open `.tasks` fixtures sharing only a hub pass V8, sharing a hub plus a non-hub file fail it; V10 likewise;
   - `--touches-diff`: inside → 0; one path outside → 1 and the path printed; a branch-side `touches` edit not on `main` does not count (the path is reported outside); the TRACKERs, the task file and a `SPAWNING_TESTS`-only `vitest.config.ts` hunk are ignored; another `vitest.config.ts` change is reported.
3. `.plan/PROTOCOL.md`: remove the interim clauses that this task ends ("Until V11 lands, …" in §5.1; "Until that mode lands, …" in §7; "Until `scripts/check-plan.mjs` enforces the cap, the orchestrator does: …" in §8.1 rule 7, keeping the claim-message line `hub <file> shared <k>/2` as a record); §15 V8 and V10 name the §8.1 exemption. No other wording changes.

## Instructions
1. Red first: write the test cases of Deliverable 2, see them fail.
2. Implement Deliverable 1. Keep `APPEND_ONLY` and `REGENERATED` unchanged; hubs are a third class, not exempt files (an overlap beyond the cap still blocks).
3. Run `node scripts/check-plan.mjs` on the real repository: record every V11 warning in the handoff (expected: the `todo` tasks not yet re-filed under §5.1). It must report no V11 **error**; if an active task still holds a §5.1 glob, stop and report (§10): that is an orchestrator migration, not this task's edit.
4. Run `node scripts/check-plan.mjs --write` only in the worktree to inspect "Eligible now", then discard it (`git checkout -- .plan/TRACKER.md .tasks/TRACKER.md`; §5).
5. Mutations, each applied once and restored, recorded as `mutation → killing test`: (M1) `HUB_CAP` 2 → 3; (M2) the exclusive check removed; (M3) V11 severity swapped; (M4) `--touches-diff` reads the branch task file instead of `main`'s; (M5) the `SPAWNING_TESTS` filter accepts any `vitest.config.ts` hunk; (M6) one hub removed from `HUBS`; (M7) the V8 hub exemption applied beyond the cap.

## Acceptance criteria
- [ ] `npx vitest run tests/check-plan.test.ts` → exit 0, with the cases of Deliverable 2.
- [ ] `node scripts/check-plan.mjs` → exit 0 on the branch; its V11 warnings listed in the handoff; no V11 error.
- [ ] `node scripts/check-plan.mjs --touches-diff T-TRK-42` → exit 0 on this branch.
- [ ] `grep -n 'HUBS\|HUB_CAP\|hub_exclusive\|touches-diff' scripts/check-plan.mjs` → the export, the cap, the validation and the mode.
- [ ] Mutations M1 to M7 each killed, listed in the handoff.
- [ ] `pnpm check` exits 0 (§7 exception (a): implementer once, reviewer once, solo merge per §9 step 5).

## Pitfalls
- `tests/check-plan.test.ts` parses PROTOCOL §8 between `## 8. ` and `## 9. `, which now includes §8.1. Do not put the strings `**Append-only files**` or `**Regenerated artifacts**` into §8.1, and keep the §8.1 hub paths out of `APPEND_ONLY`.
- The hub cap counts **active** holders (`claimed`, `in-progress`, `review`), across both roots.
- `--touches-diff` must not need a network or a checkout of `main`: `git show main:<path>` and `git diff --name-only main...HEAD` only.
- `main` gains more `plan(amend)` commits under D-19; this task's rebase may meet `touches` changes in other task files, never in its own three files.

## Out of scope
- Per-declaration hub regions (`hub_regions`, a `hub-regions.mjs`, union resolution by the train): rejected by D-19.
- Changing the hub list or the cap (a plan commit under §8.1).
- The `packages/front/src/types.ts` split (T-P0-80).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
