---
id: T-TRK-30
title: "check-plan lints every sh fence of PROTOCOL and .tasks/README: no unsafe comment character, no trailing comment, every git switch main guarded; the README claim guard prints a message"
phase: TRK
lane: process
status: done
owner: impl-T-TRK-30
claimed_at: 2026-10-07T16:06Z
size: S
priority: normal
depends_on: [T-TRK-28]
human_gate: null
touches:
  - "scripts/lib/plan-lint-snippets.mjs"
  - "scripts/check-plan.mjs"
  - "tests/check-plan.test.ts"
  - ".tasks/README.md"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T30]
fulfils: []
relates: [T-TRK-10, T-TRK-20, T-TRK-21, T-TRK-27, T-TRK-28]
---

# T-TRK-30 — A snippet lint in check-plan (T-TRK-28 review gap G5) and the two README claim-snippet rewordings it needs

> **Filed 2026-10-07 under PROTOCOL §6 step 5 / §10** from the T-TRK-28 reviewer handoff, "Open" item G5 (`.tasks/epics/TRK/tasks/T-TRK-28-protocol-snippets-guard-switch-main-run-as-script.md`, merged on `main` @ 4468c305). **Checked first:** `rg -n "plan-lint-snippets|sh fence|snippet lint" .plan .tasks scripts tests` finds no task or file that covers it; T-TRK-28 left it on purpose (its Out of scope: "a `check-plan` snippet lint"). **V8 order:** this task touches `scripts/check-plan.mjs`, `tests/check-plan.test.ts`, `.tasks/README.md` and `.plan/PROTOCOL.md`; the open tasks that also touch them are T-TRK-10 (all four files), T-TRK-20 (`.plan/PROTOCOL.md`) and T-TRK-21 (`tests/check-plan.test.ts`). This task is small and has no open prerequisite, so it lands FIRST: the same commit that files it adds `T-TRK-30` to the `depends_on` of T-TRK-10 and of `T-TRK-EXIT`; T-TRK-20 and T-TRK-21 already depend on T-TRK-10, so they are ordered after this task transitively (V8 accepts that), exactly as T-TRK-28 did. No cycle is possible: this task depends only on the done T-TRK-28.

## Goal
`node scripts/check-plan.mjs` (and so `--check-trackers`, check-step 10 and `pnpm check`) exits 1 when a shell snippet in `.plan/PROTOCOL.md` or `.tasks/README.md` breaks the T-TRK-28 snippet rules, so the next edit of a claim, filing or merge snippet cannot reintroduce a backticked, quoted or trailing comment, or an unguarded `git switch main`.

## Why
1. The T-TRK-28 review (G5) found that the rules T-TRK-28 wrote ("a comment is on its own line, starts the line, contains no backtick"; every `git switch main` guarded) are held only by a reviewer's awk line. An apostrophe in a README comment already broke a pasted zsh during T-TRK-28 (its Deviations 1: the quote swallowed the following lines and the lock stayed held). T-TRK-10, T-TRK-20 and T-TRK-21 still edit these two files, so the snippets will change again.
2. The statement "snippets are run as a script" (PROTOCOL §5) makes the remaining hazards cosmetic, but the lint is cheap (one pure function over two files, the acceptance awk of T-TRK-28 in JS) and the characters it forbids are exactly the ones that run or redirect in a pasted interactive zsh without `interactive_comments`: backtick, `$(`, `;`, `&`, `|`, `<`, `>`, and an apostrophe or double quote (an unbalanced quote swallows following lines).
3. Today exactly four comment lines trip the character rule: `.plan/PROTOCOL.md` §5 claim snippet "# edit ONLY <task-file>: ... ccr: <next free CCR-EL-NNN> ..." (`<`, `>`), §6 step 5 recipe "# 2. .tasks root only: ... epics/<EPIC>/README.md," and "#    and add it to the depends_on of T-<EPIC>-EXIT" (`<`, `>`), and `.tasks/README.md` claim block "# release only a lock you created; never remove a lock another agent holds" (`;`). They are reworded in this task, so the current docs pass the lint.
4. G5(c): the `.tasks/README.md` claim block's guard `grep -q '^status: todo$' ... || { rm -f ...; rmdir ...; exit 1; }` exits 1 without printing anything, unlike the PROTOCOL §5 claim snippet (`echo "not claimable"`). A reader who sees the snippet stop has no message.

## Findings addressed
- T30 (new): the T-TRK-28 review gap G5 (a), (b) and (c): the snippet lint, and the silent README claim guard.

