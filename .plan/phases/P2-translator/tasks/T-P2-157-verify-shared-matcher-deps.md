---
id: T-P2-157
title: "`ts-lean verify` dependency closure: a Lean matcher shared by two declarations (`<decl>.match_N`) is not a corpus dependency of the declaration that reuses it"
phase: P2
lane: evidence
status: done
owner: wf91-impl-T-P2-157
claimed_at: 2026-12-16T07:15:01Z
size: S
priority: normal
depends_on: [T-P0-76]
human_gate: null
touches:
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/test/verify-matcher-deps.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/test/fixtures/lean/audit-source-token.scenario.json"
  - "packages/cli/test/fixtures/lean/broken-proof.scenario.json"
  - "packages/cli/test/fixtures/lean/external-hypothesis.scenario.json"
  - "packages/cli/test/fixtures/lean/introspection-failure.scenario.json"
  - "packages/cli/test/fixtures/lean/project-broken-proof.scenario.json"
  - "packages/cli/test/fixtures/lean/project-external-hypothesis.scenario.json"
  - "packages/cli/test/fixtures/lean/project-introspection-failure.scenario.json"
  - "packages/cli/test/fixtures/lean/project-skip-kernel.scenario.json"
  - "packages/cli/test/fixtures/lean/project-sorry.scenario.json"
  - "packages/cli/test/fixtures/lean/skip-kernel.scenario.json"
  - "packages/cli/test/fixtures/lean/sorry-proof.scenario.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-157 — Shared Lean matchers are not corpus dependencies in the verify report

> **Found by:** wf77-impl-T-P0-76 (2026-12-15), while regenerating the corpus verify report for T-P0-76.

## Goal

The `deps` of a declaration row in `.reports/tsl/verify/report.json` list only the corpus declarations its Lean definition really uses: a matcher auxiliary that Lean shares between two declarations of a module (`containsValue.match_1`, reused by `lengthOf`) is followed through, never recorded as a dependency on the declaration whose name it carries.

## Why

T-P0-76 emits a constructor test of an `unknown` local as `match v with | .arr xs => … | _ => …`. Lean generates one matcher per distinct match shape and reuses it: in `TsLeanCorpus.Apps.JsonPredicates`, `lengthOf` uses `TsLeanCorpus.Apps.JsonPredicates.containsValue.match_1`. The introspection closure (`packages/cli/src/lean/introspect.ts`, `closure`) records every corpus constant it reaches, and `verify.ts` maps `containsValue.match_1` to `containsValue` (`entryOf` strips suffixes), so the report gained the row edge `v:apps/json-predicates.ts#lengthOf` → `v:apps/json-predicates.ts#containsValue` (T-P0-76's report diff). The edge is an over-approximation (a theorem about `lengthOf` now also reaches `containsValue`'s assumptions and model fault): sound, but not precise, and every new match form the translator emits can add more such edges. The digest claims part did not change for T-P0-76.

## Read first

- `packages/cli/src/lean/introspect.ts` (`closure`, `reach`), `packages/cli/src/commands/verify.ts` (row `deps`, theorem `reach`), `packages/cli/src/pipeline/locate.ts` (`entryOf`).
- Lean: `Lean.Meta.isMatcherCore env n` (a matcher auxiliary).

## Deliverables

- `closure` follows a matcher auxiliary's definition but does not insert it into `deps`.
- A test (`packages/cli/test/verify-matcher-deps.test.ts`) with two declarations that share a matcher, pinning that neither lists the other.
- The regenerated report and digest (R3: the claims part compared against `main`, every change justified).

## Acceptance criteria

