---
id: T-P2-146
title: "Front mutation area adapters-effect-file: adapters/effect.ts reaches a strict full-denominator score ≥ 80 on a cold narrowed run (split of T-P2-126)"
phase: P2
lane: front
status: blocked
owner: wf81-impl-T-P2-146
claimed_at: 2026-12-15T15:23:43Z
size: L
priority: normal
depends_on: [T-P2-95, T-P2-109, T-P2-120, T-P2-121, T-P2-156]
human_gate: null
touches:
  - "packages/front/test/mutation-adapters-effect*.test.ts"
  - "packages/front/test/fixtures/mutation-adapters-effect*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-146 — Front mutation area `adapters-effect-file`

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decisions 1, 8, 9, 10. Filed 2026-12-14 by the orchestrator, splitting T-P2-126 (dropped) with T-P2-147 along file lines; T-P2-64 depends on it.
> **Rescoped by [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) (2026-12-14):** front-core area (binding). Its run is a runner **survey job** (T-P2-156), never an agent-started Stryker run; acceptance is progress evidence, the claim is T-P2-64's scoped front-core attestation.

## Goal

The area `packages/front/src/adapters/effect.ts` reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** run narrowed to the area at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim is T-P2-64's attestation.

## Why (measured)

T-P2-126's cost projection (its handoff log, 2026-12-13, after T-P2-121's static reduction) put its whole area above the 100 machine-h stop line: the cost is the breadth of dynamic coverage (front code that nearly every front test reaches, at about 130 ms per test), not static mutants. This area is a single file, so it cannot be split further (line-range slices are not an area, D-15 Findings); the projection for it is about 100 machine-h (128.4 bound) at T-P2-99's k = 0.78, and the stop line is raised to about 140 machine-h for it. Read T-P2-126's handoff for the per-file and per-function breakdown.

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10; T-P2-64's handoff (census); T-P2-121's handoff (the static count after its change).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`; `.plan/mutation-equivalents.json` (T-P2-109).
- T-P2-111 (a cold area run, with the report checks) and T-P2-63's handoff (golden-of-observable-output kills for data tables).
- T-P2-126's handoff log (the projection this split is based on).

## Deliverables

- New in-process test files `packages/front/test/mutation-adapters-effect*.test.ts` (fixtures under `packages/front/test/fixtures/mutation-adapters-effect*/`) if the first cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the byte-equality and enumeration checks below.

## Instructions

1. Request a **survey job** on the runner's spool (T-P2-156; D-16 decision 3; PROTOCOL §14): profile `iterate`, cold and non-incremental, mutate scope `packages/front/src/adapters/effect.ts`, at the branch head commit, stop line about **140 machine-h**. The runner first enumerates at the head narrowed to the scope and projects the cost from covering-test time; above the stop line it publishes a projection record and does not run, and this task stops and reports (§10). No agent starts `stryker run` or `mutation-enumerate.mjs` (D-16). **Interim, only until T-P2-156 lands:** the orchestrator may start this task's run as the single interim agent-run PROTOCOL §14 allows (front-core only; `pgrep -fc "exec stryker run"` + `pgrep -fc "mutation-(ledger|enumerate)\.mjs --worker"` below 2; 1-minute load ≤ 24), with `node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/adapters/effect.ts --json --timing` (same stop line) and then `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/adapters/effect.ts npx stryker run stryker.config.mjs` (cold: `TSL_STRYKER_INCREMENTAL` unset, no `incremental.json`; detached with nohup, an exit file and repeated foreground `timeout 540` polls).
2. Take the survey report from `mutation-ledger` (marked non-attestation; cite the job and its sha256) or, for the interim run, copy the JSON report to `.tmp/` in the worktree and record its sha256.
3. Check the report: every `files[*].source` and `testFiles[*].source` equals `git show <head>:<path>`; the mutant set equals step 1's enumeration.
4. Compute the strict full-denominator score with `fullDenominatorScore`: detected = Killed + `Hit limit reached` Timeouts + time-based Timeouts re-confirmed at 1-minute load ≤ 24 with `timeoutFactor` ×2 (D-15 Decision 9); denominator = every enumerated mutant. Equivalents adjust nothing unless they are entries of the committed register (T-P2-109).
5. If the strict score is below 80, kill survivors in the new files above (assert behaviour the spec or a model states, not the mutant's text; a data row of a built-in or adapter table is killed by a test that reads that row's observable effect; spawn no process; check each kill by applying the mutant alone and restoring the source, and list it as `mutation -> killing test`), then request one more survey at the new head and repeat steps 2 to 4.

## Acceptance criteria

- [ ] the final **cold, non-incremental** runner survey (or the §14 interim run, instruction 1) at the branch head reaches a strict full-denominator score ≥ 80 over the enumerated mutants; cite the head commit, the survey job (or the command), the standard and the strict score, the Killed/Survived/NoCoverage/RuntimeError/Timeout (Hit-limit vs time-based) counts, the report path and sha256
- [ ] every report source and test file is byte-equal to `git show <head>:<path>`, and the mutant set equals the enumeration at the head (cite both results)
- [ ] `npx vitest run packages/front` green
- [ ] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- An incremental run, a run at another commit, or a report copied from another worktree is not acceptance evidence (D-15 Decisions 1 and 7). Line-range slices of a file are not an area (cut-spanning mutants, D-15 Findings).
- A handoff-only equivalent never adjusts the score (D-15 Decision 10); more than 2 % registered equivalents in front stops for an owner decision. `// Stryker disable` stays forbidden.
- Without T-P2-120 the committed config's dry run fails (45 source-text tests); a run with a private `TSL_STRYKER_SKIP_FILE` is not acceptance evidence.
- New test files that spawn processes must be classified (`vitest.config.ts` `SPAWNING_TESTS`, `tests/vitest-projects.test.ts` rule (d)); prefer in-process tests.

