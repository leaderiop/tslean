---
id: T-P2-153
title: "Front mutation area call-flows: lower/call-flows.ts reaches a strict full-denominator score ≥ 80 on a cold narrowed run (split of T-P2-131)"
phase: P2
lane: front
status: blocked
owner: wf82-impl-T-P2-153
claimed_at: 2026-12-15T16:39:31Z
size: L
priority: normal
depends_on: [T-P2-95, T-P2-109, T-P2-120, T-P2-121, T-P2-156]
human_gate: null
touches:
  - "packages/front/test/mutation-call-flows*.test.ts"
  - "packages/front/test/fixtures/mutation-call-flows*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-153 — Front mutation area `call-flows`

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decisions 1, 8, 9, 10. Filed 2026-12-14 by the orchestrator, splitting T-P2-131 (dropped) along file lines; T-P2-64 depends on it.
> **Rescoped by [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) (2026-12-14):** front-core area (binding). Its run is a runner **survey job** (T-P2-156), never an agent-started Stryker run; acceptance is progress evidence, the claim is T-P2-64's scoped front-core attestation.

## Goal

The area `packages/front/src/lower/call-flows.ts` reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** run narrowed to the area at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim is T-P2-64's attestation.

## Why (measured)

T-P2-131's cost projection (its handoff log, 2026-12-13, after T-P2-121's static reduction) put its whole area above the 100 machine-h stop line: the cost is the breadth of dynamic coverage (front code that nearly every front test reaches, at about 130 ms per test), not static mutants. This area is a single file, so it cannot be split further (line-range slices are not an area, D-15 Findings); the projection for it is about 115 machine-h (147.3 bound) at T-P2-99's k = 0.78, and the stop line is raised to about 160 machine-h for it. Read T-P2-131's handoff for the per-file and per-function breakdown.

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10; T-P2-64's handoff (census); T-P2-121's handoff (the static count after its change).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`; `.plan/mutation-equivalents.json` (T-P2-109).
- T-P2-111 (a cold area run, with the report checks) and T-P2-63's handoff (golden-of-observable-output kills for data tables).
- T-P2-131's handoff log (the projection this split is based on).

## Deliverables

- New in-process test files `packages/front/test/mutation-call-flows*.test.ts` (fixtures under `packages/front/test/fixtures/mutation-call-flows*/`) if the first cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the byte-equality and enumeration checks below.

## Instructions

1. Request a **survey job** on the runner's spool (T-P2-156; D-16 decision 3; PROTOCOL §14): profile `iterate`, cold and non-incremental, mutate scope `packages/front/src/lower/call-flows.ts`, at the branch head commit, stop line about **160 machine-h**. The runner first enumerates at the head narrowed to the scope and projects the cost from covering-test time; above the stop line it publishes a projection record and does not run, and this task stops and reports (§10). No agent starts `stryker run` or `mutation-enumerate.mjs` (D-16). **Interim, only until T-P2-156 lands:** the orchestrator may start this task's run as the single interim agent-run PROTOCOL §14 allows (front-core only; `pgrep -fc "exec stryker run"` + `pgrep -fc "mutation-(ledger|enumerate)\.mjs --worker"` below 2; 1-minute load ≤ 24), with `node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/lower/call-flows.ts --json --timing` (same stop line) and then `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/lower/call-flows.ts npx stryker run stryker.config.mjs` (cold: `TSL_STRYKER_INCREMENTAL` unset, no `incremental.json`; detached with nohup, an exit file and repeated foreground `timeout 540` polls).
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

- `src` and Stryker config changes; the other areas; the package attestation (T-P2-64).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-14 · orchestrator · created
- Split from T-P2-131 (above the 100 machine-h stop line). Area: `packages/front/src/lower/call-flows.ts`. Projection: about 115 machine-h (147.3 bound). Stop line: about 160 machine-h.

### 2026-12-14 · orchestrator · todo → todo (rescoped, D-16)
- Area unchanged (`lower/call-flows.ts`, front-core, feeds the R-Exact flows); stop line unchanged (about 160 machine-h). The run is a T-P2-156 runner survey job (or the PROTOCOL §14 interim single front-core run until T-P2-156 lands); T-P2-156 added to depends_on; kills are listed as `mutation -> killing test` (hand-applied). [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md).

### 2026-12-15T17:20Z · wf82-impl-T-P2-153 · in-progress → blocked (waiting on runner survey T-P2-153-survey-1)
- Did: claimed (`2e106872a`); worktree `../tsl-T-P2-153`, branch `tsl/T-P2-153-front-mutation-area-call-flows`. Started no Stryker-class process (§14, D-16). Read T-P2-131's handoff (projection 1,668 mutants, about 115 machine-h, 147.3 bound). While the spool is busy, wrote kills from static reading of `lower/call-flows.ts`; no `src`/config change.
  - `packages/front/test/mutation-call-flows.test.ts` (5 tests, about 2 s, in-process, no child process): a golden of the observable output for EVERY call of `fixtures/call-flows/input.ts` (355 calls), `fixtures/generic-constraint/input.ts` (26) and the new `fixtures/mutation-call-flows/input.ts` (69): per argument the exact `relateArgument` relation (rule, path, kind, `to`, `through`, residual kind and type text) at the resolved parameter, and the exact `lowerOpaqueCall` outcome (TSL-E305 code, full message, the located argument text, or the built node's tag and span text); the sink holds exactly the returned refusals. Golden `fixtures/mutation-call-flows/golden.json`, regenerated with `TSL_WRITE_CALL_FLOWS_GOLDEN=1` and reviewed (T-P2-63's golden-of-observable-output kills). Plus: totality and message-shape invariants over the golden; an `extCall` node keeps its fields and the span of `at`; a synthesized site relates nothing; the refusal names the given callee (exact flow and residual messages).
  - New probes (`fixtures/mutation-call-flows/input.ts`): residual kinds `indexed access type` and `unresolved type`; R8 per scalar fact (bigint, symbol, null/undefined/void, literals, numeric and string enums, template and `Uppercase` patterns, never, boolean) at an object the mapper refuses; callbacks passed bigint/symbol/unknown/never; the `holdsNoRecord` depth bound (`S7` inert at depth 8, `S8` residual); mapped, scalar intersection/union, index-only, call-signature objects; Map/Set kinds, option and union arguments; tuples with `any` at tuple and array arguments; ArrayLike/Iterable over arrays, tuples, Map values/entries, generators, strings, literal unions; R6 param/result paths, a last array parameter without the rest flag, a nested callback parameter path; a non-canonical index key `"01"`; an unmapped argument at a union parameter; a generic callback; `Box<A>` type arguments; `new Map`/`new Set`; an `any` callee; an inline `function*` argument (skipped by the constructor); a union-of-functions callee.
- Survey job (spool `.plan/mutation-jobs.json`, §5-locked plan commit `6e07dad22`): `T-P2-153-survey-1`, kind survey, package front, scope `packages/front/src/lower/call-flows.ts`, cold profile iterate, stop line 160 machine-h, at **`8abe33697a93e1b78e9c5137a440de3991c3bc8c`** (the test head; this handoff commit changes only this task file). Queue position 9 of 9 behind T-P2-151-survey-1 (running), T-P2-135, T-P2-152, T-P2-150, T-P2-124, T-P2-146-survey-2, T-P2-151-survey-2, T-P2-134; one job slot.
- Pre-review gate (§7) at `8abe33697`:
  - `npx vitest run packages/front` → exit 0, 154 files, 8538 tests passed (398 s, load about 10-14)
  - `npx vitest run tests/vitest-projects.test.ts packages/front/test/mutation-call-flows.test.ts` → exit 0, 2 files, 12 tests (the new file starts no process; no SPAWNING_TESTS change)
  - check-steps: none applies (no refusal code, corpus extraction outcome, TSIR, translator or Lean input change; the fixture lives under `packages/front/test/fixtures/`, outside `fixtures/`).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (710 tasks valid; the stale-tracker warning is the branch's by design).
- Kills, each hand-applied alone to `lower/call-flows.ts`, `mutation-call-flows.test.ts` run, the source restored (`mutation -> killing test`; all KILLED by `equal the reviewed golden` unless named): `holdsNoRecord` `depth > MAX_DEPTH` → `>=`; INERT_FACTS `"esSymbol"`, `"never"`, `"literal"`, `"enum"`, `"stringMapping"` → `""`; residualKind `"indexed access type"` → `""`; `facts.has("error")` → false; the `isGeneratorFunction` skip removed; `libCall` built as `extCall`; `"call" in site` → true -> `a synthesized site relates nothing…`; the message's ` (a spread copies none of them)` removed; signatureRule `|| facts.has("unknown")` and `facts.has("any") ||` each removed; relateUnmapped same-type-id R1 removed; `holdsNoRecord` mapped check, union, intersection, index-info and call-signature members each removed; containerMismatch text emptied; relate depth `>` → `>=`; recursive constraint → false; `through` dropped (relate and relateUnmapped); mappedRule `mentionsSubstituted` guard removed; viaIndex flow dropped; relateToUnion early R2 without `assignable.length > 0`; relateToUnion and intersection residual order/drop; `below` empty-path case; elementSource Map entries; characterSource union; suppliedSites tuple slot and enum; memberSource union guard; tupleRule rest → `at(i)`; variadic removed; signatureRule rest flag `arg.rest === true` → true; `i >= last` → `>`; `(param n).path` → `(param n)`; `(result).path` → `(result)`; signature result residual dropped; indexRule property skipped; label path; indexedValues numeric filter → true; `isIndexKey` `[1-9]` → `[0-9]`; fieldRule shape → NOT_APPLICABLE; keyedRule key side removed; standsFor → part; nonRecordWithin `seen` removed; relateSite R9a removed; relateUnmapped union-parameter R2 shortcut removed; `firstOf(…, true)` → `firstOf(…)`; Map-kind check → false; index infos and properties loops emptied; tuple slot kinds → true; reverse type-argument direction removed; element branch removed; relateSignature, sameReference symbol check → true; keyedArgument `properties.length === 0` removed; parameterThrough own-type-parameter test → false; `declaresConstraint` → instantiated; substitutionOf instantiation skipped; the constraint fallback → false; `via` → `""`; unanswered kind; `where` → `""`; `given` unmapped text.
  - Killed by existing files (run with `call-flows.test.ts`, `rest-function-types.test.ts`, `opaque-call-guard.test.ts`, `ownership-exact.test.ts`): libContainer unknown-elements `holdsNoRecord` → false and tupleRule non-array guard → false (`an argument whose TSIR type does not say what it supplies…`); shapeFlow `lib` guard removed (`the block owner (Effect.gen) and a synthesized yield* Tag…`); unionRule `residual ?? flow` → `flow ?? residual` (`an argument union with a flowing constituent and an unrelatable one…`).
  - Survivors of these hand checks, kept for the survey to confirm (each judged equivalent on every reachable input, or on a checker-panic path): INERT_FACTS `"bigint"`, `"null"`, `"boolean"`, `"templateLiteral"` (the mapper maps each of these types, so `holdsNoRecord` and signatureRule reach the same answer through the mapped branch); `isInert` `facts.length > 0` (no type reaches it with no fact); `own.length === 1 ? … : []` (the `if` re-tests `own.length === 1`); substitutionOf `own.length === 0` (the empty loop returns undefined anyway); signatureRule `i < passedCount ?` → true (`parameterType` past the count is undefined); the contextual-type fallback for `resolvedSignature` undefined (only a contained checker panic yields undefined); argumentConstituents option `present`, relateUnmapped `!mentionsSubstituted` before R8, relateSignature `walk.substitution === undefined`, keyedSides string-index first (no probe found yet; the survey's survivor list decides).
- Acceptance: [ ] strict ≥ 80 on the cold survey at the head — pending `T-P2-153-survey-1`; [ ] report byte-equality and enumeration — pending the same record; [x] `npx vitest run packages/front` green (above); [x] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → empty (0 lines); [ ] `pnpm check` exits 0 — deferred to §9 step 5.
- Blocked (§10): waiting on the runner job `T-P2-153-survey-1` at `8abe33697a93`. Unblocking condition: its record `jobs/T-P2-153-survey-1/manifest.json` on `mutation-ledger` (`node scripts/mutation-runner.mjs status`). Next: if the survey stops at the projection (above 160 machine-h), report per instruction 1; if strict ≥ 80, run acceptance steps 3 and 4 on the record and set review; else kill the published survivors (hand-applied, as above), commit, and request `T-P2-153-survey-2` at the new head (retarget only a job no running batch has pinned).
- Deviations: 1. Status `blocked` instead of the requested `review`: the survey the acceptance needs cannot exist before the spool reaches the job (eight jobs ahead, one slot), and §7 forbids `review` with an unticked acceptance line other than `pnpm check` (same as T-P2-146). The orchestration prompt framed this as a fix round after a review; no review finding exists in this log and the task was `todo`, so it was claimed fresh per its NEW CLAIM finding. 2. The status is also recorded on `main` as a §5-locked plan commit (as T-P2-146 did), with this task file byte-equal to the branch's, so the orchestrator sees it.

### 2026-12-16 · orchestrator (plan-editor-d20) · plan amendment (D-20 decision 5; owner, status and touches unchanged)
- Plan amendment by the orchestrator under [D-20](../../../../.tasks/decisions/D-20-front-core-cost-calibration.md) (owner-delegated agent panel, 2026-12-16). It **adds** an acceptance path; it removes none. Owner, status, `depends_on` and `touches` are unchanged. It reaches the running agent only through the task's next spawned agent or a release and re-claim (never SendMessage); the §9 reviewer checks it is present.
- **Amended acceptance text.** The first acceptance criterion (final cold survey at the head ≥ 80) may instead be met by **area acceptance by hand-verified kills**:
  - [ ] after one cold, non-incremental runner survey at head H0 (cite the job id, H0, the report sha256, the standard and strict scores and the status counts), the area is accepted at the branch head H1 when: `git diff --name-only H0 H1 -- 'packages/*/src' 'stryker.config.*'` is empty; `git diff --name-status --diff-filter=a H0 H1 -- packages/front/test tests` is empty (existing test and fixture files byte-equal, test files only added); and the score (H0 detected + H0 undetected mutants each killed at H1 by a hand-applied mutant) ÷ (H0 denominator) is ≥ 80. Each counted kill names its mutant key from the H0 report and is listed as `mutation -> killing test` (§7 format), verified by applying that mutant alone at H1 and running the targeted vitest file; each mutant counts once; the denominator stays the H0 enumeration; equivalents count only if registered (D-15 decision 10). Label the result **progress evidence** (D-15 decision 1). The binding claim stays T-P2-64's cold front-core attestation at C; a shortfall there follows step 67 rule (a).
  - The other acceptance criteria (byte-equality and enumeration checks for the H0 report, `npx vitest run packages/front`, empty `stryker.config.*` / `packages/*/src` diff, `pnpm check`) still apply.
- This removes the expected second cold survey per area. Survey admission and cost: D-20 replaces the runner's factor of 2 with a calibrated model through T-P2-159; spool entries are not changed by this amendment.
- Job `T-P2-153-survey-1` stays queued as a further calibration point.
