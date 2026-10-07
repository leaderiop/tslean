---
id: T-BLT-09
title: "Close the catalogue: parity test deleted, an id-literal gate, a form-to-spec check, and the process documents updated"
phase: BLT
lane: front
status: done
owner: impl-T-BLT-09
claimed_at: 2026-10-06T09:44:26Z
size: S
priority: normal
depends_on: [T-TRK-17, T-BLT-08, T-TRK-01]
human_gate: null
touches:
  - "packages/front/test/builtins-parity.test.ts"
  - "scripts/check-builtin-ids.mjs"
  - "scripts/check-steps/83-builtin-ids.mjs"
  - "tests/check-builtin-ids.test.ts"
  - "spec/process/definitions-of-done.md"
  - "scripts/check-plan.mjs"
  - ".plan/PROTOCOL.md"
  - ".plan/CONVENTIONS.md"
  - "packages/tsir/src/builtins/ref.ts"
  - "packages/front/src/registry/index.ts"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-218
decision: [D-03, D-10]
findings: [C03.2, C03.7]
fulfils: []
relates: []
---

# T-BLT-09 — Close the catalogue: parity test deleted, an id-literal gate, a form-to-spec check, and the process documents updated

## Goal
Four things close the catalogue work:
- **Parity test.** The temporary parity test is deleted.
- **Check step 83, `scripts/check-builtin-ids.mjs`.** It fails `pnpm check` on:
  - a `lib:es/` or `x:es/` string literal, a `#prototype` regex, or a `#constructor` suffix test anywhere in `packages/*/src/**` outside `packages/tsir/src/builtins/**`;
  - a `FormId` that spec 014 §6.3 and spec 015 do not name, or a spec form that is not a `FormId`.
- **Process docs.** PROTOCOL §8, CONVENTIONS §4/§8 and the federated append-only list name the catalogue's area files as the append-only built-in files.
- **Recorded cost.** Adding a dry-run built-in (`Array#prototype.findIndex`) is measured and recorded.

## Why
- **C03.2.** Twelve id-parsing idioms existed because nothing stopped a thirteenth. T-BLT-02/03/05/07 deleted them. Without a gate, the next consumer that needs "is this `Array#map`?" will write a regex again. The gate makes `builtins/ref.ts` the only parser structurally, the way `check-front-hygiene` keeps TS AST knowledge in the front end.
- **C03.7.** "Adding one built-in touches two packages and several commits" (T-P2-30: ff09f81b, 20d72576). The measurement proves the new cost, and the process documents make the new path the documented one.

