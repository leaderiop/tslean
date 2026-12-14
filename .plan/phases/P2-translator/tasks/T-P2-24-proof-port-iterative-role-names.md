---
id: T-P2-24
title: "Proof port follow-up: IterativeRoleNames (flattenPermissions, flattenAll, roleNames) once extracted"
phase: P2
lane: translate
status: done
owner: wf73-impl-T-P2-24
claimed_at: 2026-12-13T17:27Z
size: M
priority: normal
depends_on: [T-P2-11k, T-P0-31, T-P0-74, T-P0-75]
human_gate: null
touches:
  - "proof/TsLeanProofs/IterativeRoleNames.lean"
  - ".plan/reports/P2-proof-port/T-P2-24.md"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
ccr: null
---

# T-P2-24 — IterativeRoleNames proofs, unblocked by T-P0-31

> **Status:** `done` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-11k](T-P2-11k-proof-port-k.md) (the blocked-theorem table), [T-P0-31](../../P0-front-end/tasks/T-P0-31-generic-recursive-interfaces.md) (extracts the three functions)

## Goal

T-P2-11k found nothing to prove in `iterative-role-names`: `Role` is refused TSL-E122 and `flattenPermissions`, `flattenAll`, `roleNames` TSL-E118 (`fixtures/golden/tsir/manifest.json`); only `Permission` is emitted. When T-P0-31 extracts them, port the 15 blocked legacy theorems of `proof/Proof/IterativeRoleNames.lean` (`names_rec_leaf`, `names_rec_self_mem`, `names_rec_inherits_parent`, `names_self_mem`, `names_inherits_parent`, `three_level_witness`, `flatten_rec_leaf`, `flatten_rec_own_mem`, `flatten_rec_inherits_parent`, `flatten_own_mem`, `flatten_inherits_parent`, `flatten_two_level_witness`, `flattenAll_nil`, `flattenAll_mem_of_role`, `flattenAll_two_role_witness`) over the EMITTED functions in `proof/TsLeanProofs/IterativeRoleNames.lean`.

## Facts to build on

- The TS functions walk an explicit stack with an IDENTITY-keyed `seen: Set<Role>` on a possibly cyclic object graph; the legacy model was a structural recursion over finite trees. Read the emitted Lean first: if the identity-keyed set is not modelled (primitive-key `JsSet` only), the legacy membership theorems need an explicit, satisfiable premise (finite acyclic graph) and the cyclic case is a recorded divergence, not a silent restatement.
- `mem_dedupStrings` is already proved over the emitted dedup (`TsLeanProofs.SecurityLabel.mem_dedupStrings`, T-P2-21).
- Loops are `partial_fixpoint` (unfolding equations and fixpoint induction only): restate with explicit termination premises where a total result is needed.

## Acceptance criteria

- [x] `~/.elan/bin/lake build TsLeanProofs`, `node scripts/check-lean-axioms.mjs TsLeanProofs`, `pnpm check` exit 0 (`pnpm check`: full gate by merge train wf73-train-2)
- [x] (R2/R3) the corpus verify report and digest are regenerated with `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` (byte-identical on a second run), its claims diff against `main` is listed in the handoff (only the new `TsLeanProofs.IterativeRoleNames.*` PROVEN theorems and the summary counts move; `verdict`, `steps`, `register` unchanged), and the gate `npx vitest run packages/cli/test/verify.test.ts` exits 0
- [x] every one of the 15 theorems is listed in `.plan/reports/P2-proof-port/T-P2-24.md` (proved / restated / blocked with reason)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-11T14:14Z · wf43-impl-T-P0-31 · todo (plan amendment, PROTOCOL §6 step 5)
- depends_on += T-P0-74, T-P0-75. T-P0-31 maps `Role<string>` (the declaration `Role__str`), so the three functions are no longer refused TSL-E118, but they are still refused: `flattenPermissions`, `flattenAll` TSL-E110 (return type `ReadonlySet<PermissionKey>`, a template literal type), `roleNames` TSL-E313 (`stack.pop()` on a local array). T-P0-74 and T-P0-75 carry those gaps.

