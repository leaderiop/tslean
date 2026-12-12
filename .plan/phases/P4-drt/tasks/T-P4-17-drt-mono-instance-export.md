---
id: T-P4-17
title: "A monomorphized function instance (`f__<key>`) is run by DRT and the oracle test through its generic's Node export, and its source-map span is checked against the generic's name"
phase: P4
lane: drt
status: done
owner: wf48-impl-T-P4-17
claimed_at: "2026-12-12T03:21:30Z"
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/tsir/test/generate-sample.mjs"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "packages/tsir/test/schema.test.ts"
  - "packages/translate/src/translation.ts"
  - "spec/components/004-source-maps.md"
  - "packages/front/src/mono.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/translate/src/sourcemap.ts"
  - "packages/translate/test/mutation-names-sourcemap.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/mutation-emit-oracle.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "packages/front/test/mono.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-297
---

# T-P4-17 — A monomorphized function instance: DRT, the oracle test and the source-map verifier use its generic's name

> **Status:** `done` · **Size:** M · **Lane:** drt · **Priority:** normal
> **Found by:** wf47-impl-T-P0-74 (2026-12-12). **Unblocks:** T-P0-74.

## Goal

`ts-lean drt` runs an exported monomorphized instance (`v:<module>#f__<key>`, T-P0-19 / T-P6-35) by calling the generic `f` that the TypeScript module actually exports, with the instance's seeded arguments, and compares it with the instance's oracle entry, so the instance is TESTED like any other exported function; `packages/translate/test/oracle.test.ts` does the same; and the source-map verifier (`packages/translate/src/sourcemap.ts`, check-step 79) accepts an instance's span when it mentions the generic's name. Today the Node runner looks up an export named `f__<key>`, which no module has, so every case is a harness failure (`node runner: export "permissionKey__str_str" is not a function`, check-step 80); `oracle.test.ts` fails the same way; and check-step 79 reports `span text does not mention \`permissionKey__str_str\`` (the span is the generic's arrow function, which spells `permissionKey`).

## Why

T-P0-74 maps template literal types to `str`, which makes `apps/permission-support.ts#permissionKey__str_str` the first corpus function that is a monomorphized instance and is extracted (until then only the type instance `Role__str` was). Measured on the T-P0-74 branch (`pnpm ts-lean drt --profile pr`, seed 1592606800): 108 functions, divergences 0, flaky 0, harness 200 — all 200 the 200 PR cases of `permissionKey__str_str`, each `export "permissionKey__str_str" is not a function`. The Lean side is fine (`ts-lean verify --gate` passes; the instance translates and builds). On the same branch `npx vitest run packages/translate` fails only `oracle.test.ts` ("agrees with Node on every exported corpus function": every mismatch is `permissionKey__str_str`) and `sourcemap.test.ts` ("every module's map verifies": the span-text problem above), and `npx vitest run packages/cli` only `drt-gate.test.ts` pin freshness (the pin cannot be re-taken while the run fails). Type arguments are erased at runtime, so calling the generic with arguments of the instance's types is exactly the instance's semantics.

The TSIR function has no link to its generic: `exported` is inherited from the generic's statement (and must stay `true`: ownership's R-UniqueParam reads `exported` as "unknown callers", `ownership/params.ts`), and the name `f__<key>` cannot be split reliably (a plain function may be called `a__b`).

## Read first

- `packages/front/src/mono.ts` (instance naming, line ~51, ~570, ~614), `packages/front/src/lower/module.ts` (`lowerFunctionLike` with `bindings`).
- `packages/translate/src/oracle.ts` (`OracleEntry.name`), `packages/cli/src/pipeline/drt-corpus.ts` (`corpusFunctions`), `packages/drt/src/run.ts` (`exportName: fn.name`, `notRun`), `packages/drt/src/tsrunner.ts` (`not-callable`).
- EL-COMP-009 §8 (spec/components/009-drt-encoding.md), ADR-EL-014, BEH-EL-021 (`spec/behaviors/006-p4-drt.md`).
- T-P0-74 handoff (`.plan/phases/P0-front-end/tasks/T-P0-74-template-literal-string-keys.md`).

## Instructions

