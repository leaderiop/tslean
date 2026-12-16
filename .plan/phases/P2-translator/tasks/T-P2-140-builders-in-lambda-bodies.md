---
id: T-P2-140
title: "Admit owned local builders declared inside a lambda body (its own frame), as T-P2-31 admits them in a function body"
phase: P2
lane: translate
status: done
owner: wf90-impl-T-P2-140
claimed_at: 2026-12-16T05:24Z
size: S
priority: normal
depends_on: [T-P2-31, T-P2-139]
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/translate/src/builders.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/lambda-builders*.test.ts"
  - "packages/translate/test/fixtures/lambda-builders*/**"
  - "packages/translate/test/local-builder-rebinding.test.ts"
  - "packages/translate/test/fixtures/local-builder-rebinding/input.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-321
---

# T-P2-140 — Local builders in lambda bodies

> Filed by wf54-impl-T-P2-31 (PROTOCOL §6 step 5) from T-P2-31's open candidates (handoff deviation 5: the `insideLambda` fixture stays `TSL-E313`).

## Goal
`xs.map((x) => { const out = []; out.push(x); return out })`: a builder declared, updated and returned inside one lambda body, never captured from outside it, extracts as a rebinding inside the lambda's emitted body, with the same conditions as spec 007 §4a applied to the lambda's own frame.

## Read first
- `admittedLocalBuilders` and `localBuilderRebindings` (`packages/front/src/lower/receiver-mutation.ts`, `packages/translate/src/builders.ts`); the `insideLambda` / `readByClosure` fixtures

