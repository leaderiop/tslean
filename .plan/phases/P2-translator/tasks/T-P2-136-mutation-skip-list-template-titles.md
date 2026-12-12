---
id: T-P2-136
title: "Step 65's skip-list consistency check accepts the exact names of tests whose title is a template literal with substitutions"
phase: P2
lane: process
status: done
owner: wf51-impl-T-P2-136
claimed_at: "2026-12-12T11:19:39Z"
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "stryker.config.gate.mjs"
  - "tests/mutation-gate.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P2-136 — The skip-list consistency check accepts template-titled tests

> **Status:** `review` · **Size:** S · **Lane:** process · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clauses 2 and 5 (the dry run must be green), Decision 13 (never drop a test that can tell mutants apart). Filed by wf50-impl-T-P2-120 (PROTOCOL §6 step 5 and §10) from T-P2-120's dry run (2026-12-12).

## Goal

`consistencyFailures` in `stryker.config.gate.mjs` (check-step 65, `tests/mutation-gate.test.ts`) accepts a skipped name whose segment is produced by a test title written as a template literal **with** substitutions (for example `` it(`${kill.site}: read ${kill.read}${kill.sticky ? " recurring" : ""} in ${kill.target}`, …) `` in `packages/front/test/lower-panic.test.ts`), and still rejects a renamed, truncated or deleted test or describe block as today.

## Why

T-P2-120 must list 27 per-entry tests of `named kills: the wraps the sampled sweep does not pick (T-CHK-13)` (lower-panic.test.ts) in `stryker.config.skip.json`: each looks its wrap up in front's own source text (`sites()`, "the line moved or changed: update the entry"), so it fails in the instrumented sandbox for every mutant. Their titles come from `NAMED_KILLS` through a template literal, so no test file contains the segment as a whole string literal (`titleLiterals`), and step 65 reports all 27 as "which no test of packages/front/test defines". Evidence: with T-P2-120's skip list, `consistencyFailures` returns exactly those 27 failures (branch `tsl/T-P2-120-front-dry-run-skip-list`, 2026-12-12). T-P2-120 is blocked on this task.

## Instructions

1. Test first in `tests/mutation-gate.test.ts`: a fixture test file whose `it` title is a template literal with substitutions, a skip entry naming one of its expanded titles (accepted), and the rejections that must keep holding: a name whose static parts differ (a renamed title), a truncated name, a describe renamed around it.
2. Extend the matcher (keep `titleLiterals` for literals): a template literal with substitutions matches a segment when the segment is its static parts in order, anchored at both ends, each substitution matching at least one character. Parse the template's `${…}` with brace depth and nested strings; do not use a regex over the whole file text.
3. State in the doc comment what the template form does not check (the substituted values; that a data-driven entry still exists), and why that is acceptable: the entry still names a test whose static title exists, and a renamed static part is caught.
4. If you find a stronger check of the same cost (for example: every substituted value of the matched name appears as a string literal of the same file), prefer it and say why in the handoff.

## Acceptance criteria

- [x] the new tests fail on `main` and pass on the branch
- [x] with T-P2-120's skip list (`git show tsl/T-P2-120-front-dry-run-skip-list:stryker.config.skip.json`), `consistencyFailures` returns `[]` (show it with a throwaway root)
- [x] `npx vitest run tests/mutation-gate.test.ts` green
- [x] `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation` exits 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Never loosen the literal path: `rejects a truncated title` and `rejects a renamed describe block` stay green unchanged.
- Do not change the skip mechanism (exact full names in `stryker.setup.vitest.mjs`); a describe-level or prefix entry would skip tests added later without review (D-15 Decision 13).

## Out of scope

- The skip list itself (T-P2-120); the front time-bound failure (T-P2-137).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12 · wf50-impl-T-P2-120 · created
- Filed from T-P2-120's dry run: 27 of the 44 source-text names T-P2-120 must skip are template-titled and fail step 65's consistency check. T-P2-120 depends on this task.

