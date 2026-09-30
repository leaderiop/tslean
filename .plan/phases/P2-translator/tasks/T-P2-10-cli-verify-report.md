---
id: T-P2-10
title: "`ts-lean translate` / `verify` commands and the tsl-report/0 skeleton"
phase: P2
lane: evidence
status: done
owner: omp-drt-cli
claimed_at: 2026-09-30T16:20Z
size: M
priority: normal
depends_on: [T-P2-09, T-P2-08]
human_gate: null
touches:
  - "packages/cli/src/commands/translate.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/src/introspect.ts"
  - "packages/cli/src/node-cli.d.ts"
  - "scripts/gen-corpus-lean.mjs"
  - "scripts/gen-tsir-goldens.mjs"
  - ".plan/phases/P2-translator/tasks/T-P2-43-verify-any-project.md"
  - ".plan/phases/P2-translator/tasks/T-P2-45-axiom-audit-kernel-replay.md"
  - "spec/components/013-tsl-report.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
kpis: [TSL-S4, TSL-S5]
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-166
---

# T-P2-10 — `ts-lean translate` / `verify` commands and the tsl-report/0 skeleton

> **Status:** `todo` · **Size:** M · **Lane:** evidence · **Priority:** normal
> **Depends on:** [T-P2-09](T-P2-09-corpus-lean.md), [T-P2-08](T-P2-08-source-maps.md)
> **Unblocks:** [T-P2-12](T-P2-12-census-e2e-bdd.md), [T-PS-07](../../PS-smt/tasks/T-PS-07-claim-levels.md), [T-P5-05](../../P5-adapters/tasks/T-P5-05-async-adapter.md), [T-P5-06](../../P5-adapters/tasks/T-P5-06-json-adapter.md)

## Goal

`ts-lean translate` writes the Lean workspace from TSIR. `ts-lean verify --gate` runs extract → translate → `lake build` → the axiom audit → theorem status, and emits `report.json` (`tsl-report/0`: per theorem PROVEN/failing with axioms, the assumption register, source-mapped failures) plus a short text summary. Exit codes gate CI.

## Why

PRD §58/§113: the verification report and source-level failure messages. It's also the anchor for claim levels (PS-07) and DRT results (P4).

## Read first

- `src/report.ts`, `spec/scripts/verification-report.ts` (the el-report/0 shape to evolve)
- [ARCHITECTURE §6 claim levels](../../../ARCHITECTURE.md)

## Deliverables

- the CLI subcommands + tests
- `spec/components/013-tsl-report.md` (schema; the PROVEN/ASSUMED levels now, the rest reserved) + a CCR row

## Instructions

1. Theorem discovery: the theorems in `proof/TsLeanProofs/**` (by namespace); status via `lake build` + `#print axioms` per theorem (reuse `check-lean-axioms.mjs`).

## Acceptance criteria

- [x] `pnpm ts-lean verify --gate` on the corpus exits 0 and writes a schema-valid `report.json`
- [x] a deliberately broken proof (scratch) makes it exit non-zero with the TS source line in the message
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Never print PROVEN for a theorem whose axioms include `sorryAx`.

## Out of scope

- BOUNDED/TESTED levels (PS-07, P4)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-30T14:00Z · omp-own-311 · (note, status unchanged)
- From T-P3-11 (CCR-EL-162, H-12 option b): extraction now records, per declaration, a located reliance on the sixth realm assumption ("declared properties are own, enumerable data properties", EL-COMP-007 §10): `ExtractResult.realmReliances` (`decl`, `assumption: "a:realm.6"`, `id: "a:realm.6.<name>.<n>"`, `span`, `note`), the same entries as `realm` assumptions in the declaration's TSIR module, and `fixtures/golden/tsir/manifest.json` `realmReliances`. The report this task writes must list them per declaration, and mark every theorem about such a declaration as holding under that assumption (on the corpus: `simplify-policy#simplify`, the subject of 25 theorems in `proof/TsLeanProofs/SimplifyPolicy.lean`, and `payment-service#withStoredReceipt`, which has none). Declared exact boundaries (`//@ exact <param>`) are module assumptions `a:exact.<fn>.<param>` (kind `cast` until T-P3-13).