## Out of scope

- `src` and Stryker config changes; the other areas; the package attestation (T-P2-64). The sibling split T-P2-147.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-14 · orchestrator · created
- Split from T-P2-126 (above the 100 machine-h stop line). Area: `packages/front/src/adapters/effect.ts`. Projection: about 100 machine-h (128.4 bound). Stop line: about 140 machine-h.

### 2026-12-14 · orchestrator · todo → todo (rescoped, D-16)
- Area unchanged (`adapters/effect.ts`, front-core: Effect admission keyed on declaration origin, 52 TSL-E sites); stop line unchanged (about 140 machine-h). The run is a T-P2-156 runner survey job (or the PROTOCOL §14 interim single front-core run until T-P2-156 lands); T-P2-156 added to depends_on; kills are listed as `mutation -> killing test` (hand-applied). [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md).

### 2026-12-15T15:58Z · wf81-impl-T-P2-146 · in-progress → blocked (waiting on runner survey T-P2-146-survey-2)
- Did: claimed (`ffd00e67e`); worktree `../tsl-T-P2-146`, branch `tsl/T-P2-146-adapters-effect-file`. Started no Stryker-class process (§14, D-16). Wrote kills from static reading of `adapters/effect.ts` while the spool is busy: three new in-process test files (34 tests) and two committed fixtures, no `src`/config change.
  - `packages/front/test/mutation-adapters-effect.test.ts` over `fixtures/mutation-adapters-effect/` (runtime-types, ports, rows, data, propagation): the exact outcome of every fixture declaration and every located message (EL-COMP-011 §4/§5/§6/§9): each `RUNTIME_MODULES` type is TSL-E401 `<module>.<Name>`; const/class port recognizers (literal key, named identifier type, two type arguments, one `extends` clause, `static readonly` function accessors, stray members); services record sorted by key (two pairs, opposite declaration and union orders) and sanitized name; one identifier with two keys (E403) vs one key (admitted); Tag.use/useSync arity; optional-chained port operations (both `?.` positions); row checks (sync thunk, `all` spread/non-effects, Effect operand/handler, literal catchTag tag, never handler success, too many args); data-class kinds and member refusals; Schema-receiver `pipe`; a local shadowing `Effect`; refusals propagating out of a port's operations record, a row argument, a Tag.use callback, an accessor and a port operation argument, an `all` tuple.
  - `packages/front/test/mutation-adapters-effect-pure.test.ts`: `effectComputationUse` (messages, line suffix, never/lib models, first-use order), `embedsError`/`embedsRequirements` (every branch of the variant/sub-union/record comparison), `effectChannels`, `spanIn`, the model-id constants.
  - `packages/front/test/mutation-adapters-effect-domains.test.ts` over `fixtures/mutation-adapters-effect-domains/`: `schemaInputDomains` had no front-package test (only `packages/drt/test/schema.test.ts`, outside the front Stryker test set), so every mutant of `moduleNames`/`schemaOfTypeNode`/`schemaInputDomains` was NoCoverage: exact domain list, ids, module paths, exported flag, parameter spans, and 20 non-domain forms.
