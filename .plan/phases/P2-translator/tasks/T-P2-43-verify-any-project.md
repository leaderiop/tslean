---
id: T-P2-43
title: "`ts-lean verify` / `translate` for a project other than the corpus: a generated Lake workspace, and a manifest from `extract --out`"
phase: P2
lane: evidence
status: done
owner: claude-impl-p243
claimed_at: 2026-09-30T00:00:00Z
size: M
priority: normal
depends_on: [T-P2-10]
human_gate: null
touches:
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/commands/translate.ts"
  - "packages/cli/src/commands/extract.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/extract.test.ts"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
  - "packages/cli/src/introspect.ts"
  - "packages/cli/src/node-cli.d.ts"
  - "packages/translate/src/layout.ts"
  - "packages/translate/src/externals.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/fresh-names.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/names.test.ts"
  - "features/ts_lean_extract.feature"
  - "features/ts_lean_extract.steps.test.ts"
  - "features/step-definitions/ExtractSteps.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/invariants.md"
kpis: [TSL-S4, TSL-C3]
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-170
---

# T-P2-43 — `verify` / `translate` beyond the repository corpus

> **Status:** `done` · **Size:** M · **Lane:** evidence · **Priority:** normal
> **Found by:** T-P2-10 (omp-drt-cli), 2026-09-30.

## Goal

`ts-lean verify --project <tsconfig>` on any project runs every step (extract → translate → build → audit → theorems) in a generated Lake workspace, and `ts-lean translate` consumes the output of `ts-lean extract --out`.

## Why

T-P2-10 verifies the repository corpus, the only project with committed TSIR goldens, a Lean corpus and proofs. For any other project `verify` extracts it and reports translate/build/audit/theorems `skipped` (exit 1, never a pass): honest, but a user project cannot be checked end to end. Two gaps:

1. `extract --out` writes `program.tsir.json` + module documents but no manifest (front refusals, type statement spans, realm reliances), which `translate` needs for the source maps and the report's refused rows.
2. The translator's output is namespaced `TsLeanCorpus.*`, which collides with this repository's own `TsLeanCorpus` library when a generated workspace requires it. A per-project root namespace (or a workspace that does not require the corpus) is needed before `lake build` can run on generated output.

## Deliverables

- `extract --out` writes the `tsir-goldens/1` manifest next to the modules (`tsirGoldenFiles`), with the scope stated.
- `translate --tsir <extract out>` works on it; a configurable root namespace for the generated Lean (default `TsLeanCorpus`, byte-identical corpus).
- `translate --out` in write mode removes the files under the `TsLeanCorpus/` tree it owns that it no longer produces (today they stay, and a later `--check` reports them as orphans; found by the T-P2-10 review).
- `verify --project` generates a Lake workspace (lakefile requiring this repository for `TsLean`, the translated modules, an optional proof library), builds and audits it, and reports theorems (none unless a proof library is given).

## Acceptance criteria

