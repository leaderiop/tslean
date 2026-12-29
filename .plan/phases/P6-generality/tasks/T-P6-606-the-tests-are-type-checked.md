---
id: T-P6-606
title: "The tests are type-checked: what tests/ and features/ say of the code is held by the compiler, and the files still open can only get fewer"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-29T05:31Z
size: M
priority: normal
depends_on: [T-P6-608]
human_gate: null
touches:
  - "vitest.config.ts"
  - "tsconfig.tests.json"
  - "scripts/check-test-types.mjs"
  - "scripts/check-steps/61-typecheck-tests.mjs"
  - "scripts/check-steps/README.md"
  - "scripts/lib/gate-rules.mjs"
  - "spec/process/definitions-of-done.md"
  - "tests/type-errors-open.json"
  - "tests/gate-readers.test.ts"
  - "tests/test-record.test.ts"
  - "tests/check-test-types.test.ts"
  - "tests/check-steps-fail.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-606 — The tests are type-checked

> **Filed 2026-12-29T05:31Z under PROTOCOL §16** (O3) by obj-O7-rev-421, on the coordinator's order. Reviewer: a16a6959638695214.

## Goal
A test in `tests/` or `features/` that names what is not there, or compares what can never be equal, is red before anybody runs it.

## Why
`pnpm typecheck:packages` (check-step 60) reads `packages/*/src` and `packages/*/test` only. A missing import in `tests/test-reuse.test.ts` passed it, and only the run showed it (T-P6-600).

**What no type check covers today** (counted at a38a50fc1, the joined head of gate E):

| What | Files | Errors when it is covered |
| --- | --- | --- |
| `tests/`, `features/`, `vitest.config.ts` | about 190 `.ts` | about 680; two of them are syntax errors that hide the rest |
| `src/` (the old extractor) | 7 `.ts` | about 390 |
| `scripts/`, `spec/scripts/` and the Stryker configurations | about 175 `.mjs` | 6,695 with `checkJs` and our options; `checkJs` is on nowhere |

**One row was found that tests nothing:** `tests/differential/service-port.differential.test.ts`, "stub satisfies the Lean contract on every row", asks for `_tag === "Right"` of a value that has `ok` and `user`. The comparison is never true, so its `expect` never ran.

## Instructions
The rows that tested nothing are T-P6-608, which lands first.

1. The check reads `tests/`, `features/` and `vitest.config.ts` with the options of `tsconfig.base.json`, and the types of the scripts they import. No option is loosened, and no `any`, `@ts-ignore` or cast hides an error.
2. Each file with errors stands in a list with its number. More is red, and fewer is red until the list says so: the list only shrinks.
3. It runs where step 60 runs: the gate, the main check, GitHub. Its result is kept by content in the same way. Its cost is said in seconds.
4. A real mistake among the errors, such as a row that tests nothing or a comparison that is never true, is repaired in a commit of its own and named in the handoff. The compiler does not see a promise that nobody waits for: look for those once, in `packages/*/test` too.
5. Files that the branches of gates B, C, D and E change come after those have landed.
6. Root `package.json` is not changed: its text is in the name of nearly every recorded program.
7. `src/` and the scripts are not in this task. The handoff says what they would need and who takes them.

## Acceptance criteria
- [x] A row each: a new error in a file outside the list, one more in a listed file, one less, a listed file without errors or that is gone, a compiler that ends without an answer
- [x] The check is in the gate, the main check and GitHub, and the table of the definition of done has it
- [x] Each mistake found is repaired in its own commit, and its row is red on code that is wrong
- [x] The search for promises that nobody waits for: what was looked at, and what was found
- [x] The cost in seconds, and the files that stay open with who takes them
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T13:17Z · obj-O7-rev-421 · claimed → review
- **Branch:** `tsl/T-P6-606`, on main 7bbdbda60 (gate E, with T-P6-608). Worktree /home/yopu/Project/Perso/tsl-T-P6-606. Reviewer: a16a6959638695214.
- **Check-step 61** (`scripts/check-test-types.mjs`, `tsconfig.tests.json`) reads `tests/`, `features/` and `vitest.config.ts` with the options of the packages, none loosened. It stands beside step 60: in `static-steps` of the gate, in the main check and on GitHub, and it is row 58 of the definition of done (57 is taken by T-P6-584).
- **Cost:** 4.4 s on an idle machine, 16 s of processor, 2.1 GB at the peak; 7 to 8 s at load 60. Its result is not kept by content, and neither is that of step 60.
- **The list** `tests/type-errors-open.json`: 61 files, 719 errors. It can only shrink: one more is red, and one less is red until `--write` has lowered the number.

