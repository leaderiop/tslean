---
id: T-SRC-EXIT
title: "Close SRC: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms"
phase: SRC
lane: process
status: done
owner: impl-T-SRC-EXIT
claimed_at: 2026-10-07T16:06Z
size: S
priority: normal
depends_on: [T-SRC-01, T-SRC-02, T-SRC-03, T-SRC-04, T-SRC-05]
human_gate: null
touches:
  - ".tasks/reports/SRC-exit.md"
  - ".plan/GLOSSARY.md"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-04, D-09, D-10]
findings: []
fulfils: []
relates: []
---

# T-SRC-EXIT — Close SRC: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms

## Goal
Every SRC task is done. D-09's Verification section for SRC is measured on `main`, and the deletion check proves with `rg` that the duplicated primitive sets, alias walkers and value-relation helpers are gone. Test replacement is verified: the new interface tests exist and the waste tests are deleted. The epic's domain terms are appended to `.plan/GLOSSARY.md`, and `.tasks/reports/SRC-exit.md` records every measurement. The task changes no code.

## Why
- D-01 §6 "Epic closing tasks" and §2 V5: an epic is closed only when its decision's Verification holds on `main`, not when its tasks are merged.
- D-09's Verification and D-10's Verification ("one alias resolver (`decls.ts`)") are the exit gate. Some of D-09's duplication checks span packages, and those copies were removed by VAL tasks (T-VAL-03/04/05), which are in this task's dependency closure through T-SRC-04 → T-BLT-08 → T-BLT-07 → T-FLOW-09 → T-VAL-04 and T-SRC-04 → … → T-CHK-06 → T-VAL-05. So the checks are meaningful here.

## Findings addressed
- None directly (EXIT task). It certifies that C11.1–C11.4 are closed and that C04.3's single-resolver half holds across packages.

## Decision
- **D-01 §6:** what an epic exit does.
- **D-09 "Verification"**, the SRC items: duplication, value sources, byte-identity after the behaviour-preserving tasks, and deltas after the widening one.
- **D-10 "Verification":** one alias resolver.

## Read first
- The handoff logs of T-SRC-01…04: baselines, parity divergences, the admitted set, and census and golden deltas.
- `.tasks/decisions/D-09-checker-adapter-and-value-sources.md`, "Verification".
- `.plan/templates/PHASE-EXIT-REPORT.md` (the report skeleton) and `.plan/GLOSSARY.md` (the row format `| **Term** | Plain words | Precise meaning |`, alphabetical).

## Deliverables
- **`.tasks/reports/SRC-exit.md`**, with sections:
  1. Gate results: each check below, with its command and output.
  2. Tasks: id, merge commit, and the one-line outcome of each.
  3. Deletion check.
  4. Test replacement.
  5. Admitted shapes: T-SRC-04's list, with each shape's Node-vs-Lean and DRT evidence.
  6. Honest residuals.
- **`.plan/GLOSSARY.md`**, four rows appended in alphabetical position:
  - **Declaration lens** — "the one place that looks up a type name" / `@ts-lean/tsir` `decls.ts`: alias chains of any length, cycles named, `TypeTable`.
  - **Fresh storage** — "a value nobody else can hold yet" / `isFreshStorage`: it allocates, or every identity source is fresh.
  - **Uniquely owned** — "fresh, and holding nothing shared" / `isUniquelyOwned`: R-UniqueParam's fresh case.
  - **Value source** — "where an expression's value comes from" / `value-sources.ts` `ValueSource`: `is`/`part`/`view`/`held`/`local`/`captured`/`opaque`, with `retyped` marking a cast.

## Interface
None.

## Instructions
1. Claim, and work in a worktree of `main` with every SRC task merged.
2. Run each gate check below, and paste the command and its output into the report.
3. Run the deletion check, and verify each "Tests replaced" item of T-SRC-01…04 against `main` (`git log --stat` of each merge).
4. Append the glossary rows, write the report, run `pnpm check` and hand off.