## Decision
- D-01 and PROTOCOL §5 as written; this task adds a mechanical check and rewords four comment lines and one guard, not the protocol.
- **Where it lives:** a new pure module `scripts/lib/plan-lint-snippets.mjs` (no fs, no process, like `plan-lint-trackers.mjs`), imported by `scripts/check-plan.mjs`. `check-plan.mjs` already has 950 lines of schema and tracker logic; a snippet lint is a different concern and a pure module is unit-testable without a fixture repo.
- **Contract:** `lintSnippets(text, file)` returns an array of error strings `"<file>:<line>: <message>"`, empty when clean. `checkPlan` reads `.plan/PROTOCOL.md` and `.tasks/README.md` under `root` when they exist (a fixture root without them is skipped, so every existing test is unaffected), appends the errors to a new `snippetErrors` field of its result, and `main` reports each as `check-plan: error: ...` and exits 1. They are NOT added to `planErrors`/`tasksErrors` of `validatePlan`: those feed the `.tasks/tracker.mjs` shim and `renderTasksTracker`, which must not change behaviour.
- **Fences:** a fence opens at a line matching `^\s*` + three backticks + `(sh|bash|zsh|shell)\s*$` and closes at the next line matching `^\s*` + three backticks + `\s*$` (PROTOCOL has fences indented under list items). Other fence languages are not linted; an unclosed fence is an error of its own ("unclosed sh fence opened at line N").
- **Rules, per line inside a fence** (comment line = `^\s*#`):
  - **(a) comment characters:** a comment line containing any of backtick, apostrophe, double quote, `$(`, `;`, `&`, `|`, `<`, `>` is an error naming the character.
  - **(b) trailing comment:** a non-comment, non-blank line with a `#` preceded by whitespace after non-space text (the T-TRK-28 awk `[^ ].*[ \t]#`) is an error. (A `#` inside quotes is a false positive by design: stricter is the safe side for a snippet that is run, and no snippet has one.)
  - **(c) unguarded switch:** a line containing `git switch main` that does not match `git switch main \|\| \{.*exit 1` is an error. The guard text after `|| {` stays as T-TRK-28 wrote it; the lint checks only that a guard with an `exit 1` is on the same line.

## Read first
- `.tasks/epics/TRK/tasks/T-TRK-28-*.md`: the Acceptance awk (third criterion), Decision "Comment rule" and "Guard shape", the handoff "Open" G5, and the reviewer's hazard list.
- `scripts/check-plan.mjs`: `checkPlan` (line ~910) and `main` (~925); `scripts/lib/plan-lint-trackers.mjs` for the pure-module style; `tests/check-plan.test.ts` head (`capture`, `roots`, the fixture builders) and its `repoRoot` constant.
- `.plan/PROTOCOL.md` §5 claim snippet, §6 step 5 recipe; `.tasks/README.md` "Working a task" claim block.

## Deliverables
1. `scripts/lib/plan-lint-snippets.mjs`: `lintSnippets(text, file)` as in Decision.
2. `scripts/check-plan.mjs`: `checkPlan` reads the two files when present, returns `snippetErrors`; `main` prints and fails on them. No other behaviour changes: snippet errors make `main` exit 1, but the tracker rendering stays gated on `validation.errors.length === 0` only, so a snippet error never blocks `--write` of the trackers (a doc edit must not stop a claim). Pin this in a test.
3. `.plan/PROTOCOL.md`: reword the three comment lines of Why 3 with no other change: §5 claim snippet "edit ONLY the task file: status: claimed, owner, claimed_at, and ccr (the next free CCR-EL-NNN) if it will touch spec/"; §6 step 5 recipe "2. .tasks root only: add the finding row to .tasks/FINDINGS.md, list the task in the epic README under .tasks/epics, and add it to the depends_on of the epic EXIT task" (two comment lines as today). Meaning unchanged.
4. `.tasks/README.md` claim block: the comment becomes "# release only a lock you created, and never remove a lock another agent holds" (no `;`); the status guard gains a message: `grep -q '^status: todo$' ... || { rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock; echo "not claimable: the task is not status todo (claimed by someone else, or the id is wrong)"; exit 1; }`.
5. `tests/check-plan.test.ts`: new `describe("snippet lint (T-TRK-30)")`, see Tests.

## Interface
```ts
// scripts/lib/plan-lint-snippets.mjs
export function lintSnippets(text: string, file: string): string[]
// checkPlan(...) result gains: snippetErrors: string[]   (main exits 1 when non-empty; trackers still render)
```