- [x] `v:apps/json-predicates.ts#lengthOf` has no dependency on `containsValue` in the regenerated report — `jq '.declarations[] | select(.id=="v:apps/json-predicates.ts#lengthOf") | .deps' .reports/tsl/verify/report.json` → `[]`
- [x] the new test passes, and fails when the matcher filter is removed (implementer mutation)
- [x] digest regenerated (`pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json`, gate `packages/cli/test/verify.test.ts`), claims-part changes justified
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): full gate: train wf91-train-1, exit 0 with only the baseline failures (3 KNOWN-FAILURE evaluate-decision.differential), baseline-only

## Pitfalls

- A matcher's definition can itself reference corpus constants only through its motive and alternatives, which are arguments at the use site: following it must not drop a real dependency of the caller.

## Out of scope

- Changing what the translator emits (T-P0-76 owns the match form).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16T08:05Z · wf91-impl-T-P2-157 · in-progress → review
- Did: `packages/cli/src/lean/introspect.ts`: new Lean predicate `sharedAux` (`isMatcherCore env n || isSparseCasesOn env n`); `closure` still follows such a constant but no longer inserts it into `deps`. New test `packages/cli/test/verify-matcher-deps.test.ts` (real Lean: a throwaway Lake package `Mc` with `f`/`g` sharing `Mc.f.match_1`, `h` calling `f`, `k` calling `f` inside an alternative of the shared matcher; a probe pins the premise that Lean shares the matcher and that its body uses `Mc.f._sparseCasesOn_1`); classified in `SPAWNING_TESTS` (membership-only hunk, §8). Regenerated `.reports/tsl/verify/report.json` and the digest; re-recorded 9 Lean scenarios.
- Acceptance:
  - [x] 1. `jq '.declarations[] | select(.id=="v:apps/json-predicates.ts#lengthOf") | .deps' .reports/tsl/verify/report.json` → `[]`
  - [x] 2. `npx vitest run packages/cli/test/verify-matcher-deps.test.ts` → exit 0, 4 passed; fails with the filter removed (mutation M1 below: 2 failed)
  - [x] 3. `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 786/786 PROVEN, TSL-C3 244/320 (76.25 %); a second run byte-identical (`git status` clean). Gate `packages/cli/test/verify.test.ts` green in the cli suite.
  - [ ] 4. `pnpm check` exits 0: deferred to §9 step 5 (or the merge train §9.1)
- Pre-review gate: `npx vitest run packages/cli` → exit 0, 36 files, 889 passed (after the scenario re-record; the first run before it failed 10 scenario tests on the changed introspection program hash, see Deviations 2). `npx vitest run tests/vitest-projects.test.ts packages/cli/test/verify-matcher-deps.test.ts` → exit 0, 11 passed. Check-steps whose input the diff changes, one at a time with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`: `81-lean-scenarios` exit 0, `89-generality-proofs` exit 0, `90-report-claims` exit 0 (71-76 not affected: no TSIR, translator, Lean library or refusal change). `node scripts/lean-scenarios.mjs --check` → exit 0, 12 scenarios equal the real toolchain's answers.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` exit 0 (735 tasks valid, 25 warnings, none for T-P2-157); `node scripts/check-plan.mjs --touches-diff T-P2-157` exit 0 (all inside its touches on main).
- Tree: a6bd5c354ac41e09ce54458b5f2845f112670f23 (before this entry); base main a218c7493.
- Baseline-only: n/a (no implementer full run, §7).
- Probes (implementer mutations, each run with `npx vitest run packages/cli/test/verify-matcher-deps.test.ts`):
  - M1 `&& !sharedAux env n` removed from `closure` → killed ("neither declaration sharing the matcher lists the other…", "a real dependency is kept…")
  - M2 `sharedAux` := `isMatcherCore` only → killed ("neither declaration…": `Mc.f._sparseCasesOn_1` listed)
  - M3 `sharedAux` := `isSparseCasesOn` only → killed ("neither declaration…", "a real dependency is kept…")
  - M4 `sharedAux` := `true` (drops every corpus dep) → killed ("the matcher is followed…", "a real dependency is kept…")
  - M5 a shared auxiliary not followed (`if sharedAux env n then continue`) → killed ("the matcher is followed…": `Mc.V.casesOn` lost). Survivors: none.
