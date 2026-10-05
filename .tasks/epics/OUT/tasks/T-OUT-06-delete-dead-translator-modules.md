---
id: T-OUT-06
title: "Decide and delete the translator code that has no production caller after OUT-01: guard.ts, the extern-template renderers (explicit decision), load.ts"
phase: OUT
lane: translate
status: done
owner: implementer-T-OUT-06
claimed_at: 2026-10-05T21:28Z
size: S
priority: normal
depends_on: [T-OUT-01, T-OUT-05, T-P2-57]
human_gate: null
touches:
  - "packages/translate/src/guard.ts"
  - "packages/translate/src/load.ts"
  - "packages/translate/src/externals.ts"
  - "packages/translate/test/guard.test.ts"
  - "packages/translate/test/load.test.ts"
  - "scripts/check-regeneration.mjs"
  - "scripts/check-steps/77-regeneration.mjs"
  - "spec/README.md"
  - "spec/process/definitions-of-done.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
kpis: []
adrs: [ADR-EL-013]
evidence: []
ccr: CCR-EL-210
decision: [D-05]
findings: [C10.1]
fulfils: []
relates: [T-OUT-01, T-OUT-02, T-CHK-08, T-CHK-17]
---

# T-OUT-06 — Delete the translator code that has no production caller after OUT-01

## Goal
The code of the deleted three-file layout (ADR-EL-013) that only its own tests still call is gone: no production module, script or CLI command reads it.

## Why
Found by T-OUT-01: with the three-file layout (`FunsExternal_Template.lean`) removed from `translate()`, these have no caller outside their tests:
- `packages/translate/src/guard.ts` (`withHeader`, `splitHeader`, `bodyMatchesHeader`, `headerFor`, `HEADER_PREFIX`): the content-hash header of the template file;
- `renderExternalTemplate` and `renderExternal` in `packages/translate/src/externals.ts` (`renderTsirType` only if no one else calls it): the renderer of that template;
- `packages/translate/src/load.ts` (`loadProgram`, `loadProgramFromJson`): no consumer; the CLI reads goldens through `readTsirGoldens`.
`rg -n "withHeader|renderExternalTemplate|loadProgram" -g '*.ts' -g '*.mjs' packages scripts tests` shows only their own tests.

## Deliverables
- Delete the three modules' dead parts and `guard.test.ts` / `load.test.ts` with them (waste once nothing calls them). `externals.ts` keeps `collectExternalSignatures`, `externalSignature` and `renderExternalsFile`.

- **Explicit decision on `renderExternalTemplate` / `renderExternal` (added 2026-10-05 [claude-filer20] from the T-CHK-08 reviewer, items b, c, d).** T-CHK-08 made `renderExternal` print the recorded parameters (`A → B → R`, a rest parameter as a list type), but its only caller is `guard.test.ts`; no committed gate elaborates the rendered template with `lake env lean`. The task decides, in the claim and the handoff, between:
  1. **Delete (default):** the two renderers go, with `renderTsirType` if no one else calls it; `guard.test.ts` goes with `guard.ts`.
  2. **Keep and gate:** if a consumer has appeared since (re-run the `rg`), add a committed `externals-template.test.ts` that renders the template for the golden externals plus a fixed-then-rest and a generic case and elaborates it with `lake env lean` (skipped like the other `lake` tests where the toolchain is absent).
  Whichever is chosen, the handoff says why. Never leave a renderer that nothing calls and nothing elaborates.
- **Stale comment** at `packages/translate/src/externals.ts:42-47` (it says the goldens' `externals[].params` are empty; since T-CHK-08 they are recorded): deleted with the renderer, or rewritten to say that `externalSignature` derives from the call site for the corpus and `params` is recorded for the checker-resolved view. Folded here because the comment documents the renderer's input.
- **Accepted limit, recorded (item d):** the template maps every unmappable type of one external's origin to the same universe variable (in `map`, the callback result, `thisArg: any` and the element type all become `α0`). This is harmless for an opaque declaration (nothing is applied at the template's types) and is not fixed here; if option 2 is chosen, the doc comment of `renderExternalTemplate` states it, and the elaboration test pins that the `map` external still elaborates.