### 2026-09-30T18:30Z · omp-drt-cli · in-progress → review
- Did: `packages/cli/src/commands/translate.ts` (`ts-lean translate [--tsir dir] [--out dir] [--check]`: TSIR goldens → Lean workspace, strict decoder only, exit 0/1 translator refusals/2 input refused/3 `--check` stale); `packages/cli/src/commands/verify.ts` (`ts-lean verify [--gate] [--report] [--root] [--lake-root] [--proofs] [--project]`: extract → translate → build → audit → theorems, each `pass|fail|skipped`, verdict pass only if all pass, exit 0/1/2; `validateReport` checks shape + claim invariants and verify refuses to write an invalid report); `packages/cli/src/introspect.ts` (a Lean metaprogram run by `lake env lean` against the BUILT libraries: every user theorem with `collectAxioms`, hypotheses classified external — the type, proof-library definitions unfolded, constrains a `TsLeanCorpus.External` opaque — or premise, the corpus constants the statement is about, location, statement; per corpus declaration presence, dependency closure, model-fault / opaque reachability); `packages/cli/src/corpus.ts` (the golden and corpus-Lean builders, now shared by `scripts/gen-tsir-goldens.mjs` and `scripts/gen-corpus-lean.mjs`, whose outputs stay byte-identical); spec `spec/components/013-tsl-report.md` (EL-COMP-013, registered, CCR-EL-166, spec/README 1.166 after rebasing over T-P0-58's 1.165).
- Never overstates: a theorem is listed only if it exists in the built environment, PROVEN only with axioms ⊆ {propext, Classical.choice, Quot.sound} (`sorryAx` → UNPROVEN, theorems step fails); each theorem lists the register entries of every corpus declaration its statement reaches (dependency closure): module realm assumptions `a:realm.1–6`, `a:realm.6.<name>.<n>` reliances from the manifest (all 25+ theorems about `simplify-policy#simplify` carry `a:realm.6.simplify.1`; `withStoredReceipt` carries its reliance and has no theorem), `//@ exact` boundaries (`a:exact.*`, none on the corpus, unit-tested), trust points by span, the H-11 fixture deviation `d:fixture.apps/permission-provenance.ts` (parsed from the fixtures/README.md provenance row), external hypotheses `h:ExtEvery/ExtSlice/SortSpec/NumberGuardErasure.Specs`, and the `b:model-fault` boundary. Input preconditions (`colonFree`, `Renders`, `LevelGe`) are premises, not assumptions.
- Touches added (justified): `packages/cli/src/corpus.ts`, `introspect.ts`, `node-cli.d.ts` (Node stubs: spawnSync, readdirSync withFileTypes, process.env), `packages/cli/test/golden/corpus.report.json`, the two generator scripts (refactored to call the shared builders, output byte-identical), the follow-up task file. No in-flight task lists them.
- Acceptance: `pnpm ts-lean verify --gate` → exit 0, verdict pass, report schema-valid (323 declarations: 248 extracted/translated/built, 75 front-refused; 595 theorems, 595 PROVEN, 49 under external hypotheses, 125 lemmas about no declaration); broken scratch proof → exit 1 with `ScratchProofs.lean:8:2: Tactic \`rfl\` failed … [in clampDepth_nan_is_one] — at fixtures/apps/number-guard-erasure.ts:34:27 (v:apps/number-guard-erasure.ts#clampDepth)`; a `sorry` scratch proof → build pass, audit fail (`forbidden Lean token "sorry"` at the TS line), theorems fail, theorem UNPROVEN with sorryAx, exit 1. `pnpm vitest run packages/cli/test/verify.test.ts` → 9 passed (corpus golden, two runs byte-identical, broken/sorry scratch proofs, other-project skipped → exit 1, usage exit 2, translate --check/--out/stale/orphan, strict decoder refusals: version, undeclared key, orphan module; assembly attribution + validator negatives). `pnpm check` → exit 0 (142 files / 4015 tests + 7; first run failed only the front-hygiene lint on the word "covers", reworded). `pnpm tsc -p packages/tsconfig.json` → 0. `gen-corpus-lean.mjs --check` ×2 → 129 identical; `gen-tsir-goldens.mjs --check` ×2 → 48 identical; `check-determinism` pass. Spec: check-registries/links/ccr → OK (162 registered/cited). `check-plan` → 0. No Lean library file changed (the metaprogram is a temp file), so no axiom-audit delta; verify itself runs check-lean-axioms on TsLeanCorpus and TsLeanProofs (clean).
- Regenerate the golden when the corpus/proofs change: `pnpm ts-lean verify --gate --report packages/cli/test/golden/corpus.report.json` (a merge after this one that changes proofs or the corpus must regenerate it).
- Deviation: `--project` for a project other than the corpus extracts it and reports translate/build/audit/theorems `skipped` (exit 1): no committed workspace exists and the generated `TsLeanCorpus.*` namespace collides with the repository's own library. Follow-up **T-P2-43** (verify/translate any project; `extract --out` writes the manifest).
- Open: T-P2-43.

### 2026-09-30T05:25Z · omp-reviewer · review → done
- Decision: **approved after reviewer fixes** (three overstatement defects found by probes, fixed with tests), merged ff-only.
- Rebase: onto main 0d1a3ab (T-P4-10, T-P2-35, T-P0-52). spec/README Change History conflict: this entry is now **1.169** (main has 1.166 = T-P0-52/CCR-EL-164, 1.167 = T-P2-35/CCR-EL-167, 1.168 = T-PS-15/CCR-EL-165, which merged during this review; a second rebase onto 7aa9399); CCR-EL-166 is this task's claim-commit reservation and unique on main and every branch. Follow-up id T-P2-43 free on main, every tsl/* branch and worktree (only a T-P2-35 note names it as this branch's). The corpus report was unchanged by the rebase.
- Overstatement probes (scratch Lake packages requiring the worktree, in the session scratchpad, removed after):
  - (a) `sorry`, local `axiom`, `native_decide`, `decide +native` (4.34 emits an auxiliary `…_native…ax_1_1` axiom), `implemented_by` + `native_decide` proving a false `specFalse 0 = true`, a `sorry`-backed `Decidable` instance + `decide`, a theorem using an axiom-backed lemma → all UNPROVEN, audit and theorems fail, exit 1. `@[extern]` + `native_decide` does not build; `opaque` of an uninhabited Prop does not elaborate. **Blocker found:** `set_option debug.skipKernelTC true` + `run_cmd … addDecl (thmDecl False := True.intro)`, then `clampDepth NaN = pure 42` from it → build ok, `check-lean-axioms` clean, collectAxioms empty → **PROVEN, verdict pass, exit 0**. Fixed: the metaprogram replays every listed theorem and its dependency closure outside the toolchain (toolchain = modules whose .olean lies under the running lean's lib/lean) through `Lean.Kernel.Environment.replay` into an environment of the toolchain modules only; PROVEN requires it (`kernelChecked`, validator invariant). Same probe now: theorems fail "kernel replay failed … while replaying declaration 'ScratchProofs.false_claim'", UNPROVEN, exit 1. Corpus: 1697 declarations replayed, ~2.5 s.
  - (b) **Blocker found:** hypotheses on the `every` external through a private def, a structure, a class instance binder, a closed hypothesis on the corpus `samePath`, and on a proof-library `opaque` were all `premise` (the traversal followed only public `defnInfo` under the library's namespace and only `TsLeanCorpus.External` opaques). A def named without Ext/Spec (`Harmless`) was already external (not name-based). Fixed: proof-library declarations found by MODULE (private and non-namespaced included), followed through definitions, inductive types/structures/classes and constructors; external = reaches any opaque outside the toolchain, or closed (no value input mentioned) and a named corpus declaration's closure reaches one. An input precondition through the same function (`samePath a b = pure true` with `a b` inputs) stays a premise. A closed hypothesis about defined constants only stays a premise (spec states it: a false one makes the theorem vacuous, never unsound).
  - (c) **Defect found:** theorems about `simplify` through a private wrapper, a structure, or an inductive predicate had `about` without simplify and so lacked `a:realm.6.simplify.1` and `model-fault`. Fixed by the same traversal. Confirmed: all 25 corpus theorems about simplify carry it; a public wrapper carries it; permission-provenance theorems carry `d:fixture.apps/permission-provenance.ts`; the dependency closure (f calls g) is unit-tested; model-fault appears on theorems reaching fault/opaques and not on the 17 about fault-free declarations. Corpus classification after the fix is unchanged (595 PROVEN, 49 external, identical per-theorem hypotheses/about/assumptions).
  - (d) HOME without lake → build fail, audit/theorems skipped, exit 1; audit script unreadable / missing → audit fail, exit 1; a TSIR golden edited → extract STALE, exit 1; undecodable golden → translate fail, build/audit/theorems skipped, exit 1; Lean corpus edited → translate STALE, exit 1; `--proofs NoSuchLib` → build fail, exit 1. Never pass with a skipped step. Fixed: a tool message naming a repository/workspace file carried an absolute path into the report (now relative); the introspection failure path no longer leaks the temp dir.
  - (e) two runs under LANG=C/TZ=UTC and LANG=tr_TR.UTF-8/TZ=Asia/Tokyo → byte-identical reports, digests equal to the golden, no absolute path.
  - (f) translate: `tsir/9.9`, an undeclared module key, an unnamed module document → exit 2; `--check` stale/orphan/missing → exit 3. **Defect found:** the manifest was `JSON.parse`d, so an undeclared manifest or row key was dropped silently; fixed with a strict manifest decoder (every depth) + tests. Low (filed into T-P2-43): write mode leaves orphans under `TsLeanCorpus/`.
  - (g) The 1.1 MB report golden restated the corpus and proofs and would be rewritten by every proof/corpus change (62 commits touched those inputs in 5 days) — replaced by its digest `packages/cli/test/golden/corpus.report.digest.json` (41 KB: sha256 + size of the full report, so equality is byte equality, plus verdict, steps, summary, every theorem's status, register ids); `verify --digest <file>` writes it; the test compares the claim fields first (readable failure) then the bytes.
  - (h) gen-tsir-goldens / gen-corpus-lean / gen-lean-grids / gen-loop-examples `--check` twice → 0, byte-identical (48 goldens, 129 corpus files).
- Minor fixes: `axiom`/`class` added to the failure locator's declaration keywords (a forbidden `axiom` line was attributed to the previous theorem).
- Gates (worktree, rebased + fixes; load avg 5–46 from unrelated processes): `pnpm check` → exit 0 (143 files / 4043 tests + 7; 8 min); `pnpm tsc -p packages/tsconfig.json` → 0; `vitest run packages/cli/test/verify.test.ts` → 12 passed; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → 241 jobs OK; `check-lean-axioms` TsLean 1465 / TsLean.Examples 290 / TsLeanCorpus 2398 / TsLeanCorpus.Oracle 495 / TsLeanProofs 900 → clean; check-registries/links (176)/ccr (164)/dod-table (35 rows) → OK; check-plan → valid (existing overlap warnings only).
- Follow-ups: **T-P2-45** (the repository's `check-lean-axioms` gate has the same skipKernelTC hole: share the kernel replay); T-P2-43 amended (translate write mode removes orphans).
- Next: any merge that changes the emitted Lean or the proofs (translator lane T-P2-37/38/39/40/41) must regenerate the digest golden: `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` (then delete the untracked report).
