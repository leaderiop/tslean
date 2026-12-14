---
id: T-P2-154
title: "Implement D-16 in code and spec in one merge: committed front-core/front-rest scope, verifier scope enforcement, step 67 exit packages tsir + translate + front-core, runner defaults and liveness, DoD rows 45/52 (CCR-EL-309)"
phase: P2
lane: process
status: done
owner: wf78-impl-T-P2-154
claimed_at: 2026-12-14T21:48:02Z
size: M
priority: critical-path
depends_on: [T-P2-94, T-P2-96, T-P2-100, T-P2-101, T-P2-108, T-P2-109, T-P4-26]
human_gate: null
touches:
  - ".plan/mutation-scope.json"
  - "scripts/mutation-ledger.mjs"
  - "scripts/mutation-policy.mjs"
  - "scripts/mutation-runner.mjs"
  - "scripts/check-steps/67-mutation-policy.mjs"
  - "stryker.config.gate.mjs"
  - ".github/workflows/nightly.yml"
  - "tests/mutation-ledger.test.ts"
  - "tests/mutation-gate.test.ts"
  - "tests/mutation-runner.test.ts"
  - "tests/mutation-scope.test.ts"
  - "tests/nightly-workflow.test.ts"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-309
---

# T-P2-154 — Implement D-16: the front-core scope, step 67 and DoD rows 45/52 in one merge

> **Status:** `done` · **Size:** M · **Lane:** process · **Priority:** critical-path
> **Decision:** [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) (owner-delegated panel, 2026-12-14), amending [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) decisions 1, 11 and 12 for front. **§7 exception (a):** the diff touches `scripts/**`, so this is a solo merge with the implementer's one full check. It is the next merge after the D-16 plan commit: no phase exit and no step-67 claim runs between the two.

## Goal

The code, the check steps and the spec say what D-16 decided, in **one** merge: exits and releases need audit attestations of tsir, translate and **front-core** (a scoped attestation over the committed list `.plan/mutation-scope.json#front-core`) plus the front refusal-guard census; front-rest is measured and reported advisory; the runner's defaults and liveness follow; DoD rows 45 and 52 change through CCR-EL-309.

## Why

