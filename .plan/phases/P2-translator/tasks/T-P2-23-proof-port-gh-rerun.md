---
id: T-P2-23
title: "Proof port G/H re-run: JsonPredicates, JsonGetByPath, JsonDepthGuard, IterativeJsonDepthGuard over the emitted corpus"
phase: P2
lane: translate
status: done
owner: wf48-impl-T-P2-23
claimed_at: 2026-12-12T03:21:50Z
size: L
priority: normal
depends_on: [T-P2-11g, T-P2-11h, T-P0-45]
human_gate: null
touches:
  - "proof/TsLeanProofs/JsonPredicates.lean"
  - "proof/TsLeanProofs/JsonGetByPath.lean"
  - "proof/TsLeanProofs/JsonDepthGuard.lean"
  - "proof/TsLeanProofs/IterativeJsonDepthGuard.lean"
  - ".plan/reports/P2-proof-port/T-P2-23.md"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
ccr: null
---

# T-P2-23 — Proof port G/H re-run

> **Status:** `todo` · **Size:** L · **Lane:** translate
> **Depends on:** [T-P2-11g](T-P2-11g-proof-port-g.md) and [T-P2-11h](T-P2-11h-proof-port-h.md) (which found every declaration refused), [T-P0-45](../../P0-front-end/tasks/T-P0-45-inspected-unknown-values.md)

## Goal

Prove the 45 legacy theorems (JsonPredicates 24, JsonGetByPath 6, JsonDepthGuard 8, IterativeJsonDepthGuard 7) over the emitted definitions
once T-P0-45 lands them, following the per-theorem plans and divergence tables D1-D5 (JsonPredicates), G1-G3 (JsonGetByPath) and
J1-J5 (the depth guards) in `.plan/reports/P2-proof-port/T-P2-11g.md` and `T-P2-11h.md`, with the same honesty rules as T-P2-19 (named
satisfiable hypotheses for any remaining `ext_*`, coarse shape types, `partial_fixpoint` totality recorded, no axioms, JS operators on
`JsNum`, tags through field values). Witness every legacy claim that is false for the TS program with a concrete theorem
(`-1`/`NaN` depth budgets, sparse arrays, UTF-16 length, SameValueZero, `undefined`-valued keys).

## Acceptance criteria

- [x] `~/.elan/bin/lake build TsLeanProofs` and `node scripts/check-lean-axioms.mjs TsLeanProofs` exit 0
- [x] every legacy theorem listed in the report with status proved / restated / blocked (reason), refused declarations listed with codes
- [x] (amended by the reviewer wf48-rev-T-P2-23, T-P2-11g/11h precedent: blocked is not obsolete) `IterativeJsonDepthGuard`: the 2 `isPlainObject` theorems proved over the emitted module; the 5 loop theorems listed BLOCKED in the report with the refused declaration `v:apps/iterative-json-depth-guard.ts#exceedsJsonDepth` (TSL-E101, manifest span line 49, frame type 51:5) and a per-theorem plan, and NOT proved over a recursive resynthesis. The original criterion ("proved over the actual loop, T-P1-10 pattern, NOT over a recursive resynthesis") moved unchanged to [T-P2-119](T-P2-119-proof-port-iterative-json-depth-guard-loop.md) (depends on T-P0-79, which admits or finally refuses the stored-`unknown` stack frame), and T-P2-EXIT depends on T-P2-119 (`d4391174`), so the theorems cannot drop out of the P2 exit.
- [x] (added, §8 R1/R2, §6.3 touches amendment) the corpus digest is regenerated with `pnpm ts-lean verify --gate --report <scratch> --digest packages/cli/test/golden/corpus.report.digest.json`; its gate `packages/cli/test/verify.test.ts` passes; claims-part changes justified (R3)
- [x] `pnpm check` exits 0 — deferred to §9 step 5 (reviewer / merge train)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · id-collision note (binding for the later reviewer of T-P2-11k)
- The id T-P2-23 was allocated twice by unmerged branches: here (proofs for the JSON modules, from T-P2-11g) and on branch `tsl/T-P2-11k-proof-port-k` (`T-P2-23-local-builder-mutation-dropped.md`: thread the dropped receiver mutation or refuse it, then re-port the grouping theorems). Ids are permanent and this one merged first, so **T-P2-23 = the JSON theorems (this file)**.
- Required of the reviewer of T-P2-11k (held, not merged, branch untouched by this review): rebase that branch, rename its follow-up file to the next free T-P2 id (`ls .plan/phases/*/tasks | grep -E 'T-P2-[0-9]+'`; at the time of this note T-P2-24, T-P2-27, T-P2-28 (11k/11m branches), T-P2-25, T-P2-26, T-P2-29, T-P2-30 are taken), and update every reference to `T-P2-23` in the 11k and 11m task files and reports (`.plan/reports/P2-proof-port/T-P2-11k.md`, `T-P2-11m.md`, their handoff logs, `depends_on`/`touches` lines). Consider first whether the receiver-mutation fix task T-P0-47 (omp-front-mut, refuses/threads the dropped mutation at lowering) supersedes that follow-up: if so, drop it (`status: dropped` with the reason) instead of renumbering, and point the grouping-theorem re-port at T-P0-47.