- Survey jobs (spool `.plan/mutation-jobs.json`, §5-locked plan commits): `T-P2-146-survey-1` (`0fe08989c`, cold `iterate`, scope `packages/front/src/adapters/effect.ts`, stop line 140 machine-h) at `fd20fce5ab5d` (the branch before the tests); `T-P2-146-survey-2` (`9be1bc04e`, retargeted while queued in `4ca9e5870` and `3532b587f`) at **`f40cd99383c4`**, the test head (this handoff commit changes only this task file). Finding: the live jobs batch (pid 1334407) pinned the spool at `d7f5cd3ae` (15:30:55Z) and runs that snapshot's six jobs (`runJobs` reads the spool once per run), so a retarget committed after the pin is not seen by it: my retargets of survey-1 (`386ec5403`, `03877a976`) were reverted in `9be1bc04e` so the spool states what the batch runs; survey-1 will run at the pre-test commit (its survivor list is still usable for iteration). Order: T-P2-151 (running since 15:51Z at concurrency 2, projected 78.2 machine-h), T-P2-135, T-P2-146-survey-1, T-P2-152, T-P2-150, T-P2-124; survey-2 joins the next batch.
- Pre-review gate (§7) at `b97b6836` (since then a comment-only change in the three new files):
  - `npx vitest run packages/front` → exit 0, 155 files, 8549 tests passed (404 s; also green at `ac718a0e`, 460 s)
  - `npx vitest run tests/vitest-projects.test.ts packages/front/test/mutation-adapters-effect*.test.ts` at `f40cd993` → exit 0, 4 files, 41 tests (rule (d) first failed on the word "spawn" in my doc comments; reworded, no SPAWNING_TESTS change: the files start no process)
  - check-steps: none applies (no refusal code, corpus extraction outcome, TSIR, translator or Lean input changes; the fixtures are test fixtures outside `fixtures/`).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (710 tasks valid; the stale-tracker warning is the branch's by design).
- Kills, each hand-applied alone to `adapters/effect.ts`, the three new files run, the source restored (`mutation -> killing test`; all KILLED):
  - RUNTIME_MODULES `"fiber"`/`"managedruntime"`/`"pubsub"` → `""` -> `gives every declaration of the fixture its documented outcome`
  - `keys.size > 1` → `>= 1`; const port without the literal-key check; class port `typeArgs.length < 2` → `< 1`; `clauses.length !== 1` → false; accessor without `readonly`; accessor without FunctionExpression; Tag.use `args.length !== 1` → `> 1`; `all` spread admitted; sync thunk params unchecked; catch never-success exemption dropped; Data.TaggedError/Data.Class second type argument admitted; Data.Class name unchecked; Schema fields: shorthand refused / method admitted / no fields object admitted / computed key admitted; Context call branch dropped; `localOf` exemption dropped; rows `args.length > arity` → false; const port with an anonymous identity; `identityOfType` naming `__type`; `pipe` Schema exemption dropped and inverted; services shape / Tag.use callback / `lowerArgs` / accessor, port-op and row argument / tuple / requirement refusals not returned -> `gives every declaration of the fixture its documented outcome`
  - callee `?.` and call `?.` port-op checks (each operand) -> `gives every declaration…` / `locates every refusal with its documented message`; Data kind TaggedClass→TaggedError, `Schema.TaggedError` kind `""`, Schema value read as runtime value -> `locates every refusal with its documented message`
  - services key sort dropped -> `sorts the record's fields by port key, whatever the order of the requirement union`; sanitize `[^A-Za-z0-9]+` → `[^A-Za-z0-9]` -> `names the record by its keys with each run of other characters one underscore`
  - `.d.ts` not skipped; generic alias followed; alias shadowing ignored; `Type` → `Encoded`; const without initializer; every const exported; FunctionExpression not visited; binding-pattern const visited -> `finds exactly the parameters declared with a same-module schema's decoded type, in source order`
  - gate line suffix dropped -> `names a gen block, a yield* with and without its line…`; never model not a use -> `names a value of an Effect lib type or of the never channel type…`; embedsError field count / optionality / sub-union tag field / `sup.k === "str"` → false; embedsRequirements non-records; effectChannels arity -> the matching `embedsError`/`embedsRequirements`/`effectChannels` test
  - Survivors kept (equivalent on every reachable input of the public interface, recorded for the survey): the early `return` of a refused Effect A/E, Result A/E and Option A channel (the declaration is refused with the same code and message either way), the port-read shape/services and Tag.use read refusals (the same refusal reaches the outcome through the call's type), `option`/`result` `name.alias` (no non-alias `Option`/`Result` type symbol in effect 4.0.0-rc.117), RUNTIME_MODULES `"context"` (the context branch runs first) and `"fiberid"` (no such module in the pinned effect).
- Acceptance: [ ] strict ≥ 80 on the cold survey at the head — pending `T-P2-146-survey-2`; [ ] report byte-equality and enumeration — pending the same record; [x] `npx vitest run packages/front` green (above); [x] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → empty (0 lines); [ ] `pnpm check` exits 0 — deferred to §9 step 5.
- Blocked (§10): waiting on the runner job `T-P2-146-survey-2` at `f40cd99383c4`. Unblocking condition: its record `jobs/T-P2-146-survey-2/manifest.json` on `mutation-ledger` (`node scripts/mutation-runner.mjs status`). Next: if strict ≥ 80, run acceptance steps 3 and 4 on the record and set review; else kill the published survivors (hand-applied, as above), commit, and request `T-P2-146-survey-3` at the new head (retarget only a job no running batch has pinned). Use survey-1's survivors (pre-test commit) as soon as it publishes, ahead of survey-2.
- Deviations: 1. Status `blocked` instead of `review`: the acceptance's survey cannot exist before the spool reaches the job (days at the current queue and concurrency 2); §7 forbids `review` with an unticked acceptance line other than `pnpm check`. 2. Recommendation to the orchestrator: restarting `tsl-mutation-jobs.service` re-pins the spool (it would pick up survey-2 ahead of the rest of the old batch only by order, and would kill T-P2-151's live run), so not done here; a runner change that re-reads the spool before each job would remove the pin hazard for every retargeting agent (T-P2-150 retargeted before the pin and is unaffected).

### 2026-12-16 · orchestrator (plan-editor-d20) · plan amendment (D-20 decision 5; owner, status and touches unchanged)
- Plan amendment by the orchestrator under [D-20](../../../../.tasks/decisions/D-20-front-core-cost-calibration.md) (owner-delegated agent panel, 2026-12-16). It **adds** an acceptance path; it removes none. Owner, status, `depends_on` and `touches` are unchanged. It reaches the running agent only through the task's next spawned agent or a release and re-claim (never SendMessage); the §9 reviewer checks it is present.
- **Amended acceptance text.** The first acceptance criterion (final cold survey at the head ≥ 80) may instead be met by **area acceptance by hand-verified kills**:
  - [ ] after one cold, non-incremental runner survey at head H0 (cite the job id, H0, the report sha256, the standard and strict scores and the status counts), the area is accepted at the branch head H1 when: `git diff --name-only H0 H1 -- 'packages/*/src' 'stryker.config.*'` is empty; `git diff --name-status --diff-filter=a H0 H1 -- packages/front/test tests` is empty (existing test and fixture files byte-equal, test files only added); and the score (H0 detected + H0 undetected mutants each killed at H1 by a hand-applied mutant) ÷ (H0 denominator) is ≥ 80. Each counted kill names its mutant key from the H0 report and is listed as `mutation -> killing test` (§7 format), verified by applying that mutant alone at H1 and running the targeted vitest file; each mutant counts once; the denominator stays the H0 enumeration; equivalents count only if registered (D-15 decision 10). Label the result **progress evidence** (D-15 decision 1). The binding claim stays T-P2-64's cold front-core attestation at C; a shortfall there follows step 67 rule (a).
  - The other acceptance criteria (byte-equality and enumeration checks for the H0 report, `npx vitest run packages/front`, empty `stryker.config.*` / `packages/*/src` diff, `pnpm check`) still apply.
- This removes the expected second cold survey per area. Survey admission and cost: D-20 replaces the runner's factor of 2 with a calibrated model through T-P2-159; spool entries are not changed by this amendment.
- Job `T-P2-146-survey-2` stays queued as a further calibration point.