## Deliverables
- the admission run per frame (function body and each lambda block body), the translator's rebinding inside lambda bodies (`let mut` in a `do` block of the lambda);
- `insideLambda` moves to the extracted list with a Node `#guard`; `readByClosure` (a capture from an outer frame) stays `TSL-E313`;
- spec 007 §4a updated, with a CCR.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/lambda-builders.test.ts` exit 0; the frame-check mutation is killed by `readByClosure`
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): full gate: train wf90-train-1, exit 1 with only baseline failures (3 KNOWN-FAILURE evaluate-decision.differential) and 1 load flake (tests/mutation-gate.test.ts exit-scope timeout, green alone), baseline-only.

## Pitfalls
- A builder of an outer frame captured by the lambda must stay refused (the lambda may run any number of times, or never).

## Out of scope
- `genBlock` bodies (Effect generators) and the map write-back inside lambdas.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1; `depends_on` += T-P2-139 (§8.1 rule 3: same-function overlap, ordered, not shared); acceptance test path moved to the task-prefixed file. Reason (judge): Gets a task-prefixed test file. Add `depends_on` T-P2-139: both change the same `REBINDINGS` functions in `builders.ts` and `receiver-mutation.ts`, a genuine same-function overlap.

### 2026-12-16T06:05Z · wf90-impl-T-P2-140 · in-progress → review
- Claim: `plan(claim)` 1fca1ab66 (CCR-EL-321 reserved). Touches amended on `main` before editing (§6.3, D-19): c4851aea5 `+packages/translate/src/expr.ts` (hub, shared 2/2 with T-P6-61: the lambda emission must apply `rebindStatements` to its own body), `+packages/translate/test/local-builder-rebinding.test.ts`, `+packages/translate/test/fixtures/local-builder-rebinding/input.ts` (`insideLambda` moves out of the shared fixture's refused list); a932370a7 `+spec/components/008-tsl-diagnostics.md` (the `TSL-E313` row named only the function's body). Estimate: 1 extra src file (no `estimate miss`).
- Did:
  - front (`receiver-mutation.ts#admittedLocalBuilders`): the admission runs per frame. A lambda's block body is an owned frame (`owned`), judged exactly as the function body; a `genBlock` frame is not (out of scope). The frame check is unchanged, so a builder of an outer frame used in a lambda (update, read, spread copy, capture) stays `TSL-E313`.
  - translator (`builders.ts#localBuilderRebindings`): collects the rebindings of every lambda block body (`lambdaBlocks`: lambdas in a statement's expressions, searched through expression-bodied lambdas and through `genBlock`s, never treating a `genBlock` body as a frame; a node kind outside `FIELD_ROLES` is not searched, the emitter refuses it by name). `scope.ts` thereby puts those locals in `rebindings`/`writtenBack` (`let mut`), and `program.ts` no longer counts their calls as external uses. `expr.ts` lambda case: `emitStmts(rebindStatements(body, ctx.rebindings), inner)`.
  - tests: `packages/translate/test/lambda-builders.test.ts` + fixture `fixtures/lambda-builders/` (6 extracted: `insideLambda` (moved), `upToEach` (loop state), `distinctPerRow` (Set), `nested` (lambda in an expression-bodied lambda), `lastPlusRest` (taking `pop`), `pairs` (local function in a loop); 5 refused `TSL-E313`: `readByClosure`, `pushedByCallback`, `copiedByLambda`, `readByInnerClosure`, `storedInLambda`), 18 Node `#guard`s in real Lean + a contradicting control, `genBlock` frame unit test on both sides, front/translator agreement, unknown node kinds. Classified in `SPAWNING_TESTS` (membership-only `vitest.config.ts` hunk).
  - spec: EL-COMP-007 1.25 §4a (*A lambda's own builder*, frame wording in *The owned local builder* and *The taking call*), EL-COMP-008 1.83 (`TSL-E313` row), spec/README 1.321 CCR-EL-321.
- Acceptance:
  - `npx vitest run packages/translate/test/lambda-builders.test.ts` → exit 0, 7 passed (with `tests/vitest-projects.test.ts`: 14 passed). Frame-check mutation (`if (declared.get(local) !== frame) bad.add(local)` → `if (false)`) → killed by `readByClosure` (`-t 'own frame extracts'`: `[ 'readByClosure', 'refused', … ]` mismatch) and by `local-builder-rebinding.test.ts`.
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception (a)/(b): the `vitest.config.ts` change is `SPAWNING_TESTS` membership only).
- Pre-review gate (load 12-33 during the runs):
  - `npx vitest run packages/front` → exit 0, 156 files, 8616 passed.
  - `npx vitest run packages/translate` → exit 0, 187 files, 3239 passed (a first run failed `emission-throw-sweep.test.ts` "refusal.ts assertNever": `lambdaBlocks` walked a bogus expression kind through `exprParts`; fixed by the `FIELD_ROLES` guard, then the whole suite re-run green).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one per command: `71-census-freshness` ok (qadi 91/986, fresh), `71-tsir-determinism` ok, `72-tsir-goldens` ok (52 byte-identical), `73-assumptions` ok (373, 0 undeclared), `74-corpus-lean` ok (152 byte-identical), `88-census-generality-fresh` ok. No corpus output changes, so `75-lake-corpus` / `76-lake-proofs` inputs are unchanged (not run).
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (735 valid, warnings only); `node scripts/check-plan.mjs --touches-diff T-P2-140` → 12 paths, all inside touches on main; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0 (311 registered, 311 cited). No generator output changes (goldens and Lean corpus byte-identical).
- Hub `packages/translate/src/expr.ts`: clean vs T-P6-61 (`git merge-tree --write-tree --name-only tsl/T-P6-61-union-logical-if-decidable HEAD` exit 0, no conflicted path). Local edit only: one import name added, one call wrapped.
- Implementer mutations (`mutation → killing test`, targeted files lambda-builders / emission-throw-sweep / local-builder-rebinding):
  - M1 `owned.add(body)` removed (lambda frame not owned) → lambda-builders "own frame extracts", "let mut inside the lambda's do", "genBlock", "agree".
  - M2 owned-frame check dropped (`frame !== undefined` only: a `genBlock` frame admitted) → lambda-builders "genBlock body is no rebinding frame".
  - M3 frame check `if (false)` → lambda-builders "own frame extracts" (`readByClosure`), local-builder-rebinding "owned, non-escaping builders extract".
  - M4 translator skips `lambdaBlocks` → lambda-builders "let mut …", "real compiler", "genBlock", "agree".
  - M5 expression-bodied lambda body not searched → lambda-builders "let mut …" (`nested`), "real compiler", "agree".
  - M6 `else if (gen)` → `false` (genBlock not searched) → lambda-builders "genBlock".
  - M7 `gen = inGen` (genBlock not recognised) → lambda-builders "genBlock".
  - M8 `FIELD_ROLES.expr` guard removed → lambda-builders "node kind the schema does not have", emission-throw-sweep "refusal.ts assertNever".
  - M9 `FIELD_ROLES.stmt` guard removed → lambda-builders "node kind the schema does not have".
  - M10 `expr.ts` lambda emits `body` without `rebindStatements` → lambda-builders "let mut …", "real compiler".
  - M11 `else if (gen)` → `true` (frame blocks also searched for lambdas): survivor, equivalent on every input — those blocks are already visited by `visit` (`frameBlocks`), whose `lambdaBlocks` call finds the same lambdas; `visit` only adds to a Set and sets Map keys, so a second visit of a lambda body adds nothing.
- Deviations: `readByClosure` is duplicated into the new fixture (the acceptance names it under `lambda-builders.test.ts`) and kept in the T-P2-31 fixture. A `genBlock` body is not a frame (Out of scope), but a lambda inside a `genBlock` is (front end and translator agree; tested). The map write-back inside a lambda stays `TSL-E313` (Out of scope; spec says so).
- Open: none. Next: reviewer §9 (train).

### 2026-12-16T06:25Z · wf90-rev-T-P2-140 · review → review (approved (train))
- Did: §9 review of `tsl/T-P2-140-builders-in-lambda-bodies` (1cc39328c, 60911b4a6) in `../tsl-T-P2-140`. Diff read against Deliverables / Out of scope / Pitfalls: the front end owns each lambda block body as a frame (`owned`), the frame check is unchanged (outer-frame builders used by a lambda stay `TSL-E313`, Pitfall held), a `genBlock` body is still no frame (Out of scope held), the translator collects the rebindings of lambda block bodies (`lambdaBlocks`) and `expr.ts`'s lambda case applies `rebindStatements` to its own body. Checked by reading: local ids are unique per declaration (`context.ts#freshLocalId`), so a shadowing lambda local (`out#2`) cannot alias an outer one; the only two block emissions (`funs.ts:117`, `expr.ts` lambda) both rebind; `frameBlocks` covers every block-holding stmt kind of `FIELD_ROLES.stmt` but `genBlock`, so the implementer's M11 equivalence argument holds. Tracker diff vs main empty; `--touches-diff T-P2-140` exit 0 (13 paths, all inside touches on main; `vitest.config.ts` is a `SPAWNING_TESTS` membership-only hunk, no §7 (a)/(b) exception).
- Acceptance (re-run, clean branch checkout):
  - `npx vitest run packages/translate/test/lambda-builders.test.ts` → exit 0, 7 passed. Frame-check mutation (`if (declared.get(local) !== frame) bad.add(local)` → `if (false)`) → killed by `-t 'own frame extracts'` (`readByClosure` outcome mismatch). Ticked.
  - `pnpm check` exits 0 → left to the merge train (§9.1 step 4).
- Pre-merge gate (branch already on main a932370a7, no rebase needed): `npx vitest run packages/front` exit 0 (156 files, 8616 passed); `npx vitest run packages/translate` exit 0 (187 files, 3239 passed); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one per command: `71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`, `74-corpus-lean`, `75-lake-corpus`, `88-census-generality-fresh` all exit 0; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/lambda-builders.test.ts` 14 passed.
- Cheap gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0; spec `check-registries && check-links && check-ccr` 0 (311 registered, 311 cited). No Lean library change (axioms check n/a).
- Hub `packages/translate/src/expr.ts`: clean vs T-P6-61 (`git merge-tree --write-tree --name-only tsl/T-P6-61-union-logical-if-decidable HEAD` exit 0). Local edit only (one import name, one call wrapped).
- Tree: see the commit carrying this entry; base a932370a7.
- Baseline-only: n/a (no full run by the reviewer: train).
- Probes (independent): mutations, each killed — Ra lambda block body visited in the enclosing frame → 5 lambda-builders tests; Rb `genBlock` visited in the enclosing frame → "genBlock body is no rebinding frame"; Rc lambda body visited with `inFinally = true` → 5 lambda-builders tests; Rd `lambdaBlocks` skips the statement's own expressions → "let mut …", "real compiler", "agree"; Re `lambdaBlocks` does not descend into sub-expressions → same 3; Rf (test) control guard set to Node's value → control test fails. 6 run, 6 killed, 0 survivors. Throwaway interface probe (untracked fixture, deleted): `earlyReturn`, `twoLambdas`, `loopBreak`, `shadowOuter` (outer `out` and lambda `out#2`), `reduceLike` extract and 20 Node-derived `#guard`s pass in real Lean; `finallyInLambda` (push in the lambda's `finally` after `return out`) and `iterLive` (live `for…of` over the lambda's builder) stay `TSL-E313`; `try` in a lambda or a function is `TSL-E239` on both (pre-existing, not this task's).
- Regenerated artifacts: unchanged (goldens, Lean corpus byte-identical: steps 72, 74).
- Flakes: none.
- Deviations: 1 (fresh §5 claim) accepted: no branch existed; claim 1fca1ab66 is on main. 2 (touches amended on main before editing, c4851aea5, a932370a7) accepted per §6.3/D-19; `expr.ts` hub shared 2/2, within the cap. 3 (`readByClosure` duplicated) accepted: the acceptance names it under the new test file. 4 (lambda inside a `genBlock` is a frame on both sides) accepted: in scope (a lambda body, not a `genBlock` body), tested both sides. 5 (steps 75/76 not run) — 75 re-run by the reviewer green; 76 input (Lean proofs/library) unchanged.
- Open: none.
- Next: merge train (§9.1).
- verdict: approved (train)

train: ready

### 2026-12-16T07:20Z · wf90-train-1 · review → review (train: append-only resolution)
- Rebase onto `main` cc6a8b822 (train wf90-train-1, §9.1 step 2) stopped in 1cc39328c on the Change History cells of `spec/README.md` and `spec/components/008-tsl-diagnostics.md` (T-P0-77's CCR-EL-319 entries, merged by train wf88-train-2). Both entries kept in stack order; T-P2-140's entries renumbered: README revision 1.321 -> 1.322, EL-COMP-008 revision 1.83 -> 1.84 (also in the README entry's cross-reference). The resolution is in the replayed commit 39861a094. `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → all exit 0 (312 registered, 312 cited).

### 2026-12-16T08:25Z · wf90-train-1 · review → done
- Train wf90-train-1 (§9.1), carrying T-P2-140, T-P6-16 in that order; boarded at main cc6a8b822. Position 1. The rebase onto cc6a8b822 stopped on the spec Change History cells (append-only; resolved by the train, entry above, commit 'T-P2-140: train wf90-train-1 resolves append-only conflict').
- R4 on the stack top (9b64d2ca8): TSIR goldens, Lean corpus and the generality census regenerated byte-identical (no commit); the digest is checked by the full gate.
- full gate: train wf90-train-1, `pnpm check` on 9b64d2ca8 → exit 1; vitest 4 failed | 16829 passed of 16833: the 3 known `evaluate-decision.differential` KNOWN-FAILURE baseline, plus `tests/mutation-gate.test.ts` "exit-scope: a whole-front attestation, …" timed out at 30 s under load (1-min 36-72 during the gate); re-run alone (`-t 'exit-scope: a whole-front attestation'`) → 1 passed in 3.3 s, load 40.28 (§11 rule 10 load flake; neither task touches its inputs). Every other step ok. Result: baseline-only.
- Main moved during the gate by plan-only commits (387532cab..843362698: task files, `.plan/mutation-jobs.json`, trackers); stack rebased onto 843362698 cleanly; §9 step 3 rule: `node scripts/check-plan.mjs` exit 0, `npx vitest run tests/mutation-runner.test.ts tests/check-plan.test.ts` 310 passed, check-step 67 exit 0.
- Flakes: 1 (above).
