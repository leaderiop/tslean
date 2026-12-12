---
id: T-P4-18
title: "DRT and the oracle test call a plain default-exported function (`export default function f`) through the module's `default` export"
phase: P4
lane: drt
status: done
owner: wf49-impl-T-P4-18
claimed_at: 2026-12-12T10:14:13Z
size: S
priority: normal
depends_on: [T-P4-17]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/front/test/mono.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/drt/test/run.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/translate/test/fixtures/oracle/input.ts"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-300
---

# T-P4-18 — A plain default-exported function is called through `default`

## Goal

`ts-lean drt` and `packages/translate/test/oracle.test.ts` call a non-generic function declared `export default function f(..)` through the module's `default` export, as they call a default-exported generic's instances since T-P4-17, instead of an export named `f`, which the module does not have.

## Why

Found by wf48-impl-T-P4-17 (2026-12-12). The front end marks `export default function f` `exported: true` with the name `f` (`isExported` reads the statement text); the oracle entry's `exportName` is then `f` (`exportNameOf`), and Node's module has only `default`, so every DRT case of such a function would be a harness failure (`export "f" is not a function`). T-P4-17 fixed it for instances only (`instanceOf.default`, `tsir/0.11`). The corpus has no such function today (`packages/translate/test/fixtures/constant-initialiser-16/export-default/input.ts` is a translator fixture, not DRT-run), so nothing fails yet.

## Read first

- `packages/tsir/src/schema.ts` (`TsirInstanceOf`, `exportNameOf`), `packages/front/src/lower/module.ts` (`isDefaultExport`, `instanceOf`), EL-COMP-005 §2 and §8.1 (`tsir/0.11`), EL-COMP-009 §8 (what Node calls), T-P4-17's handoff.

## Instructions

1. Carry "the module exports this function as `default`" for a plain function too (for example an optional `TsirFunction` key, a `tsir/0.x` step, or a generalisation of the T-P4-17 link), never by reading the source again in a consumer.
2. `exportNameOf` answers `default` for it; a test in `oracle.test.ts` and a DRT test with a default-exported plain function, killed by the mutation that calls it by name.

## Acceptance criteria

- [x] a DRT test runs a plain `export default function f` through `default` and agrees; the mutation that calls `f` is killed
- [x] regenerated artifacts (§8 R2, added with the §6.3 touches amendment): `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` (check-step 72) changes only the manifest's `schemaVersion`, `gen-corpus-lean.mjs --check` (check-steps 74, 77) byte-identical, and `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` (`packages/cli/test/verify.test.ts`) leaves the digest's claims part identical to `main`
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Do not change `exported`: ownership reads it as "unknown callers".

## Out of scope

