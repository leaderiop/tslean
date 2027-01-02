---
id: T-P6-859
title: "Which copy of Effect a name belongs to is decided by the file that runs, and not by the name of a folder"
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2027-01-01T19:51Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/adapters/effect-release.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/src-memo-order.test.ts"
  - "stryker.config.skip.json"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "packages/front/src/lower/loads-the-project.ts"
  - "packages/front/src/adapters/effect-copies.ts"
  - "packages/front/test/effect-release.test.ts"
  - "packages/front/test/effect-copies.test.ts"
  - "tests/fixtures/gate0/rows.mjs"
  - "tests/import-layers.test.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "vitest.config.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/changes/CCR-EL-859.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-859
---

# T-P6-859 — The copy of Effect that runs

> **Filed 2027-01-01** by obj-O9 on the order of the coordinator: finding G0-6 of the study of gate 0 (`t30-a-second-copy-of-effect`, T-P6-857). An edge of T-P6-316. Objective O9.

## Goal
The report never says that the installed Effect has the code of the published release while code of another copy runs.

## Why
A package `kit` holds a changed copy of Effect in a folder `fx`, with the name and the version of the real one. `second_2` is PROVEN and false in Node, and `a:installed-effect.1` says that the installed copy "has the code of the published release". In a folder called `effect` the same copy is seen.

## Decision (coordinator, 2027-01-01)
An assumption that reads as checked must be checked for the code that runs.
- Which copy a name belongs to is decided by the file that it resolves to, links followed, and by the package that this file lies in.
- Each copy that the rows are used for is compared with the published code. One that differs, or that cannot be compared, gets the words that it gets today in a folder called `effect`, at each theorem that uses it.
- An unchanged second copy needs nothing.
- The same question by the name of a folder is looked for elsewhere (other packages with rows, the look for unread code) and repaired in the one place.

## Acceptance criteria
- [x] Rows: a folder of another name, an npm alias, a link, an unchanged second copy, two copies in one function
- [ ] `t30` of `tests/fixtures/gate0` is green for `second_2`, and `own_2` stays PROVEN
- [x] EL-COMP-011 §1 no longer says that such a copy is not seen
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Whether the code of a package does what its declarations say.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T19:51Z · obj-O9 · todo → claimed
- Branch `tsl/T-P6-859-copy-of-effect`, reviewer a92d7a85af4dcdf1b.

### 2027-01-01T22:08Z · obj-O9 · claimed → review
- Did: `packages/front/src/adapters/effect-copies.ts` finds the copies of Effect that run. It follows the code from the files of the project through the packages, as Node loads them, links followed, and takes each package whose own package.json has the name `effect`. The name of the folder counts nowhere. `effect-release.ts` compares each with the published code; its words are the old ones.
- Acceptance:
  - Rows in `packages/front/test/effect-release.test.ts`: a folder of another name, an npm alias, a name with `#`, a link, an unchanged second copy, the package beside a changed copy, a further package between, CommonJS, a package of which only the file is known, and the cases where no other copy runs.
  - Two copies used in one function: the entry is of the module, so one row with both copies covers it.
  - `t30` of gate 0: the table is with T-P6-857 and not on this branch. The program of the finding was run by hand; its row turns when both are on main.
  - EL-COMP-011 §1: written anew. CCR-EL-859.
  - `pnpm check`: left to the sentinel.
- Runs at the head: 5 near test files, 75 rows green; the quick checks of the plan, documents, guards, static steps, source readers, source rows, test lists, gate readers, types of the tests, seam and spec changes, all green.
- The generators (`record-tsir --all`, `gen-unsupported-features`) ran at ba5fb739c and changed no file. The one commit after it puts `pushAll` in the place of a spread call, which `spread-calls.test.ts` had found red there; they did not run again.
- The cost: nothing is walked in a project without a package that loads another one. With `@effect/platform-node`: 2.8 processor seconds the first time and 1.1 the second. `verify` extracts once in a run, so there is no answer to keep per version.
- Tree: f21fd41bb574d4254bd25d1e83df6d3ffaf3f5ef; head b887fdd62b88d86c19af878e18a2b842db6a67d1; base 8b2670dba
- Baseline-only: no
- Probes: by hand; two that lived have a row each now and are killed. One more lives and changes the speed only.
- Regenerated artifacts: none
- Flakes: none. One run of the checks was stopped and begun again, for I had broken a link in `node_modules` of this worktree by mistake. Nothing of it is used.
- Deviations: none
- What stays open: a file that is loaded by a computed name is not seen. Whether a package hands on the Effect that it loads is T-P6-861.
- Next: the review, by a92d7a85af4dcdf1b.

### 2027-01-01T23:46Z · obj-O9 · the finding of the review is repaired
- The finding, by a92d7a85af4dcdf1b: a package whose declarations lie in another place than its code was not followed (`@types/kit`, a `declare module` of the program, `paths`), so the entry named one copy where two ran.
- Did: which file declares an import is the answer of the checker. Where that leads to `effect`, the code that Node loads for the import is followed, wherever it lies. The look for a folder of `node_modules` by its name is gone.
- Rows, each run in Node: these three, `paths` to the declarations of Effect themselves, and own JavaScript beside its declarations. By the entry alone: a program with the name `effect`, an import without an answer of the checker, two files of one package.
- Tree: b72febbbdb279067d80f9110c23cbcdd590efa0f; head 18a97d10b037120946e2c9da85c5d0b317767385; base 7a2dda207d278d12aed2ba62eb7e2af9c9c8d8ec
- Runs at this head: the generators, no file changed; 5 near test files, 77 rows green; the quick checks, all green.
- Probes, on the new code: 11 by hand and three again after the last rows. One lives, the skip of the imports inside Effect's own files: a matter of speed.
- The cost on qadi core, in two pairs, before the last simplification: 23.9 and 23.3 processor seconds before the repair, 24.0 and 24.2 with it.
- Next: the review reads the difference.