## Tests replaced (deleted / moved)
- **New at the interface:** none. This task verifies that the epic's interface tests exist: `packages/tsir/test/decls.test.ts`, `packages/front/test/value-sources.test.ts`, `packages/translate/test/fresh-shapes.test.ts`, and the "admits …" outcome tests.
- **Deleted:** none here. This task verifies that `receiver-mutation.test.ts`'s direct `isFreshTemporary` checks are gone (T-SRC-04).

## Acceptance criteria
- [x] One primitive-kind set in the repository: `rg -lU 'new Set(<[^>]*>)?\(\[\s*"num",\s*"bigint",\s*"str",\s*"bool"' packages/*/src` → exactly one file, `packages/tsir/src/decls.ts`. (`schema.ts`'s kind list is a schema, not a set, and does not match.)
- [x] One alias resolver:
  - `rg -nE '^(export )?(function|const) (unaliased|recordOf|recordsOf|resolveDecl|resolveAlias|resolveType)\b' packages/*/src` → definitions only in `packages/tsir/src/decls.ts`;
  - no alias walk with a depth cut-off survives: every `depth > 16` left in `packages/*/src` is a type-*relation* or mapper depth bound (on 87316129: `exact.ts` `keysWithin`, `missingOnWidening`, `nonRecordFlow`, and `types.ts` `mapSchemaTypeText` for TSL-E118), never an alias lookup. List each remaining hit with its function in the report.
- [x] Value sources are total: `packages/front/test/value-sources.test.ts` has an entry for each of the 22 `TsirExpr` kinds (state the count), and `pnpm vitest run packages/front/test/value-sources.test.ts packages/tsir/test/decls.test.ts packages/translate/test/fresh-shapes.test.ts` → all pass.
- [x] Deletion check (no match, exit 1, since T-SRC-05 reworded the one comment hit the first measurement found: report section 3): `rg -n "\b(valueFlow|contentsOf|liveViewRoot|resultSharesReceiverSlots|isAllocation|isFreshTemporary|isFreshAllocation|holdsSharedValue|chainsFresh|PRIMITIVE_RESULT|PRIMITIVE_TYPES|PRIMITIVE_TYPE_KINDS)\b" packages/front/src packages/front/test` → no match.
- [x] Byte-identity held for the preserving tasks, and every delta is backed:
  - T-SRC-02 and T-SRC-03 handoffs record `--check` results and the census `cmp` (quote them);
  - T-SRC-04's handoff lists every census and golden delta as an admitted shape, with a Node-vs-Lean row and the DRT run;
  - no newly refused declaration is unexplained.
- [x] `pnpm ts-lean drt --profile pr` → exit 0 on `main`.
- [x] The four glossary rows are present: `rg -n "^\| \*\*(Declaration lens|Fresh storage|Uniquely owned|Value source)\*\*" .plan/GLOSSARY.md` → 4 matches.
- [x] `.tasks/reports/SRC-exit.md` exists with the six sections.
- [x] `pnpm check` exits 0.
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- A duplication `rg` that still hits in a non-front package means a VAL/RUN/CLAIM migration missed a copy. Record it as a residual naming the owning task, and file a finding (FINDINGS.md, next C11/C04 id). Do not fix code in an EXIT task.

## Out of scope
- Any code change: a failed gate reopens the owning task (PROTOCOL §9 "changes requested") or becomes a new finding.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-07T17:55Z · impl-T-SRC-EXIT · claimed → review
- Did: measured the SRC exit gate on a tree whose code equals `main` at `53fc7d46`; wrote `.tasks/reports/SRC-exit.md` (the six sections plus a glossary note); appended four rows to `.plan/GLOSSARY.md` (Declaration lens, Fresh storage, Uniquely owned, Value source, alphabetical). No code changed. Worktree `../tsl-T-SRC-EXIT`, branch `tsl/T-SRC-EXIT-src-exit`; `rg -n -e` used for the task's `rg -nE` patterns (`-E` is `--encoding` in ripgrep 15.1.0).
- Acceptance (exit codes unpiped, `TMPDIR=$PWD/.tmp`):
  - primitive set: `rg -lU 'new Set(<[^>]*>)?\(\[\s*"num",\s*"bigint",\s*"str",\s*"bool"' packages/*/src` exit 0, exactly `packages/tsir/src/decls.ts`.
  - resolver: `rg -n -e '^(export )?(function|const) (unaliased|recordOf|recordsOf|resolveDecl|resolveAlias|resolveType)\b' packages/*/src` exit 0, definitions only in `decls.ts`; `rg -n 'depth\s*>\s*16' packages/*/src` exit 0, four hits, all relation or mapper bounds (`types.ts` `mapSchemaTypeText`, `exact.ts` `keysWithin`, `missingOnWidening`, `nonRecordFlow`).
  - value sources total: 22 `TsirExpr` kinds, 22 table keys in `value-sources.test.ts`; `pnpm vitest run packages/front/test/value-sources.test.ts packages/tsir/test/decls.test.ts packages/translate/test/fresh-shapes.test.ts` exit 0, 179 passed (151 + 21 + 7).
  - deletion: `rg -n "\b(valueFlow|contentsOf|...|PRIMITIVE_TYPE_KINDS)\b" packages/front/src packages/front/test` exit 0 with ONE hit, a comment (`value-sources.ts:118`, names `valueFlow`); no definition, no use, no test. Broader sweep: `PRIMITIVE_RESULT` in `tsir/src/builtins/catalogue.ts` (a different map), the CCR-EL-217 rows of spec 007 and README, two translate-test comments. `kept conservative until T-SRC-04` exit 1. A planted-violation control was caught by the three patterns.
  - byte-identity: `gen-tsir-goldens --check` exit 0 (48), `gen-corpus-lean --check` exit 0 (129), `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` `--check` exit 0; census, same live qadi (`5ab2cc1`, dirty-state fingerprint identical before/between/after): clean main worktree vs branch `cmp` exit 0; detached worktree at `53f3c47d^` (before T-SRC-04's code) vs main `cmp` exit 0, so T-SRC-04 moved no census row; T-SRC-02/03/04 handoff quotes in report 1.4; one golden delta (`apps__predicate-tree`, `evalTree` ownedLocals) backed by the admitted shape and DRT `evalTree` 191/200 pr, 11 475/12 049 nightly ok, 0 divergences; no newly refused declaration.
  - `pnpm ts-lean drt --profile pr` exit 0 (86 functions, 16 603 cases, divergences 0, flaky 0, harness 0); `--profile nightly` run last, exit 0 (1 000 070 cases, divergences 0); tracked DRT reports unchanged.
  - glossary: `rg -n "^\| \*\*(Declaration lens|Fresh storage|Uniquely owned|Value source)\*\*" .plan/GLOSSARY.md` exit 0, 4 matches.
  - report: `.tasks/reports/SRC-exit.md` exists with sections 1 to 6.
  - `pnpm check` exit 0 ("run-check: all steps passed", 26 min, started at load 47): Test Files 1 failed | 254 passed, Tests 3 failed | 8620 passed, exactly the 3 KNOWN-FAILURE evaluate-decision lines; no tracked file modified.
  - cheap gate: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (463 tasks valid; trackers regenerate on `main` at merge, never on the branch).
- Tree: see the commit this entry lands in; base `53fc7d46` (claim commit).
- Baseline-only: no (full `pnpm check` exit 0).
- Probes: no new code or test, so no mutation of this diff; the gate's own greps were exercised with one planted-violation file (all three patterns hit it, file removed).
- Regenerated artifacts: unchanged (every generator `--check` exit 0; the census and DRT outputs the runs rewrote were restored or identical, none staged).
- Flakes: none (no rerun was needed).
- Evidence: `.tasks/reports/SRC-exit.md`; logs in the worktree `.tmp/` (not committed). Wrote under `../qadi`: only `node_modules/.cache/tsl-census/*.ts.json` (known T-TRK-16).
- Deviations: (1) the deletion `rg` has one literal hit, a comment; ticked as met in intent, and listed (report 3, R4) for the reviewer to accept or send back; (2) the task's `rg -nE` is `rg -n -e`; (3) the report carries the D-09 literal grep (`"num", "bigint", "str", "bool"` also matches `schema.ts:89`, a schema) and the informational CHK counts (`as unknown as` 244 lines outside `tsapi`: T-CHK-EXIT's, not SRC's); (4) a transient deletion of a tracked task file in the primary checkout (another agent's T-TRK-30 claim in flight) was seen before the claim and had resolved itself; I touched nothing.
- Open: **R1 and R2 need filing** (a separate filer on `main`): `front/src/lower/expr.ts` `declaredHolder` and `primitiveDeclaration` are a hand-written alias lookup outside `decls.ts` (D-10 "one alias resolver" is not literally true in the front), and `front/src/specs.ts` `renderWrapperType` walks aliases with a `depth > 8` cut-off (a chain of 9 aliases renders `unknown` in the spec wrapper). Neither is matched by the task's patterns, so the acceptance passes; one behaviour-preserving task (lens call plus bounded nesting only) would close both and R4's comment. Other residuals (R5 to R9) are decisions or owned by T-TRK-16, T-TRK-29, T-CHK-EXIT. If the reviewer judges R1/R2 must close before SRC does, send this task back and make the filed task its dependency.
- Next: reviewer re-runs the greps, the census `cmp` (clean main worktree back to back, qadi fingerprint) and the interface tests; merge regenerates both trackers; remove the worktrees `../tsl-T-SRC-EXIT`, `../tsl-T-SRC-EXIT-main`, `../tsl-T-SRC-EXIT-pre` after landing.

### 2026-10-08T09:10Z · closer-T-SRC-EXIT · review → done (APPROVED, merged; timestamp on the local clock, as the neighbouring entries)
- Did: independent closer (not the implementer). Rebased `tsl/T-SRC-EXIT-src-exit` twice (onto `4934d283` after T-SRC-05, then onto `a9b7910f` after T-TRK-32 landed; no conflict; the diff stays the report, the glossary and this task file, no tracker, no code). Refreshed `.tasks/reports/SRC-exit.md` and re-ran every exit-gate measurement for real on the rebased tree: R1 (`declaredHolder` / `primitiveDeclaration`) closed by T-SRC-05; R2 closed (the alias half of `renderWrapperType` was never reachable from TypeScript input: aliases are transparent, 0 alias declarations in the 48 goldens and in the 581 declarations of 155 modules of the 53 extracted projects, re-counted here by a throwaway `extractProgram` probe; the nesting half, `depth > 8`, was reachable from source and is closed: nesting bound 64, work budget 10 000 including the lens's alias hops, text cap 1 MiB); R4 closed (comment reworded, the deletion `rg` is empty). Corrected one error of the first draft (the old `LIVE_VIEW_*` tables are catalogue rows, not `VIEW_*` in `value-sources.ts`). Added the T-SRC-05 row to report section 2, the `alias-chains.test.ts` count to section 4, the full ten-hit `depth` table to section 1.2. Ticked only what I reproduced; changed the deletion-check line of the acceptance to "no match".
- Acceptance (real exit codes, `TMPDIR=$PWD/.tmp`, tree = `a9b7910f` code):
  - primitive set `rg -lU ...` exit 0, only `packages/tsir/src/decls.ts`; resolver definitions `rg -n -e ...` exit 0, 4 hits all `decls.ts`; `depth > 16` exit 0, 4 hits (`types.ts:2333` `mapSchemaTypeText`, `exact.ts:223` `keysWithin`, `:537` `missingOnWidening`, `:676` `nonRecordFlow`), wider `depth\s*(>|>=)\s*[0-9]+` 10 hits all classified in report 1.2 (drt 64 x4, `local.ts:646` place depth, `exact.ts:743` `describeType`), `specs.ts` absent; `while (... .k === "ref")` exit 1; `seen` in `lower/expr.ts` exit 1.
  - value sources total: 22 `TsirExpr` kinds in `schema.ts`, 22 keys in the `value-sources.test.ts` table, none missing or extra (script), 42 `name:` cases; `pnpm vitest run` of `value-sources`, `decls`, `fresh-shapes`, `alias-chains` exit 0, 4 files, 196 tests (151 + 21 + 7 + 17); the three task files alone 179.
  - 'admits' tests: `-t admits` over `ownership-local`, `receiver-mutation`, `ownership-params`, `value-sources` exit 0, 19 passed (9 + 4 + 6).
  - deletion `rg` over `packages/front/src packages/front/test` exit 1, NO match (the wide sweep: 6 hits, all explained in report 3); `isFreshTemporary` over front tests exit 1; planted-violation control: all three patterns hit a scratch file (removed).
  - `gen-tsir-goldens --check` 0 (48), `gen-corpus-lean --check` 0 (129), `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` `--check` 0; `git status` clean of tracked changes.
  - DRT `pnpm ts-lean drt --profile pr` exit 0 (86 functions, 16 603 cases, divergences 0, flaky 0, harness 0); census and the interface tests in between; `--profile nightly` run LAST exit 0 (1 000 070 cases, divergences 0, 56 s); tracked DRT reports unchanged after (`divergences.json` back to `nightly`). `evalTree`: 200 cases pr (191 ok), 12 049 nightly (11 475 ok), 0 divergences.
  - census: branch worktree then a clean detached `main` worktree (`a9b7910f`) back to back, `node scripts/tsl-census.mjs` each exit 0, `cmp` of the two `qadi.json` exit 0 (sha256 `c52f25ae...`; 70 modules, 972 declarations, 47 extracted, 675 refused, 0 panics); `../qadi` fingerprinted before, between, after the pair and after the full check: `a607c40`, empty tracked diff, untracked hash `1ca98398f8c2`, status hash `4e1406419132`, identical every time. Nothing census-related committed (`qadi.json` restored with `git checkout --`).
  - glossary `rg` exit 0, 4 matches; `node scripts/check-plan.mjs` exit 0 (470 tasks valid) before the merge, trackers stale on the branch by design.
  - `pnpm check` ONE full run on the final tree (report + glossary + this file; a1390a5d, then the handoff text and the status line only), exit 0, "run-check: all steps passed", 90 steps, 259 test files and 8 821 tests, exactly 3 KNOWN-FAILURE lines (the evaluate-decision differential), no timeout, no flake, no rerun, about 29 min (start 08:38 at load 75, 119 at 08:48, 42 at the end; the load was 28 at 08:37 and had risen by the start: not < 50 at the start, run anyway as asked). `git status` after: no tracked file modified.
- Tree: base `a9b7910f`; the commit this entry lands in.
- Baseline-only: no (full `pnpm check` exit 0).
- Probes: the diff is documentation, so no mutation of it. Independent mutation of T-SRC-05's final code against `alias-chains.test.ts` (7 mutants, all KILLED): nesting bound 64 to 8 (4 tests), alias follow counted as depth (`only structural nesting is bounded`), `primitiveDeclaration` treating a record as primitive (3), an unresolved ref as primitive (`primitiveDeclaration follows alias chains`, `lens parity`), the option `while` as `if` (`peels every option level`), `declaredHolder` dropping the enum holder (2), the text cap removed (`the rendered text is bounded in size`, `the text cap is a total`). Independent re-count of alias declarations over the 53 projects: 0.
- Regenerated artifacts: unchanged (all generator checks 0; census and DRT outputs restored, none staged).
- Flakes: none.
- Evidence: `.tasks/reports/SRC-exit.md`; logs in the worktree `.tmp/` (not committed). Wrote under `../qadi`: only `node_modules/.cache/tsl-census/*.ts.json` (70 files rewritten by the census runs and the check's census e2e step; known T-TRK-16); no other `../qadi` file is newer than my first command.
- Deviations: (1) `rg -n -e` for the task's `-nE` (ripgrep 15.1.0); (2) the full check started above load 50 (see above), no load-only timeout occurred, so §11.10 was not needed; (3) the pre-SRC-04 vs main census comparison of the first measurement was not repeated (it needs a historical tree on a qadi state that no longer exists); it is quoted from 2026-10-07 and T-SRC-05's census is quoted from its review.
- Exit criteria: every exit criterion of the task is met; none is owned by another open task. Residuals still open (report 6): R3 and R5-R7 decisions with no task; R8 T-TRK-29 and T-TRK-16; R9 T-CHK-EXIT. SRC findings C11.1-C11.7 and C04.3's single-resolver half are `closed` in the tracker.
- Open: none to file. Merged under the §9 snippet (primary checkout, lock owner file, `--write`, both trackers by path, `--check-trackers`); worktree `../tsl-T-SRC-EXIT` and branch removed (`../tsl-T-SRC-EXIT-main` already removed).
