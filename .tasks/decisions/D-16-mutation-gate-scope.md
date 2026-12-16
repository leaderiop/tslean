---
id: D-16
title: "Scope of merge-gate 45 on the shared machine: which front code the Stryker ≥ 80 gate binds, and who starts Stryker"
status: decided
decided_by: "owner-delegated agent panel, 2026-12-14 (wf_0ec231d1-4ad): 3 proposers and a judge, under the owner's \"go with recommendation\""
date: 2026-12-14
epics: []
adrs: []
reopens: ["D-15 decision 1 (work-unit acceptance), for @ts-lean/front only", "D-15 decision 11 (PR mode), runner-only", "D-15 decision 12 (exit binding of tsir, front and translate), for @ts-lean/front only", "H-16 resolution (2026-12-12): the exit binding it adopted, for @ts-lean/front only"]
human_gate: null
---

# D-16 — tsir, translate and front-core stay binding; a front refusal-guard census is added; front-rest is advisory; only the runner starts Stryker

> Amends [D-15](D-15-mutation-ledger.md) decisions 1, 11 and 12 **for `@ts-lean/front` only**, and narrows the exit binding H-16 adopted on 2026-12-12 (see [DECISIONS-NEEDED](../../.plan/DECISIONS-NEEDED.md) resolution log, 2026-12-14). Recorded, not silent: D-15 decision 12 says the binding is "never loosened silently". The code, the check steps and DoD rows 45 and 52 change through [T-P2-154](../../.plan/phases/P2-translator/tasks/T-P2-154-mutation-gate-scope-d16.md) (CCR-EL-309). **Until T-P2-154 lands, nothing in this record is described as in force in the spec, and no phase exit runs.**

## Question

Under D-15 and H-16 every phase exit and release needs a strict full-denominator audit attestation ≥ 80 of **tsir, front and translate** at an input hash equal to the exit commit's, and every front area task needs its own cold narrowed run ≥ 80. On the shared 32-core machine (no dedicated host, H-16 option 2) front's cost has stalled all of P2. Which front code must the gate bind so the verifier guarantee is not weakened, at a cost the machine can carry, and who may start Stryker?

## Facts (2026-12-14)