### 2026-12-12T11:45Z · wf51-impl-T-P2-136 · in-progress → review
- Did: `stryker.config.gate.mjs`: new `sourceLiterals(text)` (one hand-written scan of a test file that skips line/block comments and regex literals, reads string literals, numeric literals (with a unary sign) and template literals; a `${…}` substitution is scanned as code with brace depth, so strings, comments and nested templates inside it are skipped whole) and `templateDefines(literals, segment)` (the segment is the template's static parts in order, anchored at both ends, and each substitution's share is a value some string or numeric literal of the same file spells; the split search tries every fitting split). `consistencyFailures` keeps the `titleLiterals` path unchanged and falls back to the template path per segment, per file (segments must still all be defined by one file), scanning a file lazily and at most once. Doc comments state what is and is not checked. `tests/mutation-gate.test.ts`: a nested describe "a title written as a template literal with substitutions (T-P2-136)" with 3 tests (scanner unit test; acceptance of expanded names; 13 rejections).
- Acceptance:
  - new tests fail on main, pass on the branch: branch test file against `git show main:stryker.config.gate.mjs` → `npx vitest run tests/mutation-gate.test.ts -t T-P2-136` 2 failed | 1 passed (the scanner test and the acceptance test fail; the rejection test is a regression guard that holds on main by design: main rejects every template-titled name); on the branch 3 passed.
  - T-P2-120's skip list (throwaway root: copies of `packages/{tsir,front,translate}/test` + `git show tsl/T-P2-120-front-dry-run-skip-list:stryker.config.skip.json`; script `.tmp/accept.mjs` calling `consistencyFailures(root)`): branch → `[]` (110-149 ms); main's gate on the same root → 27 failures (the 27 NAMED_KILLS names).
  - `npx vitest run tests/mutation-gate.test.ts` exit 0, 100 passed.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation` exit 0 ("run-check: all steps passed").
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception (a)/(b): the diff touches no scripts/**, package.json, lockfile, vitest.config.*).
  - Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` "front hygiene: ok"; `node scripts/check-plan.mjs` "674 tasks valid" (1 warning: stale .plan/TRACKER.md, expected on a branch); no generator output can change. Affected vitest files (every test importing the gate or the mutation scripts): `npx vitest run tests/mutation-{enumerate,equivalents,gate,incremental,ledger,runner,timeouts}.test.ts tests/nightly-workflow.test.ts` exit 0, 8 files, 284 passed. Pre-review gate: no package under packages/ touched; the only check-step whose input changes is 65-mutation (above).
  - Sanity: `sourceLiterals` over all 642 git-tracked `packages/*/{src,test}/**/*.ts` and `tests/*.ts` files: 113 ms, 1825 templates, no throw; the multi-line templates it reports are genuine (CLI usage text, Lean sources).
