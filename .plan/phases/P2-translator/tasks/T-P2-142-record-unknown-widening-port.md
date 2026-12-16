---
id: T-P2-142
title: "Port the four RecordUnknownWidening theorems over the emitted stamp/resourceIdentity once T-P0-46 admits the passthrough of an unknown value"
phase: P2
lane: translate
status: done
owner: wf88-impl-T-P2-142
claimed_at: 2026-12-16T02:37:16Z
size: S
priority: normal
depends_on: [T-P0-46, T-P2-25]
human_gate: null
touches:
  - "proof/TsLeanProofs/RecordUnknownWidening.lean"
  - ".plan/reports/P2-proof-port/T-P2-142.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: [TSL-S2, TSL-E3]
adrs: [ADR-EL-001]
evidence: []
---

# T-P2-142 — RecordUnknownWidening proof port after the passthrough slice

## Goal

If T-P0-46 admits the passthrough of an `unknown` value on the carrier `TsLean.Unknown` (a parameter returned as it is,
a record field that stores one), `apps/record-unknown-widening.ts#stamp`, `#resourceIdentity` and `#Stamped` extract,
and the four legacy theorems of `proof/Proof/RecordUnknownWidening.lean` (`resourceIdentity_id`, `stamp_id`,
`stamp_attributes`, `stamp_concrete_id`) are stated and proved over the emitted definitions in
`proof/TsLeanProofs/RecordUnknownWidening.lean`. If T-P0-46 keeps the refusal, this task is `dropped` with that reason.

## Why

Filed by T-P2-25 (PROTOCOL §6.5). T-P2-25 made a checker-typed `Record<string, V>` map to the TSIR `map` its alias
declaration maps to; over `unknown` the map holds the carrier, and the `unknown` model of T-P0-45 (H-14) admits only an
inspected `unknown`: the record field `Stamped.attributes` that stores the bag and the parameter `self` that
`resourceIdentity` returns are TSL-E101 (passthrough), the code T-P0-46 decides. The module is refused by the current
design (`.plan/reports/P2-proof-port/T-P2-25.md`), not by a missing mapping.

## Read first

- `.plan/reports/P2-proof-port/T-P2-25.md`, `proof/TsLeanProofs/RecordUnknownWidening.lean`, `proof/Proof/RecordUnknownWidening.lean`.
- `.plan/phases/P0-front-end/tasks/T-P0-46-unknown-passthrough-params.md` (its outcome decides this task).

## Acceptance criteria