## Findings addressed
- **C03.2 (full):** gated, so the single parser stays single.
- **C03.7 (full):** the dry-run cost is measured (target: a catalogue row + a `FACADE` entry + the Lean facade + a grid row, against today's 5–7 places), and the extension point is re-documented.

## Decision
- **D-03 "Consequences", BLT-09 (same id per D-10 §12).**
  - Delete the parity test.
  - Add `scripts/check-steps/NN-builtin-ids.mjs`: no `lib:es/`/`x:es/` literal, `#prototype` regex or `#constructor` suffix test outside `packages/tsir/src/builtins/**`, tests and goldens.
  - Add a spec check that every `FormId` appears in spec 014 §6.3/015.
  - Update PROTOCOL §8 and CONVENTIONS §4/§8: the append-only per-area file becomes `packages/tsir/src/builtins/es/<area>.ts` plus the `es/index.ts` import block.
- **D-03 "Verification":** the cost of adding a built-in is counted for a dry-run row such as `Array#prototype.findIndex`.
- **D-10 §2:** "No other module parses an id string. T-BLT-09's gate and T-OUT-02's deep-import gate enforce the parts they can." Step number 83 is fixed by D-10 (82 is PIPE's seam gate, 84 is OUT-02's import gate).
- **D-01 §6:** process documents are edited by a normal task with review. This task depends on T-TRK-01, which federated `.tasks` into `scripts/check-plan.mjs`, so the append-only list lives there now.

## Read first
- `scripts/check-front-hygiene.mjs` and `scripts/check-steps/70-front-hygiene.mjs`: the pattern for a source-scan gate and its step module.
- `scripts/check-steps/README.md`: step bands (`80`–`89` DRT/SMT checks; a front/TSIR gate numbered 83 per D-10).
- `spec/process/definitions-of-done.md`: the merge-gate table (append a row with the next free live number; reservations are re-pointed like every task since T-M0-16 did, `check-dod-table` enforces it).
- `.plan/PROTOCOL.md` §8 (the append-only list naming `packages/front/src/registry/<area>.ts`) and `.plan/CONVENTIONS.md` §4 and §8 ("A library model (front-end) | a new `packages/front/src/registry/<area>.ts`").
- `scripts/check-plan.mjs` after T-TRK-01: its append-only list (the successor of `.tasks/tracker.mjs`'s `APPEND_ONLY`).
- `packages/tsir/src/builtins/forms.ts` (`FORM_IDS`); `spec/components/014-jsarray-semantics.md` §6.3 and `015-jscollections-semantics.md` §2–§4 (FormIds added by T-BLT-06 and T-BLT-08).

## Deliverables
- **Deleted:** `packages/front/test/builtins-parity.test.ts`, with whatever sections T-BLT-02/03/05 left.
- **`scripts/check-builtin-ids.mjs`.** The rules:
  - **(a)** It scans `packages/*/src/**/*.ts` except `packages/tsir/src/builtins/**` for:
    - the string literals `lib:es/` and `x:es/`;
    - the regex fragments `#prototype` and `Array#`;
    - `endsWith("#constructor")` and `includes("#prototype.")`.
  - **(b)** It reads `FORM_IDS` and checks each appears in backticks in spec 014 §6.3 or spec 015. Every backticked token in those sections shaped like a form id (`<Owner>.<member>[:variant]`) must be a `FormId`.
  - **(c)** `packages/tsir/src/builtins/**` imports no `node:` or `typescript` module and names no `effect`.
  - It exits 1 with `file:line: rule` lines. A `--self-test` mode runs the rules on in-memory samples, so the gate is testable.
- **`scripts/check-steps/83-builtin-ids.mjs`:** `title = "built-in ids parsed only by the catalogue"`; `run()` spawns `node scripts/check-builtin-ids.mjs`.
- **`tests/check-builtin-ids.test.ts`:** each rule red on a planted sample and green on the repository.
- **`spec/process/definitions-of-done.md`:** a new merge-gate row (append-only) for step 83.
- **`scripts/check-plan.mjs`:** add `packages/tsir/src/builtins/es/index.ts` (the area import block) to the append-only list.
- **`.plan/PROTOCOL.md` §8:** the built-in extension point is "`packages/tsir/src/builtins/es/<area>.ts` (one file per area) plus one import line in `packages/tsir/src/builtins/es/index.ts` (append-only)". `packages/front/src/registry/<area>.ts` remains for **library adapters only** (Effect, ADR-EL-016).
- **`.plan/CONVENTIONS.md` §4/§8:** the same, plus "a modelled built-in form is a catalogue form + a `FACADE` row + the Lean facade + a grid row".

## Interface
```sh
node scripts/check-builtin-ids.mjs              # exit 0 = clean; exit 1 = one "file:line: rule" line per finding
node scripts/check-builtin-ids.mjs --self-test  # runs rules (a)–(c) on built-in samples; exit 0 when every sample behaves
```

## Instructions
1. **Claim.** Confirm T-BLT-08 and T-TRK-01 are done. `node scripts/check-plan.mjs` now gates `.tasks`, and `.tasks/tracker.mjs` is gone.
2. **Scan before writing the gate.** Run `rg -n 'lib:es/|x:es/|#prototype|#constructor' packages/*/src --glob '!packages/tsir/src/builtins/**'`. Every hit is either a leftover from an earlier BLT task or a legitimate non-parsing mention. A leftover must be removed in a separate commit, citing the task that should have removed it. A legitimate mention, such as a comment, gets a narrow exemption (comments are skipped by the scanner).

   `libCallForm` in `packages/smt/src/encode.ts` (removed later by T-RUN-05) is **not** an id literal and is not flagged.
3. **Write the gate, its self-test, the step module and the test.** Then run `node scripts/check-builtin-ids.mjs` → exit 0 and `pnpm vitest run tests/check-builtin-ids.test.ts` → pass.
4. **Delete the parity test.**
5. **Process documents.** Update PROTOCOL §8, CONVENTIONS §4/§8, the check-plan append-only list, and the DoD merge-gate row.

   Run `node scripts/check-dod-table.mjs` (via `pnpm check`) and `node scripts/check-plan.mjs`.
6. **Dry-run cost.** On a scratch branch that is **not** merged:
   - add `Array#prototype.findIndex` as a modelled form, with its catalogue row form, `FACADE` row, Lean `findIndexM` facade and one grid row;
   - run the gates;
   - record the files touched (`git diff --stat`) and the elapsed steps in the handoff;
   - delete the branch.

   The numbers go into T-BLT-EXIT's report as the C03.7 measurement.
7. `pnpm check`, then `node scripts/check-plan.mjs`.

## Tests replaced (deleted / moved)
- **New at the interface:** `tests/check-builtin-ids.test.ts` (each rule red on a planted sample, green on the repository), and `--self-test`.
- **Deleted:** `packages/front/test/builtins-parity.test.ts`. It was temporary by design (D-03 "Migration path"). The catalogue's own tests (`builtins-ref`, `builtins-catalogue`, `builtins-forms`, `builtins-lib`) and the byte-identical goldens and corpus of each switch replace it.
- **Kept unchanged (regression guards):** every catalogue, facade and e2e suite.

## Acceptance criteria
- [x] Gate green: `node scripts/check-builtin-ids.mjs` exits 0 on the repository, and `node scripts/check-builtin-ids.mjs --self-test` exits 0.
- [x] Gate red on a plant: `pnpm vitest run tests/check-builtin-ids.test.ts` → pass. The test plants `"x:es/Array#prototype.map"` in a temp copy of a `packages/front/src` file and expects exit 1 with that `file:line`.
- [x] Form-to-spec: rule (b) passes, and removing one `FormId` from spec 014 §6.3 makes it fail (shown in the test).
- [x] Parity test gone: `test ! -e packages/front/test/builtins-parity.test.ts` exits 0.
- [x] Step wired: `pnpm check` runs step 83 (visible in its output) and exits 0. `check-dod-table` accepts the new merge-gate row.
- [x] Process docs: `rg -n "packages/front/src/registry/<area>.ts" .plan/PROTOCOL.md .plan/CONVENTIONS.md` shows the line qualified as "library adapters only". `rg -n "builtins/es/<area>.ts" .plan/PROTOCOL.md .plan/CONVENTIONS.md` → matches in both.
- [x] C03.7 measured: the handoff records the dry-run's `git diff --stat` (expected: 1 catalogue data file, `facade.ts`, 1 Lean facade file, 1 grid script, plus generated grid output and tests).
- [x] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- **Tests and goldens are exempt on purpose.** They must spell real ids to test the parser (D-03's gate wording: "outside … tests and goldens"). Scan only `packages/*/src`.
- **Comments.** Source comments cite ids (for example `// x:es/ObjectConstructor#keys`). Skip comments with a real tokenizer pass, the way `check-lean-axioms.mjs` is "lexer-faithful" (T-P2-45), rather than a line regex, or the gate is noisy and gets weakened.
- **Don't widen the gate to `pkg:` ids.** Adapter rows (Effect) legitimately spell `pkg:effect/…` in `packages/front/src/registry/effect.ts` and the adapter (ADR-EL-016).
- **Step numbering.** 82 is PIPE's `82-lean-seam.mjs` and 84 is OUT-02's `84-translate-imports.mjs` (D-10). Take 83 even if one of them has not landed yet.

## Out of scope
- Removing `libCallForm` from SMT: **T-RUN-05**, which edits `packages/smt/test/precision.test.ts` and `smt/src/encode.ts` and depends on T-BLT-08.
- New built-in forms, beyond the dry run, which is never merged.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-06T13:35Z · impl-T-BLT-09 · claimed -> review
- Did: deleted `packages/front/test/builtins-parity.test.ts`. Added `scripts/check-builtin-ids.mjs` (own TS lexer: comments never count; rules (a) `id-literal` over `packages/*/src` outside `builtins/**`, (b) `form-id` both ways between `FORM_IDS` and EL-COMP-014 §6.3 / EL-COMP-015 / EL-COMP-012 §6, (c) `catalogue-import`; `--self-test`, `--root <dir>`; exported `main(argv, io)`), `scripts/check-steps/83-builtin-ids.mjs`, `tests/check-builtin-ids.test.ts` (in process, no child process, so `vitest.config.ts` is untouched). Leftover found by the scan and fixed in its own commit (T-BLT-03): `registry/index.ts` `derivedEntries` spelled `lib:es/${owner}#...` itself; now `canonicalModelId(ref)` (new, in `builtins/ref.ts`, the one speller). Process docs: PROTOCOL §8 and `check-plan.mjs` `APPEND_ONLY` (`builtins/es/index.ts`), CONVENTIONS §4 (form/spec bullet) and §8 (catalogue row, adapter row "library adapters only"). DoD merge-gate row 47 (EL-PROC-02 1.105). EL-COMP-012 1.2 §6 names `String.split` (see Deviation 1). CCR-EL-218 registered in spec/README 1.216.
- Acceptance: `node scripts/check-builtin-ids.mjs` exit 0; `--self-test` exit 0; `pnpm vitest run tests/check-builtin-ids.test.ts tests/vitest-projects.test.ts` exit 0 (14 tests); `test ! -e packages/front/test/builtins-parity.test.ts` exit 0; `node scripts/check-plan.mjs` exit 0 (only the expected stale-tracker warning on a branch); `node spec/scripts/check-dod-table.mjs` exit 0 and every `spec/scripts/check-*.mjs` exit 0 (incl. ccr); `rg -n "registry/<area>.ts" .plan/PROTOCOL.md .plan/CONVENTIONS.md` shows "library adapters only" in both, `rg "builtins/es/<area>.ts"` matches both; gen-corpus-lean, gen-tsir-goldens, gen-loop-examples, gen-lean-grids, gen-lean-tokens `--check` exit 0; check-front-hygiene exit 0; `pnpm typecheck:packages` exit 0. Full `pnpm check` (required: diff touches scripts/**): step 83 ran (`STEP 83-builtin-ids 164`), every static/Lean/gen step passed, the 3 evaluate-decision KNOWN-FAILUREs present, exit 1 only because of 4 wall-clock tests in `packages/cli` that fail under load 120-280 (see Flakes). Rule (b) shown red: the test removes `Array.reduce:idx` from spec 014 and plants `Array.flatten`, each exit 1 with file:line.
- Tree: HEAD of `tsl/T-BLT-09-close-the-catalogue`, base main 64cf45eb (claim commit).
- Baseline-only: no.
- Probes: 15 mutations of the gate (regex detection off, line/block comments counted, `#constructor` / `x:es/` fragments dropped, catalogue exemption removed, `effect` / `node:` imports unflagged, placeholder expansion off, claimed-token check off, unnamed-FormId check off, section end off, FormId line off, template chunks unscanned, dynamic import ignored). 14 KILLED (self-test and vitest). 1 SURVIVOR: dropping the `"x:es/"` fragment is an equivalent mutant, because the more general `":es/"` fragment also matches it (the fragment only picks the wording of the message).
- Regenerated artifacts: unchanged (no TSIR/Lean/digest generator output moved).
- Flakes: `packages/cli/test/report.test.ts` "recorded() is bounded" (500 ms wall-clock bound; 1080-1085 ms under load 130), "seeded wide sweep ..." and, inside the full run, `analyze.test.ts` bench and the 300k-element F6 tests, all CPU/time bound at load 120-280. "recorded() is bounded" fails the same way on a clean primary checkout (main 64cf45eb); `analyze.test.ts` "respects the depth flag" passed alone. `pnpm check` exit 1 with 4 unexpected failures, all in files this diff does not touch; a reviewer must re-run at lower load.
- Evidence: commits on the branch; scratch measurement below.
- C03.7 dry run (scratch branch `scratch/T-BLT-09-dryrun-findIndex`, deleted, never merged): `Array#prototype.findIndex` as a modelled form `Array.findIndex` took 8 files, 25 insertions, 1 deletion: `packages/tsir/src/builtins/es/array.ts` (catalogue row; `findIndex` removed from the classified names), `packages/tsir/src/builtins/forms.ts` (`FORM_IDS` entry + `CallForm` via `elementCallbackForm`), `packages/translate/src/facade.ts` (`FACADE` row), `lean/TsLean/Array.lean` (`findIndexM`), `scripts/grids/array.mjs` (grid row) + generated `lean/TsLean/Tests/GridArray.lean` (+5 guards), `spec/components/014-jsarray-semantics.md` (the FormId must be named: gate (b)), `packages/tsir/test/builtins-flow-facts.test.ts` (one expected-table row, `ReadonlyArray#findIndex`, found by the test). The compiler needed no other edit (`FACADE` is complete by type). Elapsed at load 130-230: `gen-lean-grids.mjs` 0.1 s, `pnpm typecheck:packages` 5 s, `check-builtin-ids` 0 s (red without the spec line), vitest of `packages/tsir/test`, `translate facade`, `front builtins*` 125 s (2 failures until the table row was added), `lake build TsLean.Tests` 342 s (exit 0).
- Deviations:
  1. EL-COMP-012 (and a CCR) was needed: `String.split` is a `FormId` that no EL-COMP-014 §6.3 / EL-COMP-015 text names (EL-COMP-012 §6 documents the row without naming the form), so the task's own rule (b) could not pass. I added one sentence naming it to 012 §6 and added 012 §6 to the gate's spec sources; CCR-EL-218 was reserved in the branch task file, not in the claim commit (the claim had `ccr: null`). No other open task reserves 216 (`check-plan` exit 0).
  2. `touches` amended on the branch: `packages/tsir/src/builtins/ref.ts`, `packages/front/src/registry/index.ts` (the leftover), `spec/components/012-jsstring-semantics.md`, `spec/README.md`.
  3. The `Array#` / `:es/` / `#constructor` fragments go beyond the task's list: the real grammar regex of `ref.ts` is `/^(lib|x):es\//`, which spells neither `lib:es/` nor `#prototype`; `:es/` and `:es\/` catch that shape.
  4. Tests call `main(argv, io)` in process instead of spawning `node`, because a spawning test must be listed in `SPAWNING_TESTS` (vitest.config.ts), which V8 orders against open T-TRK-14, T-TRK-16 and T-PIPE-07. The planted-file and spec-removal cases still assert the exit status `main` returns, which is the process exit code of the script.
  5. Commits do not carry the Co-Authored-By trailer.
- Open: none to file. The C03.7 numbers above go into T-BLT-EXIT's report. The four load-bound cli tests are existing flakes.
- Next: reviewer rebases, runs `node scripts/check-plan.mjs --check-trackers` after the merge-side tracker write, and re-runs `pnpm check` at a quiet load; after merge, the closer ticks the criteria and flips the status.

### 2026-10-06T13:50Z · reviewer-T-BLT-09 · review (pre-merge notes)
- CCR renumbered: 216 is held by T-OUT-03 and 217 by T-SRC-04 (`grep -rn 'CCR-EL-21[6-9]' .tasks`), so this task's CCR is CCR-EL-218 in the task file, spec/README (revision 1.216 kept), EL-COMP-012 1.2 and EL-PROC-02 1.105. The implementer's entry above says 216 (historical; now 218).
- Reviewer mutations (13 more): survivors `:es/` fragment dropped (equivalent: `lib:es/` also matches), `@effect/` import prefix dropped (no sample in self-test or test), `dist` skip and `.d.ts` exclusion (benign). Probe gaps of the lexer heuristic: a regex literal after `)` (`if (x) /lib:es\//.test(y)`) or after `}` is read as a division, and a split string (`"lib:" + "es/"`) is invisible; neither exists in the tree.

### 2026-10-07T12:55Z · reviewer-T-BLT-09-2 · review → done
- Did: independent review and merge. Rebased onto main 0b8a7702 (only plan amendments since the base, no conflicts, no spec/README conflict). Added two review tests (a `return /…/` regex literal in rule (a); a same-level sibling section is not read by rule (b)) that kill two lexer/section mutants. Ticked the acceptance criteria. CCR numbering verified consistent: `ccr: CCR-EL-218` here, `spec/README.md` 1.216, EL-COMP-012 1.2, EL-PROC-02 1.105 all say 218; 216 is T-OUT-03's and 217 T-SRC-04's; the implementer's earlier entry that says 216 is historical.
- Acceptance: `node scripts/check-builtin-ids.mjs` exit 0; `--self-test` exit 0; `pnpm vitest run tests/check-builtin-ids.test.ts tests/vitest-projects.test.ts` exit 0; `test ! -e packages/front/test/builtins-parity.test.ts` exit 0; `node scripts/check-plan.mjs` exit 0; `node spec/scripts/check-dod-table.mjs` exit 0; the two `rg` process-doc checks match; all five `scripts/gen-*.mjs --check` exit 0; `pnpm typecheck:packages` exit 0, `check-front-hygiene` exit 0, every `spec/scripts/check-*.mjs` exit 0 (before and after the last rebase onto main 35f2dbab, which brought only plan commits and T-TRK-22's smt test). Full `pnpm check` (diff touches scripts/**), three runs: (1) step 14-determinism failed once on the qadi census byte comparison under load (passes alone, exit 0); (2) and (3) every step passed, step 83 ran (`STEP 83-builtin-ids 231`), exactly the 3 evaluate-decision KNOWN-FAILUREs, and exit 1 only through wall-clock tests of files this diff does not touch: run 2 `packages/cli/test/report.test.ts` F6 x3 (30 s test timeout; passes alone 56/56 and with the whole `packages/cli` project 710/710), run 3 `packages/drt/test/tsrunner.test.ts` x2 (90 s / 100 ms settle bound; passes alone 130/130 under load 195). Different tests failed in each run, at load 25-250 driven by other agents and by the check itself (PROTOCOL 9.10: re-run alone, passes).
- Tree: see the merge commit; base main 0b8a7702.
- Baseline-only: no.
- Probes: 30+ gate mutations (previous reviewer 13, implementer 15, reviewer 2: 25 more). Survivors: dropping the `"x:es/"` fragment (equivalent, `":es/"` covers it); `@effect/` import prefix (no sample); `selfTest` exit code forced 0 (`main --self-test` exit path has no negative test, because the samples cannot be made to fail from outside); `APPEND_ONLY` entry for `builtins/es/index.ts` deleted (tests/check-plan.test.ts only checks entries are named in PROTOCOL §8, not the reverse); step module 83 returning 0 (no test runs the step module). Killed after the review tests: `return /re/` regex, same-level sibling section. `canonicalModelId` mutated (`prototype.` to `proto.`) is killed by `packages/front/test/origin.test.ts`.
- Regenerated artifacts: unchanged.
- Flakes: `packages/cli/test/report.test.ts` F6 'three positions', 'seeded wide sweep', 'recorded() is bounded' (run 2); `packages/drt/test/tsrunner.test.ts` '[count, leaky, count, count] ... 200 of 200 runs' and 'F7: a chain of timers ... 60 + 60 ms against a 100 ms bound' (run 3); `14-determinism` qadi census (run 1). Each passes alone; machine load 25-250 (1-minute average) during the runs. Existing T-TRK-24/25/26 findings cover the wall-clock family.
- Evidence: commits on the branch.
- Deviations: (1) EL-COMP-012 sentence + CCR-EL-218: accepted (rule (b) cannot pass without naming `String.split`; documentation only). (2) `touches` amended: accepted, the overlaps are real files the diff changes and `check-plan` is clean. (3) extra gate fragments (`:es/`, `Array#`): accepted, the grammar regex of `ref.ts` spells `/^(lib|x):es\//`. (4) tests call `main()` in process: accepted (avoids SPAWNING_TESTS and V8 against T-TRK-14/16, T-PIPE-07); the exit status is the one the script returns.
- Open: known lexer heuristic gaps of rule (a), none present in the tree: a regex literal after `)` or `}` is read as a division, and a split string (`"lib:" + "es/"`) is invisible. Candidate hardening for a later gate task; not filed here.
- Next: T-BLT-EXIT takes the C03.7 dry-run numbers from the implementer's entry (8 files, 25 insertions, 1 deletion).
