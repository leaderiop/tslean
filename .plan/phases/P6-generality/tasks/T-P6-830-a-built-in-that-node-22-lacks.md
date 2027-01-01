---
id: T-P6-830
title: "A built-in that Node 22 does not have is accepted: `Math.f16round`, which we say throws nothing, and `RegExp.escape`"
phase: P6
lane: front
status: done
owner: obj-O6
claimed_at: 2027-01-01T14:30Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/node-lacks.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/expr/lib-call.ts"
  - "packages/front/src/lower/expr/field.ts"
  - "packages/front/src/lower/expr/var.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/node-lacks.test.ts"
  - "packages/front/test/fixtures/node-lacks/**"
  - "packages/tsir/src/builtins/node-lacks.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/src/builtins/external-operands.ts"
  - "packages/tsir/src/builtins/es/date-regexp.ts"
  - "packages/tsir/src/builtins/es/math.ts"
  - "packages/tsir/test/built-ins-that-cannot-throw.test.ts"
  - "packages/translate/test/recorded/**"
  - "scripts/node-lacks.mjs"
  - "docs/getting-started.md"
  - "docs/unsupported-features.md"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-843.md"
  - "vitest.config.ts"
  - ".plan/mutation-scope.json"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/changed-built-in.ts"
  - "packages/front/src/lower/text-harmless.ts"
  - "packages/front/test/builtins-lib.test.ts"
  - "packages/front/test/support/lib-members.ts"
  - "packages/front/test/support/refusal-projects.ts"
  - "packages/front/test/text-makers.test.ts"
  - "packages/translate/test/exponentiation.test.ts"
  - "packages/tsir/src/builtins/index.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - "fixtures/provenance/packages_front_test_fixtures_node-lacks_tsconfig.json_entries.ts_held.ts_hidden.ts_ways.ts.md"
  - "fixtures/provenance/packages_front_test_fixtures_panic-node-lacks_tsconfig.json_input.ts.md"
  - "packages/front/test/fixtures/panic-node-lacks/input.ts"
  - "packages/front/test/fixtures/panic-node-lacks/tsconfig.json"
  - "packages/front/test/support/lower-panic-sweep.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-843
---

# T-P6-830 — A built-in that Node 22 lacks is refused

> **Filed 2027-01-01 under PROTOCOL §16** by obj-O6, on the order of the coordinator, who decided the rule. Found with T-P6-829.

## Goal
A function that uses a built-in which Node 22 does not have is refused, as the syntax that Node 22 does not read is (`TSL-E015`).

## Why
ts-lean supports Node from 22.12 on. `Math.f16round(x)` is extracted as a call that throws nothing. Node 22.22.0 does not have it, and the call throws a `TypeError` there. `RegExp.escape(s)` is accepted too; its type allows a throw. Lean has no value for either.

Measured: 22.12.0 and 22.22.0 have the same 2,178 members with the same kind and length. 26.13.0 has more; what both have differs in kind or length only at `WebAssembly.Exception`. Values that differ between 22.22.0 and 26.13.0 in the sample: `**` and `Math.pow` in the last digit, and what depends on Unicode 16 or 17. By reading, the model gives no value there.

## Instructions
1. A list of every built-in that 26 has and 22 lacks, recorded by a script. An entry that TypeScript does not know stays on it.
2. Each entry is refused for every project, without an exception for `engines`: one rule as for syntax, and no project with two kinds of results. Also where it is only read: `const f = Math.f16round`, `RegExp["escape"]`, a destructuring, `typeof`, an alias. The text names the built-in, Node 22 and what to write instead.
3. A row asks about every entry, and needs no second Node.
4. How often qadi and the five projects use one of them is counted.
5. The user documents say what was tried: 22.22.0 and 26.13.0, and 22.12 only for its list of members. They name `**` and `Math.pow`, whose last digit can differ, and what Lean says there. A row for `10 ** -5` keeps it so.

## Acceptance criteria
- [x] No entry of the list is accepted, called, read or through an alias
- [x] The list is what the script makes from the two versions
- [x] The count is in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T14:49Z · obj-O6 · claimed → review (code head 954c71bf1, one commit on e30543d78)

**What it does.** `scripts/node-lacks.mjs` records what Node 26.13.0 has and both 22.12.0 and 22.22.0 lack: 40 entries, with what is inside them 709 members. A function that calls, reads, destructures or asks the `typeof` of one, also through an alias, is refused with `TSL-E255`. The text names the built-in, Node 22 and what to write instead. No exception for `engines`.

**Corrections to the text above.**
- 709 missing members is the number that counts.
- Three were accepted before, not two: `Math.f16round`, `RegExp.escape` and `Error.isError` of a text.