| Fact | Source |
|---|---|
| Front area work queued: about 960 machine-h of projections. The most expensive files are lowering code: `types.ts` (pre-T-P2-121 projection about 1,205 machine-h), `lower/expr.ts` (about 243), `lower/module.ts` (about 185), then `lower/stmt.ts` and `tsapi.ts`. | T-P2-64 census; T-P2-122..153 handoffs |
| The T-P2-99 pilot projected a 4,962 machine-h full audit cycle, 89 % of it front. Translate's Phase A alone took about 27 h. | T-P2-99, T-P2-102 |
| Load incidents: eight runs claimed at load 11 drove the load to about 70 (2026-12-03); three runs at concurrency 8 held it at about 44 and starved every load-guarded gate for hours (2026-12-14, cap lowered to 2). On 2026-12-14 three Stryker-class processes were live against the cap of 2 (agent runs in tsl-T-P2-128 and tsl-T-P2-148, plus the runner's `mutation-ledger.mjs --worker`), because the agents' `pgrep -fc 'exec stryker run'` does not match the runner's workers. | PROTOCOL §14; panel spot-check |
| Owner, 2026-12-13: no mutation testing on CI. | owner instruction |
| PRD.md has no mutation-score requirement. The ≥ 80 lives in DoD row 45 (`spec/process/definitions-of-done.md`) and in D-15. | panel spot-check |
| Survivors found by the landed front areas were test gaps, equivalent mutants and dead code; no area commit changed `packages/*/src`. But some gaps are soundness-relevant inside core analyses: in T-P2-132 the `effects.ts` mutants `changed = true` → `false` (line 251) and `while (changed)` → `false` (line 316) survived the pre-existing suite, so no test needed a second pass of the holds fixpoint. A truncated aliasing fixpoint removes refusals downstream and still produces well-typed Lean, and DRT is blind to it on heap and identity shapes (RISKS R-10). | T-P2-132 branch handoff |
| `isInputPath` (`scripts/mutation-ledger.mjs`) hashes every tracked path except the non-input list, so every package's attestation goes stale on any repo change, tsir and translate included. Scoping front adds no new staleness. | panel spot-check |

## Decision

1. **tsir and translate: unchanged.** Each needs a strict full-denominator audit-profile attestation ≥ 80 (Phases A, B and C) bound to exits by the H-16 frozen-input procedure. Translate's Phase A figure of 92.84 is not a claim until the runner publishes a verified attestation (T-P2-69; T-P4-25, the Phase B crash, is done).
2. **front is split three ways.**
   - (a) **front-core stays binding.** It needs a **scoped audit attestation ≥ 80, strict full-denominator**, over the committed scope `.plan/mutation-scope.json#front-core` (D-15 decision 3's recorded shard scope). The verifier accepts a front attestation only when its manifest records `scope = front-core`, the recorded scope equals the committed list at the attested commit C, and the merged key set equals the enumeration at C restricted to that scope. **Core criterion:** the module produces an admission verdict or an analysis summary (aliasing, ownership, module state, throws, trust, specs, unknown use). **Members** (paths under `packages/front/src/`):
     - `ownership/**` (local, exact, params, external, captures, integrate, identity, realm)
     - `effects.ts`, `throws.ts`, `specs.ts`
     - `trust.ts`, `value-sources.ts`, `unknown-holders.ts`
     - `registry/**`, `adapters/effect.ts`
     - `lower/module-init.ts`, `lower/receiver-mutation.ts`, `lower/unknown-uses.ts`, `lower/call-flows.ts`, `lower/visited-set.ts`
     - **every new front src file, by default.** Moving a file out of core needs a panel decision.
   - (b) **front refusal-guard census: new, binding at P2 exit and every later exit and release** (new hard KPI, [KPI-GATES](../../.plan/KPI-GATES.md) P2 row 11). 100 % of the selected guard mutants are detected or listed in the committed equivalence register. Selection: a committed AST selector over the T-P2-94 enumeration of **every** front src file picks each mutant that removes, inverts or empties a condition or block controlling a TSL-E diagnostic emission, following a called predicate's returns one level deep. A TSL-E site with zero selected mutants is a census failure. The runner executes the set through the seeded re-run primitive at full scope at the exit commit ([T-P2-155](../../.plan/phases/P2-translator/tasks/T-P2-155-front-refusal-guard-census.md)).
   - (c) **front-rest** is every other front src file (`types.ts`, `lower/expr.ts`, `lower/stmt.ts`, `lower/context.ts`, `lower/gen.ts`, `lower/module.ts`, `lower/default-params.ts`, `lower/literal-text.ts`, `mono.ts`, `tsapi.ts`, `project.ts`, `extract.ts`, `origin.ts`, `span.ts`, `nesting.ts`, `write.ts`, `diagnostics.ts`, `tsir-scope.ts`, `literal-range.ts`, `adapters/async.ts`, `adapters/json.ts`, `index.ts`, at the time of this record; `.plan/mutation-scope.json#front-rest` becomes the authority when T-P2-154 lands). It is **advisory**: measured by the runner only in idle slots and reported as "front-rest: N at `<sha>` (advisory, D-16)". It never gates a merge, an exit or a release. Its backstops: the census, §7 implementer mutations, §9 probes, Lean type-checking, TSIR goldens and determinism, and DRT TSL-S3 (hard).
3. **Only the systemd runner (`scripts/mutation-runner.mjs`) starts Stryker-class processes** (`stryker run`, mutation-enumerate dry runs, `mutation-(ledger|enumerate).mjs --worker`), inside the PROTOCOL §14 cap of 2: 1 slot for an attestation and 1 for a job from its spool ([T-P2-156](../../.plan/phases/P2-translator/tasks/T-P2-156-mutation-runner-job-spool.md)). No task acceptance runs `stryker run` or mutation-enumerate. Area surveys, census runs and early-warning runs are spool jobs. Agents kill survivors from runner reports and verify each kill by hand-applying the mutant and running the targeted vitest file (§7 format `mutation -> killing test`). Nothing mutation-related runs on CI (owner, 2026-12-13); CI only reads the ledger (steps 66 and 67).
   - **Interim allowance, only until T-P2-156 lands:** the orchestrator may start at most **one** agent-run narrowed cold Stryker, for a **front-core** area task only, and only while `pgrep -fc "exec stryker run"` + `pgrep -fc "mutation-(ledger|enumerate)\.mjs --worker"` is below 2 and the 1-minute load is ≤ 24.
   - Agent runs already live when the D-16 plan commit lands may finish; their results are progress evidence only. None starts after, except under the interim allowance.
4. **Exit coalescing.** Exits that are ready at the same time (T-P2-EXIT, T-P3-EXIT, T-PS-EXIT, T-P4-EXIT) are coalesced at one attested commit, so one tsir + translate + front-core + census set serves them all (cuts the number of attestation sets from about 8 to about 3).

### Invariants kept

- The threshold stays **80**. No sampling. `ignoreStatic` is never a score. `// Stryker disable` stays forbidden without an owner decision.
- No audit phase (A, B or C) is dropped; Phase C is not skippable.
- More than 2 % registered equivalents per package (front-core counted as front) stops for an owner decision (D-15 decision 10).
- The H-16 frozen-input exit procedure is unchanged: an exit commit is valid when it equals an attested commit plus plan-only commits.
- DRT harness mutation (KPI-GATES P4 row 2, `scripts/drt-mutation.mjs`, 100 %) is not in scope of D-16 and is unchanged.
- PRD.md is not edited (it has no mutation requirement).

### Promotion trigger for front-rest

Any DRT, census or user finding traced to a front-rest file moves that file into front-core by panel decision. A red front-core attestation triggers step 67 rule (a), scoped to core files.

## Rejected

- **front fully advisory** (panelist 3): the census selects mutants at refusal sites, but analysis-internal mutants (the T-P2-132 fixpoint survivors) are not guard mutants; they silently remove refusals downstream while producing well-typed Lean, and DRT is blind to them on heap and identity shapes (R-10). That would weaken the verifier guarantee.
- **Gating all of front:** about 900 machine-h of front-rest area work now, plus a front share on every exit; this is what stalled P2. Errors in lowering code surface in other ways (ill-typed Lean fails closed, goldens, determinism, DRT), and its admission guards are covered at 100 % by the census, a stronger guard check than an aggregate ≥ 80 that tolerates 20 % survivors.
- Lowering 80, sampling, `ignoreStatic` as a score, dropping an audit phase, any mutation run on CI.

## Dissent

Panelist 3 (front fully advisory) argued that a front-core gate keeps most of the cost, because the soundness modules are the expensive ones, and that it adds a scope concept to the verifier. The judge partly accepts this: a front-core attestation is still about 400 to 800 machine-h per exit set, and scope enforcement in the verifier and policy is new critical-path code (T-P2-154). It is rejected on the merits: staleness is repo-wide for every package, so scoping front adds no new freeze; D-15 decision 3 already allows a recorded shard scope; and without core gating, analysis-internal regressions are guarded by neither DRT nor the census.

Residual disagreements:
- Panelist 2 left `lower/module-init.ts`, `lower/call-flows.ts`, `value-sources.ts` and `unknown-holders.ts` out of core. The judge includes them by the admission/analysis criterion, at about 300 machine-h of extra area work.
- Panelist 3 wanted no interim agent run at all. The judge allows one front-core run, sunset when T-P2-156 lands, bounded by the combined `pgrep` count.
- The guard-census cost ("tens of machine-h") is an estimate. If T-P2-155's first run projects above about 150 machine-h, it returns to a panel rather than being sampled.

## Cost after the change

- Remaining front-core area work: about 500 to 650 machine-h of projections (real runs have come in at about half).
- Scoped front-core attestation: about 400 to 800 machine-h, against an estimated 1,500 to 2,000+ machine-h for full front.
- About 900 to 1,600 machine-h of front-rest area work goes away.

## Consequences for the plan

- **New tasks:** T-P2-154 (implements D-16 in code and spec in one solo merge, §7 exception (a): `.plan/mutation-scope.json`, verifier scope enforcement, `EXIT_PACKAGES`/`ADVISORY_PACKAGES`, runner defaults and liveness, nightly text, DoD rows 45/52 via CCR-EL-309; critical path), T-P2-156 (runner job spool; critical path), T-P2-155 (front refusal-guard census; after T-P2-154 and T-P2-156).
- **PROTOCOL** §14 (mutation runs, dedicated runner) and §8 (evidence row) amended in the D-16 plan commit. **KPI-GATES** P2 row 11 added. **DECISIONS-NEEDED** resolution log row 2026-12-14.
- **Unclaimed tasks changed in the D-16 plan commit:** dropped T-P2-122 (`types.ts`), T-P2-145 (`lower/module.ts`), T-P2-149 (`tsapi.ts`), all front-rest; rescoped to runner survey jobs T-P2-146, T-P2-151 (area becomes `trust.ts` + `lower/visited-set.ts`), T-P2-152, T-P2-153, T-P2-134 (area becomes `lower/receiver-mutation.ts` + `lower/unknown-uses.ts`; unblocked) and T-P2-135 (unblocked); T-P2-EXIT, T-P2-66 (runner job, no CI), T-P2-69, T-P4-19.
- **Claimed tasks are not edited on `main`** (§6.3, §11.9): see Transition.

## Transition

Ordering: (1) the D-16 plan commit; (2) T-P2-154 as the next merge, with no exit or step-67 claim between the two; (3) T-P2-156, then T-P2-155; T-P2-69 in parallel (T-P4-25 is done). The orchestrator does not SendMessage running workflow agents; it delivers each amendment below through the next spawned agent for that task (a §6.3 amendment in the owner's worktree, checked present by the §9 reviewer) or releases and re-claims the task with the amended text.

| Task | State on 2026-12-14 | Amendment the orchestrator applies when the live session ends |
|---|---|---|
| T-P2-64 | claimed (wf49), no non-plan diff | Retitle "front mutation gate per D-16: front-core attestation ≥ 80, guard census 100 %, front-rest advisory". Acceptance: (1) a verified scoped audit attestation of front-core, strict ≥ 80, whose scope equals `.plan/mutation-scope.json#front-core` at C; (2) a 100 % guard-census record at the same C; (3) the census table kept and labelled advisory for front-rest, with the last measured per-area scores dated (including T-P2-123's 235 NoCoverage mutants as an advisory note); (4) an empty `stryker.config*` diff. depends_on becomes: T-P2-16, T-P2-94, T-P2-96, T-P2-100, T-P2-101, T-P2-102, T-P2-109, T-P2-120, T-P2-121, T-P2-124, T-P2-132, T-P2-133, T-P2-134, T-P2-135, T-P2-146, T-P2-147, T-P2-150, T-P2-151, T-P2-152, T-P2-153, T-P2-154, T-P2-155, T-P2-156 (removes T-P2-122, T-P2-123, T-P2-128, T-P2-145, T-P2-148, T-P2-149). Stays claimed and waits on T-P2-154/155/156. |
| T-P2-123 | claimed, `lower/expr.ts` (front-rest), blocked at a projected 243 machine-h, no non-plan diff | Release, then status → dropped with handoff "claimed → dropped (D-16: front-rest, advisory)". Record the 235 NoCoverage mutants in T-P2-64's census table as an advisory note. Remove worktree `../tsl-T-P2-123` and its branch after `git diff main...<branch> -- . ':!.plan' ':!.tasks'` is empty. |
| T-P2-124 | claimed, `lower/module-init.ts` (core), no branch diff | §6.3 amendment: the cold narrowed run is a T-P2-156 survey job (or the §14 interim single run), never an agent-started Stryker run; stop line raised to about 250 machine-h; acceptance: strict ≥ 80 on the survey report at the head, kills verified by hand-applied mutants (`mutation -> killing test`), report sha256 cited; add T-P2-156 to depends_on. |
| T-P2-128 | claimed, `lower/stmt.ts`/`context.ts`/`gen.ts` (front-rest), live agent Stryker run (7 h+) | Its live run may finish; the result is progress evidence only. §6.3 amendment to a **test-only landing**: the 5-file test diff lands; each kill listed as `mutation -> killing test` (hand-applied); `npx vitest run packages/front` green; `packages/*/src` and `stryker.config*` diffs empty; through the merge train. Remove the ≥ 80 cold-run criterion. No further Stryker run. Keep the worktree until the merge lands. |
| T-P2-132 | claimed (in review on its branch), `specs.ts`/`effects.ts`/`throws.ts` (core), 83.49 strict | No change: finish §9 review and the train under its current acceptance. Any further iteration goes through runner surveys only. |
| T-P2-148 | claimed, `mono.ts` (front-rest), live agent Stryker run (4 h+) | Same as T-P2-128: the live run may finish as progress evidence only; §6.3 amendment to a test-only landing of the 4-file test diff; remove the score criterion; no further Stryker run. |
| T-P2-150 | claimed, no non-plan diff | §6.3 amendment, or release and re-claim: area becomes `value-sources.ts` + `unknown-holders.ts` (both core: TSL-S4 trust and unknown holders); `project.ts` and `extract.ts` become front-rest (census-covered); the run is a T-P2-156 survey job (or the §14 interim single run); add T-P2-156 to depends_on. |

Cleanup: remove the dropped worktrees `../tsl-T-P2-123` (after release), `-125`, `-126`, `-127`, `-129`, `-130`, `-131` and their plan-only branches after the emptiness check above. Keep `-128` and `-148` until their test-only merges land.

## Verification

- T-P2-154's tests pin both scope lists, show step 67 passing with front-core (no full front) and failing with a narrower scope or without translate, and show liveness ignoring front-rest.
- T-P2-155: a planted test deletion that leaves a guard untested makes the census fail; a §9 reviewer samples 20 selected mutants and 5 TSL-E sites.
- T-P2-EXIT: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 67-mutation-policy` exits 0 at the exit commit with attestations of tsir, translate and front-core plus a 100 % census record.

## Amendment (2026-12-16, D-20)

> Appended by the [D-20](D-20-front-core-cost-calibration.md) plan commit (owner-delegated agent panel, 2026-12-16); the text above is unchanged.

- **Cost after the change** is replaced by D-20's calibrated figures. The "machine-h" projections above used the runner's `SURVEY_COST_FACTOR = 2`; T-P2-151's published survey measured k = 0.27 (10.4 worker-h for a 78.17 machine-h projection), so they overstate cost about 7.5×. Remaining area surveys: about 300 to 430 worker-h on calibration alone, about 125 to 220 with T-P2-160 and T-P2-161; one front-core attestation per coalesced exit set: about 340 worker-h calibrated, about 120 to 200 with both levers.
- **Decision 3 (slot split)**: from T-P2-159's merge a spool job may use the attestation slot while no attestation is queued. The cap of 2 runs and the load-24 guard are unchanged. Runner concurrency rises to up to 6 at a 1-minute load ≤ 6 (up to 4 at ≤ 12, as before).
- **Transition (area acceptance)**: the front-core area tasks (T-P2-124, T-P2-134, T-P2-135, T-P2-146, T-P2-150, T-P2-151, T-P2-152, T-P2-153) gain an added acceptance path, area acceptance by hand-verified kills (D-20 decision 5), labelled progress evidence. T-P2-64's cold front-core attestation at C stays the binding claim.
- Unchanged: decisions 1, 2 and 4, the invariants, the promotion trigger and the threshold of 80. No sampling, no further re-scoping by cost.

## Amendment (2026-12-16, T-P0-80 classification)

> Appended by the orchestrator under the owner's standing delegation, as [T-P0-80](../../.plan/phases/P0-front-end/tasks/T-P0-80-split-front-types-hub.md) Deliverable 3 requires before its claim; the text above is unchanged. Recorded as an amendment line, not a panel decision: no file moves out of front-core.

- **The `packages/front/src/types.ts` split stays front-rest.** Every `packages/front/src/types/*.ts` file created by T-P0-80 is `types.ts` split up, not new code: it carries `types.ts`'s existing classification (decision 2(c), front-rest) and is added to `.plan/mutation-scope.json#front-rest`, and `types.ts` stays in `front-rest`. The "every new front src file, by default" rule of decision 2(a) does not apply to a behaviour-preserving move of front-rest code; it still applies to any new code added in those files later, and the promotion trigger is unchanged. The refusal guards in the moved code stay covered by the decision 2(b) census, whose selector reads every front src file.