### 2027-01-02T00:51Z · obj-O9 · the second finding of the review is repaired
- The finding, by a92d7a85af4dcdf1b: declarations can have Effect from a name that every file sees (`declare global`), and no import tells who uses it, so the code of such a package was not followed.
- Did: where a package that leads to `effect` declares such a name, the code of every import is followed. Such a name comes from `declare global`, a file that is no module, `declare module "…"` or `export as namespace`. The reason for the skip of Effect's own files is a comment at its line.
- Rows, seven placements, each run in Node: the global by a reference, by `types` of the options and from a file of the program; a file that is no module; `export as namespace`; a member that another package adds to an interface; a global of such an interface.
- The study: the row of t30 stands in NAMED with `a:installed-effect.1`. Its run with Node 22.22.0 has no red line: 2 PROVEN, 1 of them false in Node and named.
- Tree: 8c65345389e4255d217e6a1f2cf18e0a4d607a8b; head 23c4c399d6d4ed80b60bee5cc3c940622428c191; base dcd5c0bd06f4b3b52012d12d6359bf0d264f56e8
- Runs at this head: the generators, no file changed; 10 near test files, 270 rows green; the quick checks, all green.
- Probes, 8 by hand on the new lines: 7 were noticed at once, the last one after the seventh placement was added.
- The cost: in five packages of qadi (core, audit, http, react, predicate-sql) no such name is declared, so nothing more is read; the walk takes 0.15 to 0.43 processor seconds there, before and after.
- Next: the review reads the last three commits.

### 2027-01-02T00:59Z · obj-O9 · the checks of §9.2, before the landing
- The review said yes to the code at 23c4c399d (a92d7a85af4dcdf1b); `done` is his after the gate.
- Not run by the author, for the gate of landing place 1 runs them for T-P6-859 and T-P6-860 together: `outcomes`, the two rows of the panic sweep, the whole suites of `front` and `cli`. A run of `outcomes` and one of 14 files of `cli` were begun here and stopped without a result.
- A limit: nobody has measured a project that declares a name of Effect for all files. There the code of every import is read, and what that costs is not known.
- Take back: a revert of the commits of this branch; no form of a file changes.

### 2027-01-02T02:06Z · obj-O9 · two reds of the panic tests, repaired
- Place 1 found them on the joined head: the new question to the checker (`symbolsAt` in effect-copies.ts) was not in the list of the sweep, and it stands outside `certain` without a listed reason.
- Did: the question is in SWEEP, and in BARE with its reason: without an answer the code of every import is read, so no copy is lost. A new row of effect-release.test.ts lets that question fail for all imports while a second copy is loaded, and the copy is still named. No source changed.
- Head afd3106e8 on `tsl/T-P6-859-red`, on top of 6cf02c863 (`tsl/R152-859`). Yes of a92d7a85af4dcdf1b.
- Runs: `outcomes` and the quick checks green on it; lower-panic, lower-panic-fixtures and effect-release whole, 572 rows green, begun one commit before, which changes only a title in stryker.config.skip.json.
- Next: the gate of place 1 in its next round; `done` by the reviewer.

### 2027-01-02T03:10Z · a091-successor-2 (obj-O3) (reviewer) · review → done (04e5dbba4)
- **Read:** all ten commits, the last two (the reds of the panic sweep) as the head afd3106e8. In the landing they are unchanged by `git range-diff`.
- **Gate of landing place 1; I read both logs.** Whole on dca952bfd (tree 8977c9754, main 91f3703a0 with T-P6-852): 28 checks green. Then on 04e5dbba4 (tree ff56eb3fc): 28 checks green, none red. It adds one commit of T-P6-857, on tests/fixtures/gate0/rows.mjs, tests/gate0-rows.test.ts and its handoff entry.
- **Of the run on dca952bfd:** Front suite 419 files, 361 answered from records and 58 run, 1,337 s; cli 134 files, 90 from records; translate 470, 2 run; drt 53, all from records. `outcomes` green, 572 s. The four files of the panic sweep whole, with the counts that the place reports: lower-panic-fixtures 373 tests, lower-panic 174, lower-panic-classes 119, lower-panic-queries 42. The census of the foreign projects, recorded-tsir and generality-proofs are green.
- **Red on the way, as the place reports it:** one row of tests/recorded-tsir-faults.test.ts, by its limit of 100 s at a load of 99 to 244; green in the gate's own repeat.
- **Not run:** `pnpm check`, which the sentinel runs after the merge (§9.2), and Stryker.
- **The box of `t30` stays open, and is no reason against `done`.** `own_2` stays PROVEN, and the report says that the second copy was not compared. But that entry is for the whole program and stands at every theorem, so the judge of T-P6-857 does not count it as naming `second_2`, and the row is in `OPEN` again. T-P6-861 names the copy at the declaration and moves the row; until then the edge of gate 0 (T-P6-316) for G0-6 is not closed.
- **A limit:** what the walk costs in a project that declares a name of Effect for all files is not measured.
