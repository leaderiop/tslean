---
id: T-P2-26
title: "Interpret Number.isInteger/isFinite/isNaN through the library instead of opaque externals, and drop the NumberGuardErasure hypotheses"
phase: P2
lane: translate
status: in-progress
owner: wf19-impl-T-P2-26
claimed_at: 2026-12-01T05:02:10Z
size: S
priority: normal
depends_on: [T-P2-11l, T-P2-22]
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/number.ts"
  - "packages/front/test/externals-params.test.ts"
  - "packages/front/test/fixtures/externals-params/input.ts"
  - "packages/front/test/externals-register.test.ts"
  - "packages/front/test/fixtures/externals-register/input.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/fixtures/expr/input.ts"
  - "packages/front/test/origin.test.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/test/number-predicates-interpreted.test.ts"
  - "packages/translate/test/fixtures/number-predicates-interpreted/**"
  - "packages/translate/test/facade.test.ts"
  - "packages/translate/test/opaque-entries.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/fixtures/oracle/input.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "proof/TsLeanProofs/NumberGuardErasure.lean"
  - ".plan/reports/P2-proof-port/T-P2-26.md"
  - ".reports/tsl/drt/pr.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/fixtures/lean/**"
  - "packages/cli/test/lean-scenarios.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - ".reports/tsl/verify/report.json"
  - "scripts/check-builtin-ids.mjs"
  - "tests/check-builtin-ids.test.ts"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/README.md"
  - ".plan/CONVENTIONS.md"
  - "packages/smt/test/names.test.ts"
kpis: [TSL-S2, TSL-E3]
adrs: [ADR-EL-011]
evidence: []
ccr: CCR-EL-265
---

# T-P2-26 — `Number.is*` are library functions, not externals

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-11l](T-P2-11l-proof-port-l.md), [T-P2-22](T-P2-22-rebase-proofs-array-facade.md) (the same treatment for array callbacks)

## Goal

`lean/TsLean/Num.lean` defines `JsNum.isInteger`, `isFinite`, `isNaN` (ECMA-262 §21.1.2.2/.4/.10), but `packages/front/src/registry/es.ts` registers `Number.isInteger/isNaN/...` as `opaque`, so the corpus calls `ext_es_NumberConstructor_isInteger_0da01d74` (and `isFinite`, `isNaN`) and every proof about `number-guard-erasure` carries the named hypotheses `IsIntegerSpec`, `IsFiniteSpec`, `IsNaNSpec` (T-P2-11l, `proof/TsLeanProofs/NumberGuardErasure.lean`). Register the three (and `isSafeInteger` if a corpus site uses it) as interpreted library calls onto the `JsNum` predicates, regenerate the corpus, and delete the three hypotheses from the proofs (each theorem loses `hs : Specs`, exactly as T-P2-22 did for the array specs).

## Acceptance criteria