- [x] `verify --project <tmp project>` exits 0 on a well-typed project with every step `pass` and no theorem claimed
- [x] an ill-typed project exits 2 with the diagnostic located
- [x] the corpus report and golden are unchanged
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-30T13:10Z · claude-impl-p243 · in-progress → review
- Did: (1) `extract --out` writes the `tsir-goldens/1` manifest (`source` = tsconfig, `scope` = `.`, every module) next to the module documents and `program.tsir.json`, and drops module documents of an earlier run; `readTsirGoldens` skips the program index. (2) Translator root namespace: `withLeanRoot`/`currentLeanRoot`/`leanRootProblem` (`packages/translate/src/layout.ts`); `externalNamespace()`, `shapesNamespace()`, the oracle namespaces and the emitter vocabulary (a local spelled like the root is named apart) follow it. `leanCorpusFiles(..., { root })`, `translate --namespace <Root>` (default `TsLeanCorpus`: corpus byte-identical). (3) `translate` write mode prunes files under `<Root>/` it no longer produces (and emptied dirs) via `writeLeanTree`; a foreign file there (not `do not edit` Lean / not `tsl-map/1`) is never deleted: exit 2, nothing written. (4) `verify --project` generates a Lake workspace (`--workspace`, default `workspace/` next to `--report`): `tsir/` + manifest, `<Root>.lean`/`<Root>/**` (`--namespace`, default `TsLeanProject`, refused if it is a library of `--root`), `lakefile.toml` requiring `--root` by path for TsLean, optional proof library (`--proofs` + `--proof-dir`); build, check-lean-axioms audit and the theorems step (introspection parametrised by root, proof library optional) run there; `proofLibrary: null` without proofs, nothing claimed. Build/audit/theorems factored into `checkLean`, shared with the corpus path. (5) Found while doing the "ill-typed exits 2" criterion: GAP-EXTRACT-PROJECT-ERRORS (T-P0-16) — the CLI extracted ill-typed projects with exit 0. `extractTypeValid` (corpus.ts) refuses on `loaded.errors` (TSL-E001/E002) from `onLoaded`, before lowering; used by `extract` and both `verify` paths. BDD-S38/S39 flipped to the contract (exit 2 + located diagnostic). (6) New `TSL-E510` (registered in EL-COMP-008): modules the generated layout cannot hold (non-identifier / keyword component, reserved `<Root>.External|Shapes|Oracle|<M>.Oracle`, case-insensitive Lean module collision, two modules in one TSIR document incl. `program.ts`), located per module.
- Touches added (logged in front matter): `packages/translate/src/{layout,externals,shapes,oracle,fresh-names,expr}.ts` (the namespace was hard-coded there), `packages/translate/test/names.test.ts`, `packages/cli/src/introspect.ts` (root + optional proof library), `packages/cli/src/node-cli.d.ts` (unlinkSync/rmdirSync/process.cwd stubs), `features/ts_lean_extract.feature`, `features/ts_lean_extract.steps.test.ts`, `features/step-definitions/ExtractSteps.ts` (gap closed), `spec/components/008-tsl-diagnostics.md` (TSL-E510), `spec/invariants.md` (INV-EL-010 gap closed). None overlaps an in-flight task (T-P2-48 front types/literal-text, T-PS-19 smt, T-P0-44 front ownership, T-P2-29 lean Array).
- CCR: CCR-EL-170 — spec/README 1.172 (renumbered 1.173 at review, after T-P2-29), EL-COMP-013 1.2, EL-COMP-008 1.22, EL-INV 1.5.
- Acceptance: `verify --project <tmp project>` → exit 0, every step pass, `theorems: pass — no proof library: 0 theorems, nothing is claimed` (test "a well-typed project…"; also a second run byte-identical). With `--proofs ProjProofs --proof-dir`: `double_two` PROVEN, kernelChecked, about `v:index.ts#double`; a wrong proof fails the build at `ProjProofs.lean:6 … — at index.ts:1:1 (v:index.ts#double)`. Ill-typed → exit 2, `index.ts:4:14: TSL-E001 Ill-typed file: TS2322: …`, other steps skipped, nothing translated. Corpus: `pnpm ts-lean verify --gate --report <scratch> --digest <scratch>` → verdict pass, digest byte-identical to `packages/cli/test/golden/corpus.report.digest.json` (no regeneration needed); `translate --check` → exit 0 (47 modules, 248 translated).
- Tests: `pnpm vitest run packages/cli/test/verify.test.ts packages/cli/test/extract.test.ts packages/translate/test/names.test.ts features/ts_lean_extract.steps.test.ts` → green (new: 4 verify-project, 2 translate-beyond-corpus, 4 extract, 3 root-namespace; S38/S39 flipped). Red before: on main the ill-typed/strict cases exit 0, `extract --out` has no manifest, `verify --project` exits 1 with skipped steps, `translate` has no `--namespace`.
- Gates: `pnpm check` → exit 0 (153 test files passed; first run hit the known T-PS-19 smt check-isolation flake and a 5 s default timeout on my usage test, fixed with an explicit timeout); `pnpm tsc -p packages/tsconfig.json` → 0; `node scripts/check-plan.mjs` → valid; `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` → OK.
- Open: the report's theorem `file` for a `--proof-dir` library is relative to the generated workspace (may contain `../`), as EL-COMP-013 states for Lean locations. The DRT oracle files are generated in the project workspace but not built by verify (as for the corpus, where a separate gate builds them).