## Instructions
1. Write the module and its tests first against inline strings; the tests fail on an empty module.
2. Wire `checkPlan` and `main`; run `node scripts/check-plan.mjs` and read the four errors of Why 3 and nothing else (this proves the lint finds today's hazards on the real files).
3. Reword the four lines and the guard (Deliverables 3 and 4). Rerun: exit 0.
4. Mutation probes (below), each on a scratch copy of the module, each must fail a named test.
5. Re-run the T-TRK-28 acceptance awk over both files: it prints nothing (the new lint is a superset of it).

## Tests replaced (deleted / moved)
- **New:** in `tests/check-plan.test.ts`:
  - a clean fence (own-line comments, a guarded `git switch main || { ...; exit 1; }`) gives `[]`;
  - rule (a), one case per character (backtick, apostrophe, double quote, `$(`, `;`, `&`, `|`, `<`, `>`): each planted own-line comment errors and the message names the character and the 1-based line; the same character on a non-comment code line (for example `git status; git log` or `rm -f a; rmdir b`) does NOT trip rule (a);
  - rule (b): `node x.mjs # note` errors; a line of only `# note` does not; a `#` with no space before it (`${#x}`) does not;
  - rule (c): bare `git switch main` errors; `git switch main || exit 1` errors (no `{`); `git switch main || { rm -f a; exit 1; }` passes; a `git switch main` outside any fence is ignored;
  - fences: `bash` and `zsh` fences are linted, a `ts` fence is not; an indented fence inside a list item is linted; the closing fence ends the scan (a bad line after it is ignored); an unclosed fence errors;
  - `checkPlan` on a fixture root with a bad `.tasks/README.md` returns `snippetErrors` with the file name and `main` returns 1 and still writes both trackers with `--write` (the render is not gated on the snippet errors); on a fixture root with no README or PROTOCOL `snippetErrors` is `[]`;
  - the real docs: `lintSnippets` over `repoRoot/.plan/PROTOCOL.md` and `repoRoot/.tasks/README.md` is `[]` (the guard that fails the next bad edit).
- **Deleted:** none. **Kept unchanged:** every existing case of `tests/check-plan.test.ts` and `tests/check-step-10-plan-lint.test.ts`.

## Acceptance criteria
- [ ] `node scripts/check-plan.mjs` exits 0 on `main` after the rewording: `node scripts/check-plan.mjs; echo $?` ends `0`
- [ ] the lint finds today's hazards: on a checkout where only the module and the wiring are applied (before Deliverables 3 and 4), `node scripts/check-plan.mjs 2>&1 | grep -c 'check-plan: error:'` prints 4 (record this in the handoff)
- [ ] the T-TRK-28 awk still prints nothing: `awk '/^ *```sh/{f=1;next} /^ *```/{f=0} f && (/[^ ].*[ \t]#/ || (/#/ && /`/)) {print FILENAME": "$0}' .plan/PROTOCOL.md .tasks/README.md`
- [ ] the README claim guard prints a message: `grep -c 'not claimable: the task is not status todo' .tasks/README.md` prints 1, and the extracted claim block run in a scratch repo on a task with `status: claimed` (bash and `zsh -f` script mode) exits 1, prints that message and leaves no `.git/tsl-main.lock`
- [ ] no `;`, `<`, `>` in any comment line of any sh fence: `awk '/^ *```sh/{f=1;next} /^ *```/{f=0} f && /^ *#/ && /[;<>`&|]/' .plan/PROTOCOL.md .tasks/README.md` prints nothing
- [ ] `pnpm vitest run tests/check-plan.test.ts tests/check-step-10-plan-lint.test.ts` exit 0
- [ ] mutation probes, every one killed by a named test, 0 survivors: drop each of the nine characters from rule (a) (9 probes); drop rule (b); drop rule (c); make rule (c) accept `|| exit 1` without a brace; treat `bash` fences as not linted; do not close the fence at the closing line; report an unclosed fence as clean; gate the tracker render on `snippetErrors`; delete the real-docs test's file read (it must then fail, not pass vacuously, i.e. the test asserts both files were non-empty)
- [ ] `git diff main...HEAD --stat` lists the module, `scripts/check-plan.mjs`, `tests/check-plan.test.ts`, `.plan/PROTOCOL.md`, `.tasks/README.md` and this task file only; the diff of the two docs is the four comment lines and the one guard, nothing else
- [ ] `node scripts/check-plan.mjs --check-trackers` exits 0 on the merge result