## Instructions
1. Re-run the `rg` above on main; if a consumer appeared, keep what it uses and say so in the handoff.
2. Delete, run `pnpm vitest run packages/translate/test`, `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`.

## Acceptance criteria
- [x] The renderer decision (delete or keep-and-gate) is recorded in the handoff; with 'keep', `pnpm vitest run packages/translate/test/externals-template.test.ts` elaborates the template with `lake env lean`; the stale comment at `externals.ts:42-47` no longer exists as written
- [x] Deletion check (option 1; with option 2 drop `renderExternalTemplate` from the pattern): `rg -n "withHeader|splitHeader|bodyMatchesHeader|renderExternalTemplate|loadProgram" packages scripts tests` → no match
- [x] Corpus byte-identical: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0

## Out of scope
- Everything else of T-OUT-02.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-06T00:50Z · implementer-T-OUT-06 · claimed → review
- Decision (renderers): OPTION 1, DELETE. Re-ran the `rg` at claim on main 1affcdc6 and again on the rebased tree (203ce6e9): `renderExternal`/`renderExternalTemplate` were called only by `guard.test.ts`; no script, CLI command, test or `lake` gate consumed them. `renderTsirType` no longer exists (T-CHK-08/T-OUT-05 folded it into `generalisedType`, which `externalSignature` still uses). Keep-and-gate was rejected: the corpus `External.lean` is produced by `externalSignature`/`renderExternalsFile` (already elaborated by every corpus build and pinned by `externals.test.ts`), so a second, un-consumed renderer to elaborate would be a gate for code nothing runs. No CCR consequences beyond the spec rows below. The accepted limit (the template mapped every unmappable type of one external to one `α0`) disappears with the renderer; `generalisedType` keeps the same first-occurrence variable rule for `externalSignature`, pinned by `externals.test.ts`.
- Did: deleted `packages/translate/src/guard.ts`, `src/load.ts`, `test/guard.test.ts`, `test/load.test.ts`; removed `renderExternal` and `renderExternalTemplate` and their imports from `src/externals.ts`, which keeps `collectExternalSignatures`, `externalSignature`, `renderExternalsFile`, `generalisedType`. The stale comment at `externals.ts:42-47` is rewritten (says the signature derives from the call site and that `params` is recorded since T-CHK-08 for the checker-resolved view and not read here).
- Found by evidence (not in the task text): `scripts/check-regeneration.mjs` (merge-gate 31, KPI-GATES row TSL-E2/3, check-step 77) ran `packages/translate/test/guard.test.ts`; deleting the test would have broken step 77. The `rg` over `packages scripts tests` for the symbols missed it (it names the test by path). Decided: the script now runs only what it always called "the corpus-level byte-compare" (`gen-corpus-lean.mjs --check`), and step 77 calls the script once (it used to run the compare twice). `spec/process/definitions-of-done.md` row 31 and revision 1.104 state it. CCR-EL-210 (`spec/README.md` 1.208, cites in EL-PROC-02 1.104).
- Tests deleted and why coverage is not lost:
  - `guard.test.ts` (header format, recognises earlier accepted versions, hand-edit detection, no-header file, two "regeneration guard" tmpdir tests, two renderer tests): the header and the template file no longer exist in any output; the "hand edit of a generated file is detected" property that matters now is the corpus byte-compare, proved by mutation M1. The two renderer tests pinned deleted functions (T-CHK-08's rest-as-list rendering lived only in `renderExternal`; the live equivalent, `externalSignature`'s rest/receiver/generalisation, is pinned by `externals.test.ts`, M4/M5).
  - `load.test.ts` (loads 0.2/0.1/0 samples, refuses unknown versions with the "ts-lean/translate" message, refuses an unknown key): `loadProgram` was a 2-line wrapper of `assertAcceptedSchemaVersion` + `decodeTsirProgram`; the same behaviours are pinned in `packages/tsir/test/version.test.ts` (unknown version refusal, older documents decode and derive forms, excess property at any depth). Only the consumer-name prefix "ts-lean/translate" is gone, with its only user.