- [x] `Number.isInteger/isFinite/isNaN` no longer produce `ext_es_NumberConstructor_*` in `lean/TsLeanCorpus/Apps/NumberGuardErasure.lean`; `External.lean` loses those constants when no other module uses them
- [x] every T-P2-11l theorem is re-proved with no external hypothesis (`Specs`, `IsIntegerSpec`, `IsFiniteSpec`, `IsNaNSpec` deleted)
- [ ] `~/.elan/bin/lake build TsLeanCorpus TsLeanProofs`, `node scripts/check-lean-axioms.mjs TsLeanProofs`, `pnpm check` exit 0
- [x] `.reports/tsl/drt/pr.json` re-pinned in this change, after the other generators it runs (TSIR goldens → Lean corpus → digest) (EL-COMP-009 §8.6, T-P4-14): `pnpm ts-lean drt --profile pr --out .tmp/drt-repin`, copy only `pr.json`; check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs").then(async m=>process.exit(await m.run()))'`) → exit 0 with `0 stale module(s)`, and `pnpm vitest run packages/cli/test/drt-gate.test.ts` ("the committed pin is fresh") → exit 0; every rise and every changed per-declaration count of the re-pin is justified in the handoff

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T08:54Z · wf13-hygiene · todo (plan amendment, PROTOCOL §6.3)
- Scope: `.reports/tsl/drt/pr.json` added to `touches`, and one acceptance criterion (the re-pin). Reason: T-P4-14 pin freshness: re-pin after changing corpus TSIR. Since T-P4-14 (EL-COMP-009 revision 1.12 §8.6, CCR-EL-251) `ts-lean drt --pin` (check-step 80) and the drt-gate freshness test fail on a pin whose `modules` (`{path, tsirHash}`) differ from the run's; this task changes corpus TSIR (its `touches` include the TSIR goldens or a new corpus module), so it re-pins in the same change.
- `pr.json` is not a D-11 regenerated artifact (D-11 lists it as excluded; T-P4-14 decision (3) keeps it outside the closed class), so it is listed here and concurrent re-pinning tasks do not run together (§3.4). No ordering edge is added: V8 binds `.tasks` pairs only. On a rebase onto a `main` that re-pinned, regenerate the pin on the rebased tree; never merge it by hand.

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/translate/test/**` → `packages/translate/test/number-predicates-interpreted.test.ts`, `packages/translate/test/fixtures/number-predicates-interpreted/**`, `packages/translate/test/facade.test.ts`

### 2026-12-01T05:02Z · wf19-impl-T-P2-26 · todo → claimed (plan amendment, PROTOCOL §6.3)
- touches amended at claim: `packages/front/src/registry/es.ts` no longer exists (the ES library knowledge moved to the BLT catalogue, `packages/tsir/src/builtins/`; `es/number.ts` itself names the dead registry rows), so it is replaced by `packages/tsir/src/builtins/forms.ts` (the `FormId` union and the form rows) and `packages/tsir/src/builtins/es/number.ts` (the `Number` static rows gain their forms). `packages/translate/src/**` is narrowed to `packages/translate/src/facade.ts` (the only translator file a new form needs; the broad glob made `check-plan` fail V10 against open `.tasks` tasks T-FLOW-31/32, T-BLT-37, T-VAL-08, T-OUT-24/26). `packages/front/test/externals-params.test.ts` added: it uses `Number.isInteger` as its example of an opaque external, which this task makes interpreted. No in-flight task touches these paths (§3.4 checked).

### 2026-12-01T05:44Z · wf19-impl-T-P2-26 · in-progress → review
- Did: `Number.isInteger/isFinite/isNaN` over a plain number are catalogue forms (`packages/tsir/src/builtins/forms.ts`: `FormId` + one-argument, plain-number-only forms; `es/number.ts`: the three `Number` static rows carry them) and pure `FACADE` rows onto `TsLean.JsNum.isInteger/isFinite/isNaN` (`packages/translate/src/facade.ts`). A non-number argument (`Number.isFinite("5")`, no coercion) and the form-less `isSafeInteger` stay opaque (no corpus site uses `isSafeInteger`, so it is not interpreted). Corpus regenerated: the four NumberGuardErasure functions apply the predicates, their error type is generic `ε`, `External.lean` has no constant left. Proofs: every T-P2-11l theorem keeps its name and statement minus `(hs : Specs)`, generalised to every `ε`; `IsIntegerSpec`, `IsFiniteSpec`, `IsNaNSpec`, `Specs` and their 4 satisfiability lemmas deleted. Report `.plan/reports/P2-proof-port/T-P2-26.md`.
- Deviation (plan was stale, Goal and decision kept): `packages/front/src/registry/es.ts` no longer exists (ES knowledge is the BLT catalogue, D-03), so the change lives in `packages/tsir/src/builtins/{forms.ts,es/number.ts}` + `facade.ts` (touches amended at claim, see the claim entry).
- Scope amendments (§6.3; §3.4 checked: no claimed/in-progress/review task touches them, and no open `.tasks` task does, so V10 stays clean; `check-plan` exit 0): tests whose example of an opaque external, or whose corpus external witness, was `Number.is*`: `packages/front/test/{externals-params,externals-register,lower-expr,origin}.test.ts` + fixtures `externals-params/input.ts`, `externals-register/input.ts`, `expr/input.ts` (retargeted to `Number.isSafeInteger`, still form-less and canonicalised from `NumberConstructor`; `lower-expr` (e) now asserts `Number.isInteger` IS the libCall); `externals-params`' two golden-corpus external checks also iterate the fixture module, because the golden corpus has no external now (keeps `seen > 0` non-vacuous); `packages/translate/test/opaque-entries.test.ts` (T-BLT-21's recovered list stays verbatim at 13; the table drops the 3 entries this task models on purpose and a new test pins that they have exactly their own form); `packages/translate/test/oracle.test.ts` + `fixtures/oracle/input.ts` (the external witness moves from corpus `clampDepth` to the native fixture's `safeOrZero` (`Number.isSafeInteger`): `reachesExternal`, `{"none":"external"}`, `outside:none:external` vs Node; corpus `clampDepth(NaN)` now answers `{"ok":{"int":"0"}}`); `packages/cli/test/verify.test.ts` (the corpus `Specs` hypothesis check becomes "no corpus theorem has an external hypothesis"; registration stays covered by the `project-external-hypothesis` scenario); `packages/cli/test/golden/corpus.report.digest.json` + `.reports/tsl/verify/report.json` (§8 R3: the task changes proofs and corpus).
- Acceptance:
  - AC1: `rg ext_es_NumberConstructor lean/TsLeanCorpus` → 0 matches; `External.lean` has no `opaque` declaration (only its header comment) → ticked
  - AC2: `rg 'Specs|IsIntegerSpec|IsFiniteSpec|IsNaNSpec|hs :' proof/TsLeanProofs/NumberGuardErasure.lean` → only the module docstring naming the deleted hypotheses → ticked
  - AC3: `~/.elan/bin/lake build TsLeanCorpus TsLeanProofs` → exit 0 (108 jobs); `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0 (82 files, 6486 declarations, clean); `pnpm check` → deferred to §9 step 5 (box left unticked for the reviewer)
  - AC4: `pnpm ts-lean drt --profile pr --out .tmp/drt-repin` → exit 0, PASS seed 1592606800, 20803 cases, 0 divergences; only `pr.json` copied, after TSIR goldens → Lean corpus → digest; check-step 80 → exit 0, `0 rise(s), 0 stale module(s), 0 unpinned`; `npx vitest run packages/cli/test/drt-gate.test.ts` → exit 0 (43 passed). Re-pin changes (all `apps/number-guard-erasure.ts`): `tsirHash`; `clampDepth`, `isInvalidPermits`, `isValidPermits` ok 0 → 200, outOfModel 200 (`none:external`) → 0; `isBoundedValue` ok 0 → 154, outOfModel 200 (`none:external`) → 46 (`fail:nonIntegral`). Totals agree 17854 → 18608, outOfModel 2949 → 2195, `none:external` 800 → 0, `fail:nonIntegral` 1526 → 1572. The single rise (`fail:nonIntegral` +46, `isBoundedValue`) is the proved model limit `isBoundedValue_frac_faults` (an erased fraction is finite, the comparison faults), hidden before by the external; the eight "100 % outside / nothing compared" warnings are gone
- Digest claims part vs `main` (R3): register `h:TsLeanProofs.NumberGuardErasure.Specs` removed (AC2 names it); theorems `isIntegerSpec_satisfiable`, `isFiniteSpec_satisfiable`, `isNaNSpec_satisfiable`, `specs_satisfiable` removed (lemmas about the deleted hypotheses); summary theorems/proven 586 → 582, theoremsAboutNoDeclaration 116 → 112, theoremsWithExternalHypotheses 20 → 0; verdict and steps unchanged; no theorem left PROVEN for another status. `pnpm ts-lean verify --gate …` → exit 0, verdict pass, 582/582 PROVEN.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (574 tasks valid, 2 warnings, none of this task); generators: check-steps 71-tsir-determinism, 72-tsir-goldens, 74-corpus-lean, 77-regeneration, 78-lean-determinism, 79-source-maps → exit 0 (byte-identical regeneration).
- Pre-review gate (§7, one module at a time): check-steps 60-typecheck-packages (re-run as `pnpm typecheck:packages` after a test typing fix → 0), 70-front-hygiene 0, 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 75-lake-corpus 0, 76-lake-proofs 0, 77-regeneration 0, 78-lean-determinism 0, 79-source-maps 0. Whole suites: `npx vitest run packages/tsir` → exit 0 (1829 passed); `packages/front` → exit 0 (7188 passed, after the retargets); `packages/translate` → 9 failures in `opaque-entries`/`oracle` (both pinned `Number.is*` as opaque/external), fixed, then `npx vitest run packages/translate/test/opaque-entries.test.ts packages/translate/test/oracle.test.ts` → exit 0 (49 passed); every other translate file passed in the whole-suite run; `packages/cli` → 1 failure (`verify.test.ts` corpus `Specs` check), fixed, then `npx vitest run packages/cli/test/verify.test.ts` → exit 0 (33 passed); every other cli file passed (835). `lean-scenarios`/`pipeline` (recorded `ext_es_NumberConstructor_isNaN` scenarios) pass unchanged: they replay their own recorded projects. Load during runs 24-40 (`/proc/loadavg`).
- Implementer mutations (each → killing test; all killed, tree restored):
  - `Number.isInteger` form accepts any argument → `number-predicates-interpreted` "the catalogue rows carry the forms…"
  - `Number.isFinite` form accepts any argument → same, + "the front end records the forms… a string argument… stay opaque" (`finiteString`), + "the translator emits…"
  - `Number.isNaN` form accepts any argument → "the catalogue rows carry the forms…"
  - `Number.isInteger` arity `min 1` → `min 0` → "the catalogue rows carry the forms…" (zero-argument call)
  - `Number.isNaN` facade row made monadic (`receiverFirst`) → "the FACADE rows are the pure JsNum predicates", "the translator emits the pure predicates, no external, no bind"
  - `Number.isFinite` facade row emits `JsNum.isInteger` → the same two tests (and `lake build TsLeanProofs` would fail `isBoundedValue_*`)
  - `isInteger` catalogue row loses its form → `lower-expr` (e), "the catalogue rows…", "the front end records the forms…"
- Not changed: `.reports/tsl/drt/mutation.json` still lists the old external sites (written only by the hour-long `scripts/drt-mutation.mjs`, not a gated artifact, not in touches); `packages/cli/test/fixtures/lean/*.scenario.json` recorded scenarios keep their own `ext_es_NumberConstructor_isNaN` projects.
- `baseline-only:` for the reviewer's §9 step 5 run. No tracker edited on the branch.
- Open: none. Next: `isSafeInteger` can get the same form when a corpus site needs it (one row in each of the three files).


### 2026-12-01T07:20Z · wf19-rev-T-P2-26 · review → in-progress (changes requested)
- Reviewed from the worktree, rebased onto `main` `ae631eac` (clean rebase; the new `main` commits touch no file of this task). §9.1: diff inside touches, tracker diff empty, deviations (stale `registry/es.ts` path → BLT catalogue + `facade.ts`; the §6.3 test retargets) accepted; digest claims changes (register `h:…NumberGuardErasure.Specs` and the 4 `*_satisfiable` lemmas removed, 586 → 582, external-hypothesis theorems 20 → 0) reproduced and justified by AC2. `JsNum.isInteger/isFinite/isNaN` (`lean/TsLean/Num.lean`) checked against ECMA-262 on all five `JsNum` cases: sound.
- Acceptance re-run: AC1 `rg ext_es_NumberConstructor lean/TsLeanCorpus` → 0 matches, `External.lean` has no constant → ok; AC2 `rg 'Specs|IsIntegerSpec|IsFiniteSpec|IsNaNSpec|hs :' proof/TsLeanProofs/NumberGuardErasure.lean` → docstring only, theorem names = main's minus the 4 satisfiability lemmas → ok; AC3 `lake build TsLeanCorpus TsLeanProofs` → exit 0 (108 jobs), `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0 (clean), `pnpm check` → **exit 1 (see finding 1)**; AC4 `pnpm ts-lean drt --profile pr --out .tmp/rev-drt` → exit 0, PASS, 20803 cases, 0 divergences, `pr.json` byte-identical to the committed pin; check-step 80 → exit 0 (`0 rise(s), 0 stale module(s), 0 unpinned`); `npx vitest run packages/cli/test/drt-gate.test.ts` → 43 passed.
- Reviewer mutations (independent): `Number.isNaN` facade → `JsNum.isFinite` → killed (number-predicates-interpreted, 2 tests); `Number.isInteger` form accepts only `{k:"num"}` (no number literal) → killed; `Number.isFinite` form also accepts `str` → killed (3 tests); `isNaN` catalogue row dropped back to form-less → killed (3 tests); `Number.isInteger` facade made monadic → killed (2 tests); oracle fixture `safeOrZero` uses `Number.isInteger` instead of `isSafeInteger` → killed (oracle "an unmodelled external's compiled default is `none`"); `Number.isNaN` arity `max 1 → 2` → SURVIVED (`packages/tsir` 1833 passed + the new file): equivalent on reachable input (a second argument is a TS2554 type error, refused before lowering; same shape as `Math.abs`), not a finding.
- Cheap gates (pre-rebase): `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (574 valid, 2 warnings not of this task); check-steps 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 77-regeneration → 0 each; the 9 affected vitest files → 228 passed.
- R4 after rebase: TSIR goldens → Lean corpus → `lake build` → digest regenerated: no change (nothing to commit).
- Full check: run 1 (load 26.8) failed only at 14-determinism (`volume-quote.ts` legacy extraction diagnostic differs); step 14 re-run alone → exit 0 (load 29.9, §11.10: load flake, legacy, not this task). Run 2 (load 23.6) → **exit 1: `81-lean-scenarios` FAILED, 6 of 12 scenarios**; the gate stops there, so the vitest steps did not run. baseline-only: **no**.
- Findings (to fix before the next review):
  - [ ] **1. check-step 81 (`node scripts/lean-scenarios.mjs --check`) fails: the recorded Lean scenarios in `packages/cli/test/fixtures/lean/` use the corpus' `ext_es_NumberConstructor_isNaN_0da01d74` / `NumberGuardErasure.clampDepth` external, which this task deletes.** Differences: `audit-source-token` (call #1 elaborate: recorded `TSL_DECL {"deps":["TsLeanCorpus.External.ext_es_NumberConstructor_isNaN_0da01d74"],…,"opaques":[…]}`, real `{"deps":[],…,"opaques":[]}`); `broken-proof` (diagnostic line recorded 9, real 8); `external-hypothesis`, `project-external-hypothesis`, `skip-kernel`, `sorry-proof` (call #0 build: recorded exit 0, real exit 1, the driver stops after 1 call). The handoff's claim "lean-scenarios/pipeline pass unchanged: they replay their own recorded projects" is true of the vitest replay but not of the gate, which re-checks against the real toolchain. Fix: retarget the scenarios that need an external (`external-hypothesis`, `project-external-hypothesis`, `skip-kernel`, `sorry-proof`, and the `audit-source-token` opaque dep) to an external that still exists (e.g. a project-local `Number.isSafeInteger` call, as done for the oracle), re-record with `node scripts/lean-scenarios.mjs --write <names>` (and `broken-proof` for the line shift), then `node scripts/lean-scenarios.mjs --check` → exit 0, and re-run `npx vitest run packages/cli` (the scenario replays in `lean-scenarios`/`pipeline` tests). Amend touches per §6.3 with `packages/cli/test/fixtures/lean/**` (and any driver/script the retarget needs), after the §3.4 check.
  - [ ] **2. Pre-review gate gap:** add `81-lean-scenarios` (and `80-lake-oracle`) to the check-steps run for a diff that changes the Lean corpus or proofs, and cite it in the handoff.

### 2026-12-01T08:10Z · wf19-impl-T-P2-26 · in-progress → review (review findings fixed)
- Finding 1 (check-step 81): the six scenarios re-targeted, then re-recorded with `node scripts/lean-scenarios.mjs --write audit-source-token broken-proof external-hypothesis project-external-hypothesis skip-kernel sorry-proof` → exit 0 (6 recorded). Causes and fixes: `skip-kernel`, `sorry-proof`, `broken-proof` failed to elaborate their statement because `clampDepth` is now generic in `ε` (no external pins it): each statement gains `(ε := TslValue)`, the meaning is unchanged (`broken-proof`'s error is back on the `rfl` line, 9); `audit-source-token`: re-recorded only (its `TSL_DECL` for `clampDepth` now has `deps: []`, `opaques: []`); `external-hypothesis`: the corpus has no external left, so the scenario carries a small generated-layout library `ScratchCorpus` (`External.lean` with the opaque `ext_es_NumberConstructor_isSafeInteger_0da01d74`, `Apps/Guard.lean` with `safeOrZero` calling it; `root: ScratchCorpus`, a second `[[lean_lib]]`), and the hypothesis constrains that external; `project-external-hypothesis`: the project calls `Number.isSafeInteger` (form-less, stays opaque) instead of `Number.isNaN`, the proofs' `EV` names `TsLeanProject.External.ext_es_NumberConstructor_isSafeInteger_0da01d74`. Descriptions updated. Tests: the expected external constant in `packages/cli/test/lean-scenarios.test.ts` ("external-hypothesis: …") and `packages/cli/test/pipeline.test.ts` ("project-external-hypothesis: …") follows; every other assertion unchanged.
- Scope amendment (§6.3): `packages/cli/test/fixtures/lean/**`, `packages/cli/test/lean-scenarios.test.ts`, `packages/cli/test/pipeline.test.ts` added to touches (the recorded scenarios name the deleted external; no driver or script change needed). §3.4 checked: no claimed/in-progress/review task (T-P0-69, T-P2-52, T-P2-16, T-P6-25, T-P6-28) touches them; `node scripts/check-plan.mjs` → exit 0 (575 valid, 2 warnings not of this task).
- Finding 2 (pre-review gate): check-steps run one at a time with the `m.run()` form: `80-lake-oracle` → exit 0 (182 jobs, oracle audit clean, smoke request answered); `81-lean-scenarios` → exit 0 (12 scenarios equal the real toolchain's answers); `82-lean-seam` → exit 0. Also `node scripts/lean-scenarios.mjs --check` → exit 0 (12 equal). The earlier steps 60-79 results of the previous entry stand (no corpus, proof or source change since).
- Whole suite: `npx vitest run packages/cli` → exit 0 (26 files, 836 passed).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0.
- Mutations: none new; this round changes test fixtures and two expected constants only (no guard, branch, refusal or fallback added). The previous entry's mutation list stands.
- AC3 `pnpm check` → deferred to §9 step 5. Load during runs 17-24 (`/proc/loadavg`). Branch not rebased onto the newer `main` (264bbb1d: protocol-only commits). No tracker edited on the branch.

### 2026-12-01T09:05Z · wf19-rev-T-P2-26 · review → in-progress (changes requested, round 2)
- Rebased onto `main` `264bbb1d` (clean; the new commits change only `.plan/PROTOCOL.md`). Solo §9 step 5 (this wave's prompt does not name the merge train, §9.1 transition).
- Previous findings: 1 (check-step 81) fixed and verified: the six re-recorded scenarios reviewed (statements gain `(ε := TslValue)`; `external-hypothesis` carries the `ScratchCorpus` library in the generated External layout; `project-external-hypothesis` calls the form-less `Number.isSafeInteger`); deviation accepted. 2 (pre-review gate gap) fixed.
- §9.1: tracker diff empty; every changed path inside touches.
- Acceptance re-run: AC1 `rg ext_es_NumberConstructor lean/TsLeanCorpus` → 0 matches; AC2 `rg … NumberGuardErasure.lean` → docstring only; AC3 `lake build TsLeanCorpus TsLeanProofs` → exit 0 (108 jobs), `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0 (clean), `pnpm check` → **exit 1 (finding 3)**; AC4 check-step 80-drt-pr (m.run()) → exit 0 (`0 rise(s), 0 stale module(s), 0 unpinned`, 20803 cases PASS); `npx vitest run packages/cli/test/{drt-gate,lean-scenarios,pipeline}.test.ts` → 130 passed. Check-steps 80-lake-oracle, 81-lean-scenarios (12 equal), 82-lean-seam → exit 0 each.
- Reviewer mutations (fixtures of this round): `external-hypothesis` recorded hypothesis kind `external` → `premise` → killed (lean-scenarios.test.ts "external-hypothesis: …"); `ScratchCorpus` external `opaque` → `def … := pure true` → killed (`node scripts/lean-scenarios.mjs --check external-hypothesis` exit 1, 2 problems); `project-external-hypothesis` project back to `Number.isNaN` → killed (`--check project-external-hypothesis` exit 1: driver made 1 call, scenario records 4, i.e. isNaN is interpreted and the external is gone). No survivor.
- Cheap gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (575 valid, 1 warning not of this task); check-steps 71-tsir-determinism, 72-tsir-goldens, 74-corpus-lean, 77-regeneration → 0 each. R4: goldens/corpus fresh after the rebase (72/74/77 green), nothing regenerated.
- Full check (load 19.8 at start): **exit 1, only `83-builtin-ids` FAILED**; the gate stops there, so the vitest steps did not run. baseline-only: **no**. `node scripts/check-builtin-ids.mjs` → 0 findings on `main`, 3 on the branch.
- Findings (to fix before the next review):
  - [ ] **3. check-step 83 (`node scripts/check-builtin-ids.mjs`, rule (b) `form-id`) fails: the three new `FormId`s `Number.isInteger`, `Number.isFinite`, `Number.isNaN` (`packages/tsir/src/builtins/forms.ts:43-45`) are named in none of the specifications the gate reads (EL-COMP-014 §6.3, EL-COMP-015, EL-COMP-012 §6).** EL-COMP-006 (`spec/components/006-jsnum-semantics.md` l.155-158) already names them but the gate does not read it. Fix: make the specification name them as call forms where the gate looks (either a `Form`/`FormId` table or "call form" paragraph in a spec the gate reads, or add an EL-COMP-006 section to the gate's source list in `scripts/check-builtin-ids.mjs`, with its `--self-test` updated). Pitfall: rule (b) is two-way: once `Number` owns FormIds, every backticked `Number.<member>` token in a "call form" context of a read text must be a FormId (keep `Number.isSafeInteger` out of such a context, or it is a finding). A `spec/` change needs a CCR-EL row and the spec registry/link/ccr checks (§7, §8); a `scripts/**` change is §7 exception (a) (implementer runs the full check once). Amend touches per §6.3 after the §3.4 check. Then `node scripts/check-builtin-ids.mjs` → exit 0 and cite check-step 83 in the pre-review gate.
  - [ ] **4. Pre-review gate gap:** a diff that adds a `FormId` changes the input of `83-builtin-ids`; run it (and any other check-step whose input `packages/tsir/src/builtins/**` is) one module at a time and cite it.