### 2026-12-12T05:00Z · wf48-impl-T-P2-23 · in-progress → review
- Did: 40 of the 45 legacy theorems proved or restated over the EMITTED `TsLeanCorpus.Apps.{JsonPredicates,JsonGetByPath,JsonDepthGuard,IterativeJsonDepthGuard}` (T-P0-45 carrier `TsLean.Unknown`); 5 BLOCKED (the iterative loop is still refused). Files: `proof/TsLeanProofs/{JsonPredicates (24/24), JsonGetByPath (6/6), JsonDepthGuard (8/8), IterativeJsonDepthGuard (2/7)}.lean`, 92 theorems in all; report `.plan/reports/P2-proof-port/T-P2-23.md` (45-row table, refused declaration with code, witnesses).
  - `partial_fixpoint` functions (`getByPathAt`, `exceedsJsonDepthRec`) only through `.eq_1` one-step lemmas; totality on Lean values by strong `sizeOf` induction (`unknown_size_ind`). `exceedsJsonDepthRec_mono` holds for EVERY `JsNum` budget pair and depth, no extra premise: the `frac` corners are discharged (`rec_posInf_never_true`, `d = frac` case split), core invariant `rec_mono_core` + `someM_mono`.
  - JS numbers only through `JsNum.lt/le/add` outcomes (`= pure true|false` premises), facts by cases on the 5 constructors; no trichotomy/omega on `JsNum`. Tags through the emitted `typeof` string compare, bridged to `Unknown.typeTag`.
  - Witness theorems (Node-checked 2026-12-12 against the fixtures, script in the session scratchpad `wf48-impl-T-P2-23/node/witness.mjs`): D1 `isPlainObject_date_like`, `isObject_function`; D2 `lengthOf_astral` (2); D3 `containsValue_nan`, `_zero`; D4 `containsValue_obj_identity_fails` (model fails); D5 `*_undef`; G1 `getByPath_undefined_value_is_miss`; G2 `getByPathAt_no_prototype`; G3 `getByPath_other_object_fails`; G4 (new) `getByPathAt_nan_index_fails`; J1 `exceedsJsonDepth_{arr,obj}_empty_neg`, `_arr_empty_nan`; J6 (new) `exceedsJsonDepth_other_fails`. J2/J3/J4 not expressible (dense lists, finite values, no stack limit), recorded.
- Deviations (for the reviewer):
  - (1) Acceptance 3 not met: `v:apps/iterative-json-depth-guard.ts#exceedsJsonDepth` is still `refused` TSL-E101 at 51:5 (frames `{ value: unknown; depth: number }` store an `unknown`; T-P0-45 refuses that by design). Its 5 theorems are BLOCKED in the report with the plan; NOT proved over a resynthesis. Follow-ups filed as a plan commit on `main` under the lock: T-P0-79 (front: admit the re-inspected stack-frame pass-through, or record the refusal as final) and T-P2-119 (the 5 loop proofs, T-P1-10 pattern; depends on T-P2-23 and T-P0-79); `T-P2-EXIT.depends_on += T-P2-119` (`d4391174`).
  - (2) Touches amended (§6.3, §8 R1): `packages/cli/test/golden/corpus.report.digest.json` (a regenerated artifact; the digest lists every TsLeanProofs theorem). `.reports/tsl/verify/report.json` is NOT touched (not in the D-11 class, and it is in the touches of the active T-P0-74/T-P4-17): the report was written to `.tmp/`, only the digest is committed.
  - (3) The task's "named satisfiable hypotheses for any remaining `ext_*`": no hypothesis is used. `containsValue`'s string branch calls `ext_es_String_prototype_includes_db58fa42` (no facade row, T-P0-78); `containsValue_str_str` / `containsValue_str_iff` state the reduction TO the external. A first draft took a named hypothesis; `packages/cli/test/verify.test.ts:167` pins "no corpus theorem carries an external hypothesis", so it was replaced by the hypothesis-free form (no test edited).
  - (4) G2 witness is stated on the walk (`getByPathAt (.obj []) ["toString"] 0`), not on `getByPath`: the definitional split of the 8-unit literal timed out the elaborator (heartbeats 1e6, 58 s). Entry-point witnesses use 1-3 unit paths.
  - (5) Heads-up: T-P0-76 (constructor-match narrowing, todo) will change the emission of these four modules; the unfolding lemmas here will need re-proving there (proof/ is outside its touches today).
