---
id: T-P6-02
title: "Generality census and construct-gap ranking"
phase: P6
lane: front
status: done
owner: wf9-impl-T-P6-02
claimed_at: 2026-11-30T04:55:35Z
size: M
priority: normal
depends_on: [T-P6-01, T-P2-12]
human_gate: null
touches:
  - "scripts/tsl-census.mjs"
  - "scripts/tsl-census-generality.mjs"
  - "scripts/lib/census-generality.mjs"
  - "tests/census-generality.test.ts"
  - ".reports/tsl/census/generality/**"
  - ".plan/phases/P6-generality/tasks/*"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
---

# T-P6-02 — Generality census and construct-gap ranking

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-01](T-P6-01-generality-select.md), [T-P2-12](../../P2-translator/tasks/T-P2-12-census-e2e-bdd.md)
> **Unblocks:** [T-P6-03a](T-P6-03a-generality-proofs-a.md), [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-03c](T-P6-03c-generality-proofs-c.md)

## Goal

`tsl-census.mjs --corpus generality` reports per-library extraction/translation rates and a ranking of refusal codes. The top-10 **construct** gaps each become a new, properly specified task in this phase (next free ids, from T-P6-04 upward).

## Why

Data-driven prioritization replaces guesswork. The ranking shows which language constructs matter across real code (the P6 exit needs TSL-C3 ≥ 60 %).

## Read first

- the census outputs
- [CONVENTIONS §5 codes](../../../CONVENTIONS.md)

## Deliverables

- the census report
- new task files for the top gaps (next free ids, full template)

## Instructions