- Mutations (each restored, tree clean after): M1 appended a line to a committed `lean/TsLeanCorpus/Apps/*.lean` -> `node scripts/check-regeneration.mjs` exit 1 (killed). M2 removed `assertAcceptedSchemaVersion` from `decodeTsirProgram` -> `version.test.ts` 9 failed (killed). M3 `onExcessProperty: "ignore"` -> 10 failed (killed). M4 `α` -> `β` in `generalisedType` -> `externals.test.ts` 3 failed (killed). M5 hash slice 8 -> 7 -> 1 failed (killed). Survivors: none.
- Acceptance (all unpiped, on the final rebased tree 6fb5e17f):
  - `rg -n "withHeader|splitHeader|bodyMatchesHeader|renderExternalTemplate|loadProgram" packages scripts tests` exit 1 (no match). Whole-repo `rg --hidden` shows only history text (`.plan`/`.tasks` task files, reports), `arkit.svg` (untracked), `spec/components/005-tsir-v0.md` (see Open).
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0 (129 corpus files byte-identical). Also `--check` exit 0 for gen-tsir-goldens, gen-loop-examples, gen-lean-grids, gen-lean-tokens.
  - `pnpm vitest run packages/{translate,front,tsir,drt,cli}` exit 0 each (553, 4405, 1655, 194, 498 tests). `packages/smt`: one timeout in `replay-inputs.test.ts` (NaN counterexample "unknown") at load 184 to 267; rerun alone at load 42: exit 0, 6 passed. The later full `pnpm check` ran the whole suite.
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (only the by-design stale tracker warnings on a branch); `node spec/scripts/check-ccr.mjs` exit 0 (204 registered, 204 cited), check-registries and check-links exit 0.
  - `pnpm check` exit 0 ("run-check: all steps passed"), full run on the final tree, started with no other run-check alive, load 33; step 77 ok (418 ms). `node .tasks/tracker.mjs` replaced by `node scripts/check-plan.mjs` exit 0.
- Tree: 0d5b5fe3ea4dcb7f659f8efcc5559d094256e5e3 (HEAD 6fb5e17f; base 203ce6e9, rebased over T-BLT-07 and claims; spec/README.md Change History conflict resolved by keeping both, mine renumbered 1.208).
- Baseline-only: no (full gate green, no known-failure remainder).
- Regenerated artifacts: unchanged (corpus, TSIR goldens, digest not rerun: byte-identical corpus and no TSIR change; the verify digest inputs did not move).
- Flakes: smt replay-inputs under load 184+ (passed alone, load 42).
- Deviations: (1) `touches` amended (§6.3): added `scripts/check-regeneration.mjs`, `scripts/check-steps/77-regeneration.mjs`, `spec/README.md`, `spec/process/definitions-of-done.md`; dropped the two `externals-template` paths (option 1). Reason: the script ran the deleted test. (2) The census cmp was not run: the task has no census acceptance and the diff changes no emitted byte (corpus identical); nothing written under ../qadi.
- Open: (a) NEEDS FILING / folding into T-BLT-19 or T-CHK-25 (both touch `spec/components/005-tsir-v0.md`, so V8 forbade this task from editing it): EL-COMP-005 §8.2 (line ~541) says the translator reads TSIR through `loadProgram`, and §8.1 (line ~595) says generated Lean files carry a `GENERATED by ts-lean translate (tsir/0.3)` header recognised by "the regeneration guard"; both name deleted code (the header has been gone since T-OUT-01). Proposed text: §8.2 "`readTsirGoldens`" for "the translator (`loadProgram`)"; §8.1 drop the Generated Lean files bullet (generated files carry no TSIR version; the guard is the corpus byte-compare). Recorded in the CCR-EL-210 row. (b) `.plan/GLOSSARY.md:20` (External: "a generated FunsExternal_Template.lean entry plus hand-written FunsExternal.lean") is stale since T-OUT-01; the OUT exit (T-OUT-EXIT, which appends glossary terms) should correct it. (c) `.plan/KPI-GATES.md` row 3 still cites `check-regeneration.mjs`, which is valid (script kept).
- Next: the reviewer should expect the no-match `rg` and `check-regeneration` exit 0; when T-BLT-19 or T-CHK-25 edits spec 005, apply Open (a).