- Acceptance:
  - `lake build TsLeanProofs` → Build completed successfully (89 jobs); `node scripts/check-lean-axioms.mjs TsLeanProofs` → 87 source files, 7187 declarations, clean; `#print axioms` on `exceedsJsonDepth_mono`, `getByPath_two_levels`, `containsValue_str_iff` → `propext, Classical.choice, Quot.sound` only.
  - Report table: 45 rows, 40 proved/restated, 5 BLOCKED (TSL-E101, `v:apps/iterative-json-depth-guard.ts#exceedsJsonDepth` 51:5).
  - Digest: `pnpm ts-lean verify --gate --report .tmp/verify-report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 675 theorems 675 PROVEN, 0 under external hypotheses. Claims part vs `main`: verdict, steps, register unchanged; summary `theorems/proven 583 → 675`, `theoremsAboutNoDeclaration 113 → 127`, `declarationsWithProvenTheorems 155 → 165`; theorems: +92 PROVEN, none removed or changed. Reason: the new theorems of the four files.
  - `pnpm check` → deferred to §9 step 5.
- Gates (final tree `7d7672c0`):
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 652 tasks valid, exit 0 (stale-tracker warning only, by design on a branch).
  - Pre-review gate: `npx vitest run packages/cli` → 31 files, 878 passed (an earlier run on the hypothesis draft failed `verify.test.ts` as described in deviation 3; fixed). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 76-lake-proofs` → all steps passed; `--step 73-assumptions` → all steps passed. No other check-step input changes (no TSIR, corpus, refusal-code or translator change).
  - `git diff --stat main...HEAD` → 7 files, all inside touches (task file, report, digest, 4 proof files); no tracker edit on the branch.
- Implementer mutations (each applied to the emitted corpus module, `lake build TsLeanProofs.<M>`, restored with `git checkout`):
  - `JsonPredicates.isPlainObject` drops `!isArray` → killed: `JsonPredicates.lean:69` (`isPlainObject_eq`) fails.
  - `JsonPredicates.lengthOf` string branch returns `none` → killed: `JsonPredicates.lean:140` (`lengthOf_str`).
  - `JsonGetByPath.getByPathAt` own-key miss returns `current` instead of `undefined` → killed: `JsonGetByPath.lean:82` (`getByPathAt_obj_step`).
  - `getByPathAt` base test `>=` → `>` → killed: `JsonGetByPath.lean:52` (`getByPathAt_of_ge`).
  - `JsonDepthGuard.exceedsJsonDepthRec` `depth > maxDepth` → `>=` → killed: `JsonDepthGuard.lean:101` (`rec_arr`).
  - `exceedsJsonDepthRec` object branch returns `false` instead of the `some` → killed: `JsonDepthGuard.lean:106` (`rec_obj`).
  - `IterativeJsonDepthGuard.isPlainObject` drops `!isArray` → killed: `IterativeJsonDepthGuard.lean:31` (`isPlainObject_arr`).
  - The external-hypothesis draft itself was "killed" by `verify.test.ts:167` (deviation 3). Survivors: none.
- Open: T-P0-79, T-P2-119 (the 5 loop theorems); T-P0-78 would let `containsValue_str_*` be restated over `JsString.includes`.


### 2026-12-12T05:15Z · wf48-rev-T-P2-23 · review → review (approved (train))
- Reviewed from a clean checkout of the branch, then rebased onto `main` `d4391174` (3 plan-only commits; clean). Diff: 7 files, all inside touches; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- Deviations judged against reproduced evidence:
  - (1) Accepted with the acceptance line amended (above). Reproduced: `fixtures/golden/tsir/manifest.json` lists `v:apps/iterative-json-depth-guard.ts#exceedsJsonDepth` with `TSL-E101`; the emitted `lean/TsLeanCorpus/Apps/IterativeJsonDepthGuard.lean` has only `isPlainObject`. T-P2-119 (`depends_on: [T-P2-23, T-P0-79]`) carries the 5 theorems "over THE LOOP, never over a recursive resynthesis"; T-P2-EXIT `depends_on` contains T-P2-119 (checked on `main`).
  - (2) Accepted: the digest is a D-11 regenerated artifact (§8 R1); `.reports/tsl/verify/report.json` is untouched. The check-plan touch-overlap warning with T-P4-17 on the digest is the regenerated-artifact exemption.
  - (3) Accepted: no hypothesis; `containsValue_str_str`/`_iff` state the reduction to `ext_es_String_prototype_includes_db58fa42`, which the `verify.test.ts` pin (0 theorems under external hypotheses) requires; T-P0-78 exists for the facade row.
  - (4), (5) Accepted as recorded (G2 on the walk; T-P0-76 heads-up).
