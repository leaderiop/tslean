---
id: T-P2-154
title: "Implement D-16 in code and spec in one merge: committed front-core/front-rest scope, verifier scope enforcement, step 67 exit packages tsir + translate + front-core, runner defaults and liveness, DoD rows 45/52 (CCR-EL-309)"
phase: P2
lane: process
status: review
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

> **Status:** `review` · **Size:** M · **Lane:** process · **Priority:** critical-path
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
  - `npx vitest run tests/mutation-ledger.test.ts` → exit 0, 58 passed (new describe "a scoped front attestation (D-16, T-P2-154)": no scope, front-rest, narrower/wider list, list moved at C, no scope file, whole-package mutate, extra/missing scoped keys, accepting a matching one, publish + re-read, reconfirm env, worker env/mutate; plus the manifest-scope integrity case)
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
