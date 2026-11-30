---
id: T-P6-02
title: "Generality census and construct-gap ranking"
phase: P6
lane: front
status: review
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