### 2026-09-30T12:10Z · claude-reviewer-p243 · review → done
- Rebased onto main (`59625f98`, after T-P2-48 / T-PS-19; again onto `321c5728` after T-P2-29 merged): the spec/README Change History collided with T-P2-29's 1.172 (CCR-EL-171), both kept in merge order, this task's entry renumbered 1.173 (Revision 1.173); other spec revisions unaffected. All commands below re-run after the second rebase.
- Probes (scratch project, real `verify --project` runs): (a) proof library outside the workspace with `set_option debug.skipKernelTC true` + `sorry` → audit fail (both the option and `sorry` located at `../proofs/ProjProofs.lean`), theorem UNPROVEN, verdict fail; (b) proof dir holding `TsLeanProject/Evil.lean` → `bad import` (Lake resolves `<Root>.*` to the generated library only), build fail; (c) a proof-library module importing a deleted proof module with its stale `.olean` still in `.lake` → build fail, nothing PROVEN; (d) a stale `lakefile.lean` in the workspace was preferred by Lake over the generated `lakefile.toml` (Lean code run at configure time) — FIXED; (e) **a proof library's `def TsLeanProject.Index.double.fake : Nat := 3` with `theorem fake_is_three : …fake = 3` was reported PROVEN "about `v:index.ts#double`"** (the introspection took every constant under the root prefix for a generated one; the corpus path had the same rule) — FIXED; (f) a declaration injected into the generated namespace under a fresh name → about no declaration (correct); duplicate names → build/introspection fail (correct).
- Findings fixed on branch (commits `45bdb962`, `b889d2b2`), each with a test red before the fix and green after:
  - [x] `translate`/`verify` write mode: a file was "generated" if it merely contained `do not edit` — a hand-written file saying so under `<Root>/` would be deleted; a hand-written `<Root>.lean` and a user file at a generated path were overwritten; symbolic links followed. Now only files starting `import TsLean` with the translator's own marker line (`-- generated from <m> — do not edit`, or the `scripts/gen-corpus-lean.mjs … do not edit.` docstring line), `tsl-map/1` maps, and an imports-only root module are overwritten or removed; a symlink on a written/removed path is refused; exit 2, nothing written (`verify.test.ts` "translate beyond the corpus").
  - [x] `extract --out` overwrote any `manifest.json` and deleted any `*.tsir.json` in `--out`: now `staleTsirFiles` (shared with verify's `tsir/`) only overwrites/removes a `tsir-goldens` manifest, the program index, and module documents named after their own module path; otherwise exit 2, nothing written (`extract.test.ts`).
  - [x] `verify --project` overwrote a `lakefile.toml`/`lean-toolchain` already in `--workspace` (e.g. `--workspace <repo>`) and built with a `lakefile.lean` there: `workspaceProblem` refuses a workspace it did not generate (usage, exit 2).
  - [x] `--namespace`/`--proofs` compared with the repository's libraries and each other without case (`TsLeanproofs`, `TsleanProject`: one file on a case-insensitive FS).
  - [x] introspection `reach`: a corpus constant is one the generated library declares (`!inProofLib`); a proof library's constant under the root is followed through its definition (`verify.test.ts` proof-library case now asserts `fake_is_three` has `about: []`). EL-COMP-013 §3 About states it; reviewer amendment in the 1.2 Change History (CCR-EL-170).
  - [x] `withLeanRoot` refuses an asynchronous `emit` (the root would be restored before its work ran); otherwise the global is set/restored in `finally` around a synchronous translation, no module-level cache bakes the root in (checked), default root byte-identical.
- Judged OK: `leanLayoutProblems`/TSL-E510 and `extractTypeValid` tests are red on main (no `--namespace`, extraction of ill-typed projects exits 0) and green here; the 120 s timeout is on a new usage test that spawns ~12 CLI processes (the file's other tests use 300–900 s), not a weakened gate. Audit covers both libraries in project mode (`check-lean-axioms <Root>` and `<Proofs>` in the workspace, lakefile check following `[[require]]` to the repository) and the kernel replay covers the proof theorems and every generated definition they reach.
- Commands: `pnpm check` → 0 (twice; 155 files, 4182 tests); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-corpus-lean --check` (129 identical), `gen-tsir-goldens --check` (48 identical), `check-regeneration`, `gen-lean-grids/tokens/loop-examples --check` → 0; `translate` write mode on the corpus → 0, no diff; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → 0; `check-lean-axioms` TsLean / TsLeanCorpus / TsLeanProofs → clean; `pnpm ts-lean verify --gate --report <scratch> --digest <scratch>` → verdict pass, 595 PROVEN, kernel replay 1705, digest byte-identical (after the second rebase: 589 PROVEN, kernel replay 1701, digest byte-identical to main's golden) to `packages/cli/test/golden/corpus.report.digest.json`; check-registries / check-links / check-ccr / check-dod-table → OK; `check-plan` → valid (overlap warnings with T-P2-29/T-PS-21 by glob only).
- Follow-ups: none filed (the open points of the implementer's entry stand as documented behaviour).