- Acceptance (re-run by the reviewer):
  - `lake build TsLeanProofs` → Build completed successfully (89 jobs); `node scripts/check-lean-axioms.mjs TsLeanProofs` → 87 source files, 7187 declarations, clean; `#print axioms` on `exceedsJsonDepthRec_mono`, `containsValue_str_iff`, `getByPathAt_no_prototype` → `propext, Classical.choice, Quot.sound` only.
  - Report: 45 rows (24 + 6 + 8 + 7), 40 proved/restated, 5 BLOCKED with code; refused declaration listed.
  - R4 on the rebased tree: `gen-tsir-goldens.mjs --check` → 51 goldens byte-identical; `gen-corpus-lean.mjs --check` → 142 corpus files byte-identical; `pnpm ts-lean verify --gate --report .tmp/rev-verify-report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 675/675 PROVEN, 0 under external hypotheses; digest byte-identical to the branch (no regeneration commit). Claims part vs `main`: verdict, steps, register unchanged; summary proven/theorems 583 → 675, theoremsAboutNoDeclaration 113 → 127, declarationsWithProvenTheorems 155 → 165; theorems: 0 removed, 92 added, all PROVEN (JsonPredicates 37, JsonGetByPath 19, JsonDepthGuard 33, IterativeJsonDepthGuard 3), as the implementer justified.
- Reviewer probes (independent of the implementer's list; each applied to the emitted corpus module, `lake build TsLeanProofs.<M>`, restored):
  - `containsValue` final `return false` → `return true` → killed (`JsonPredicates.lean:196`, `containsValue_null` …).
  - `isObject` drops `!isNull` → killed (`JsonPredicates.lean:110`, `isObject_null`; `:127` `isObject_iff`).
  - `lengthOf` string branch returns `some 0` → killed (`JsonPredicates.lean:140` `lengthOf_str`, `:144` `lengthOf_astral`).
  - `getByPathAt` step `i + 1` → `i + 2` → killed (`JsonGetByPath.lean:82`).
  - `getByPath` empty path returns `undefined` → killed (`JsonGetByPath.lean:103` `getByPath_empty`).
  - `exceedsJsonDepthRec` array child depth `+ 1` → `+ 0` → killed (`JsonDepthGuard.lean:101`).
  - `exceedsJsonDepthRec` final `return false` → `return true` → killed (`JsonDepthGuard.lean:128` `rec_leaf`).
  - Iterative `isPlainObject` drops `!isNull` → killed (`IterativeJsonDepthGuard.lean:47` `isPlainObject_iff`).
  - Survivors: none. Interface probe (throwaway file, `lake env lean`): `exceedsJsonDepth_mono` instantiated non-vacuously (budget -1 vs 0 on `[[]]`, premises discharged by `rfl` and `exceedsJsonDepth_nested_zero`); the reversed budget pair is rejected; `getByPathAt_obj_found_one_level`'s `Nodup` premise is satisfiable (`decide`).
- Pre-merge gate (rebased tree): `npx vitest run packages/cli` → 31 files, 878 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 76-lake-proofs` → all steps passed; `--step 73-assumptions` → all steps passed.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 655 tasks valid, exit 0 (stale-tracker and regenerated-artifact overlap warnings only).
- `pnpm check` exits 0: not run by the reviewer (merge train, §9.1); ticked by the train's full gate. baseline-only: n/a until the train run.
- Verdict: approved (train). Not a solo exception (no §7 (a)/(b) path, not an exit task, priority normal).
train: ready

### 2026-12-12T04:26Z · wf48-train-1 · review → done
- full gate: train wf48-train-1, `pnpm check` exit 0 ("run-check: all steps passed") on stack top afb46e09 (main d4391174 + T-P2-117 + T-P2-23), load 7-15; only failures the 3 baseline KNOWN-FAILURE evaluate-decision.differential tests (baseline-only); R4 on the stack top: gen-tsir-goldens 51 and gen-corpus-lean 142 rewritten byte-identical, `pnpm ts-lean verify --gate` verdict pass 675/675 PROVEN, digest byte-identical (no regeneration commit). main moved during the gate by 16497ed8 (plan-only: T-P4-18 task file + .plan/TRACKER.md); §9.1 step 6: the stack rebased onto it cleanly (tree differs from the gated top only by that commit), `node scripts/check-plan.mjs` exit 0 (656 tasks valid, warnings only).
- Merged into main by the merge train wf48-train-1 (§9.1), --ff-only, stack order T-P2-117 → T-P2-23.