- Regenerated artifacts: changed. Digest claims part (`jq -S '{verdict, steps, summary, register, theorems}'`, `main` vs branch): identical. Only `report.bytes`/`report.sha256` change. Report: only row `deps` change, 10 edges removed, each checked in Lean (`lake env lean` probe over `TsLeanCorpus`: the caller's value does not name the callee; it names the callee's matcher, or its own matcher whose body uses the callee's sparse casesOn): `iterative-role-names#roleNames` -/-> `#flattenPermissions` (via `flattenPermissions.match_1`); `json-keys#groupingKey` -/-> `#auditEntry` (`auditEntry.match_1`); `json-parse#retryCount`, `#scoreOf`, `#settingsRetries`, `#tagCount` -/-> `#entryCount` (`entryCount.match_4`); `json-parse#isObjectText`, `#settingsLabel` -/-> `#entryCount` (own `match_1` → `entryCount._sparseCasesOn_4`); `json-predicates#lengthOf` -/-> `#containsValue` (`containsValue.match_1`, the edge the task names); `security-label#meet` -/-> `#join` (`join.match_1`). No real dependency left: the TS sources of these callers do not call the removed callees.
- Flakes: none.
- Evidence: commits 672c5854b (fix + test, rebased), 4b00d5bed (report, digest), 04f6cfcea (scenarios) on `tsl/T-P2-157-verify-shared-matcher-deps`.
- Deviations: (1) the filter also covers the sparse `casesOn` auxiliary (`<decl>._sparseCasesOn_N`, `Lean.isSparseCasesOn`): Lean 4.34 caches it by shape like a matcher and a matcher's body uses it, so filtering matchers alone left `isObjectText`/`settingsLabel` -> `entryCount` and `Mc.g` -> `Mc.f._sparseCasesOn_1` (same over-approximation, same root cause; within the Goal "a matcher auxiliary … is followed through, never recorded"). (2) touches amended on main (plan commit a218c7493, §6.3, no active overlap): the 11 recorded Lean scenarios under `packages/cli/test/fixtures/lean/` that elaborate the introspection program (`scripts/lean-scenarios.mjs --write`; 9 changed, program sha256 and 3 diagnostic line numbers only; the two broken-proof scenarios did not change). (3) `vitest.config.ts` `SPAWNING_TESTS` += the new test (membership-only, §8; not in touches by rule).
- Open: none.
- Next: reviewer: §9 step 5 / train; R4 order TSIR goldens → Lean corpus → digest, then re-check the report `deps` diff stays the 10 edges above.

### 2026-12-16T09:10Z · wf91-rev-T-P2-157 · review → review (approved (train))
- Verdict: approved (train). Not a solo exception (no §7 (a) diff; `vitest.config.ts` hunk is `SPAWNING_TESTS` membership only; priority normal; not an exit task).
- Step 1 (diff): matches Deliverables (closure follows `sharedAux`, does not record it; new test; report + digest regenerated); Out of scope respected (no translator change); Pitfall checked: the shared auxiliary is still traversed (its body's corpus constants, e.g. the matched type's `casesOn`, stay recorded; `fault`/`opaques` still reached through it), and alternatives are arguments at the use site, so a caller's real call stays (test `k`). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. `node scripts/check-plan.mjs --touches-diff T-P2-157` → exit 0 (15 paths, all inside touches on main). Deviations judged: (1) sparse `casesOn` filter accepted: same root cause, reproduced (R3/M2-type evidence: without it `Mc.f._sparseCasesOn_1` is listed); (2) scenario touches amendment a218c7493 accepted: the scenario diff is program sha256 + 3 line numbers shifted by +12 (the 12 added program lines) only; (3) `SPAWNING_TESTS` membership-only accepted; (4) process note only. Nit: the implementer entry's Evidence cites pre-rebase hashes 672c5854b/4b00d5bed; the branch commits are the rebased ones.
- Step 2 (acceptance, re-run by the reviewer): 1. `jq '... lengthOf ... .deps'` → `[]`. Report row diff vs main computed independently (node over both reports): exactly the 10 removed edges the implementer lists, no added edge, no other field or top-level change, 393 rows both sides; TS sources of roleNames, meet, retryCount, scoreOf, settingsRetries, tagCount, isObjectText, settingsLabel do not name the removed callees. 2. `npx vitest run packages/cli/test/verify-matcher-deps.test.ts` → 4 passed. 3. `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 786/786 PROVEN, TSL-C3 244/320 (76.25 %), output byte-identical to the branch; claims part (`jq -S '{verdict, steps, summary, register, theorems}'`) identical to main. 4. `pnpm check`: by the merge train (§9.1).
- Step 3 (reviewer mutations, independent; each `npx vitest run packages/cli/test/verify-matcher-deps.test.ts`): R1 the filter spares the root's own auxiliaries (`!(sharedAux env n && !root.isPrefixOf n)`) → killed ("neither declaration … nor any match auxiliary"); R4 `sharedAux` also takes `isAuxRecursor` (over-filters `V.casesOn`) → killed ("the matcher is followed …"); R7 filter inverted (`&& sharedAux env n`) → killed (3 tests). Test mutations: T1 `g` given a different match shape (no shared matcher) → killed (premise test); T2 `k`'s alternative no longer calls `f` → killed ("a real dependency is kept …"). Survivors: none.
- Step 4 (cheap gates): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (735 tasks valid, 26 warnings); `node scripts/lean-scenarios.mjs --check` exit 0 (12 scenarios equal).
- Step 5 (pre-merge gate on the rebased tree, base main c4b280277; new main commits are plan-only): R4: digest generator re-run after rebase → exit 0, no change (`git status` clean), claims part identical to main. `npx vitest run packages/cli` → exit 0, 36 files, 889 passed. `npx vitest run tests/vitest-projects.test.ts packages/cli/test/verify-matcher-deps.test.ts` → 11 passed. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`: 81-lean-scenarios exit 0, 89-generality-proofs exit 0, 90-report-claims exit 0. Load during the gate: 1-min 36-66 (shared machine); no failure, no re-run needed.
- Baseline-only: n/a (no full run by the reviewer; the train runs it).
- train: ready

### 2026-12-16T11:56Z · wf91-train-1 · review → done
- Train wf91-train-1 (§9.1), carrying T-P2-157 then T-P2-143; boarded at main 7d1044d2d (branch head 7bf343c22). Stack in a detached worktree: T-P2-157 cherry-picked onto 7d1044d2d with no stop.
- R4 on the stack top (bc50a3459): TSIR goldens (check-step 72) and Lean corpus (check-step 74) fresh, no regeneration; digest re-run (`pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json`) → exit 0, verdict pass, TSL-C3 244/320 (76.25 %), no change (`git status` clean). Censuses (generality, qadi) re-run → no change.
- full gate: train wf91-train-1, `pnpm check` on bc50a3459 → exit 0 (`run-check: all steps passed`); vitest 3 failed | 16975 passed of 16978, the 3 failures being the known `tests/differential/evaluate-decision.differential.test.ts` KNOWN-FAILURE baseline; baseline-only. Load 1-min 15-240 during the gate (shared machine).
- Main moved during the gate by plan-only commits (e03f816a2..a5daf5470: two claims, two touches amendments, `.plan/mutation-jobs.json`, both trackers); stack rebased onto a5daf5470 cleanly (no file of this train changed); §9 step 3 rule: `node scripts/check-plan.mjs` exit 0 (736 valid), `run-check --step 10-plan-lint` passed; no check-step reads `.plan/mutation-jobs.json`.
- Flakes: none.
