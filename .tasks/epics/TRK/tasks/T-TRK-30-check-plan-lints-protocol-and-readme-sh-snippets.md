---
id: T-TRK-30
title: "check-plan lints every sh fence of PROTOCOL and .tasks/README: no unsafe comment character, no trailing comment, every git switch main guarded; the README claim guard prints a message"
phase: TRK
lane: process
status: in-progress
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