- Re-export aliases (`export { f as g }`): the front marks `f` not exported (the statement has no `export`), so DRT lists it under `notRun`; changing that is a separate question.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12T11:05Z · wf49-impl-T-P4-18 · in-progress → review
- Did: `tsir/0.12` (instruction 1, "an optional `TsirFunction` key, a `tsir/0.x` step"): `TsirFunction.defaultExport?: true` (`packages/tsir/src/schema.ts`, strict optional key, only `true`); `validateDefaultExport` in both decoders: refused on a `tsir/0.11`-or-older document, and in every version on a function that is not `exported` or that is an instance (an instance's mark stays `instanceOf.default`, T-P4-17; the instance link was not generalised, so `tsir/0.11` documents keep their meaning). `version.ts`: `TSIR_0_12`, `SCHEMA_VERSION`, accepted range gains it (0.11 reads losslessly). `exportNameOf` (instruction 2): an instance's generic as before, else `default` for `defaultExport`, else the name. Front (`lower/module.ts`): `defaultExport()` wrapper on the plain function-declaration path, from `isDefaultExport(statement)` (no consumer reads the source); `exported` untouched (Pitfall). Translator: `OracleEntry.exportName` already reads `exportNameOf(fn)`; only its doc changed. DRT (`run.ts`, `drt-corpus.ts`) needed no change: it already calls `fn.exportName ?? fn.name` from the entry.
- Acceptance 1 [x]: two tests, both killed by the mutation that calls `f` (`exportNameOf` → `fn.name`, M1 below):
  - `packages/drt/test/run.test.ts` "a plain `export default function f` runs through `default` (`exportNameOf` of its TSIR, tsir/0.12) and agrees (T-P4-18)": a second fixture module `fx-default.ts` (`export default function quadruple`), fake oracle model; exportName from `exportNameOf({ name, defaultExport: true })` → 30 cases, harness 0, divergences 0, verdict pass; by name (`exportNameOf({ name })`) → 5/5 harness `node runner: export "quadruple" is not a function`.
  - `packages/translate/test/oracle.test.ts` "a plain `export default function f` is called through `default` and agrees with the native oracle (tsir/0.12, T-P4-18)": the real pipeline (front `extractTypeValid` → `translate` → native Lean `tsl-oracle` build of `packages/translate/test/fixtures/oracle/input.ts`, which gains `export default function quadruple`): entry `exportName: "default"`, Node module has `default` and no `quadruple`; 7 inputs (0, 3, -7, 1e6, -0, NaN, +Inf) agree through the T-P4-04 worker runner and in-process; by `entry.name` the runner answers `export "quadruple" is not a function`. `npx vitest run packages/translate/test/oracle.test.ts` → 16 passed (96 s). With M1 applied: that test fails (entry `exportName` is `quadruple`).
  - Also: `oracle.test.ts` unit "a monomorphized instance's entry ... a default-exported plain function `default`" (hand-written TSIR); `mono.test.ts` "a plain default-exported function is marked `defaultExport`" (real extraction: `quadruple` marked and `exported`, `named`/`hidden`/`viaDefault`/`use` unmarked, the default generic's instance `first__num` unmarked with `instanceOf.default`; decodes under the current spelling); `version.test.ts` describe "the default-export mark of a plain function belongs to tsir/0.12" (5 tests: decode + round trip, structural refusals of `false`/string/null/1, 0.11 lossless, refused under 0.11/0.10/0.4/0 as program and module, not-exported and on-instance refusals, `exportNameOf`).
- Acceptance 2 [x] (R2, added by the §6.3 amendment): `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → 52 written, only `fixtures/golden/tsir/manifest.json` changes (`schemaVersion` `tsir/0.12`); `--check` byte-identical. `gen-corpus-lean.mjs --check` → 146 files byte-identical. `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 675/675 PROVEN, TSL-C3 212/320 (66.25 %); report changes only `tsirProducedVersion`/`tsirSchemaVersion` and the translate step's detail spelling, digest only `report.sha256`; claims part (`jq -S '{verdict, steps, summary, register, theorems}'`) identical to `main` (diff empty). `.reports/tsl/drt/pr.json` needs no re-pin (no module's TSIR changes; check-step 80 ok).
- Acceptance 3 [ ] `pnpm check` exits 0: the reviewer's (§9 step 5; this diff touches `packages/tsir/src/schema.ts`, §7 exception (a), so the review is solo). Implementer full check under exception (a), once (detached, `.tmp/full-check.log`) → exit 0, `run-check: all steps passed`; vitest 473 files, 3 failed / 15742 passed, the 3 failures the KNOWN `tests/differential/evaluate-decision.differential.test.ts` (INV-QD-018) baseline; every check-step listed ok (80-drt-pr: `drt: PASS (seed 1592606800)`, 116 functions). baseline-only: yes. Load 3–11 during the run.
- Pre-review gate (whole suites, one at a time, before the full check): `npx vitest run packages/tsir` → 31 files, 1970 passed; `packages/front` → 128 files, 7964 passed; `packages/drt` → 14 files, 383 passed; `packages/cli` → 31 files, 879 passed; `packages/translate` → 169 files, 3161 passed. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time → exit 0 for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 77-regeneration, 79-source-maps, 80-drt-pr, 88-census-generality-fresh.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (warning only: stale tracker on the branch, by design); `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` → exit 0 (296 registered, 296 cited); generators `--check` above; `node --experimental-strip-types packages/tsir/test/generate-sample.mjs` re-run → no diff (deterministic). No new test file, so no SPAWNING_TESTS change.
- Implementer mutations (each applied alone, targeted tests, reverted; all KILLED): M1 `exportNameOf` plain branch → `fn.name` → version.test "exportNameOf", mono.test "marked `defaultExport`", run.test "plain `export default function f`", oracle.test unit "monomorphized instance's entry" and oracle.test native "is called through `default`"; M2 front wrapper always marks → mono.test; M3 front wrapper never marks → mono.test; M4 version gate removed → version.test (4 failed); M5 not-`exported` check removed → version.test "only on an exported function"; M6 on-instance check removed → same; M7 `decodeTsirProgram` skips the validator → version.test (5); M8 `decodeTsirModule` skips it → version.test (5); M9 `exportNameOf` checks `defaultExport` before `instanceOf` → version.test "an instance's link wins"; M10 validator skips every function → version.test (5); M11 front passes `isExported` instead of `isDefaultExport` → mono.test. No survivor.
- Scope amendments (§6.3, commit "touches amendment"; no claimed/in-progress/review task lists any of them, checked: only T-P2-64, front mutation tests): `packages/tsir/test/version.test.ts` (spelling tests; `tsir/0.12` is no longer an unknown version, the probe is now `tsir/0.13`), `packages/tsir/test/sample.tsir.json` (regenerated: `schemaVersion` and `contentHash`), `packages/translate/test/fixtures/oracle/input.ts` (the native-oracle witness), and the regenerated artifacts `fixtures/golden/tsir/**`, `.reports/tsl/verify/report.json`, `packages/cli/test/golden/corpus.report.digest.json` (R1/R3) with the R2 acceptance line.
- Spec (CCR-EL-300, reserved in the claim commit): EL-COMP-005 1.30 (§2 the key, §8.1 row, §8.2 range, unknown-version example now `tsir/0.13`, lossless-reading bullet), EL-COMP-009 1.17 (§8 Node calls `default`), spec/README 1.300.
- `git diff --stat main...HEAD`: 17 files, all inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- DRT harness (`packages/drt/src/**`, `packages/cli/src/commands/drt.ts`) unchanged, so §9's DRT mutation sampling applies normally; not an acceptance line here.
- Next: none. Out of scope stays: `export { f as g }` / `export default f` re-export of a non-exported declaration (notRun).


### 2026-12-12T13:05Z · wf49-rev-T-P4-18 · review → done
- Verdict: approved, `train: solo` (the diff touches `packages/tsir/src/schema.ts`: §7 exception (a), so §9 step 5 runs solo; full gate once by the reviewer, merged alone).
- §9.1 diff vs Deliverables/Pitfalls/Out of scope: instruction 1 met by an optional `TsirFunction.defaultExport` key and a `tsir/0.12` step (one of the options the task names); no consumer re-reads the source (front sets it from `isDefaultExport`); `exported` unchanged (Pitfall); re-export aliases untouched (Out of scope). Every consumer that calls Node by export name already reads `OracleEntry.exportName` = `exportNameOf(fn)` (`drt-corpus.ts`, `run.ts`), so no runtime change was needed (checked by grep of `exportName` in packages/*/src). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `git diff --stat main...HEAD` → 17 files, all inside the amended `touches`.
- Deviations judged: (1) §6.3 touches amendment — justified: `tsir/0.12` is no longer an unknown spelling (version.test, sample), the oracle fixture is the native witness, and the regenerated artifacts change by the version spelling only (reproduced below); no active task lists them. (2) new key rather than generalising `instanceOf` — accepted: keeps `tsir/0.11` meaning, and the validator refuses the mark on an instance. (3) unknown-version probe moved to `tsir/0.13` — necessary. (4) disk: `df -h /home` → 57 GB free.
- Rebased onto main 494fbc829 (main had moved by 3 plan-only commits). R4 on the rebased tree: `gen-tsir-goldens.mjs` → 52 written, no diff; `gen-corpus-lean.mjs` → 146 written, no diff; `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 675/675 PROVEN, TSL-C3 212/320 (66.25 %), no diff vs the branch; digest claims part (`jq -S '{verdict, steps, summary, register, theorems}'`) byte-identical to main (only `report.sha256` differs, from the tsir/0.12 spelling in the report). No regeneration commit needed.
- Acceptance re-run: `npx vitest run packages/drt/test/run.test.ts packages/front/test/mono.test.ts packages/tsir/test/version.test.ts packages/translate/test/oracle.test.ts` → 4 files, 231 passed; generators `--check`: goldens 52 byte-identical, corpus 146 byte-identical.
- Reviewer mutations (independent of the implementer's list; each applied alone, targeted tests, reverted):
  - R1 schema `defaultExport` accepts any Boolean → KILLED (version.test "`false`, a string and null fail the structural decode")
  - R2 version gate `TSIR_0_12` → `TSIR_0_11` → KILLED (version.test "a tsir/0.11 document that carries one is refused")
  - R3 `tsir/0.11` dropped from the accepted range → KILLED (22 version.test failures, incl. 0.11 lossless)
  - R4 `decodeTsirModule` validates against `SCHEMA_VERSION` instead of the document's → KILLED (version.test, 4 "refused as a module")
  - R5 `exportNameOf` ignores `instanceOf.default` → KILLED (oracle.test unit "monomorphized instance's entry")
  - R6 front wrapper drops the `"code" in lowered` guard → survives vitest (front mono/extract), KILLED by `pnpm typecheck:packages` (TS2339 module.ts:1062); the guard is the type narrowing of the refusal union
  - R7 (test) DRT fixture `export default function quadruple` → `export function quadruple` → KILLED (run.test "plain `export default function f`")
  - R8 (test) DRT fixture also exports `quadruple` by name → KILLED (same test: the by-name call must be a harness failure)
  - R9 (test) oracle fixture `export default function quadruple` → `export function quadruple` → KILLED (oracle.test native "is called through `default`")
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (stale-tracker warning only, by design on a branch); `check-registries && check-links && check-ccr` → exit 0 (296 registered, 296 cited); `packages/tsir/test/generate-sample.mjs` re-run → no diff.
- Full gate (solo, once, detached, rebased tree): `pnpm check` → exit 0, `run-check: all steps passed`; vitest 473 files, 3 failed / 15742 passed, the 3 failures the KNOWN-FAILURE `tests/differential/evaluate-decision.differential.test.ts` (INV-QD-018) baseline; 80-drt-pr `drt: PASS (seed 1592606800)`, 116 functions. Load 3–17 during the run. baseline-only: yes.
- DRT mutation sampling: not an acceptance command of this task (no `drt-mutation.mjs` line); not run.
- Main moved after the full run (93cfa6efb..1281d1f48: plan-only commits, `.plan/**` task files, DECISIONS-NEEDED, trackers; no package, script, spec or generator input): rebased onto 1281d1f48 and re-ran what they can affect, `node scripts/check-plan.mjs` → exit 0 (675 tasks valid, stale-tracker warning only); `git diff --stat main...HEAD` → the same 17 files.