## Pitfalls
- T-TRK-10, T-TRK-20 and T-TRK-21 edit the same files and are ordered AFTER this task (T-TRK-10 by the edge added in the filing commit, the other two through T-TRK-10). On a rebase conflict in PROTOCOL or README keep both sides' sentences; a later edit of a snippet must keep the lint green (it runs in `pnpm check` step 10).
- The lint must run on the real files in `pnpm check`'s check-step 10 (it runs `check-plan`), so a rule that flags today's text breaks every branch. Rewording first (Deliverables 3, 4), wiring second in the same commit series; the Acceptance order shows the 4 hazards BEFORE the rewording.
- A `#` in the fence that is not a comment (a shell `${#x}`, a `#` inside quotes) is a rule (b) false positive only when preceded by whitespace; keep the rule exactly that narrow, and do not try to parse shell quoting.
- Do not add `bash` as the only language: the fence language list is `sh|bash|zsh|shell` (today only `sh` is used; the others close the escape hatch).
- Do not widen rule (c) to require the lock `rmdir` text: T-TRK-28's reviewer mutations (drop `rmdir`, drop `rm -f owner`) are covered by the scratch-repo harness, not by a static line check; the lint's job is "guarded and exits".
- The guard rule is per `git switch main` line. A `git switch` of another branch (a worktree command) is not matched.

