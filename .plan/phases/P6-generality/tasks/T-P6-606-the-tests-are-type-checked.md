---
id: T-P6-606
title: "The tests are type-checked: what tests/ and features/ say of the code is held by the compiler, and the files still open can only get fewer"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-29T05:31Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "tsconfig.tests.json"
  - "scripts/check-test-types.mjs"
  - "scripts/check-steps/61-typecheck-tests.mjs"
  - "scripts/check-steps/README.md"
  - "scripts/lib/gate-rules.mjs"
  - "spec/process/definitions-of-done.md"
  - "tests/type-errors-open.json"
  - "tests/gate-readers.test.ts"
  - "tests/test-record.test.ts"
  - "packages/front/test/panic-survivors.test.ts"
  - "packages/front/test/fixtures/panic-trust-analysis/**"
  - "packages/tsir/test/value.test.ts"
  - "tests/check-test-types.test.ts"
  - "tests/check-steps-fail.test.ts"
  - "tests/differential/service-port.differential.test.ts"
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
1. The check reads `tests/`, `features/` and `vitest.config.ts` with the options of `tsconfig.base.json`, and the types of the scripts they import. No option is loosened, and no `any`, `@ts-ignore` or cast hides an error.
2. Each file with errors stands in a list with its number. More is red, and fewer is red until the list says so: the list only shrinks.
3. It runs where step 60 runs: the gate, the main check, GitHub. Its result is kept by content in the same way. Its cost is said in seconds.
4. A real mistake among the errors, such as a row that tests nothing or a comparison that is never true, is repaired in a commit of its own and named in the handoff. The compiler does not see a promise that nobody waits for: look for those once, in `packages/*/test` too.
5. Files that the branches of gates B, C, D and E change come after those have landed.
6. Root `package.json` is not changed: its text is in the name of nearly every recorded program.
7. `src/` and the scripts are not in this task. The handoff says what they would need and who takes them.

## Acceptance criteria
- [ ] A row each: a new error in a file outside the list, one more in a listed file, one less, a listed file without errors or that is gone, a compiler that ends without an answer
- [ ] The check is in the gate, the main check and GitHub, and the table of the definition of done has it
- [ ] Each mistake found is repaired in its own commit, and its row is red on code that is wrong
- [ ] The search for promises that nobody waits for: what was looked at, and what was found
- [ ] The cost in seconds, and the files that stay open with who takes them
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