- [x] the four declarations are absent from `refused` in `fixtures/golden/tsir/manifest.json`, and the four theorems are proved over the emitted definitions (`rfl` is expected: identity and projection facts), or the task is dropped with T-P0-46's final-refusal reason
- [x] `~/.elan/bin/lake build TsLeanCorpus TsLeanProofs` and `node scripts/check-lean-axioms.mjs TsLeanProofs` exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- The passthrough itself (T-P0-46). Inspection of the bag's values (T-P0-45's model).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16T02:45Z · wf88-impl-T-P2-142 · in-progress → review
- Did: T-P0-46 admitted the passthrough, so the task is ported, not dropped. `proof/TsLeanProofs/RecordUnknownWidening.lean` states and proves the four legacy theorems over the emitted `TsLeanCorpus.Apps.RecordUnknownWidening.{resourceIdentity, stamp}` (`resourceIdentity_id`, `stamp_id`, `stamp_attributes`, `stamp_concrete_id`) plus `stamp_eq` (the whole record); every proof is `rfl`. Divergences D1 (`JsResult ε`: `= pure _`, projections as `∃ r, _ = pure r ∧ _`), D2 (the bag is `JsMap Unknown`, not the legacy `axiom Unknown`), D3 (concrete witness `{ k: null }` replaces the axiom-backed `Unknown.witness`). Report: `.plan/reports/P2-proof-port/T-P2-142.md`.
- Claim `6fd429f5a` (no §5.1 glob to narrow; no hub). Touches amended on `main` (§6.3, `a1b87e53b`): `+packages/cli/test/golden/corpus.report.digest.json` (regenerated artifact, R3: the new theorems enter the digest's `theorems` part).
- Not edited: `.reports/tsl/verify/report.json` (the digest generator rewrites it). It is held by T-P0-77 (`claimed`), so per §6.3(c) this task finishes without it: restored to `main`'s bytes. No gate reads the committed report (`verify.test.ts` regenerates it in a temp dir and compares the digest only); the next regeneration (T-P0-77, or the train's R4) brings it in line with the digest's `report.sha256`.
- Acceptance:
  - manifest: `jq` over `fixtures/golden/tsir/manifest.json`: no `record-unknown-widening` declaration in `refused` (`#Resource`, `#Stamped` in `typeSpans`; `#stamp`, `#resourceIdentity` extracted) → criterion 1 met
  - `~/.elan/bin/lake build TsLeanCorpus TsLeanProofs` → exit 0 (112 jobs)
  - `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0, clean (91 source files, 8244 declarations)
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception (a)/(b): the diff touches no `scripts/**`, `package.json`, lockfile, lakefile, toolchain, schema or vitest config)
- Generators (R1/R3, in order): `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → exit 0, no change; `node --experimental-strip-types scripts/gen-corpus-lean.mjs` → exit 0, no change; `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 786/786 PROVEN, TSL-C3 244/320 (76.25 %, unchanged). Claims part (`jq -S '{verdict, steps, summary, register, theorems}'`, `main` vs branch): verdict, steps, register unchanged; `summary.theorems`/`proven` 781 → 786, `summary.declarationsWithProvenTheorems` 176 → 179 (`stamp`, `resourceIdentity`, `Stamped` now carry PROVEN theorems); `theorems` += the 5 `TsLeanProofs.RecordUnknownWidening.*`, all `PROVEN`. No theorem leaves PROVEN.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (27 warnings, none about T-P2-142; stale tracker on the branch by design); `node scripts/check-plan.mjs --touches-diff T-P2-142` → exit 0 (4 paths, all inside touches on `main`).
- Pre-review gate: `npx vitest run packages/cli` → exit 0, 35 files, 885 passed (incl. `verify.test.ts` against the regenerated digest); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time → exit 0 each for `72-tsir-goldens`, `74-corpus-lean`, `75-lake-corpus`, `76-lake-proofs`, `71-tsir-determinism`, `73-assumptions`. Also `npx vitest run tests/record-unknown-widening.test.ts packages/front/test/record-unknown-widening-model.test.ts` → 14 passed.
- Mutations (no guard/branch/refusal is added; the probes check that the proofs track the emission, each applied to `lean/TsLeanCorpus/Apps/RecordUnknownWidening.lean` and restored with `git checkout`):
  - `resourceIdentity` returns `JsMap.empty` → `resourceIdentity_id` fails (`lake build TsLeanProofs.RecordUnknownWidening`, "Not a definitional equality")
  - `stamp` stores `attributes := JsMap.empty` → `stamp_eq`, `stamp_attributes` fail
  - `stamp` stores `id := ofUtf16 ""` → `stamp_eq`, `stamp_id`, `stamp_concrete_id` fail
- Deterministic outputs: both generators re-run → byte-identical to `main`.
- Load: `cat /proc/loadavg` 10–16 throughout (below 24).
- Open: none. / Next: T-P2-EXIT can count RecordUnknownWidening 4/4 ported.

### 2026-12-16T03:58Z · wf88-rev-T-P2-142 · review → review (approved (train))
- Verdict: **approved (train)**. Rebased onto `main` `272ebb845` (no conflict; the 14 new `main` commits touch only the mutation runner, its tests, `vitest.config.ts` and plan files, none an input of this task).
- §9.1 diff: 4 paths (`proof/TsLeanProofs/RecordUnknownWidening.lean`, the report, the digest, this task file), all inside `touches` on `main` (`node scripts/check-plan.mjs --touches-diff T-P2-142` → exit 0). Tracker diff vs `main` empty. The 4 legacy theorems are restated faithfully under D1–D3 (checked against `proof/Proof/RecordUnknownWidening.lean` and the emitted `lean/TsLeanCorpus/Apps/RecordUnknownWidening.lean`); no `sorry`/`axiom`.
- Deviations judged: fresh claim (orchestrator prompt inaccurate) — fine; touches amendment `a1b87e53b` (+digest, R3) — correct; `.reports/tsl/verify/report.json` not committed because T-P0-77 (`claimed`) holds it — accepted per §6.3(c): no gate reads the committed report (grep: only the generator string in `check-plan.mjs` and the header of `verify.test.ts`, which regenerates the report in a temp dir and compares the digest), so only the digest's `report.sha256` is ahead of the committed report until T-P0-77 or a later R4 regenerates it.
- Acceptance (re-run on the branch):
  - manifest: `jq '[.refused[] | select(.decl|test("record-unknown"))]' fixtures/golden/tsir/manifest.json` → `[]`
  - `~/.elan/bin/lake build TsLeanCorpus TsLeanProofs` → exit 0 (112 jobs)
  - `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0, clean (91 files, 8244 declarations)
  - `pnpm check` exits 0 → left to the merge train (§9.1)
- Reviewer mutations (independent; restored with `git checkout`, `lake build TsLeanProofs.RecordUnknownWidening`):
  - emitted `resourceIdentity` returns `⟨[]⟩` → `resourceIdentity_id` fails (killed)
  - emitted `stamp` stores `id := ofUtf16 "s1"` (constant) → `stamp_eq` (and so `stamp_id`, `stamp_attributes`) fails (killed); `stamp_concrete_id` alone survives, expected: it is a concrete instance at `"s1"`
  - proof `stamp_concrete_id` expects `"s2"` → fails (killed)
  - proof `stamp_concrete_id` calls `stamp "s3"` with expected `"s1"` → fails (killed)
  - emitted `stamp` throws first → not applicable (no `ε` inhabitant in a generic `ε`; elaboration error), not counted
- R4 (after rebase, in order): `gen-tsir-goldens.mjs` → exit 0, no change; `gen-corpus-lean.mjs` → exit 0, no change; `pnpm ts-lean verify --gate --report … --digest …` → exit 0, verdict pass, 786/786 PROVEN, TSL-C3 244/320 (76.25 %); digest byte-identical to the branch's. Claims part vs `main` (`jq -S '{verdict, steps, summary, register, theorems}'`): only `summary.declarationsWithProvenTheorems` 176 → 179, `summary.theorems`/`proven` 781 → 786, `theorems` += the 5 `TsLeanProofs.RecordUnknownWidening.*` PROVEN — matches the implementer's justification; verdict, steps, register unchanged; no theorem leaves PROVEN. `.reports/tsl/verify/report.json` restored to `main`'s bytes (§6.3(c), above). Deterministic: generators re-run byte-identical.
- Pre-merge gate (rebased tree): `npx vitest run packages/cli` → exit 0, 35 files, 885 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time → exit 0 each for `76-lake-proofs`, `75-lake-corpus`, `74-corpus-lean`, `72-tsir-goldens`, `73-assumptions`.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (27 warnings, stale tracker on the branch by design); `--touches-diff T-P2-142` → exit 0.
- Load: `cat /proc/loadavg` 13.7–17.1 throughout (below 24). baseline-only: n/a (no full run; train).
- train: ready

### 2026-12-16T04:37Z · wf88-impl-T-P2-142 · in-progress → review
- Change request (merge train `wf88-train-1` bounce): the train's prefix up to this task is green on the failing step (`83-builtin-ids`), but its only full gate ran on the whole stack, not on this prefix, so the task was not merged. Findings checklist:
  - [x] reboard: rebased onto `main` `72023989a` (from `a1a8b00e5`; the one new commit is plan-only: T-P2-155/T-P2-162/T-P2-64/T-P2-EXIT task files and trackers), no conflict; no code change is needed or made.
- R4 on the rebased tree, in order: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → exit 0, no change; `node --experimental-strip-types scripts/gen-corpus-lean.mjs` → exit 0, no change; `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 786/786 PROVEN, TSL-C3 244/320 (76.25 %), digest byte-identical to the branch's. `.reports/tsl/verify/report.json` restored to `main`'s bytes (still held by T-P0-77, `claimed`; §6.3(c) as before).
- Acceptance re-run: `~/.elan/bin/lake build TsLeanCorpus TsLeanProofs` → exit 0 (112 jobs); `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0, clean (91 files, 8244 declarations); `pnpm check` exits 0 → deferred to §9 step 5 / the merge train (§9.1).
- Pre-review gate: `npx vitest run packages/cli` → exit 0, 35 files, 885 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time → exit 0 each for `83-builtin-ids` (the train's failing step), `72-tsir-goldens`, `74-corpus-lean`, `75-lake-corpus`, `76-lake-proofs`, `73-assumptions`, `71-tsir-determinism`.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (warnings only; the one naming this task is the known active-touch overlap with T-P0-77 on `fixtures/golden/tsir/**`, `lean/TsLeanCorpus/**` and the digest: a train carrying both must apply R4 once on top, §9.1 step 2); `node scripts/check-plan.mjs --touches-diff T-P2-142` → exit 0 (4 paths, all inside touches); tracker diff vs `main` empty.
- Mutations: none new (no code change since the last review; the earlier probes stand).
- Load: `cat /proc/loadavg` 12.5–16.9 throughout (below 24).
- Open: none. / Next: reviewer re-checks and re-issues `train: ready` so the task boards a later train (on a green prefix of its own).

### 2026-12-16T04:44Z · wf88-rev-T-P2-142 · review → review (approved (train))
- Verdict: **approved (train)** after the `wf88-train-1` bounce. The branch is already on `main` `72023989a` (`git merge-base --is-ancestor main HEAD`), so no new rebase was needed. Since the last approval, the only new commit is the implementer's handoff commit. The code diff is unchanged.
- §9 step 1: 4 paths, all inside `touches` on `main` (`node scripts/check-plan.mjs --touches-diff T-P2-142` → exit 0). Tracker diff vs `main` is empty. The 5 theorems were re-read against `proof/Proof/RecordUnknownWidening.lean`, the fixture and the emitted `lean/TsLeanCorpus/Apps/RecordUnknownWidening.lean`. Divergences D1–D3 are faithful, and there is no `sorry`/`axiom`. Deviations judged: (1) no code change. Correct: the bounce came from how the train was gated, and this reviewer re-ran the train's failing step `83-builtin-ids` → exit 0. (2) `.reports/tsl/verify/report.json` is not committed. Accepted per §6.3(c), because T-P0-77 (`claimed`, `wf88-impl-T-P0-77`) lists it on `main`. (3) The check-plan active-overlap warning with T-P0-77 covers only §8 regenerated artifacts, which are exempt. A train that carries both tasks applies R4 once on top (§9.1 step 2).
- Acceptance (re-run): `jq` on `fixtures/golden/tsir/manifest.json` `refused` gave no `record-unknown` entry → `[]`. `~/.elan/bin/lake build TsLeanCorpus TsLeanProofs` → exit 0 (112 jobs). `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0, clean (91 files, 8244 declarations). `pnpm check` exits 0 is left to the merge train (§9.1).
- Reviewer mutations (independent of the earlier lists; each was restored with `git checkout` and checked with `lake build TsLeanProofs.RecordUnknownWidening`): 4/4 killed, as follows.
  - emitted `resourceIdentity` returns `⟨self.entries.take 1⟩` → `resourceIdentity_id` fails (killed)
  - emitted `stamp` stores `⟨attributes.entries.reverse⟩` → `stamp_eq` fails (killed)
  - test `stamp_attributes` concludes `r.attributes = ⟨[]⟩` → fails (killed)
  - test `stamp_concrete_id` expects id `"k"` → fails (killed)
- R4, on the tree at `main` `72023989a`, run in order. `gen-tsir-goldens.mjs` → exit 0, no change. `gen-corpus-lean.mjs` → exit 0, no change. `pnpm ts-lean verify --gate --report … --digest …` → exit 0, verdict pass, 786/786 PROVEN, TSL-C3 244/320 (76.25 %). The digest is byte-identical to the branch's. `.reports/tsl/verify/report.json` was restored to `main`'s bytes. Claims part vs `main`: `summary.declarationsWithProvenTheorems` went 176 → 179 and `proven`/`theorems` went 781 → 786. `theorems` gained the 5 `TsLeanProofs.RecordUnknownWidening.*`, all PROVEN. verdict, steps and register are unchanged. This matches the justification in the handoff.
- Pre-merge gate: `npx vitest run packages/cli` → exit 0, 35 files, 885 passed. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time, → exit 0 each for `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`, `74-corpus-lean`, `75-lake-corpus`, `76-lake-proofs` and `83-builtin-ids`.
- Cheap gates: `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → exit 0. `node scripts/check-plan.mjs` → exit 0, with warnings only (stale tracker on the branch by design, and the regenerated-artifact overlap with T-P0-77). `--touches-diff T-P2-142` → exit 0.
- Load: `cat /proc/loadavg` stayed between 9.5 and 16.2 throughout. baseline-only: n/a (no full run, because the train runs it).
- train: ready

### 2026-12-16T06:18Z · wf88-train-2 · review → done
- full gate: train wf88-train-2, `pnpm check` exit 1, baseline-only: yes. Stack (in order): T-P2-142, T-P0-77 on `main` `027a051bd`, top `cadfb2221`. 96/97 steps ok; the vitest step's only failures were the 3 known `evaluate-decision.differential` KNOWN-FAILUREs and one load flake, `packages/cli/test/drt-gate.test.ts > … leakyExit (shared worker, 3 cases)` (`expected 0 to be greater than 0`, 1-min load 30–38 during the run). Re-run alone (§11 rule 10): `npx vitest run packages/cli/test/drt-gate.test.ts -t leakyExit` → exit 0 (2 passed), then the whole file → exit 0, 44/44; load at the re-runs 21.1–22.2. Neither carried task touches the DRT harness.
- Rebase: this branch applied onto `main` `027a051bd` without conflict. R4 on the top of the stack: TSIR goldens and Lean corpus byte-identical, digest byte-identical (786/786 PROVEN, TSL-C3 244/320 = 76.25 %); the regeneration of `.reports/tsl/verify/report.json` (it gains this task's theorems) is committed on T-P0-77's branch, the last carried task.
- Main moved during the gate (`027a051bd` → `a932370a7`, plan-only commits: task files, trackers, `.plan/mutation-jobs.json`, `.plan/PROTOCOL.md`). §9.1 step 6: the stack was rebased onto `a932370a7` without conflict (non-plan tree identical) and the affected gates re-run: `node scripts/check-plan.mjs` → exit 0 (735 tasks valid); `npx vitest run tests/check-plan.test.ts tests/mutation-runner.test.ts tests/mutation-ledger.test.ts` → exit 0, 368 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` and `--step 67-mutation-policy` → exit 0 each.
- Status: done. Merged by the train with `git merge --ff-only` in stack order.