## Out of scope
- Any change to `.plan/PROTOCOL.md` or `.tasks/README.md` beyond the four comment lines and the one guard, a committed shell-behaviour harness for the snippets (the T-TRK-28 scratch-repo harness stays a handoff proof), and linting `sh` fences in other files (`.plan/DISPATCH.md`, task files).
- The rule that the switch guard comes after `until mkdir` (T-TRK-28 Pitfalls): ordering is not a per-line property; it stays a reviewer check.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-07T17:08Z · impl-T-TRK-30 · claimed → review
- Did: (1) new pure module `scripts/lib/plan-lint-snippets.mjs`: `lintSnippets(text, file)` returns `"<file>:<line>: <message>"` strings; fences `sh|bash|zsh|shell` (indented allowed), rule (a) one error per comment line naming every offending character of backtick, apostrophe, double quote, `$(`, `;`, `&`, `|`, `<`, `>`; rule (b) trailing comment `\S.*\s#` on a non-comment line; rule (c) a line holding `git switch main` (not followed by a word, `.`, `/` or `-` character, so `git switch mainline` is not matched) must match `git switch main || {.*exit 1`; an unclosed fence is an error at its opening line. (2) `scripts/check-plan.mjs`: exported `SNIPPET_FILES`, `checkPlan` reads the two files when present and returns `snippetErrors` (NOT folded into `errors`, so the tracker shim and the render are unchanged and `--write` still writes both trackers), `main` prints each as `check-plan: error: ...` and exits 1. (3) rewording, nothing else: `.plan/PROTOCOL.md` §5 claim comment (3 lines changed by 1: "edit ONLY the task file: ... ccr (the next free CCR-EL-NNN) if it will touch spec/") and the two §6 step 5 recipe comment lines ("... list the task in the epic README under .tasks/epics, ..." / "... the depends_on of the epic EXIT task"); `.tasks/README.md` claim comment "release only a lock you created, and never remove a lock another agent holds" and the status guard now ends `echo "not claimable: the task is not status todo (claimed by someone else, or the id is wrong)"; exit 1; }`. (4) `tests/check-plan.test.ts`: `describe("snippet lint (T-TRK-30)")`, the file now has 126 cases, all passing.
- Acceptance (worktree `../tsl-T-TRK-30`, branch `tsl/T-TRK-30-check-plan-snippet-lint`, commit below):
  - BEFORE the rewording (module and wiring only): `node scripts/check-plan.mjs 2>&1 | grep -c 'check-plan: error:'` prints 4 (exit 1): `.plan/PROTOCOL.md:95`, `:137`, `:138` (`<`, `>`) and `.tasks/README.md:58` (`;`), nothing else
  - AFTER: `node scripts/check-plan.mjs` exit 0 (461 tasks valid; two stale-tracker warnings on a branch by design)
  - the T-TRK-28 awk (code before `#`, or `#` with a backtick, in an sh fence) over both files prints nothing; the comment-character awk `f && /^ *#/ && /[;<>`&|]/` prints nothing; `grep -c 'not claimable: the task is not status todo' .tasks/README.md` prints 1
  - README claim guard harness (the claim block extracted with awk from the file, `<EPIC>`, `<id>`, `<your-id>` substituted by sed, run in a scratch git repo whose task has `status: claimed`): `bash` exit 1, prints the message, no `.git/tsl-main.lock`; `zsh -f` script mode exit 1, same message, no lock
  - `pnpm vitest run tests/check-plan.test.ts tests/check-step-10-plan-lint.test.ts` exit 0 (164 passed, then 126 + 38 in the full run)
  - `git diff main...HEAD --stat`: `.plan/PROTOCOL.md` (6), `.tasks/README.md` (4), this task file, `scripts/check-plan.mjs`, `scripts/lib/plan-lint-snippets.mjs`, `tests/check-plan.test.ts`; no tracker. The two docs' diff is 12 changed lines: the four comment lines (5 file lines) and the one guard
  - full `pnpm check` (diff touches scripts/**), ONE run on commit `4133ecb0`, started at load 45.25 (a shared machine, the load then rose to 140-185 for most of the 50 minutes): exit 1 only through the ratchet "8 unexpected failure(s), 3 known failure(s) still failing": the 3 KNOWN-FAILURE lines are the evaluate-decision differential; the 8 unexpected are all load timing: `packages/cli/test/analyze.test.ts` 4 cases (30 s timeouts: 32041, 30816, 63665, 32951 ms), `packages/cli/test/drt-gate.test.ts` 1 case (leakyExit shared worker), `packages/drt/test/tsrunner.test.ts` 3 timer-window cases (a chain of two timers, F6/F7 settle). Rerun alone at load 47 falling to 33: `pnpm vitest run packages/cli/test/analyze.test.ts packages/cli/test/drt-gate.test.ts packages/drt/test/tsrunner.test.ts` exit 0 (3 files, 213 passed). Every other step of the run passed, including check-step 10 (check-plan with the lint on the real files), `tests/check-plan.test.ts` (126) and `tests/check-step-10-plan-lint.test.ts` (38)
  - `node scripts/check-plan.mjs --check-trackers` on the merge result: NOT run here (trackers are stale on a branch by design, §5); it exited 0 at claim time on `0bf8dfc6`
- Tree: `63145c98f6041051d31be9c07f01fca7e6dfb1ef` (implementation commit `4133ecb0`, before this entry); base `0bf8dfc6` (the claim commit)
- Baseline-only: no
- Probes (mutations of the module, `check-plan.mjs` and the real-docs test, each run against `tests/check-plan.test.ts`; script in the agent scratchpad, files restored after every probe): 36 probes, 36 killed, 0 survivors. Rule (a): drop each of backtick, apostrophe, double quote, `$(`, `;`, `&`, `|`, `<`, `>` (9, each killed by its own "rejects X in a comment line" case; `;` and `<` also by cases that use them). Rule (b): drop it; `#` after any non-space (no whitespace needed); whitespace limited to a space (tab case). Rule (c): drop it; accept `|| exit 1` without a brace; accept `|| {` without an exit; drop the word boundary (`mainline`). Fences: bash, zsh and shell each unlinted (3); never close at the closing line; unclosed fence reported clean; open and close only at column 0 (2); rule (a) applied to every line; error line number off by one. Wiring: render gated on `snippetErrors`; `main` does not report them; folded into `errors` of `checkPlan`; PROTOCOL not read; README not read; the real-docs test reading `""` (it asserts both texts are longer than 1000 characters and hold at least 2 `sh` fences, so it fails instead of passing vacuously). One equivalent mutant was removed rather than reported: `split(/\r?\n/)` vs `split("\n")` behaved the same (every pattern tolerates a trailing carriage return), so the module uses `split("\n")` and the CRLF case pins the behaviour.
- Regenerated artifacts: unchanged (none touched; trackers untouched on the branch)
- Flakes: the 8 load-timing cases above (passed alone at load 47 to 33); `tests/test-tree-purity.test.ts` did not flake
- Evidence: commit `4133ecb0` on `tsl/T-TRK-30-check-plan-snippet-lint`; full-check log, mutation script and scratch-repo harness are in the agent scratchpad and `.tmp` (not committed)
- Deviations: (1) rule (c) matches `git switch main` followed by a non-word, non-`.`, `/`, `-` character (the task text says "a line containing `git switch main`"): a plain substring would flag a switch to a branch named `mainline` or `main-x`, which the Pitfalls say must not match ("a `git switch` of another branch is not matched"). (2) rule (a) reports ONE error per comment line that lists every offending character, not one error per character: the task says exactly 4 errors before the rewording, and PROTOCOL line 95 holds both `<` and `>`. (3) the first claim attempt hit the filing commit mid-write (the `git switch main` printed `D` for this task file because the primary tree was being updated by the filing commit `a283df83`); the guard exited "not claimable", the lock was released by the guard, nothing was committed; the second run claimed cleanly (`0bf8dfc6`, `--check-trackers` exit 0). (4) the worktree already had a tracked `.lake/config`, so only `.lake/build` was copied (`cp -Rc`), not the whole `.lake`.
- Open: none new. Noted, not filed: the lint treats a `#` after whitespace inside quotes as a trailing comment (by design, stated in the module comment and the task); and rule (c) is per line, so a guard wrapped over two lines would be refused (no snippet does that).
- Next: reviewer: rebase onto `main`, `node scripts/check-plan.mjs` exit 0, `--check-trackers` exit 0 on the merge result, re-run the acceptance awks and the README claim guard on a `status: claimed` scratch task. T-TRK-10 (then T-TRK-20, T-TRK-21) edit the same files and run after this task: a later edit of a snippet must keep `node scripts/check-plan.mjs` green (check-step 10).

### 2026-10-07T19:25Z · rev-T-TRK-30 · review → done
- Did: independent review (diff vs Deliverables, Out of scope, Pitfalls; both trackers untouched on the branch; diff of the two docs is exactly the four comment lines and the one guard). Re-ran the acceptance: BEFORE-claim docs (`0bf8dfc6`) through the new module give exactly 4 errors (`PROTOCOL.md:95`, `:137`, `:138`: `<`/`>`; `README.md:58`: `;`), the current docs 0; both T-TRK-28/T-TRK-30 awks print nothing; `grep -c 'not claimable: ...'` prints 1; the README claim block extracted from the file, run in a scratch repo on a `status: claimed` task: `bash` exit 1 and `zsh -f` exit 1, message printed, no lock left.
- Findings fixed in review (3 commits on the branch): (1) a real totality defect: the rule (b) pattern `/\S.*\s#/` backtracks quadratically on one long line with no `#` (32 KB line 2.3 s, 200 KB line minutes; many short lines and 13 MB of fences are fast). Now `/\s#/` on a non-comment line (equivalent: the first non-space character of a non-comment line is not `#`; 257 k random lines, 0 differences), linear. (2) five test gaps left alive by mutants of mine: CRLF closing fence (`\`\`\`\r`), errors of two separate fences, a second `#` inside a comment line and `$`/`${x}` in a comment, a fence-like line with an info string inside an open fence, `exit 2`/bare `exit` accepted as a guard, `#note` (no space after the `#`), a nested fence-open line, snippet errors reported while the plan itself has errors. 7 new cases (6 in a review `describe`), the file has 133 cases.
- Deviations judged: rule (c) word boundary (`git switch mainline` not flagged) APPROVED (the Pitfall says another branch is not matched); rule (a) one error per comment line naming every character APPROVED (needed for the exactly-4 count); the claim racing the filing commit (guard released the lock, nothing committed, second run clean) is harmless.
- Known limits, not blocking (stricter or narrower than the task text; none occurs in the real docs): rule (b) is a regex and reads `#` after whitespace inside quotes or a heredoc body as a trailing comment (`echo "a # b"`; the message does not say so); rule (c) is the literal text `git switch main`, so `git  switch main` (two spaces), `git -C x switch main` and a `git switch main` inside a comment or an echo string are not matched / are matched respectively; a guard wrapped over two lines is refused; only the fence languages `sh|bash|zsh|shell` exactly are linted (a `~~~` fence, an info string such as `sh title=x`, an uppercase `SH` and a 4-backtick outer fence are not); `lintSnippets(null)` throws. `${var#prefix}`, `$#`, `${#arr}` are not flagged (no whitespace directly before the `#`).
- Mutations (mine, each against `tests/check-plan.test.ts`): 46 runs on the module and `check-plan.mjs`; every non-equivalent mutant killed after the review tests. Equivalent: `\S.*\s#` -> `\S+\s#` (unanchored), the blank-line `continue`, `trimStart`. Rule (c) skipped on comment lines survives on purpose (undocumented behaviour, a `git switch main` in a comment is flagged).
- Acceptance on the rebased tree: see the merge report (full `pnpm check` below).