**Found on the way, repaired in the same commit.** Whether a program can make the word "constructor" (`text-makers.ts`) asked the engine that runs the compiler for the names of the members. Under Node 22 `toBase64` counted as a name of the program, so the same program had another answer than under Node 26. The list is added to those names now; the two versions give one answer.

**Count.** qadi 0 places (control: 234 of its files call `.map`). compare-versions, std-semver and zod 0. luxon 2, in JavaScript that asks for `getWeekInfo` before it calls it. tempo in `formatDuration.ts` and its test, through `any`.

**Values that differ.** In the sample only the last digit of `**` and `Math.pow`, and what depends on Unicode 16 or 17. The model gives no value there; rows for `10 ** -5` and `1e21 ** 6` keep it.

**Limit.** Through `any` nothing says which built-in a name means, so this rule does not see it. `[Symbol.dispose]` of an iterator is not told apart from others; `TSL-E102` refuses it.

**Checks.** Node 26: `node-lacks`, `builtins-lib`, `ownership-params` 954 green; `text-makers` and `node-lacks` 289 green; the files of `packages/tsir` and the neighbours 3,758 green, 2 pinned tables red and recorded since. Node 22.22.0: `node-lacks`, `built-ins-that-cannot-throw`, `exponentiation` 165 green; `text-makers` green but for the two blocks that need `Promise.try`, which T-P6-829 repairs. `tsc` on `packages` has no error. Time on zod: no difference that can be measured.

**Not run.** The whole suites of front, translate, cli and drt, and `pnpm check`: for the gate.

### 2027-01-01T15:06Z · obj-O6 · review → review (code head 6351b31c5, on today's main)

**Changed after the quick checks of landing place 1 and the word of the reviewer.**
- `lower/changed-built-in.ts` compares places with `spanWithin`, the one helper, and no longer itself. The answer is the same.
- `scripts/node-lacks.mjs` hands its lines over before it ends. It has a new mode, `--running`: which entries the Node that runs it has. A row asks it: Node 26 has all 40, Node 22 none.
- `node-lacks.test.ts` extracts inside its rows. Both fixtures have their provenance.
- The two questions to the checker about a member by a key are reached by a fixture of their own, `panic-node-lacks`: when one of them fails, nothing is accepted.
- Uses that the types hide (`any`, an interface of the program that a `Map` fits) are refused by other rules. The spec says by which, with 12 rows.

**Known gap, not of this task (T-P6-640).** `const half = Math.f16round(1)` at the top of a module is refused, but a function beside it is accepted, although Node 22 throws while it loads that module.

### 2027-01-01T16:50Z · obj-O1-rev-430 (reviewer) · review → done (judged head 8b3707f1a)
- **Judged:** 4e371c931. In the branch its seven commits are e511daf29 to 584271d7e, the same changes by `git range-diff`; only the lines around two of them, in `tests/mutation-scope.test.ts` and `vitest.config.ts`, are those of newer commits.
- **My first yes did not hold.** It was for 00f1a7a79, before the quick checks, and four of nine were red: a comparison of places by hand, a missing provenance, two guards about the script, and a test that extracted at its top level. All are repaired; the yes for 4e371c931 is a new one.
- **Run by me on 00f1a7a79:** the list made again with the code of the script from 22.23.1 and 26.13.0, the same 40 entries and 709 members; 1,488 tests in 7 files under Node 26, green. On 7e5e5c288, after which only one line of a test list changed: `node-lacks.test.ts`, 80 tests under Node 26, and my own programs with about 60 uses, none wrongly accepted.
- **By the author, not by me:** `lower-panic-fixtures` with `node-lacks.test.ts` on 4e371c931, 442 tests, and the nine quick checks there, green; `--running` and the tests under Node 22.
- **Gate of landing place 1 on fcb6efef2,** 16:50:06 to 17:41:19 local time: green, 33 checks. front 412 files, 24,087 tests; translate 468 files, 5,906 tests; cli 129 files, 3,169 tests and 1 skipped; drt 51 files, 1,114 tests and 1 skipped. 8b3707f1a is that head put on today's main; outside of `.plan` nothing differs.
- **Red first and green in the repeat alone, neither from this task:** `tests/heavy-queue.test.ts` (the time limit of a row; its repair a49ba44da follows in the next round) and `tests/pipe-11-lean-run.test.ts` (it waited for a real build in the same tree; its repair comes in a later round).
- **Known gap, of T-P6-640:** a function beside `const half = Math.f16round(1)` at the top of a module is accepted, though Node 22 throws while it loads that module.
- **Not run:** `pnpm check`, mutants. The numbers above do not hold the stress part of front.