D-16 narrows merge-gate 45 for front because gating all of front costs about 1,500 to 2,000+ machine-h per exit set on the shared machine, which stalled P2, while the soundness-relevant front code (admission verdicts and analysis summaries) stays binding. Today `scripts/mutation-policy.mjs:74` has `EXIT_PACKAGES = ["tsir", "front", "translate"]`, the runner attests whole front by default, and DoD row 45 says the whole package. Until this lands, D-16 is a plan decision only (D-16 header): the docs are not described as in force, and no exit runs. A partial landing (code without spec, or the reverse) would leave step 67 and the DoD disagreeing, so it is one merge (panelist 3's code-coherence discipline).

## Read first

- [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) in full (the core list, the core criterion, the census, front-rest, the invariants); D-15 decisions 3, 5, 11 and 12.
- `scripts/mutation-ledger.mjs` (the verifier, manifest shard scope, `isInputPath`); `scripts/mutation-policy.mjs` (`EXIT_PACKAGES`, rule (a), the release/exit checks); `scripts/check-steps/67-mutation-policy.mjs`; `scripts/mutation-runner.mjs` (package order near lines 11 and 887, `liveness()`, `PACKAGES` from `stryker.config.gate.mjs`); `.github/workflows/nightly.yml` (liveness job text).
- `spec/process/definitions-of-done.md` rows 45 and 52 and the Planned-gates row; `spec/README.md` (CCR history); PROTOCOL §14 (the D-16 bullets) and §8 (the evidence row).

## Deliverables

1. `.plan/mutation-scope.json`: `{ "front-core": [...], "front-rest": [...] }`, paths relative to the repo root, exactly the D-16 lists (`ownership/**` and `registry/**` expanded or kept as globs, one convention, documented in the file's companion test). A check (inside step 67 or a new cheap check step, whichever keeps `pnpm check` fast) fails when a `packages/front/src/**/*.ts` file (not `*.d.ts`) is in neither list or in both; a new file goes to core.
2. Verifier (`scripts/mutation-ledger.mjs`): a front attestation is accepted only when its manifest records `scope = front-core`, the recorded scope equals `.plan/mutation-scope.json#front-core` at the attested commit C (`git show C:.plan/mutation-scope.json`), and the merged key set equals the enumeration at C restricted to that scope (out-of-scope mutants dropped before the merge, D-15 decision 3). A front-rest report is never an attestation.
3. Policy (`scripts/mutation-policy.mjs`): `EXIT_PACKAGES` = tsir, translate and front-core (scoped); a new `ADVISORY_PACKAGES` = front-rest; rule (a) (a red package admits only remediation merges) scoped to front-core files for front. The census requirement is read from the record T-P2-155 publishes; until T-P2-155 lands, step 67 at an exit reports the census as missing (a failing exit, not a pass).
4. Runner (`scripts/mutation-runner.mjs`): default order tsir, translate, front-core, with front-rest only in idle slots; `liveness()` reads only `EXIT_PACKAGES`; reports name "front-rest: N at `<sha>` (advisory, D-16)".
5. `nightly.yml`: comment and step text say tsir, translate and front-core.
6. DoD via **CCR-EL-309** (or the next free CCR id if it was taken; cite it): row 45 reads "Stryker measures `@ts-lean/tsir` and `@ts-lean/translate` over the whole package, and `@ts-lean/front` over the committed front-core scope (D-16). A run fails below 80. Nothing in scope is excluded (D-15 decision 8). front-rest is measured and reported advisory. Mutation runs only on the dedicated runner, never on CI."; row 52: exit packages = tsir, translate, front-core plus the front refusal-guard census at 100 %; rule (a) applies to front-core files only; PR-mode admission runs through runner jobs; the Planned-gates row to match; a Change History row and a matching `spec/README.md` line.
7. A grep of the repo for stale "tsir, front and translate" / "front.*attest" statements in live code comments and the spec; fix each in this merge (done task files' history is left as written).

## Instructions

1. Write the tests first (Acceptance). Never run Stryker or `mutation-enumerate.mjs` in tests or in this session; use fixture manifests and fixture enumerations.
2. Implement Deliverables 1 to 5, then the CCR (Deliverable 6), then the grep (Deliverable 7).
3. Do not change the threshold (80), the profiles, the equivalence register or the 2 % stop; do not edit PRD.md.
4. Never stop, restart or edit the live `tsl-mutation-runner` unit or its state directory; the orchestrator restarts it after the merge.

## Acceptance criteria

- [x] tests pin both lists of `.plan/mutation-scope.json` (exact D-16 members) and show the coverage check failing for a front src file in neither list and in both — `npx vitest run tests/mutation-scope.test.ts`
- [x] tests show the verifier rejecting a front attestation with no recorded scope, a scope differing from the committed list at C, and a key set differing from the scoped enumeration; and accepting a matching scoped one — `npx vitest run tests/mutation-ledger.test.ts`
- [x] tests show step 67 passing with tsir + translate + front-core (no full-front attestation) and failing with a narrower front scope or without translate; rule (a) not triggered by a front-rest-only change — `npx vitest run tests/mutation-gate.test.ts`
- [x] tests show `liveness()` ignoring front-rest and the runner's default order — `npx vitest run tests/mutation-runner.test.ts`
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [x] `npx vitest run tests/check-plan.test.ts` and `node scripts/check-plan.mjs` exit 0
- [x] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's, or the merge train §9.1)

## Pitfalls

- The input hash is repo-wide (`isInputPath`): scoping front does not change staleness. Do not add a per-scope input hash.
- `registry/**` includes `.d.ts` files; the mutate scope is `*.ts` minus `*.d.ts`, as today.
- A front attestation from before this merge (full front) is not a front-core attestation unless the verifier can recompute it restricted to the scope with a recorded scope; do not special-case old manifests silently, report them.

## Out of scope

- The census selector and its runner job (T-P2-155); the runner job spool (T-P2-156); raising any score (area tasks, T-P2-64, T-P2-69).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-14 · orchestrator · created
- 2026-12-14 orchestrator: filed (D-16).

### 2026-12-14T23:55Z · wf78-impl-T-P2-154 · todo → claimed → in-progress → review
- Did (D-16 in code and spec, one merge):
  - `.plan/mutation-scope.json`: `{ "front-core": [22 files], "front-rest": [22 files] }`, exact sorted paths (globs expanded, no `*.d.ts`), exactly the D-16 lists; the convention is documented in `tests/mutation-scope.test.ts`.
  - `scripts/mutation-ledger.mjs`: `SCOPE_PATH`, `SCOPES`, `ATTESTED_SCOPE = { front: "front-core" }`, `parseScopeFile` (exact keys, exact `packages/front/src/**/*.ts` paths, sorted, unique, no file in two lists), `scopesAt`, `scopeCoverage` (a source in no list; a listed file not tracked). `verify` clause `scope`: a front evidence must record `scope: { name: "front-core", files }` equal to `git show C:.plan/mutation-scope.json#front-core`; that list then is the runs' full mutate scope and restricts the enumeration (out-of-scope mutants dropped); no scope, `front-rest`, or a list differing from C is refused; a whole-package package (tsir, translate, demo) with a scope is refused. `verify` returns `scope`; `manifestOf` records `scope: { name, files }` for a scoped attestation only; `readAttestation` reports a manifest scope that is not the evidence's as an integrity failure. The worker mutates exactly the committed list when `TSL_LEDGER_SCOPE` (`SCOPE_ENV`) names a scope (only from a run's env; `workerEnv` drops the shell's), via `coldOptions`/`seededOptions` `mutate`; `reconfirmTimeouts` passes the evidence's scope.
  - `scripts/mutation-policy.mjs`: `EXIT_PACKAGES = ["tsir", "translate", "front-core"]`, `ADVISORY_PACKAGES = ["front-rest"]`, `unitOf`, `CENSUS_TASK`, `censusProblem` (always "missing" until T-P2-155: a failing exit, never a pass; injectable as `census`). Exit check per unit: front-core needs a front attestation whose verified scope is front-core and whose list equals the committed list at HEAD too (a plan-only commit can change the list without changing the input hash); a whole-front one is reported "records no scope". Rule (a) for front: front-rest source files at HEAD are `outside` (`touchedPackage(..., outside)`); tests and other front files still touch. New (d): step 67 fails when `.plan/mutation-scope.json` is missing/invalid or does not list every tracked front source once.
  - `scripts/mutation-runner.mjs`: default units `EXIT_PACKAGES` (tsir, translate, front-core); `attestPackage` maps a unit to its ledger package and scope (enumeration `--mutate` the list, `TSL_LEDGER_SCOPE` on every run, evidence `scope`; "already attested" only with the same recorded list); `liveness` defaults to `EXIT_PACKAGES`, labels by unit, reads the ledger package's heartbeat, fails `UNSCOPED` when front's newest attestation is not front-core, never reads front-rest; `measureAdvisory` (front-rest: one cold run over the list, scored against the restricted enumeration, posted to `advisory/<unit>/<commit>/<hash>/summary.json`, never under `attestations/`, logged "front-rest: N at <sha> (advisory, D-16)"); `statusLines` prints it; `--packages` accepts tsir, translate, front-core, front-rest and refuses `front`.
  - `.github/workflows/nightly.yml`, `stryker.config.gate.mjs`, `scripts/check-steps/67-mutation-policy.mjs`: comment and step text say tsir, translate and front-core.
  - DoD (CCR-EL-309, reserved at claim): row 45 opens with the Deliverable 6 text and the front-scope rule, claim form for a scoped attestation; row 52 (c) exit packages tsir + translate + front-core plus the census at 100 %, rule (a) front-core only, PR mode through runner jobs; the planned-gates row; EL-PROC-02 revision 1.118 and `spec/README.md` revision 1.309 Change History rows.
  - Deliverable 7 grep (`tsir, front,? and translate|tsir, front or translate|front.{0,40}attest`, live code and spec): fixed nightly.yml, `tests/nightly-workflow.test.ts`; left as written: `.reports/tsl/mutation-pilot/**` (historical T-P2-99 evidence), check-step 68 and `tests/test-time-budget.test.ts` (time budgets of the three packages' suites, still true), `tests/mutation-gate.test.ts:92` (`PACKAGES` stays the three Stryker packages), done task files and decision records.
- Scope amendment (§6.3): `tests/nightly-workflow.test.ts` added to touches: its liveness fixture ledgers had whole-front manifests, which the front-core liveness now refuses (6 tests failed); no claimed/in-progress/review task touches it (checked). `vitest.config.ts`: `SPAWNING_TESTS` membership only (`tests/mutation-scope.test.ts`, it runs git and imports the ledger), outside touches per §8.
- Acceptance:
  - `npx vitest run tests/mutation-scope.test.ts` → exit 0, 4 passed (lists pinned; neither list / both lists / glob / .d.ts / unsorted / keys)
  - `npx vitest run tests/mutation-ledger.test.ts` → exit 0, 57 passed (new describe "a scoped front attestation (D-16, T-P2-154)": no scope, front-rest, narrower/wider list, list moved at C, no scope file, whole-package mutate, extra/missing scoped keys, accepting a matching one, publish + re-read, reconfirm env, worker env/mutate; plus the manifest-scope integrity case)
  - `npx vitest run tests/mutation-gate.test.ts` → exit 0, 107 passed (exit units, exit-census, exit-scope: whole front / narrower / moved at HEAD / front-rest / scoped tsir / no translate; rule (a) not triggered by a front-rest-only change; scope coverage)
  - `npx vitest run tests/mutation-runner.test.ts` → exit 0, 67 passed (default order tsir, translate, front-core with the scoped enumeration/env/evidence; stale list re-attests; idle advisory only with TSL_RUNNER_ADVISORY=1 and only when every exit unit was skipped; liveness ignoring front-rest, UNSCOPED, front heartbeat, missing translate)
  - `npx vitest run tests/nightly-workflow.test.ts` → exit 0, 28 passed; `npx vitest run tests/check-plan.test.ts tests/vitest-projects.test.ts` → exit 0; `tests/mutation-incremental.test.ts tests/mutation-timeouts.test.ts tests/run-check.test.ts` → exit 0
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (`305 registered, 305 cited, coverage OK`)
  - `node scripts/check-plan.mjs` → exit 0 (6 warnings: 5 pre-existing T-P2-64 overlaps, stale tracker on a branch by design)
  - cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0
  - check-steps one at a time (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`): 10-plan-lint, 11-dod-table, 65-mutation, 66-mutation-attestation, 67-mutation-policy → each exit 0 (67 prints "scope: .plan/mutation-scope.json lists every front source file once (front-core 22, front-rest 22)")
  - `pnpm check` (§7 exception (a), the implementer's one run, worktree, HEAD dea855443) → exit 0; vitest 503 passed / 1 failed file = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests; 96 steps ok. The reviewer's run is still due.
- Tree: dea855443 (tree f66303b585822a72f1f98a1406353a761fcb334f); base main ceb80b05f.
- Baseline-only: yes.
- Probes (implementer mutations, each applied alone, killing test run with `-t`; 37 run, 37 killed, 0 survivors): M1 whole-package scope refusal removed -> "refuses a scope on a package attested whole"; M2 no-scope refusal removed, M3 front-rest-name refusal removed -> "refuses a front attestation that records no scope…"; M4 committed-list check off -> "refuses a recorded scope that differs…"; M5 enumeration not restricted, M6 full scope not the list -> "accepts a front-core attestation…"; M7 manifest/evidence scope integrity off -> "check-step 66 fails on a broken ledger entry…"; M8 manifest drops scope -> "publishes the scope in the manifest…"; M9 workerEnv keeps shell scope, M10 coldOptions ignores mutate, M12 empty list accepted -> "the worker mutates exactly…"; M11 reconfirm drops scope env -> "the timeout re-confirmation of a scoped attestation…"; S1 file in two lists, S5 unlisted file, S6 listed missing file -> mutation-scope "fails the coverage check…"; S2 unsorted, S3 glob/.d.ts, S4 keys -> "refuses a glob…"; P1 coverage not reported, P2 missing file not an error -> "scope coverage…"; P3 outside list empty -> "red-admit: a change to a front-rest source file…"; P4 touchedPackage ignores outside -> "touchedPackage leaves out…"; P5 scope-name check, P6 HEAD-list check -> "exit-scope…"; P7 census never required -> "exit-census…"; P8 EXIT_PACKAGES keeps front -> "the exit units are…"; R1 already ignores list -> "front-core is already attested only by…"; R2 audit env, R3 enumeration, R4 evidence scope, R6 idle without skipped-only -> "the default run attests…"; R5 idle without opt-in, R11 advisory re-measured -> "an idle run…"; R7 UNSCOPED, R8 heartbeat by unit name, R9 liveness includes front-rest -> "liveness reads tsir, translate and front-core only…"; R10 `--packages front` accepted -> "parses run and status…".
- Regenerated artifacts: unchanged (none listed).
- Flakes: none.
- Evidence: this handoff; branch tsl/T-P2-154-mutation-gate-scope-d16.
- Deviations:
  1. front-rest idle-slot measurement is opt-in (`TSL_RUNNER_ADVISORY=1` in the runner env) besides "every exit unit skipped": a front-rest cold run (types.ts alone was projected at about 1,200 machine-h) in the sequential runner would hold the lock and delay the next binding attestation of a new main for days until T-P2-156's spool gives it its own slot. `--packages front-rest` runs it explicitly. Reviewer or orchestrator may flip the default; it is one condition in `runOnce`.
  2. The census reader is a stub (`censusProblem`, always missing) by design of Deliverable 3; T-P2-155 replaces it with the record reader (the `census` option of `evaluate` is the seam).
  3. PROTOCOL/task text conflict, reported: the task says "never run Stryker in tests or in this session", but the acceptance commands `npx vitest run tests/mutation-ledger.test.ts` / `tests/mutation-runner.test.ts` (and `pnpm check`) run the pre-existing beforeAll fixture runs (`mutation-ledger.mjs --worker` on the one-file `demo` fixture, seconds each). They were run (acceptance, mutations of the ledger/runner files, the full check) with `pgrep -fc 'exec stryker run'` at 2 (< 3, the prompt's cap). No new test starts Stryker: every new test builds reports in memory or uses fake stages.
- Open: the orchestrator restarts the live `tsl-mutation-runner` after the merge (untouched here). Old whole-front attestations: none on the ledger (only tsir), so nothing to migrate; any future one is refused by the verifier, not special-cased.
- Next: reviewer runs §9 solo (§7 exception (a)); T-P2-156 then T-P2-155 (census record + reader for `censusProblem`).

### 2026-12-14T23:05Z · wf78-rev-T-P2-154 · review → in-progress (changes requested)
- Reviewed branch head 50c6833d8 (base ceb80b05f) per §9 steps 1 to 4. Solo exception (§7 (a), `scripts/**`): no full check run, since the outcome is not approve.
- Step 1: the diff matches Deliverables 1 to 7 and D-16 (both scope lists equal the D-16 members, 22 + 22; `write-fs.d.ts` in neither list); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` is empty; the files changed are the touches plus a `SPAWNING_TESTS`-only hunk in `vitest.config.ts` (§8). The §6.3 amendment for `tests/nightly-workflow.test.ts` is recorded. Deliverable 7 grep: the remaining "tsir, front, translate" hits name the Stryker `PACKAGES` (step 68, mutation-gate/enumerate/run-check tests), still true.
- Deviations: 1 (front-rest idle measurement opt-in via `TSL_RUNNER_ADVISORY=1`) accepted: it stays "only in idle slots" (D-16 2c), and a days-long front-rest run in the sequential runner would delay the next binding attestation; the orchestrator sets the unit env if it wants it on. 2 (census stub always missing) accepted: Deliverable 3 requires it. 3 (conflict, reported again): the acceptance suites `tests/mutation-ledger.test.ts` and `tests/mutation-runner.test.ts` start `mutation-ledger.mjs --worker` fixture runs on the one-file `demo` package, which PROTOCOL §14 (D-16: "only the runner starts Stryker-class processes") forbids to agents; every reviewer full check runs them too. The orchestrator should amend §14 (or the tests) explicitly. The reviewer ran each of those suites for acceptance and probes with the machine at a combined count of 2 (the runner's worker and the grandfathered T-P2-148 run) and load ≤ 21.
- Acceptance (re-run on the branch): `npx vitest run tests/mutation-scope.test.ts tests/mutation-gate.test.ts` → exit 0, 111 passed; `npx vitest run tests/mutation-ledger.test.ts` → exit 0, 57 passed; `npx vitest run tests/mutation-runner.test.ts tests/nightly-workflow.test.ts` → exit 0, 95 passed; `check-registries && check-links && check-ccr` → exit 0 (305 registered, 305 cited); `npx vitest run tests/check-plan.test.ts` → exit 0, 189 passed; `node scripts/check-plan.mjs` → exit 0 (6 warnings, stale tracker on a branch by design).
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `npx vitest run tests/vitest-projects.test.ts tests/mutation-scope.test.ts` → 0 (11 passed); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 10-plan-lint, 11-dod-table, 65-mutation, 66-mutation-attestation, 67-mutation-policy → each 0 (67: "lists every front source file once (front-core 22, front-rest 22)").
- Reviewer probes (independent, each applied alone, targeted suites run): 8 run, 4 killed, 4 survived.
  - G1 rule (a) `outside` inverted (`name === ATTESTED_SCOPE[pkg]`) → killed by "red-admit: a change to a front-rest source file…".
  - G2 `scopeCoverage` keeps `*.d.ts` → killed by mutation-scope "covers every tracked front source file exactly once…".
  - G9 `scopeMember` only top-level files → killed by "pins front-core and front-rest…".
  - T1 (test mutation) `lower/visited-set.ts` moved from front-core to front-rest in the scope file → killed by "pins front-core and front-rest…".
  - G4 SURVIVED: `runOnce` idle condition without `options.packages === undefined`.
  - G6 SURVIVED: `readAttestation` scope integrity compares the names only (`canonicalJson(manifest.scope?.name ?? null) !== canonicalJson(evidence.scope?.name ?? null)`).
  - G5 SURVIVED: `measureAdvisory` enumeration filter `members.has(file)` → `true`.
  - G8 SURVIVED: `liveness` `date !== undefined && scope !== unit.scope` → `scope !== unit.scope`.
- Findings (checklist):
  - [ ] F1 (G6, §7 implementer mutations): the files half of the manifest/evidence scope integrity check in `readAttestation` has no killing test. The only test rewrites the manifest to `{ name: "front-core", files: [] }` over a whole-package evidence, so a check that compares only the scope names passes it. The runner's "already attested" skip (`attestPackage`) trusts `manifest.scope.files`, so this check is what makes a manifest whose list differs from its evidence a broken entry in step 66. Add a test: publish a scoped front attestation (the `frontRepo` fixture of the D-16 describe), rewrite its manifest to the same name with another list (for example `files: []` or `[A, B]`), and expect `"<dir>: the manifest's scope is not the evidence's (D-16)"`.
  - [ ] F2 (G4, §7): the guard `options.packages === undefined` in `runOnce`'s `idle` has no killing test. With it removed, an explicit `--packages tsir` (or `tsir,translate,front-core`) run under `TSL_RUNNER_ADVISORY=1` whose units are all skipped starts a front-rest measurement, which the header says happens only in the default run or when `--packages` names front-rest. Add a test in "D-16 (T-P2-154): the runner's units…": `runOnce({ packages: ["tsir"], env: { TSL_LEDGER_PUSH: "0", TSL_RUNNER_ADVISORY: "1" }, … })` on an attested tsir posts no `advisory/` summary and calls no enumerate or cold stage.
  - [ ] F3 (G5): either a test where the enumeration stage returns files outside the front-rest list and the advisory score ignores them, or a recorded equivalence justification (with the real `enumerate`, `mutate` already narrows the plan to the list, so the filter is a no-op on reachable inputs).
  - [ ] F4 (G8): either a test that an unreadable manifest of a scoped unit reports `UNREADABLE`, not `UNSCOPED`, or a recorded justification (both lines fail the check; only the label differs).
  - [ ] F5 (nit): the `measureAdvisory` doc comment says it returns `outcome: "advisory" | "skipped" | "failed"`, but its `catch` returns `"skipped"`, so it never returns `"failed"`. Fix the comment, or the code if `"failed"` was meant.
- Next review: re-run steps 1 to 4 on the new diff and the F1 to F4 tests and mutations. Then, since this is a §7 (a) solo exception, rebase, run the full `pnpm check` once, and merge solo.

### 2026-12-14T23:06Z · wf78-impl-T-P2-154 · in-progress → review (F1 to F5 fixed)
- Did:
  - [x] F1 (G6): `tests/mutation-ledger.test.ts` (D-16 describe, `frontRepo`): "a manifest recording the evidence's scope name with another file list is a broken ledger entry (the runner's skip trusts it)": publishes a scoped front-core attestation, rewrites its manifest to `{ name: "front-core", files: [A, B] }` and to `files: []`, expects `["<dir>: the manifest's scope is not the evidence's (D-16)"]` each time, and `[]` after restoring it.
  - [x] F2 (G4): `tests/mutation-runner.test.ts` (D-16 describe): "an explicit --packages run whose units are all attested is not an idle slot, even with TSL_RUNNER_ADVISORY=1": `runOnce({ packages: ["tsir"], env: { TSL_LEDGER_PUSH: "0", TSL_RUNNER_ADVISORY: "1" } })` on an attested tsir → results `[tsir skipped]`, no enumerate or cold stage, no `idle:` log line, nothing under `advisory/` on the ledger.
  - [x] F3 (G5): a test, not a justification: "the advisory score counts only the enumeration's mutants in the front-rest list": `--packages front-rest` with an enumerate stage that also returns a front-core file; the advisory result and the posted summary score strict 100 with `statusCounts` total 1, missing 0 (without the filter: 50, the outside mutant counted missing).
  - [x] F4 (G8): a test: "liveness labels a scoped unit's manifest with no readable date UNREADABLE, not UNSCOPED": a front manifest with neither date nor scope → `front-core: UNREADABLE: …`, no UNSCOPED line.
  - [x] F5: `measureAdvisory`'s doc comment now says it returns `"advisory" | "skipped"`, a failure being logged and returned as `skipped` with the reason `advisory measurement failed: …` (the code was right: an advisory failure never fails the run, D-16).
- Implementer mutations (each applied alone with a script, killing test run with `-t`, file restored): G6 names-only scope integrity → killed by the F1 test; G4 `options.packages === undefined` removed → killed by the F2 test; G5 `members.has(file)` → `true` → killed by the F3 test; G8 `date !== undefined &&` removed → killed by the F4 test. 4 run, 4 killed, 0 survivors.
- How the tests were run (PROTOCOL §14 under D-16: "only the dedicated runner starts Stryker-class processes"): both suites' top-level `beforeAll` starts real `mutation-ledger.mjs --worker` fixture runs on the `demo` package, and the machine already had a combined Stryker-class count of 2 (`pgrep -fc 'exec stryker run'` 1 + `pgrep -fc 'mutation-(ledger|enumerate)\.mjs --worker'` 1) at a 1-minute load of 30 to 39. So I ran no full suite: throwaway untracked copies `tests/zz-tmp-d16-mutation-{ledger,runner}.test.ts` with only the top-level `beforeAll(` turned into `void (` (a script in my private scratch dir), filtered with `-t "D-16"` (nested fixture hooks then skip), deleted afterwards, never committed. No Stryker-class process was started by this session.
  - `npx vitest run tests/zz-tmp-d16-mutation-runner.test.ts -t "D-16"` → exit 0, 7 passed (the D-16 describe, 3 new tests included), 63 skipped.
  - `npx vitest run tests/zz-tmp-d16-mutation-ledger.test.ts -t "D-16"` → 8 passed (the new F1 test included), 1 failed: the unchanged "refuses a scope on a package attested whole", which uses the disabled top-level fixture (`C1`/`cold` undefined: `git ls-tree … undefined`), not a regression; it passed in the previous handoff and the reviewer's run.
  - The rest of both suites is unchanged by this diff (only new `it` blocks and a doc comment); the reviewer's §9 step 5 full check runs them whole.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (706 tasks valid, 6 warnings: the pre-existing T-P2-148/T-P2-64 overlaps and the stale tracker on a branch by design); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 66-mutation-attestation` → 0; `--step 67-mutation-policy` → 0. Step 65 not re-run: the diff changes no package source and no input it reads.
- `pnpm check` exits 0: deferred to §9 step 5 (the earlier implementer run under §7 (a) stands for the first round; this round changes only tests and a comment).
- Files changed this round: `scripts/mutation-runner.mjs` (comment only), `tests/mutation-ledger.test.ts`, `tests/mutation-runner.test.ts`; all inside touches.
- Protocol conflict, reported again (unchanged, for the orchestrator): `tests/mutation-ledger.test.ts` and `tests/mutation-runner.test.ts` are acceptance commands and part of `pnpm check`, and their top-level `beforeAll` starts `mutation-ledger.mjs --worker` fixture runs, which §14 under D-16 forbids to agents. Either §14 gets an explicit exemption for these seconds-long one-file fixture runs (counted against the cap of 2), or the suites move their fixture runs behind the runner (a follow-up task). Until then a reviewer cannot run the acceptance commands as written without breaching §14 when the machine already has 2 Stryker-class processes.
- Open: none in the findings. Next: reviewer repeats §9 steps 1 to 4 on the new diff, then the solo full gate (§7 (a)) and merge.

### 2026-12-14T23:55Z · wf78-rev-T-P2-154 · review → done (approved, solo)
- Re-reviewed per §9 steps 1 to 5 on the fix round (e9a747298, rebased). Solo exception: §7 (a) (the diff touches `scripts/**`), so `train: solo`: one full gate run by the reviewer, merged alone.
- Step 1: the round adds the F1 to F4 tests and the F5 comment only, all inside touches; whole diff vs `main` = the 14 touches + the `SPAWNING_TESTS`-only hunk of `vitest.config.ts` (§8) + this task file; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty. F1 to F5 each closed as asked (read in the diff). Deviation 1 (how the implementer ran the suites) is moot: the reviewer ran both suites whole. Deviation 2 (§14 vs the fixture `mutation-ledger.mjs --worker` runs of `tests/mutation-ledger.test.ts`/`tests/mutation-runner.test.ts`, which every `pnpm check` also runs): still open for the orchestrator; the reviewer ran them, and the full check, only with the machine's real Stryker-class count at 1 (the runner's cold worker; `pgrep -fc 'exec stryker run'` matched only the pgrep shell itself), so the count stayed within the cap of 2; load ≤ 13 at each start.
- Acceptance (re-run on the branch, before the rebase): `npx vitest run tests/mutation-scope.test.ts tests/mutation-gate.test.ts` → 0, 111 passed; `npx vitest run tests/mutation-ledger.test.ts` → 0, 58 passed (F1 test included); `npx vitest run tests/mutation-runner.test.ts tests/nightly-workflow.test.ts` → 0, 98 passed (F2 to F4 tests included); `check-registries && check-links && check-ccr` → 0 (305 registered, 305 cited); `npx vitest run tests/check-plan.test.ts` → 0, 189 passed; `node scripts/check-plan.mjs` → 0 (6 warnings: pre-existing T-P2-148/T-P2-64 overlaps, stale tracker on a branch by design).
- Reviewer probes (independent, each applied alone with a script, targeted suite run, file restored): 6 run, 4 killed, 2 survived.
  - Q2 rule (a) `outside` also holds front-core (`name !== ATTESTED_SCOPE[pkg]` → `true`) → killed by "red-admit: a change to a front-rest source file…".
  - Q3 verify: an unreadable scope at C not a failure → killed by "refuses a recorded scope that differs from the committed list at C…".
  - Q6 `advisoryDir` under `attestations/` → killed by "an idle run … posts a non-attestation summary".
  - Q7 `scopeCoverage` does not report an unlisted file → killed by mutation-scope "fails the coverage check for a front source file in neither list…".
  - Q4 SURVIVED, equivalent in verdict: the exit check accepts a front-core attestation when `.plan/mutation-scope.json` is unreadable at HEAD (`scopes === null ||` → `scopes !== null &&`); step 67's (d) clause already fails the step on that same condition, so the step's exit status is unchanged on every reachable input (only the exit line's wording differs).
  - Q5 SURVIVED, fail-safe: `readAttestation` accepts a manifest with no scope over a scoped evidence. Every reader of the manifest's scope then fails safe (liveness reports `UNSCOPED`; the runner's "already attested" skip does not match and re-attests), and the exit check reads the verified evidence's scope, so no false attestation results. Not a bounce; a one-line test is a candidate for T-P2-155/156.
- Cheap gates (rebased onto ebfb8b279): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0; `npx vitest run tests/vitest-projects.test.ts tests/mutation-scope.test.ts tests/mutation-gate.test.ts` → 0, 118 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 10-plan-lint, 11-dod-table, 66-mutation-attestation, 67-mutation-policy → each 0 (67: "lists every front source file once (front-core 22, front-rest 22)").
- R4: no regenerated artifact listed; none changed.
- Full gate (solo, §7 (a)): `pnpm check` in the worktree at 97f581e7a (rebased onto ebfb8b279) → exit 0, "run-check: all steps passed"; vitest 3 failed | 16437 passed, the 3 failures = the KNOWN-FAILURE `evaluate-decision.differential` tests. Baseline-only: yes. This ticks "`pnpm check` exits 0".
- Main moved during the run (ebfb8b279 → 79a07a6c7: T-P6-06 train, front/drt/cli/translate packages, `SPAWNING_TESTS`, census; T-P6-09 claim), none touching this task's files. Rebased cleanly (the `SPAWNING_TESTS` hunks merge), and re-ran what those commits can affect: `pnpm typecheck:packages` → 0; `node scripts/check-plan.mjs` → 0; `npx vitest run tests/vitest-projects.test.ts tests/mutation-scope.test.ts tests/mutation-gate.test.ts` → 0, 118 passed (no new front source file: expr.ts, module.ts, types.ts modified only); steps 65-mutation, 66-mutation-attestation, 67-mutation-policy → each 0.
- train: solo. Merged by the reviewer. Next: the orchestrator restarts the live `tsl-mutation-runner` (D-16 order takes effect); T-P2-156 then T-P2-155.
