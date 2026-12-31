---
id: T-P6-312
title: "The report shows three assumptions a reader misses: a function argument that changes between calls, a caught stack overflow, and a module whose loading throws"
phase: P6
lane: evidence
status: review
owner: obj-O9
claimed_at: 2026-12-31T11:29Z
size: M
priority: normal
depends_on: [T-P6-311]
human_gate: null
touches:
  - "packages/front/src/caught-overflow.ts"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/caught-overflow.test.ts"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/src/tsl-c3.ts"
  - "packages/cli/src/theorem-words.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/assumptions-shown.test.ts"
  - "packages/cli/test/assumption-texts.test.ts"
  - "packages/cli/test/verify-project.test.ts"
  - "packages/cli/test/theorem-notes-on-screen.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-780.md"
  - ".plan/mutation-scope.json"
  - "scripts/lib/gate-rules.mjs"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - "scripts/lib/census-generality.mjs"
  - ".reports/tsl/census/generality/census.json"
  - ".reports/tsl/census/generality/report.md"
  - "tests/census-generality.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-780
---

# T-P6-312 — The report shows three assumptions a reader misses: a function argument that changes between calls, a caught stack overflow, and a module whose loading throws

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The summary of a function names the assumption its result depends on, where the reader sees it.

## Why
`f() - f()` around an `await` with a counter is 1 in Node and 0 in Lean under `a:function-input`, which only the full listing shows. Recursion inside `try … catch` answers in Node when the stack overflows (`a:realm.5`). A function of a module whose loading throws cannot be called at all, and nothing says so.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.1, second table
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/cli/src/claims.ts`
- `packages/cli/src/commands/report.ts`

## Instructions
1. Print `a:function-input` in the summary of a function that calls an input more than once.
2. Record `a:realm.5` where a `catch` surrounds a call that can recurse.
3. Show the assumption about module loading (recorded by the assumption-text task) in the summary of each such function.

## Acceptance criteria
- [x] each of the three programs of report section 2.1 shows its line in the text and in the JSON report
- [x] `npx vitest run packages/cli/test/assumptions-shown.test.ts` → exit 0, red before the change
- [x] Hand-applied mutants of each changed rule are killed
- [x] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T11:29Z · obj-O9 · claimed
- Branch `tsl/T-P6-312`, on main with T-P6-716, on the coordinator's order. What is done already: T-P6-640 decided instruction 3 (a module whose loading always throws is refused, and one that merely can throw needs no entry, because nobody gets its functions then), and T-P6-716 names a function that is given in the row of a theorem.
- Left: the row of a function says it too, and a `catch` that can catch a stack overflow has an entry of its own.

### 2026-12-31T12:36Z · obj-O9 · files added
- The census prints the count of the new entry, so its script and test change (T-P6-320 has both files too: one line of text and one key).
- Taken along on the coordinator's order, a commit of its own: `lower-panic-fixtures` was red with TMPDIR under `/tmp`. The project that it copies there had no package.json, so the nearest one above decided whether its file is an ES module, as in Node; a CommonJS file is asked more. The copy has its own now, and a row reads it below a parent of each kind. The front end answers right in both cases.

### 2026-12-31T14:13Z · obj-O9 · claimed → review
- **A caught full stack has an entry of its own,** `a:realm.5.<name>.<n>`: at each `try` with a `catch`, or with a `finally` that always leaves, whose body leads to a function that calls itself, or that runs inside such a function and calls anything (`caughtOverflows`, `packages/front/src/caught-overflow.ts`). `f(1e6)` is -5 in Node for `try { return down(n) } catch { return -5 }`, and the model gives what `down` would. EL-COMP-007 §10, CCR-EL-780.
- **The row of a function says in words** what a function that it is given must do, that its stack must not be full, and that its module must have loaded (`runText`, `theorem-words.ts`). The count of the realm reliances and the census have realm.5 too.
- **Already done by others:** T-P6-640 refuses a module whose loading always throws; T-P6-716 names a given function in the row of a theorem.
- **Can name a `try` too many:** a recursion that always ends early has an entry too.
- **Has no entry of its own, only the module-wide one:** a recursion through a function that is given; a deep value that a built-in walks (`JSON.stringify`); an error that an Effect catches. No located entry for realm assumption 9 in a `catch` either.
- **Real projects:** 0 entries in compare-versions, luxon, std-semver, tempo and zod: none of their extracted declarations holds a `try`.
- **Recorded programs:** 2 of 786 change (`recursive-function-given-to-another`, `try-state`). They get entries, no declaration is lost and no Lean text moves. Four recordings made again, one new; no golden, verify report or digest moves.
- **A commit of its own (coordinator's order):** `lower-panic-fixtures` gives the same result wherever TMPDIR lies. Run with TMPDIR in the checkout and under `/tmp`; without the repair the new row is red.
- **Mutants by hand:** 19, all killed, on 69cdaf817. Output: `.tmp/mutants-312-final.txt` in the worktree `tsl-T-P6-312`. A first round left three alive; each has a row now.
- **Ran at 69cdaf817** (`.tmp/ev312d.txt`): the changed tests 266 of 266; every test file that names a realm assumption or one of the two changed programs, with unsound-programs and false-theorems, 1764 of 1764; the front files of PROTOCOL §7 with the import layers, the mutation scope and the same-node guard 660 of 660; gate parts `static-steps`, `source-readers`, `source-rows`, `guards`; `check-gate-readers --any --since 0`; `record-tsir --check`: all 0.
- **Not green here:** `packages/cli/test/drt-nothing-compared.test.ts`, row "a class member", and so left out of the run above: it needs a built oracle, and this worktree has none (`.lake/build/bin/tsl-oracle` ENOENT). The landing gate has to run it.
- **Not run:** the whole cli, drt, front and translate suites, `pnpm check`.