- Tree: see the branch head; base 4269f3d5c (main after the claim).
- Baseline-only: n/a (no full run by the implementer, §7).
- Probes (implementer mutations, each applied alone, `npx vitest run tests/mutation-gate.test.ts -t "the mutation gate"`): 36 mutations, all killed. template path removed → accepts…; spelled always true → rejects…; numeric values not spelled → accepts…; first-static `startsWith` check removed → rejects… ("grupo one"); last-static `endsWith` check removed → rejects… ("w x z"); `end < parts[0].length` guard removed → rejects… ("w y"); last share unchecked → rejects…; middle share unchecked → rejects…; middle static part unchecked → rejects…; line comment / block comment / regex not skipped, regex class `[...]` ignored, regex escape ignored, `)`/`]` not an operand, keywords counted as operands, sign never / on every `-` / surviving the next token, brace depth not counted, substitution ending at any `}`, string escapes / template escapes not cooked, no-substitution template not a string, `\x` / `\u` / `\u{}` not decoded, malformed-escape hex check / max code point / unclosed `\u{` removed, `\`+CRLF / `\`+LF continuation not empty, `_` kept, `n` suffix kept, `.5` not scanned, unterminated quote not stopping at the newline → each killed by "reads string, number and template literals …" (the `\u{}` decode removal also by "the committed skip list is consistent", it throws on a real test file).
- Regenerated artifacts: unchanged (none can change).
- Flakes: none.
- Evidence: commits on tsl/T-P2-136-template-title-skip-names.
- Deviations:
  1. Instruction 2 says "each substitution matching at least one character". That rule rejects T-P2-120's entries such as "…: read 1 in panic-survivors": the title `${kill.site}: read ${kill.read}${kill.sticky ? " recurring" : ""} in ${kill.target}` has two adjacent substitutions with no static part between them, and for a non-sticky entry the second is empty, so "1" cannot be split into two non-empty shares. Instead, per instruction 4 (a stronger check of the same cost), each share may be any length, including empty, but must be a value that a string or numeric literal of the same file spells (an empty share needs a `""`-style literal in the file, as the ternary provides). This is strictly stronger than the ≥1-character rule on everything except empty shares: it also rejects a name truncated at either end where the static end part is empty (the first or last share is then a partial value), and a data-driven entry whose row was deleted or changed (its value is no longer a literal of the file), which the plain rule could not see. Cost: one linear scan per test file, only for files where a segment is not a whole literal, memoised.
  2. A title whose substitution is computed (`${i + 1}`, a nested template, `.toUpperCase()`) is refused by this check; the doc comment says so. No current skip entry needs it.
- Open: none. T-P2-120 (blocked on this task) can re-run step 65 with its skip list once this merges.
- Next: reviewer: the literal path (`titleLiterals`, `text.includes`) is unchanged, and `rejects a truncated title` / `rejects a renamed describe block` are untouched and green.


### 2026-12-12T12:40Z · wf51-rev-T-P2-136 · review (approved (train))
- Step 1 (diff): 3 files, all inside `touches` (+ own task file); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty. Literal path (`titleLiterals` + `text.includes`) unchanged; "rejects a truncated title" / "rejects a renamed describe block" untouched and green; skip mechanism (`stryker.setup.vitest.mjs`) untouched. No §7 exception (a)/(b) (no `scripts/**`, `package.json`, lockfile, `vitest.config.*`): merge train applies.
- Deviations judged:
  1. Empty shares allowed but every share must be a literal value of the file: reproduced the need (front's `${kill.read}${kill.sticky ? " recurring" : ""}` gives adjacent substitutions, the second empty for non-sticky rows, e.g. "...: read 33 in panic"); accepted. Residual weakness, documented in the doc comment and accepted: a share is only "some literal of the file", so a name truncated where the dropped tail is itself a literal (or "" when the file holds `""`) is accepted (probe: `it(\`w ${"v"}\`)` accepts "w "). Instruction 2's rule had no value check at all, so this is no weaker on any name with non-empty shares.
  2. Computed substitutions refused: fail-loud direction (step 65 fails), acceptable.
  3. Rejection test passing on main: correct by design (regression guard).
- Acceptance (re-run by the reviewer, from the branch):
  - new tests fail on main: branch tests against `git show main:stryker.config.gate.mjs` → `-t T-P2-136` 2 failed | 1 passed (scanner + acceptance fail; the rejection guard passes); branch → all green.
  - T-P2-120 skip list (own throwaway root: copies of `packages/{tsir,front,translate}/test` + `git show tsl/T-P2-120-front-dry-run-skip-list:stryker.config.skip.json`, 1/46/2 names): branch gate → 0 failures; main's gate → 27 failures (the NAMED_KILLS names). Re-run after rebase: 0.
  - `npx vitest run tests/mutation-gate.test.ts` → 100 passed.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation` → exit 0 (before and after rebase).
  - `pnpm check` exits 0: left to the merge train (§9.1).
- Reviewer probes (independent, one at a time, `npx vitest run tests/mutation-gate.test.ts tests/mutation-enumerate.test.ts`): 18 run. Killed (13): literal-or-template `||`→`&&`; `templates.some`→`every`; next static search starting at `next` instead of after the static part; keywords never expression-starting; substitution depth ignored; numbers not spelled; strings not spelled; templates pushed outer-first; quote not stopping at newline; literal path removed; first-static `startsWith` removed; regex char class ignored; block comments not skipped. Survivors (5):
  - `next + parts[k].length <= end` → `<` and `end < parts[0].length` → `<=`: boundary cases where the last share is empty (probe: `it(\`a ${k.x} b${k.t ? " t" : ""}\`)` with name "a X b" is accepted on the branch, would be rejected under the mutant). Not equivalent, but both fail loud (step 65 rejects a real name, never a silent skip) and no current skip entry ends in an empty share; non-blocking, a boundary test would be nice-to-have.
  - regex flags not skipped: equivalent (the flag letters are then read as an identifier, which also sets `operand`; no flag string is an expression keyword).
  - fixture comment line / regex line deleted from the KILLS test input: removing adversarial input cannot fail a test; the scanner behaviour they guard is covered by the comment/regex probes above (killed).
- Cheap gates (rebased tree, base 1281d1f48): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` "front hygiene: ok"; `node scripts/check-plan.mjs` exit 0, "675 tasks valid" (1 warning: stale .plan/TRACKER.md, expected on a branch).
- Pre-merge gate (rebased tree): no `packages/*` touched; every test importing the gate or the mutation scripts: `npx vitest run tests/mutation-{enumerate,equivalents,gate,incremental,ledger,runner,timeouts}.test.ts tests/nightly-workflow.test.ts tests/vitest-projects.test.ts` → 9 files, 291 passed; check-steps whose input changes: `65-mutation` exit 0; `66-mutation-attestation` (imports the gate) exit 0.
- R4: no regenerated artifact listed or changed.
- Load: 13-16 (1-min) throughout. Flakes: none.
- Verdict: approved (train)
- train: ready

### 2026-12-12T13:33Z · wf51-train-1 · review → done
- full gate: train wf51-train-1, pnpm check exit 0 on the stack top 53212ed0e (main 1d17fbe01 + T-P2-136 + T-P2-137), baseline-only: yes (only the 3 KNOWN-FAILURE evaluate-decision.differential tests; Tests 3 failed | 15767 passed; run-check: all steps passed; step 68: 12696 tests judged, 0 over budget). Load 5-17 (1-min) during the run.
- main moved during the gate (1d17fbe01 → d5fe45056: 6 plan-only commits, task files of other tasks and both trackers); §9 step 3 rule: the stack was re-applied cleanly on d5fe45056 and `node scripts/check-plan.mjs` re-run on it (only input those commits affect).
- Acceptance "`pnpm check` exits 0" ticked from this run. status: done.