1. Carry the source name of an instance's generic from the front end to its consumers (the DRT run, `oracle.test.ts`, the source-map verifier): for example an optional TSIR function field (the generic's own exported name, present only on an instance; a `tsir/0.x` spelling bump in `schema.ts`, EL-COMP-005), copied into the oracle entry and used as `exportName` by the runner. A plain function keeps `exportName = name`.
2. If the generic is not exported under its own name (a re-export alias, a default export), say what the runner calls, or list the instance under `notRun` with that reason; never a harness failure.
3. Tests: a DRT test whose corpus has an exported generic and an instance of it runs the instance's cases through the generic and agrees; a mutant that calls `fn.name` again turns it into harness failures. A source-map verifier test: an instance entry whose span mentions only the generic's name verifies; a plain function whose span does not mention its own name still fails.
4. Regenerate TSIR goldens → Lean corpus → digest (R3) if the schema spelling changes, and the PR pin.

## Acceptance criteria

- [x] `pnpm ts-lean drt --profile pr` on a tree where `permissionKey__str_str` is extracted (T-P0-74's branch or `main` after it) → harness 0 for it, its cases agree
- [x] a test covers an instance run through its generic export, and its mutation (the instance name as the export) is killed
- [x] check-step 79 and `packages/translate/test/oracle.test.ts` pass on a tree where `permissionKey__str_str` is extracted; a verifier test covers an instance span
- [x] regenerated goldens → Lean corpus → digest (R3) and `.reports/tsl/drt/pr.json` in the same change, as needed
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Do not set `exported: false` on instances to dodge the runner: ownership reads `exported` as "unknown callers" (R-UniqueParam), so that would weaken TSL-E301.
- Do not derive the generic's name by splitting the instance name at `__`.
- A change to the DRT harness makes the reviewer re-run the full `drt-mutation.mjs` (PROTOCOL §9, DRT mutation sampling exceptions).

## Out of scope

- The template literal mapping itself (T-P0-74).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12T05:35Z · wf48-impl-T-P4-17 · in-progress → review
- Did: `tsir/0.11` instance link. `TsirFunction.instanceOf?: { name, default? }` (`packages/tsir/src/schema.ts`, strict schema key; `validateInstanceOf`: refused on a `tsir/0.10`-or-older document, and in every version the name is an identifier and the instance is named `<name>__<key>` with a key; `exportNameOf(fn)`: `default` for a default-exported generic, else the generic's name, else the function's own name). `version.ts`: `TSIR_0_11`, `SCHEMA_VERSION`, accepted range gains it (0.10 reads losslessly). Front (`lower/module.ts`): every instance gets `instanceOf` from its generic's own source name (`instanceOf()` wrapper on both `lowerGenericInstances` call sites; `isDefaultExport` for `export default function f<T>`); `exported` is untouched (R-UniqueParam pitfall). Translator: `OracleEntry.exportName` (`exportNameOf`; a constant: its name); the declaration outcome carries `instanceOf` (the generic's name, `translation.ts`); the source map entry carries it and `verifySourceMap` looks for it in an instance's span (`sourcemap.ts`). DRT: `DrtFunction.exportName?` (absent = `name`), `nodeCall` calls `fn.exportName ?? fn.name` (the probe path reuses `nodeCall`); `corpusFunctions` copies the entry's `exportName`. `oracle.test.ts` looks Node up by `entry.exportName`. No name is ever split at `__`.
- Instruction 2 (generic not exported under its own name): `export default function f<T>` → Node calls `default` (`instanceOf.default`); `export { f }` / `export { f as g }` → the statement has no `export`, so the instance is `exported: false` and DRT lists it under `notRun` ("not exported"), as for a plain function (EL-COMP-009 §8 states both). Found on the way: a PLAIN `export default function f` has the same mismatch (oracle `exportName` `f`, Node has only `default`); no corpus function has it; filed **T-P4-18** (plan commit 16497ed8 on `main`, under the lock, `--check-trackers` exit 0), not fixed here.
- Spec (CCR-EL-297, reserved in the claim commit; I first wrote CCR-EL-296, which is T-P2-100's, caught by `check-plan` and corrected in 7e803bd1): EL-COMP-005 1.29 (§2 the key, §8.1 row, §8.2 range and the lossless-reading bullet), EL-COMP-009 1.16 (§8 what Node calls for an instance), EL-COMP-004 1.5 (instance entries, round trip), spec/README 1.295. Note for the merge: T-P0-74 (branch) and T-P2-100 also prepend to the spec/README Change History (append-only, keep both, re-bump).
- Scope amendments (§6.3; no claimed/in-progress/review task lists any of them, checked before each): the `tsir/0.11` spelling unit `packages/tsir/src/version.ts`, `packages/tsir/test/{version,schema,form-migration,rest-migration}.test.ts`, `packages/tsir/test/{sample.tsir.json,generate-sample.mjs}` (the sample gains the instance `pick__num`; the migration tests strip `instanceOf` from goldens they read under older spellings, so T-P0-74's golden with a link still reads there; two `tsir\/0\.10 requires form` regexes now name `SCHEMA_VERSION`); `packages/translate/src/translation.ts` (outcome carries the generic); `packages/translate/test/mutation-emit-oracle.test.ts` (exact entry gains `exportName`); `spec/components/004-source-maps.md`. `form-migration.test.ts` is also in the todo `.tasks` task T-BLT-22's touches (V10): plan commit 4caa22d7 on `main` adds T-P4-17 to its `depends_on` (under the lock, `--check-trackers` exit 0). `packages/front/src/mono.ts` (listed) did not need a change.
- Acceptance 1 [x]: probe on a throwaway detached worktree = this branch + `git merge --no-commit tsl/T-P0-74-template-literal-string-keys` (conflicts in the report/digest/spec README taken from this branch; removed afterwards), goldens and Lean corpus regenerated there (`permissionKey__str_str` golden carries `"instanceOf": {"name": "permissionKey"}`): `pnpm ts-lean drt --profile pr --out .tmp/drt-out` → exit 0, `drt: PASS (seed 1592606800)`, 108 functions, 21003 cases, divergences 0, flaky 0, harness 0; `v:apps/permission-support.ts#permissionKey__str_str` cases 200, ok 200, harness 0 (was harness 200 on T-P0-74's branch).
- Acceptance 2 [x]: `packages/drt/test/run.test.ts` "a monomorphized instance runs through its generic's Node export (`exportName`: the generic's name, or `default`) and agrees (T-P4-17)" (fake oracle: `echoAt__str` via `echoAt`, `pickFirst__num` via `default`; pass, harness 0; the same function without `exportName` → 5/5 harness `node runner: export "echoAt__str" is not a function`). Mutation `exportName: fn.exportName ?? fn.name` → `fn.name` → killed by that test (M1 below).
- Acceptance 3 [x]: on the same probe tree `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 79-source-maps` → ok (the `PermissionSupport.sourcemap.json` entry carries `"instanceOf": "permissionKey"`); `npx vitest run packages/translate/test/oracle.test.ts packages/translate/test/sourcemap.test.ts` → 2 files, 39 passed (incl. "agrees with Node on every exported corpus function"); with `exports[entry.name]` restored in `oracle.test.ts` it fails on `permissionKey__str_str` (probe mutation, reverted). Verifier tests in `mutation-names-sourcemap.test.ts`: "a monomorphized instance's span (its generic's node) is checked against its generic's name" (instance verifies; unlinked fails `does not mention \`f__num\``; wrong generic fails; a plain function whose span does not mention its own name still fails) and "an instance's entry carries its outcome's generic name".
- Acceptance 4 [x]: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → 51 written, only `manifest.json` changes (`schemaVersion` `tsir/0.11`); `--check` byte-identical. `gen-corpus-lean.mjs` → 142 written, no change; `--check` byte-identical. `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → verdict pass, 583/583 PROVEN, TSL-C3 202/311 (64.95 %); report changes only `tsirProducedVersion`/`tsirSchemaVersion`/translate detail spelling, digest only `report.sha256`; claims part (`jq -S '{verdict, steps, summary, register, theorems}'`) identical to `main` (`diff` empty). `.reports/tsl/drt/pr.json` not re-pinned: no module's TSIR changes on this branch (`drt-gate.test.ts` "the committed pin is fresh" passes, check-step 80 ok). On T-P0-74's rebase the pin is re-taken there.
- Acceptance 5 [ ]: the reviewer's (§9; this diff matches §7 exception (a), `packages/tsir/src/schema.ts`, so the reviewer's run is solo). Implementer full check under exception (a), once: `pnpm check` (detached, `.tmp/full-check.log`) → exit 0, `run-check: all steps passed`; vitest 470 files, 3 failed / 15620 passed, the 3 failures the KNOWN `tests/differential/evaluate-decision.differential.test.ts` (INV-QD-018) baseline; every check-step listed ok (49–90 included). baseline-only: yes. Load 8–13 during the run.
- Pre-review gate (whole suites, one at a time): `npx vitest run packages/tsir` → 31 files, 1961 passed; `packages/front` → 127 files, 7922 passed; `packages/drt` → 14 files, 382 passed; `packages/translate` → 167 files, 1 failed / 3145 passed (`mutation-emit-oracle.test.ts`, the exact entry without `exportName`; fixed in e00a2753, then `npx vitest run packages/translate/test/mutation-emit-oracle.test.ts` → 22 passed, and the full check above runs the whole suite green); `packages/cli` → 31 files, 879 passed. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time → exit 0 for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 79-source-maps, 80-drt-pr.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (warnings only: active overlaps on regenerated/append-only files); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0; `node scripts/check-lean-axioms.mjs TsLeanCorpus` → clean; generators `--check` above; `node --experimental-strip-types packages/tsir/test/generate-sample.mjs` twice → no diff (deterministic). No new test file (the new tests are in existing files), so no SPAWNING_TESTS change.
- Implementer mutations (each applied alone, targeted test, reverted; all KILLED): M1 `nodeCall` `fn.exportName ?? fn.name` → `fn.name` → run.test "monomorphized"; M2 `corpusFunctions` drops `exportName` → drt-gate "monomorphized"; M3 oracle `exportNameOf(fn)` → `fn.name` → oracle.test "monomorphized"; M4 `exportNameOf` ignores `default` → version.test "exportNameOf" and oracle.test "monomorphized"; M5 `exportNameOf` returns `fn.name` always → version.test; M6 const-arrow instance not linked → mono.test "links to its generic"; M7 function-declaration instance not linked → mono.test; M8 `default` never set → mono.test; M9 `default` always set → mono.test; M10 `isDefaultExport` always true → mono.test; M11 outcome drops `instanceOf` → oracle.test; M12 map entry drops `instanceOf` → mutation-names "instance's entry carries"; M13 verifier ignores `instanceOf` → mutation-names "monomorphized instance's span"; M14 version gate removed → version.test (4 failed); M15 identifier check removed → version.test; M16 naming check removed → version.test; M17 naming check without the non-empty key → version.test; M18 `decodeTsirProgram` skips the validator → version.test (5); M19 `decodeTsirModule` skips it → version.test (5). No survivor.
- `git diff --stat main...HEAD`: 28 files, all inside `touches` (checked by script); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- DRT harness changed (`packages/drt/src/run.ts`): per §9 the reviewer re-runs the full `node scripts/drt-mutation.mjs` (exception to sampling). I did not run it (not an acceptance line of this task).
- Next: T-P0-74 can rebase onto `main` after this merges, regenerate (goldens → Lean corpus → digest), re-take `.reports/tsl/drt/pr.json`; its `apps__permission-support` golden will carry `instanceOf` and check-steps 79/80 and `oracle.test.ts` pass (shown on the probe above).

### 2026-12-12T06:40Z · wf48-rev-T-P4-17 · review → done
- Verdict: **approved (solo, §7 exception (a): the diff touches `packages/tsir/src/schema.ts`)**. train: solo.
- §9.1 diff vs Deliverables/Pitfalls: the link is carried as a TSIR field and never derived by splitting at `__` (the validator only checks the `<name>__<key>` shape); `exported` is unchanged on instances (mono.test `hidden__num` stays `exported: false`, the others `true`); instruction 2 is met (`default` for `export default function f<T>`; `export { f }` makes the instance `notRun`, "not exported"). Anonymous generics are never collected by `mono.ts` (`collectGenerics` needs a name), so no `<anonymous>` link can reach the identifier check. All 28 changed files are inside `touches` (checked by script); tracker diff empty. The deviations (touches widened per §6.3, record-shaped link, CCR renumbering, T-P4-18 filed) are justified by the reproduced evidence below.
- Acceptance re-run (not trusting the implementer's log), on a throwaway detached worktree = this branch + `git merge --no-commit tsl/T-P0-74-template-literal-string-keys` (report/digest/README conflicts taken from this branch), goldens and Lean corpus regenerated there (`permissionKey__str_str` golden carries `"instanceOf": {"name": "permissionKey"}`, its source map entry `"instanceOf": "permissionKey"`); the worktree has since been removed:
  - 1: `pnpm ts-lean drt --profile pr --out .tmp/drt-out` → exit 0, `drt: PASS (seed 1592606800)`, totals functions 108, cases 21003, divergences 0, flaky 0, harness 0; `v:apps/permission-support.ts#permissionKey__str_str` cases 200, ok 200, harness 0.
  - 2: `packages/drt/test/run.test.ts` "a monomorphized instance runs through its generic's Node export" passes; my mutation R6 (below) kills it.
  - 3: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 79-source-maps` → ok; `npx vitest run packages/translate/test/oracle.test.ts packages/translate/test/sourcemap.test.ts` → 2 files, 39 passed. Probe mutations on that tree: `verifySourceMap` without `entry.instanceOf ??` → step 79 fails `permissionKey__str_str: span text does not mention \`permissionKey__str_str\``; `oracle.test.ts` with `exports[entry.name]` → "every exported corpus function" fails on `permissionKey__str_str`. Both reverted.
  - 4 (R4 after rebasing onto `main` 923e080e, then 9a3a3821, then e226a44a): `gen-tsir-goldens.mjs` → 51 written, no change vs the branch (`--check` byte-identical); `gen-corpus-lean.mjs` → 142 written, no change (`--check` byte-identical); `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 675/675 PROVEN, TSL-C3 202/311 (64.95 %). Digest changes `report.sha256` only; claims part (`jq -S '{verdict, steps, summary, register, theorems}'`) identical to `main` (diff empty). The report also gains T-P2-23's theorem rows: `main`'s committed `report.json` predates T-P2-23 (its digest already records the 1224716-byte report this run writes). Committed as "regenerate the verify report and digest after rebase". `.reports/tsl/drt/pr.json` needs no re-pin (check-step 80 ok in the full run).
  - 5: full `pnpm check` (once, detached, rebased tree at 923e080e + branch) → exit 0, `run-check: all steps passed`; vitest 471 files, 3 failed / 15624 passed, the 3 failures the KNOWN `tests/differential/evaluate-decision.differential.test.ts` (INV-QD-018) baseline. **baseline-only: yes.** Load 3–9 during the run.
- `main` moved after the full run: T-P2-100 (stryker configs, `scripts/mutation-ledger.mjs`, check-step 65, `tests/mutation-gate.test.ts`, `spec/process`, `spec/README.md`; no package this task touches) and a plan-only commit. Rebased; `spec/README.md` conflict resolved by keeping both rows, T-P4-17's re-bumped to 1.296 above T-P2-100's 1.295 (revision 1.296). Re-ran what those commits can affect: `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; both generators `--check` byte-identical; `npx vitest run tests/mutation-gate.test.ts` → 64 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation 66-mutation-attestation 10-plan-lint` → all ok.
- DRT mutation (the DRT harness changed, `packages/drt/src/run.ts`: full run per the Pitfall and §9's exception): `node scripts/drt-mutation.mjs --jobs 6 --out .tmp/drt-mutation.json` → "404 mutants: killed 324, survived 1, equivalent 6, uncompared 70, outside-only 1, unreachable 2, stillborn 0, errors 0; score 99.69 %". The one survivor `apps/number-guard-erasure.ts#isBoundedValue:drop-left-and:0` is baseline: it survives the same way on a clean `main` worktree (`--only 'number-guard-erasure.ts#isBoundedValue:'` → 4 killed, that 1 survived) and is the documented survivor of `.tasks/reports/VAL-exit.md` R5 (killed by the nightly profile). Not this task's.
- Cheap gates (branch, before the rebase, and again after): `pnpm typecheck:packages` exit 0; `check-front-hygiene` ok; `check-plan` exit 0; spec checks exit 0; `node scripts/check-lean-axioms.mjs TsLeanCorpus` clean.
- Reviewer mutations (independent of the implementer's list; each applied alone, targeted test, reverted): R1 validator `>` → `>=` on the key length → KILLED (version.test "instance link"); R2 identifier regex without `$` anchor → KILLED; R3 version gate at `TSIR_0_10` → KILLED; R4 outcome `instanceOf: fn.name` → KILLED (oracle.test "monomorphized"); R5 constant `exportName: "x"` → KILLED (mutation-emit-oracle); R6 `nodeCall` `fn.name ?? fn.exportName` → KILLED (run.test "monomorphized"); R7 const-arrow instance `default` from `isExported` → KILLED (mono.test "links to its generic"); R8 `isDefaultExport` regex without `^` → **SURVIVED** (nit, not a bounce: reachable only when a non-default exported generic's own text contains `export default`, e.g. in a string literal; the consequence would be a loud DRT harness failure on that instance, never a silent pass); R9 map entry `instanceOf: outcome.id` on every entry → KILLED (mutation-names-sourcemap); R10 `tsir/0.10` dropped from the accepted range → KILLED; R11 `corpusFunctions` drops `exportName` → KILLED (drt-gate "monomorphized"); R12 `exportNameOf` ignores `default` → KILLED (oracle.test "monomorphized").
- Open: none. Next: T-P0-74 can rebase, regenerate (goldens → Lean corpus → digest) and re-take `.reports/tsl/drt/pr.json`; T-P4-18 (plain default export) stays filed.