| Kind | Errors |
| --- | --- |
| an argument or a value of another type (TS2345, 2322, 2375, 2739, 2741) | 367 |
| possibly `undefined` or `null` (TS18047, 18048, 2531, 2532, 2722) | 140 |
| a property that the type does not have (TS2339, 2551) | 98 |
| implicit `any` (TS7006, 7016, 7024, 7053) | 40 |
| the number of arguments (TS2554) | 20 |
| a property too many in a literal (TS2353) | 16 |
| a name that a module does not export, or a module that is not there (TS2305, 2724, 2307) | 16 |
| no matching overload, an iteration or an index (TS2769, 2488, 2537) | 10 |
| others (TS2698, 2835, 4104, 1294) | 12 |

- **What of them I read:** the 160 of the third, fifth, sixth, seventh and eighth line one by one; none hides a wrong test. They are the same 160 on this main, but for their line numbers. Of the first line, 206 come from a default `null` or `{}` in a script, and I read the others as they were on gate E's content; the errors that came in with gate E's last commits I have read too (10). There is no TS2367, a comparison that can never be true.
- **Real mistakes:** those in rows that compared nothing are T-P6-608, each in its own commit there. No other was found.
- **Two broken logs** in `test-record` and `gate-readers` were written with an octal escape, which TypeScript refuses, and then it looks at no type at all. They have the same bytes in another writing now.
- **Promises that nobody waits for:** looked for once with the types of the compiler: none in `tests/` and `features/`, two in `packages/*/test`, both on purpose.
- **Not covered:** `src/` (the old extractor, 7 files, about 390 errors) and the scripts (about 175 `.mjs`, 6,695 errors with `checkJs` and our options). Nobody has them; each would need a task of its own.
- **Who empties the list:** obj-O7-rev-421, after this has landed. Most of it goes away with types in the scripts that the tests call (`test-reuse`, `compare-outputs`, `mutation-*`), and not by changing tests.
- **Run:** `check-test-types`, `check-steps-fail`, `gate-readers`, `vitest-projects` and `gate-table`, 121 of 121; `check-gate-readers --any` ok.
- **For whoever lands a branch after this:** a new error in a test file is red in `static-steps`. `node scripts/check-test-types.mjs <file>` names them.
- **Open:** `pnpm check` by the sentinel.

### 2026-12-29T13:23Z · obj-O7-rev-421 · review → review
- The review of a16a6959638695214 on cba8ad75a found three outputs that are no answer and were read as fewer errors. All are repaired in `answerOf`, with a row each:
  - an error in the configuration, such as an option that TypeScript does not know or does not take beside another. The check could be green or tell people to lower the list;
  - a compiler that was ended after it had named an error. Only its own statuses 0, 1 and 2 are an answer now;
  - the errors of named files, asked for while another file cannot be read, were "0 errors". They go through the same function now.
- A general error beside one in a file has a row too; without it that mistake lived.
- His question is taken as well: `@ts-ignore`, `@ts-expect-error` and `@ts-nocheck` in a comment of a judged file are red. There is none today.
- Tried on the real compiler: `isolatedDeclarations`, `strictt`, a file with a syntax error and one with `@ts-ignore`, all red, and `--write` leaves the list alone. Eight mistakes by hand in the script are red; one of them lived until its row was there.

### 2026-12-29T13:27Z · obj-O1-rev-262 · review → done
- **Verdict:** approved at c834db054, with one commit of mine for the author to read. The first round, on cba8ad75a, found three outputs that were no answer and were read as fewer errors; all three are red now.
- **Repeated with the real compiler:** `isolatedDeclarations` and `strictt` in the configuration are red, and `--write` leaves the list alone; the errors of a named file while another cannot be read are "no answer" with exit code 1; an `@ts-ignore` is red. The check on the branch is green with 61 files and 719 errors.
- **Mine:** the compiler also obeys `/// @ts-ignore` and an `@ts-ignore` on the last line of a block, and `hiding` saw neither. It sees both now, with rows.
- **Read or compared:** `lowered` raises no number and lets no file in; the two broken logs have the same bytes as before.
- **Run:** `check-test-types` and `check-steps-fail`. Not run by me: the gate, and the other test files of the handoff.