1. Group refusals by code, then by construct. An idiom-shaped gap (one library's pattern) is **not** a task, per ADR-EL-001.
2. Append every new gap-task id to T-P6-EXIT's `depends_on` in the same commit.

## Acceptance criteria

- [x] the report exists and is deterministic
- [x] the new tasks pass `check-plan.mjs`
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied (baseline-only: see the handoff)

## Pitfalls

- —

## Out of scope

- Implementing the gaps (the new tasks)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-11-30T06:10Z · wf9-impl-T-P6-02 · in-progress → review
- Did: `node scripts/tsl-census.mjs --corpus generality [--check]` (the old "not vendored yet" skip is replaced by a 6-line dispatch in `scripts/tsl-census.mjs`; the qadi path is untouched). The runner `scripts/tsl-census-generality.mjs` takes each `fixtures/generality/<lib>@<sha>/tsconfig.ts-lean.json` (T-P6-01's gate config, never the upstream tsconfig), runs the real CLI `ts-lean extract --json --out <mkdtemp>` in its own process (a crash or exit 2 degrades that library's row to a stable `problem`), reads the TSIR back through the strict decoder and translates it as one program (`leanCorpusTranslation`, what `ts-lean translate` runs; no Lean build). The pure half `scripts/lib/census-generality.mjs` (unit-tested, no I/O) computes per-library extraction (TSL-C3 = extracted / declaration outcomes, the qadi census definition) and translation rates, the refusal-code ranking, and the construct-gap ranking: every error diagnostic is attributed to the innermost refused declaration holding it, grouped by code then by construct (`constructOf`: the detail after the code's title, cut at its explanation, program names / decl ids / union member types replaced by placeholders, built-in names such as `parseInt`, `new RegExp`, `Map#clear` kept), and classed `construct` (>= 2 libraries), `idiom` (one library: ADR-EL-001, not a task) or `consequence` (TSL-E217, TSL-E507, TSL-E244, TSL-E213 on a program name: another declaration's refusal). Output: `.reports/tsl/census/generality/census.json` (canonical, no clock, no absolute path) and `report.md` (rendered from the JSON alone).
- Result: TSL-C3 = 19/617 = 3.08 % (compare-versions 1/21, luxon 13/292, zod 5/304); values translated 17/19 (luxon 2 refused, TSL-E502 + its TSL-E507 consequence); types 4/16.
- Filed (Instructions 1–2): only **9** groups are construct-shaped, so 9 tasks, not 10: T-P6-04 (#1 TSL-E100 `any`, 162 decls), T-P6-05 (#2 TSL-E107 class types, 66), T-P6-06 (#3 TSL-E121 heritage, 50), T-P6-07 (#4 TSL-E208 regex literal, 25, all 3 libs), T-P6-08 (#5 TSL-E103 primitive unions, 17), T-P6-09 (#6 TSL-E121 other class members, 13), T-P6-10 (#7 TSL-E231 module-level `let`, 9), T-P6-11 (#8 `new RegExp`, 2; depends on T-P6-07), T-P6-12 (#9 global `parseInt`, 2). Each: full template, `depends_on: [T-P6-02]`, touches incl. `.reports/tsl/census/generality/**`, acceptance = census regenerated + `--check` + `pnpm check`. T-P6-EXIT `depends_on` gains all nine in the same commit (3b11beb6).
- Acceptance:
  - report exists, deterministic: two runs → identical sha256 (census.json b125…/report.md a80b… at fb2158f4; re-verified after 3b11beb6); `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; after appending a byte to report.md → exit 1 naming the stale file; the unit test feeds shuffled libraries/outcomes/diagnostics/translation and gets byte-identical JSON and Markdown.
  - new tasks pass check-plan: `node scripts/check-plan.mjs` → exit 0, "540 tasks valid" (2 warnings: both trackers stale, by design on a branch).
  - `pnpm check` (detached, full): exit 1, and the ONLY failures are the 3 KNOWN-FAILURE `evaluate-decision.differential` tests plus `packages/translate/test/scale-translate.test.ts > … > 5,000 methods of one class` ("ratio 3.39 under 3", a timing assertion; load average 40.3 / 59.8 / 55.9 at the end of the run). Re-run alone (§11.10): `pnpm vitest run packages/translate/test/scale-translate.test.ts` → 5/5 passed, load 39.8 → 42.1. All 90 steps ran (STEP-SUMMARY), every non-vitest step ok. **baseline-only: yes** (3 known + 1 load flake that passes alone).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-extract-callers.mjs` → ok (the runner calls the CLI, not `extractProgram`); `pnpm vitest run tests/census-generality.test.ts tests/vitest-projects.test.ts` → 13 + 7 passed (the new test is Lean-free and spawn-free: unit project, no vitest.config edit). No TSIR/Lean/digest generator input changes (no `packages/**` edit), so no other `--check` applies.
- Mutations (tests/census-generality.test.ts, each restored, `cmp` clean): CONSTRUCT_MIN_LIBRARIES 2→1 killed (2); dropped the library sort killed (3); TSL-E244/E213 consequence rule inverted killed (1); built-in member `X#y` kept → replaced killed (1); NOT_NAMES stoplist dropped killed (1); innermost-span attribution → last match: SURVIVED first, then killed after adding the nested-span test with the inner declaration listed first.
- Scope (§6.3): touches amended with `scripts/tsl-census-generality.mjs`, `scripts/lib/census-generality.mjs`, `tests/census-generality.test.ts` (no in-flight overlap; only todo T-P7-03 lists `tests/**`). The split keeps the `scripts/tsl-census.mjs` diff to 10 lines because T-TRK-16 and T-TRK-29 (todo) rewrite that file. Claim commit (f6e18fd7) added T-P6-02 to T-TRK-29's `depends_on`: check-plan refused the claim with D-01 V10 (T-TRK-29 touches `scripts/tsl-census.mjs`), and T-TRK-29's own text asks for the edge when check-plan names an overlap on claim day (it already waited transitively through T-TRK-16). `git diff --stat main...HEAD` → 17 files, all inside touches; no tracker edit on the branch (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty). No spec/ change, no CCR.
- Deviations for the reviewer: (1) 9 tasks instead of "top-10": the tenth construct-shaped group does not exist under the rule; padding with an idiom would contradict Instruction 1. (2) The idiom rule is the literal "one library's pattern" = seen in one library. It excludes real, large zod-only language gaps: TSL-E122 generic declarations (87 decls), TSL-E103 untagged object unions (28), TSL-E105 conditional types (20), TSL-E111 (10). luxon is JavaScript and compare-versions has 245 LOC, so a type-level construct can only ever show up in zod. Reviewer/owner may prefer a different rule (e.g. by code family, or a size threshold); `CONSTRUCT_MIN_LIBRARIES` is one constant and the report lists every idiom group with its count. (3) The P6 README task table ("static") is outside touches and does not list T-P6-04…12; the tracker will after the merge.
- Open: (a) **ADR-EL-006 gap found**: luxon's gate config has `allowJs` + `checkJs: false`, so the checker checks none of its JavaScript; its 13 "extracted" declarations were never type-checked. T-P6-04 carries this (its Instruction 2), and TSL-C3 may go down when it lands. (b) The gate configs also omit `noUncheckedIndexedAccess`/`exactOptionalPropertyTypes`, which ADR-EL-006 names; the loader only refuses a missing `strict`. Not filed (it is T-P6-01's config and a loader policy question); noted for the owner. (c) No `pnpm check` gate checks the generality census for staleness; front-end changes will leave it stale until the next run. A check-step was out of touches; a follow-up can append `scripts/check-steps/NN-generality-census.mjs` (`--check`, ~5 s).
- Next: T-P6-04 … T-P6-12 are claimable after the merge; T-P6-03a/b/c can read `report.md`'s per-library rows.

### 2026-11-30T05:43Z · wf9-rev-T-P6-02 · review → in-progress (changes requested)
- Reviewed: `git diff main...HEAD` (17 files, all inside touches incl. the §6.3 amendment; tracker diff empty), PROTOCOL §7, ADR-EL-001, every deviation against reproduced evidence.
- Re-ran (clean branch, `TMPDIR=$PWD/.tmp`, load 48.9 / 57.2 / 55.5):
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (TSL-C3 19/617 = 3.08 %, 9 ranked construct gaps, as reported)
  - write mode twice → identical sha256 (census.json 67c92b0f…, report.md 9c90f859…), `git status` clean (matches the committed files); one byte appended to report.md → `--check` exit 1
  - `node scripts/check-plan.mjs` → exit 0, "540 tasks valid" (2 stale-tracker warnings, by design on a branch)
  - `pnpm vitest run tests/census-generality.test.ts` → 13 passed
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-extract-callers.mjs` → ok. Full `pnpm check` not run (§9 step 5 is for an approval only).
- Mutations (independent of the implementer's; each restored, `git status` clean): killed: innermost-span owner → largest span; TSL-E507 dropped from CONSEQUENCE_CODES; extraction-rate denominator → refused count; primitive union member → object; translation tally counts non-emitted; field-refusal unwrap dropped; TSL-E213 ambient → consequence; `v:` decl placeholder dropped. **Survived:** (M6) rank tie-break by library count removed; (M7) the idiom table dropped from report.md; (M8) non-error diagnostics counted as refusals (also survives the real `--check`: the corpus has no warnings); (M12) `summary.typeOnly` total forced to 0 (caught only by the real `--check`); (R1) runner `--check` forced to `return 0` (no test, and no check-step runs it).
- Probe: `CONSTRUCT_MIN_LIBRARIES = 1` (no library-count rule; consequences still excluded) → top 10 = E100 `any` 162, **E122 `<name> is generic` 87**, E107 class 66, E121 heritage 50, **E103 no common string-literal tag 28**, E208 regex literal 25, **E105 unresolved conditional type 20**, E103 primitive unions 17, E121 other class members 13, **E111 unresolved substitution or type parameter 10**. Filed T-P6-10 (9), T-P6-11 (2), T-P6-12 (2) fall out of it.
- Findings (changes requested):
  - [ ] **F1 (blocking): the idiom rule contradicts ADR-EL-001, so the top-10 deliverable is wrong.** ADR-EL-001 §Decision defines an idiom by its *implementation* (a recognizer matching one project's names, statement sequence or bespoke algorithm) and names "a TypeScript language construct, checker type shape" as the permitted growth. `CONSTRUCT_MIN_LIBRARIES = 2` instead labels checker type shapes "Idiom-shaped (one library; not a task, ADR-EL-001)" in report.md: generic declarations (TSL-E122, 87 decls, the 2nd-largest gap), untagged object unions (TSL-E103, 28), conditional types (TSL-E105, 20), unresolved type parameters (TSL-E111, 10), mapped types, indexed access, tuple rest, `never`. As the handoff itself says, the library count is confounded with this corpus: luxon is unchecked JavaScript and compare-versions is 245 LOC, so the rule *structurally* excludes every type-level construct. That is not "one library's pattern". Fix: class a group as an idiom only when its construct key is project-specific (a program name, a statement shape or a library API that survives placeholdering), never by library count alone. Library count can stay as a reported column and a tie-break. Then regenerate the census, file the real top 10 (rank 10 exists, so 10 tasks; this also resolves deviation 1), and make T-P6-EXIT `depends_on` match. Remove T-P6-10/11/12 (they are unmerged branch files) or justify keeping each one outside the top 10. While there: `new RegExp` (TSL-E205, construct, 2) and `callee RegExp names an ambient declaration` (TSL-E213, idiom, 5 in luxon) are the same built-in, the `RegExp` constructor, yet they land in opposite classes. Either merge them or explain the split in T-P6-07/T-P6-11.
  - [ ] **F2: test survivors M6, M7, M8, M12** in `tests/census-generality.test.ts`. Add cases that pin the library-count tie-break, the presence of all three gap tables in the rendered report, the exclusion of `warning`/`suggestion` diagnostics from the gap groups, and every `summary` total (`typeOnly`, `reexport`, `types.*`).
  - [ ] **F3: the `--check` path has no test (R1 survives) and no gate runs it.** Move the stale-file comparison into the pure module (e.g. `staleFiles(files, readFile)`) and unit-test it, so the `--check` exit code is guarded. The missing check-step is already noted in the handoff as a follow-up. That stays acceptable.
- Deviations judged: (1) 9 instead of 10: rejected, see F1. (2) Touches amendment (§6.3): accepted. The three new paths overlap no in-flight task, and the 10-line edit to `scripts/tsl-census.mjs` is the right call given T-TRK-16 and T-TRK-29. (3) T-TRK-29 `depends_on` edge in the claim commit f6e18fd7: accepted. It is a required V10 edge, and T-TRK-29's text asks for it. (4) P6 README static table not updated: accepted (outside touches, the tracker lists the tasks).
- baseline-only: n/a (no full run; changes requested).

### 2026-11-30T06:20Z · wf9-impl-T-P6-02 · in-progress → review
- Did (findings of wf9-rev-T-P6-02):
  - [x] **F1** (6bfafb69, 04f21ee0). `CONSTRUCT_MIN_LIBRARIES` is gone. A group is an `idiom` only when its construct key, after placeholdering, still names one of the program's own declarations. That is `projectNamesIn(construct, programNames(outcomes))`. It reads code slots only: backticked text, the name after `new`/`callee`/`identifier`/`class`/`type`/…, and the receiver of `X#y`. It never reads the key's English words, keywords or placeholders. The test for this declares zod-like names `literal`, `union`, `string`. The library count is now a reported `Libraries` column and the existing rank tie-break, never the class. `constructRule` in census.json and report.md states the rule. An idiom row lists the names it holds (`projectNames`). With this corpus the idiom class is empty ("None."): every key placeholders cleanly. The census is regenerated and its top 10 equals the reviewer's probe: E100 `any` 162, E122 generic 87, E107 class 66, E121 heritage 50, E103 no common tag 28, E208 regex literal 25, E105 conditional 20, E103 primitive unions 17, E121 class members 13, E111 type parameter 10.
    - Filed the real top 10. Kept T-P6-04 (#1), T-P6-05 (#2→#3), T-P6-06 (#3→#4), T-P6-07 (#4→#6), T-P6-08 (#5→#8) and T-P6-09 (#6→#9); their "Filed by" rank and ordinal were updated, and T-P6-08's out-of-scope now points to T-P6-14.
    - New: **T-P6-13** generic type declarations by named instantiation (#2; depends on T-P0-31, todo, which introduces instantiation-keyed declarations). **T-P6-14** unions discriminated by any common literal-typed property (#5). The zod unions are tagged by `code`, `status` and boolean `success`; the mapper tries only `_tag`/`kind`/`type`. **T-P6-15** conditional types (#7; depends on T-P6-13, since every row is conditional on an uninstantiated parameter of its own alias). **T-P6-16** type parameters in bodies (#10; depends on T-P6-13). T-P6-15 and T-P6-16 start by re-measuring after T-P6-13 and close with evidence if their group empties.
    - **Removed T-P6-10/11/12** (never on `main`). They are ranks 11 (E231 9), 20 (E205 `new RegExp` 2) and 21 (E213 `parseInt` 2), all below rank 10. They were removed rather than renumbered, so the new tasks take fresh ids T-P6-13…16 and no id is reused (PROTOCOL §2). T-P6-EXIT `depends_on` = 03a/b/c + 04…09 + 13…16, and its header line explains the gap.
    - **RegExp**: both spellings are now class `construct` (E213 *callee RegExp* rank 15, 5 luxon decls; E205 *new RegExp* rank 20, 2 decls). luxon calls bare `RegExp(…)` (`src/impl/regexParser.js:27,73,74`), so the callee resolves to the ambient declaration before the registry sees it. `new RegExp` reaches the constructor registry. T-P6-07's out-of-scope explains the split, and why 7 declarations combined stay below rank 10. A test pins both as constructs.
  - [x] **F2**. New tests: tie-break by library count over diagnostics and code (M6); the three gap sections with their rows, and the idiom table with a `(names …)` row (M7); warnings and suggestions excluded from gaps and `errorDiagnostics` (M8); every `summary` total by `toEqual` (`typeOnly`, `reexport`, `types.*`, `values.*`, rates) (M12).
  - [x] **F3**. `censusCheck(files, readFile) → {stale, exitCode}` is in the pure module, and the runner only prints and returns its `exitCode`. Unit tests cover fresh → 0, differing → 1, missing → 1.
- Mutations (`tests/census-generality.test.ts`, script outside the repo, each restored, `git status` clean): **all 15 killed**.
  - The reviewer's survivors: M6 (tie-break removed), M7 (idiom table dropped), M7b (consequence table dropped), M8 (warnings counted), M12 (`typeOnly` total), M12b (`reexport`), M12c (`types.refused`), R1 (`exitCode: 0`), R1b (only missing counts as stale).
  - The new rule: I1 (idiom never), I2 (library-count rule restored), I3 (English words after a keyword read as names; survived first, killed after adding the `type parameter`/`class member` case), I4 (member name of `X#y` read), I5 (re-export names kept), I6 (placeholders read).
- Acceptance:
  - `node scripts/tsl-census.mjs --corpus generality`, twice → identical sha256 (census.json a77e5ca9…, report.md 5b40656e…)
  - `--check` → exit 0; one byte appended to report.md → exit 1; census.json removed → exit 1
  - `node scripts/check-plan.mjs` → exit 0, "541 tasks valid" (2 stale-tracker warnings, by design on a branch)
  - `pnpm check` (full, detached, in this worktree, on 04f21ee0) → **exit 0**, "run-check: all steps passed", 90 steps. Vitest: 3 failed / 11741 passed; the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests. Load 43.6 / 40.6 / 43.0 mid-run, 35.9 / 40.0 / 42.4 at the end. **baseline-only: yes**.
- Cheap gates (load 30.5 / 36.4 / 44.6):
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"
  - `node scripts/check-extract-callers.mjs` → ok
  - `pnpm vitest run tests/census-generality.test.ts tests/vitest-projects.test.ts` → 23 + 7 = 30 passed (the I3 case is assertions added to an existing test, before this run)
  - no `packages/**` edit, so no TSIR/Lean/digest `--check` applies
- Scope: `git diff --name-only main...HEAD` → 20 paths, all inside touches (`.plan/phases/P6-generality/tasks/*` covers the new and removed task files). Tracker diff is empty. No spec/ change, no CCR.
- For the reviewer:
  - `main` moved since the branch base f6e18fd7 (68 files, now 58b1d274). None of them is a path of this diff; the only related ones are the T-TRK-29 and T-P0-64 task files.
  - A front-end change on `main` can move census counts. After the rebase, re-run `node scripts/tsl-census.mjs --corpus generality --check`, and regenerate if stale. No check-step covers it yet; the follow-up from the first handoff, item (c), stands.
- Open: items (a)–(c) of the first handoff stand: luxon `checkJs: false` (carried by T-P6-04), the strict flags ADR-EL-006 names, and the missing census check-step.

### 2026-11-30T07:55Z · wf9-rev-T-P6-02 · review → done (approved)
- Reviewed (second round): `git diff main...HEAD` (18 files, all inside touches; tracker diff empty), PROTOCOL §7, ADR-EL-001, the F1–F3 fixes and every deviation against reproduced evidence.
  - [x] F1: `CONSTRUCT_MIN_LIBRARIES` gone; `projectNamesIn` reads code slots only; the library count is a column and the rank tie-break. Reproduced top 10 = E100 162, E122 87, E107 66, E121 heritage 50, E103 no common tag 28, E208 25, E105 20, E103 primitive 17, E121 members 13, E111 10 (equals my first-round probe). T-P6-04…09 re-ranked, T-P6-13…16 filed with full template and sound dependencies (T-P6-13 → T-P0-31, which introduces instantiation-keyed generic interfaces; T-P6-15/16 → T-P6-13), T-P6-EXIT `depends_on` = the 3 proof tasks + exactly the ten. RegExp split explained in T-P6-07.
  - [x] F2, [x] F3: the requested tests exist; `censusCheck` is pure and unit-tested.
- Deviations judged: (1) T-P6-10…12 deleted, new ids T-P6-13…16: accepted (never on `main`; fresh ids avoid ambiguity with this log's earlier references; the gap is explained in T-P6-EXIT). (2) T-P6-13 edge to T-P0-31: accepted. (3) No touches amendment needed: confirmed. (4) Not rebased by the implementer: I rebased (below).
- Re-ran (clean branch, `TMPDIR=$PWD/.tmp`, load 29.0 / 37.1 / 41.2):
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (TSL-C3 19/617 = 3.08 %)
  - write mode twice → identical sha256 (census.json a77e5ca9…, report.md 5b40656e…), `git status` clean; one byte appended to report.md → exit 1 naming it; census.json removed → exit 1
  - `node scripts/check-plan.mjs` → exit 0, 541 tasks valid (2 stale-tracker warnings, by design)
  - `pnpm vitest run tests/census-generality.test.ts` → 23 passed
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-extract-callers.mjs` → ok; `pnpm vitest run tests/census-generality.test.ts tests/vitest-projects.test.ts` → 30 passed.
- Mutations (18, mine, script outside the repo, each restored, `git status` clean): killed 13 (re-exports kept in `programNames`; member path in names; placeholder strip dropped; `new` slot not read; ambient TSL-E213 as consequence; every gap ranked; `topConstructGaps` n ignored; rate rounding; `valueRate` denominator; translator refusals missing from the code ranking; unattributed count; `projectNames` omitted; problem library counted as measured). Survived 5, non-blocking: N3 idiom names read from the first library of a group only and N4 idiom checked before consequence (no effect on this corpus: the idiom class is empty, and neither class is a task candidate); N10 `censusCheck` stale list unsorted (print order only); N12 example chosen by last instead of least and N17 TSL-E244 not a consequence (both caught by the real `--check`, exit 1, but no check-step runs it: open item (c)). Worth a test when a check-step lands.
- Rebased onto `main` 58b1d274 (9 commits, no conflict). `main` changed `packages/front/src/types.ts` and `lower/module.ts` since the base; `node scripts/tsl-census.mjs --corpus generality --check` on the rebased tree → exit 0 (counts unchanged). R4: the task lists no regenerated artifact. `node scripts/check-plan.mjs` → exit 0 (544 tasks; warnings: stale trackers, and an unrelated T-P2-33/T-P4-14 spec/README.md overlap).
- Full `pnpm check` on the rebased tree (detached, this worktree) → **exit 0**, "run-check: all steps passed", 90 steps; vitest 3 failed / 11900 passed, the 3 failures being the KNOWN-FAILURE `evaluate-decision.differential` tests. Load 35.4 / 34.0 / 36.7 mid-run, 18.8 / 25.6 / 32.1 at the end. **baseline-only: yes**.
- Open (carried): handoff items (a)–(c) stand; (c) a generality-census check-step would also kill N12/N17.
- Main moved before the merge (58b1d274 → 8197c8df: T-P4-14, T-P0-63 `packages/front/src/ownership/local.ts`, `packages/cli`, `packages/drt`, plan claims; none touches a path of this diff). Rebased (no conflict) and re-ran what those commits can affect (§9): `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (counts unchanged); `pnpm typecheck:packages` → exit 0; `node scripts/check-plan.mjs` → exit 0 (544 tasks); `pnpm vitest run tests/census-generality.test.ts` → 23 passed. Load 19.2 / 25.0 / 31.7. The full run was not repeated: the new commits touch no package of this task.