### 2026-12-13T18:55Z · wf73-impl-T-P2-24 · claimed → in-progress → review
- Did: all 15 blocked legacy theorems proved (3) or restated (12) over the EMITTED `roleNames`, `flattenPermissions`, `flattenAll` in `proof/TsLeanProofs/IterativeRoleNames.lean` (32 theorems: the 15 legacy names plus the exact, total characterisations `roleNames_spec`, `flattenPermissions_spec`, `flattenAll_spec`, built on `TsLean.Loop.run_bind_sat_of_wf` with the measure "sum of `sizeOf` over the stack" and the invariant `WalkInv` over the inductive `Reach`). 0 blocked. Report `.plan/reports/P2-proof-port/T-P2-24.md` (per-theorem table, the seen-set/cycle analysis, Node values of the witnesses, mutation probes).
- The T-P2-11k note (identity-keyed `seen`, cyclic graph): the emitted loop has no `seen` set; `Record_Role__str` is inductive, so every Lean role is a finite acyclic tree and the finite-acyclic premise is the type (no extra hypothesis). Diamonds give the same set (re-adding is a no-op, the specs hold whatever the sharing); a cyclic TS graph has no Lean value: recorded divergence in the report, nothing claimed about it.
- Witness order: `three_level_witness` is restated to Node's insertion order `["clerk","manager","admin"]` (legacy `["admin","manager","clerk"]` was its re-synthesis order); the two flatten witnesses keep the legacy order, which is Node's. Node values re-run at the base with `node --experimental-strip-types` on `fixtures/apps/iterative-role-names.ts`.
- Acceptance:
  - `~/.elan/bin/lake build TsLeanProofs` → exit 0 (90 jobs, `TsLeanProofs.IterativeRoleNames` built)
  - `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0, clean (88 source files, 7571 kernel-replayed); `#print axioms` on `three_level_witness`, `names_inherits_parent`, `flattenAll_mem_of_role`, `flattenAll_two_role_witness` → only `propext`, `Classical.choice`, `Quot.sound`
  - `pnpm check` exits 0 → deferred to §9 step 5 (the reviewer's; the first acceptance box stays unticked for that reason)
  - every one of the 15 theorems listed in the report (proved / restated, 0 blocked) → ticked
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (690 tasks valid, 4 warnings, all pre-existing overlaps between other tasks). No generator output can change (no generator input touched).
- Pre-review gate: no `packages/<pkg>` touched (no vitest suite applies); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 76-lake-proofs` → exit 0 (`76-lake-proofs ok`).
- Implementer mutations (proof-level; the task adds no code guard): legacy witness order → killed by `three_level_witness`; flatten witness keys swapped → `flatten_two_level_witness`; second role's key dropped → `flattenAll_two_role_witness`; empty leaf name set → `names_rec_leaf`; non-empty `flattenAll []` → `flattenAll_nil`; `Reach.step` removed in `inv_step` → `inv_step`; measure = stack length → `roleNames_spec`/`flattenPermissions_spec`; spec claiming only the own name → `roleNames_spec`. 0 survivors.
- Environment: the worktree's `.lake/build` was cloned from the warm sibling `../tsl-T-P6-43` (the primary checkout's `.lake` is cold, 19 MB); Lake rebuilt the stale modules.
- Files: only `touches` (`git diff --stat main...HEAD`: the proof file, the report, this task file).
- Open: none. Next: T-P2-EXIT no longer waits on IterativeRoleNames.

### 2026-12-13T19:45Z · wf73-rev-T-P2-24 · review → in-progress (changes requested)
- Verdict: **changes requested** (one blocking finding, R3). The proofs themselves are sound and complete.
- Re-run from the branch (rebased onto `main` `4a19ed57`, plan-only commits in between):
  - `lake build TsLeanProofs` → exit 0 (90 jobs); `lake env lean proof/TsLeanProofs/IterativeRoleNames.lean` → exit 0
  - `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0, clean (88 files, 7571 kernel-replayed)
  - tracker diff `main...HEAD` → empty; `git diff --stat main...HEAD` → the 3 files in touches + the task file
  - cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (690 valid, 5 warnings, none from this task)
- Independent probes (a scratch file importing the module, `lake env lean`): a diamond `c→[a,b]`, `a→[s]`, `b→[s]`, `s→[t]` gives `roleNames c = pure ⟨[c,b,s,t,a]⟩` by `rfl`, which is Node's `["c","b","s","t","a"]` (so the seen-free walk keeps the TS insertion order on this DAG as well); spec non-vacuity: from `roleNames_spec`, `"zz" ∉ roleNames ⟨"r",[],[]⟩` → proved.
- Reviewer mutations (copies of the proof file, each elaborated with `lake env lean`): (1) `flattenPermissions_spec` with `Reach self q` → `q = self` → killed (l.270); (2) `permKey` with resource/action swapped → killed (`flattenPermissions_spec`, `flatten_rec_leaf`); (3) `flattenAll_spec` `∃ r ∈ roles` → `∀ r ∈ roles` → killed (l.376); (4) `flatten_rec_leaf` without the `ofValues` dedup → killed; (5) `names_rec_leaf` with a duplicated name → killed; (6) `WalkInv` without the stack disjunct → killed (`inv_init`/`inv_step`); (7) `Reach.step` conclusion `Reach p q` → killed (`reach_iff`); (8) `roleNames_spec` adding `q.permissions = []` → killed. 8/8 killed, 0 survivors.
- Findings (fix before the next review):
  - [ ] **R3 / digest stale (blocking).** `proof/TsLeanProofs/**` is an input of the corpus verify report (PROTOCOL §8 R3; `packages/cli/test/verify.test.ts` header: regenerate "whenever the corpus, its goldens or the proofs change"). The branch adds 32 PROVEN theorems to `TsLeanProofs.IterativeRoleNames` but neither lists nor regenerates `packages/cli/test/golden/corpus.report.digest.json`. Evidence: `pnpm ts-lean verify --gate --report .tmp/rev-report.json --digest .tmp/rev-digest.json` → exit 0, verdict pass, but the digest differs from the golden: `theorems` gains the 32 `TsLeanProofs.IterativeRoleNames.*` entries (all PROVEN), `summary` moves `theorems`/`proven` 700 → 732, `declarationsWithProvenTheorems` 167 → 172, `theoremsAboutNoDeclaration` 139 → 142; `verdict`, `steps`, `register` unchanged. `npx vitest run packages/cli/test/verify.test.ts -t "exits 0, writes a schema-valid report"` → **1 failed** ("the corpus report's claims changed: regenerate the golden"), so the full `pnpm check` would fail. Fix: a §6.3 scope amendment adding `packages/cli/test/golden/corpus.report.digest.json` to `touches` (a D-11 regenerated artifact: no overlap/ordering edge), an R2 acceptance criterion naming the generator (`pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json`) and its gate (`packages/cli/test/verify.test.ts`), regenerate it, list the claims diff above with its reason in the handoff (R3), and run `npx vitest run packages/cli/test/verify.test.ts` → green.
  - [ ] Add the digest regeneration and that verify test to the report's/handoff's pre-review gate evidence (a proof-only diff still changes the verify report).
- baseline-only: n/a (no full check: not approving).

### 2026-12-13T18:50+01:00 · wf73-impl-T-P2-24 · in-progress → review (R3 fix)
- Did: rebased onto `main` (plan-only commits in between). §6.3 scope amendment: `touches` += `packages/cli/test/golden/corpus.report.digest.json` and `.reports/tsl/verify/report.json` (reason: `proof/TsLeanProofs/**` is an input of the corpus verify report, PROTOCOL §8 R3; the digest is a D-11 regenerated artifact, so no ordering edge; the report is the generator's other tracked output, committed with the digest as T-P0-75/T-P6-20/T-P0-78 did). Added the R2 acceptance criterion naming the generator and the gate. Regenerated both. Report gains a "Corpus verify report (PROTOCOL §8 R3)" section with the claims table.
- R3 claims diff (`jq '{verdict, steps, summary, register, theorems}'`, `main` digest → branch digest):
  - `theorems`: +32 entries, all `TsLeanProofs.IterativeRoleNames.*` → `PROVEN`; no entry removed or changed (keys diff: 32 added lines, 0 removed). Reason: the theorems this task adds.
  - `summary.theorems` / `summary.proven`: 700 → 732 (the 32 new theorems).
  - `summary.declarationsWithProvenTheorems`: 167 → 172: the new theorems are `about` `v:roleNames`, `v:flattenPermissions`, `v:flattenAll`, `t:Role__str`, `t:Permission` of `apps/iterative-role-names.ts`, which had no PROVEN theorem on `main`.
  - `summary.theoremsAboutNoDeclaration`: 139 → 142: `foldl_add_mem`, `foldl_add_str_eq`, `mem_filterMap_str` (generic helper lemmas, empty `about`).
  - `verdict` (pass), `steps`, `register`: unchanged. No theorem leaves PROVEN, no step/verdict change, no register id removed.
- Acceptance:
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass (732 theorems, 732 PROVEN; TSL-C3 218/320 = 68.13 %, unchanged); second run → both files byte-identical (`cmp`)
  - `npx vitest run packages/cli/test/verify.test.ts` → exit 0, 38 passed (was 1 failed per the review)
  - earlier acceptance (proofs, axioms) unchanged since the previous entry: the proof file is not edited in this round
  - `pnpm check` exits 0 → deferred to §9 step 5
- Pre-review gate (the diff now touches `packages/cli/` through the golden): `npx vitest run packages/cli` → exit 0, 31 files, 879 passed; digest regeneration + `verify.test.ts` as above (a proof-only diff still changes the verify report). `76-lake-proofs` → exit 0 in the previous entry; no Lean file changed since.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (692 valid, 8 warnings: one new, the active overlap T-P2-119 / T-P2-24 on the digest, which is a D-11 regenerated artifact exempt from overlap ordering; whichever merges second rebases and re-runs the generator per §8 R3/§9; the stale-tracker warning is by design on a branch).
- Mutations: none new (no code guard added; the change is a regenerated artifact). The gate's sensitivity is shown by the review's run: the stale golden made `verify.test.ts` fail.
- Files: `git diff --stat main...HEAD` → the proof file, the report, this task file, the digest, the verify report (all in `touches`).
- Open: none.

### 2026-12-13T20:40Z · wf73-rev-T-P2-24 · review (approved (train))
- Verdict: **approved (train)**. The R3 finding of the previous review is fixed: the digest is listed in `touches` and regenerated, the R2 acceptance names the generator and the gate, and the claims diff is justified in the handoff and the report.
- §9 step 1: the diff matches Deliverables (the 15 legacy theorems over the emitted `roleNames`, `flattenPermissions` and `flattenAll`, plus three total specs; 0 blocked). Every changed file is in `touches`. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. No `sorry`/`admit`/`axiom`/`native_decide`. Deviations: the cyclic-graph divergence and the `three_level_witness` reorder are both checked against Node (below); the implementer's 18:50+01:00 timestamp is cosmetic only.
- Rebase: onto `main` `b2f784c20` (T-P2-119 merged in between and changed the digest). The conflict was in the regenerated artifacts only; I resolved it by taking `main`'s files and regenerating them (R4, never hand-edited). Commit `T-P2-24: regenerate corpus verify report and digest after rebase`.
- R4 claims diff on the rebased tree (`jq -S '{verdict, steps, summary, register, theorems}'`, rebased `main` → branch): `theorems` +32, all `TsLeanProofs.IterativeRoleNames.*` PROVEN, 0 removed or changed; `summary.theorems`/`proven` 743 → 775; `declarationsWithProvenTheorems` 169 → 174; `theoremsAboutNoDeclaration` 154 → 157; `verdict`, `steps`, `register` unchanged. These are the same deltas (+32/+5/+3) the implementer justified against the older base.
- Acceptance (re-run on the rebased tree):
  - `lake build TsLeanProofs` → exit 0 (90 jobs)
  - `node scripts/check-lean-axioms.mjs TsLeanProofs` → clean (88 files, 7758 kernel-replayed)
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass (775/775 PROVEN, TSL-C3 218/320 = 68.13 %, unchanged); second run to `.tmp` → digest and report byte-identical (`cmp`)
  - `npx vitest run packages/cli/test/verify.test.ts`: covered by the whole packages/cli suite below → green
  - the report lists all 15 legacy theorems → checked
  - `pnpm check` exits 0 → left to the merge train (§9.1)
- Independent probes: `node --experimental-strip-types` on `fixtures/apps/iterative-role-names.ts` gives `["clerk","manager","admin"]`, `["doc:read","doc:approve"]`, `["doc:read","doc:write"]` and `[]`, which are the four witness values. The emitted `roleNames`/`flattenPermissions` have no `seen` check, as the report records.
- Reviewer mutations (copies elaborated with `lake env lean`; the unmutated control copy → exit 0): (1) `three_level_witness` order clerk↔manager → killed; (2) `flattenAll_two_role_witness` order swapped → killed; (3) `flattenAll_spec` `Reach r q` → `q = r` → killed; (4) measure `μ` = stack length → killed (`μ_step`); (5) `inv_init` with an empty stack → killed; (6) `flattenAll_nil` non-empty → killed; (7) `permKey` separator `:` → `/` → killed (`flattenPermissions_spec`); (8) `flatten_inherits_parent` direction reversed → killed. Result: 8/8 killed, 0 survivors.
- Pre-merge gate: `npx vitest run packages/cli` → exit 0, 31 files, 879 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 76-lake-proofs` → exit 0. Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (692 valid, 8 warnings, none from this task; the T-P2-119 digest overlap is gone now that T-P2-119 is done); `gen-corpus-lean --check` → 148 byte-identical; `gen-tsir-goldens --check` → 52 byte-identical. Load during the gates: 13.6–22.1.
- baseline-only: n/a (no full check here; the train runs it).
train: ready

### 2026-12-14T03:45Z · wf73-train-2 · review → done
- Merge train wf73-train-2 (§9.1), carrying T-P2-24 alone. Boarded branch head c5f82ff84 (a stale board of wf73-train-3 for the same branch, abandoned 2026-12-13 20:32 with no live process, was replaced; its gate had failed only in 14-determinism under load ~250 and was not reproduced). Stack cherry-picked cleanly onto main 0c1c8221e.
- R4 on the stack top (TSIR goldens → Lean corpus → digest): `gen-tsir-goldens --check` 52 byte-identical, `gen-corpus-lean --check` 148 byte-identical, `pnpm ts-lean verify --gate ...` → verdict pass, 775/775 PROVEN, TSL-C3 218/320 = 68.13 %; digest and report unchanged (no regeneration commit needed).
- full gate: train wf73-train-2, `pnpm check` exit 0 on the stack top (41cfdec26 over 0c1c8221e): run-check: all steps passed (96 steps); vitest 492 files passed, 1 failed: the 3 KNOWN-FAILURE evaluate-decision.differential tests only (baseline-only). Load 20-43 during the run.
- Main moved during the gate (2e7334a2b … f992827a1): plan-only commits (.plan/.tasks task files and trackers), no package or script change. Stack rebased onto f992827a1 cleanly; re-ran what they can affect: `node scripts/check-plan.mjs` → exit 0, 702 tasks valid (warnings only).