### 2026-10-06T01:30Z · reviewer-T-OUT-06 · review → done (approved)
- Verdict: APPROVE, with one reviewer fix (commit a7a21d9d-equivalent after rebase): the implementer's rg missed two normative citations of the deleted `load.test.ts`: `spec/invariants.md` INV-EL-008 Enforcement and the `spec/traceability.md` row. Re-pointed both to `packages/tsir/test/version.test.ts` (EL-INV 1.7; CCR-EL-210 row in spec/README.md 1.208 extended); `touches` amended with both files (traceability.md is APPEND_ONLY; invariants.md has no other open toucher). check-ccr (204/204), check-registries, check-links, check-dod-table exit 0.
- Decision (delete vs keep-and-gate) confirmed: no consumer of `renderExternal`/`renderExternalTemplate` (whole-repo `rg --hidden`: only history text, task files, reports); the corpus `External.lean` comes from `externalSignature`/`renderExternalsFile`, pinned by externals.test.ts and built by every corpus build. `renderTsirType` is gone. Stale comment rewrite at externals.ts is accurate.
- Dynamic references: found only `scripts/check-regeneration.mjs` (already handled). No other path/string/config naming guard/load files (package.json, vitest config, tsconfig, .github clean).
- Gate semantics: the old `check-regeneration.mjs` ran only the vitest guard (not the corpus compare); step 77 then ran the corpus compare once. Now the script is the compare and step 77 calls it once. So the merge gate's corpus byte-compare is unchanged; the header unit test is gone with its subject. (The implementer's "ran the compare twice" is inexact; harmless.)
- Mutations (all restored): append a newline to a committed corpus .lean -> check-regeneration exit 1 and check-steps/77 run() = 1 ("stale corpus file"); corrupt first byte of a generated file (header) -> exit 1; remove lean/TsLeanCorpus.lean -> exit 1; comment out assertAcceptedSchemaVersion in decodeTsirProgram -> version.test.ts fails; `List` -> `Array` in generalisedType -> externals.test.ts fails. Survivors: none.
- Acceptance re-run unpiped on the rebased tree: rg no-match exit 1; all five gen-*.mjs --check exit 0; typecheck:packages 0; check-front-hygiene 0; vitest packages translate 576, tsir 1667, smt 195, drt 194, cli 498, front 4414 all exit 0; full `pnpm check`: 86 of 87 steps ok incl. 10, 11, 74, 77; vitest step: 3 KNOWN-FAILURE (evaluate-decision) plus 1 unexpected failure, packages/smt replay-inputs NaN counterexample (timeout under load 120+; run started at load < 50, other agents loaded the machine to 120); rerun alone exit 0 (6 passed) at load 69-92. Judged load flake, same as the implementer's observation; not attributable to this diff (smt untouched).
- Gaps (not filed): (a) spec/components/005-tsir-v0.md §8.2 (~541) `loadProgram` and §8.1 (~596) generated-file-header bullet name deleted code; blocked by V8 (T-BLT-19/T-CHK-25); fold into one of those. (b) .plan/GLOSSARY.md:20 FunsExternal_Template.lean, stale since T-OUT-01; for T-OUT-EXIT. (c) .tasks/reports/NAME-exit.md and D-02/D-05 decision text mention FunsExternal_Template as history; leave.
