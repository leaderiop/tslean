---
id: T-TRK-28
title: "The PROTOCOL and .tasks/README claim, filing and merge snippets guard `git switch main`, carry no executable or unparseable comments, and are stated to be run as a script, never pasted"
phase: TRK
lane: process
status: done
owner: impl-T-TRK-28
claimed_at: 2026-10-07T15:38Z
size: S
priority: normal
depends_on: [T-TRK-12, T-TRK-27]
human_gate: null
touches:
  - ".plan/PROTOCOL.md"
  - ".tasks/README.md"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T28]
fulfils: []
relates: [T-TRK-10, T-TRK-12, T-TRK-20, T-TRK-27]
---

# T-TRK-28 — Three snippet gaps found by the T-TRK-27 review (G1, G2, G3) and one the filer found (G4)

> **Filed 2026-10-07 under PROTOCOL §6 step 5 / §10** from the T-TRK-27 reviewer handoff ("Open" items G1, G2, G3, `.tasks/epics/TRK/tasks/T-TRK-27-protocol-primary-checkout-rule-merge-guard-branch-trackers.md`, merged on `main` @ 71079111). **Checked first:** `rg -n "git switch main|interactive_comments|run as a script|never pasted" .plan .tasks` finds no open task that covers any of them; T-TRK-27 left them on purpose (its Pitfalls: the `exit 1` note, and "do not change the §5 claim snippet"). **V8 order:** `.plan/PROTOCOL.md` and `.tasks/README.md` are also touched by open T-TRK-10 (shim citations) and `.plan/PROTOCOL.md` by open T-TRK-20 (§7, §9, §14 text). This task has no open prerequisite and is small, so it lands FIRST: the same commit that files it adds `T-TRK-28` to the `depends_on` of T-TRK-10 and of `T-TRK-EXIT` (T-TRK-20 depends on T-TRK-10, so it is ordered after this task transitively, as it is after T-TRK-27). T-TRK-12 and T-TRK-27 (both done, the last editors of these snippets) stay in `depends_on` so the edges are explicit.

## Goal
Every shell snippet that PROTOCOL and `.tasks/README.md` tell an agent to run (the §5 claim, the §6 step 5 filing, the §9 merge, the `.tasks` claim, merge and filing) either runs correctly as a script or stops with the lock released and nothing committed; and the text says they are run as a script.

## Why
1. **G1: `git switch main` is unguarded in the claim and merge snippets.** If the primary checkout is on another branch with a dirty file that conflicts with `main`, `git switch main` fails and the snippet carries on. In the merge snippet `git merge --ff-only tsl/<id>` then says "Already up to date" (the branch is checked out and merged into itself), `--write` runs, and the tracker commit lands on the checked-out task branch (a branch-side tracker edit, which §5 forbids and §9 step 2 bounces); in the claim snippet the claim commit lands on the wrong branch. The lock is released only by the last line, after the damage. Reproduced in a scratch repo by the T-TRK-27 reviewer.
2. **G2: the snippets break when pasted into an interactive zsh without `interactive_comments`** (the user's zsh does not set it; `zsh -f -i` reproduces). A trailing `# ...` becomes arguments: the guard line gets `parse error near #` (so the `--ff-only` does not run) and a trailing comment on the `git commit` line carries a backticked `git merge --squash`, which zsh executes as a command substitution (it ran `git merge --squash` in the reviewer's test). Re-checked by the filer: a backticked text on an own-line `# ...` comment is also executed (the line fails with `command not found: #` but the substitution already ran), so own-line comments must be backtick-free too. The same is true of the §6 step 1 worktree lines and the §6 step 5 filing recipe, which carry trailing and backticked comments.
3. **G3: `exit 1` in the guards closes a pasted interactive shell.** Already named in T-TRK-27 Pitfalls ("the snippet is run from a script or a one-shot shell, not pasted"); no PROTOCOL text says it. One explicit statement resolves G2 and G3 together: snippets are run as a script (`bash -c`, `zsh -c`, or a saved file), never pasted into a long-lived interactive shell.
4. **G4 (found by the filer): the `.tasks/README.md` merge snippet lacks the T-TRK-27 `--ff-only` guard.** T-TRK-27's `touches` was PROTOCOL only, so the README copy (`git merge --ff-only tsl/<id>-<slug>` with no `||`) still carries on to `--write` and leaves the lock held after a failed fast-forward. Same file, same guard, same task.

## Findings addressed
- T28 (new): G1, G2, G3, G4.

## Decision
- D-01 and PROTOCOL §5 as written: this task changes snippet text and adds one sentence, not the protocol.
- **Statement (one sentence, in §5 under the claim snippet, pointed to from §9 and from `.tasks/README.md` "Working a task"):** "Every shell snippet in this protocol and in `.tasks/README.md` is run as a script (`bash -c '...'`, `zsh -c '...'`, or a saved file), never pasted into a long-lived interactive shell: `exit 1` in a guard would close that shell, and an interactive zsh without `interactive_comments` treats a `#` comment as arguments (a parse error on a guard line, a backticked comment executed)."
- **Comment rule (applies to every fenced `sh` block in PROTOCOL and `.tasks/README.md`):** a comment is on its own line, starts the line, and contains no backtick. Prose that needed a backtick (the squash note, the `fulfils` note, `git commit -- <path>` rejects an untracked one) moves out of the fence into the sentence after it, where backticks are ordinary markdown.
- **Guard shape (identical to the existing ff-only and status guards, and only reachable after this snippet's own `mkdir` succeeded, so it can only release the lock this snippet created):**
  `git switch main || { rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock; echo "git switch main failed: clean or stash the primary checkout, then redo from the top"; exit 1; }`
- No mechanical gate: a `check-plan` rule over snippet text is a new task with its own DoD row; the executable acceptance below (a scratch-repo test in bash and zsh) is the proof, as for T-TRK-27.

## Read first
- `.plan/PROTOCOL.md` §5 (claim snippet and the bullets under it), §6 steps 1 and 5 (the two `sh` blocks), §9 step 3 (merge snippet and the sentence after it), §11 rules 8 and 9.
- `.tasks/README.md` "Working a task" (the three `sh` blocks: claim, merge, filing; the paragraph above them).
- The T-TRK-27 handoff log (both entries: the scratch-repo probes (a) to (d) are the model for the tests here).

## Deliverables
Only `.plan/PROTOCOL.md` and `.tasks/README.md`.
1. **G1 guard.** `git switch main` becomes the guarded form above in all four places: PROTOCOL §5 claim snippet, PROTOCOL §9 merge snippet, `.tasks/README.md` claim block, `.tasks/README.md` merge block. The §5 claim snippet's later `grep -q '^status: todo$' ... || { ...; exit 1; }` guard and the §9 `--ff-only` guard are unchanged.
2. **G4 guard.** The `.tasks/README.md` merge block's `git merge --ff-only tsl/<id>-<slug>` line gains the same guard text as PROTOCOL §9 (`|| { rm -f ...owner; rmdir .git/tsl-main.lock; echo "ff-only failed: ..."; exit 1; }`).
3. **G2 comments.** In every fenced `sh` block of both files, move each trailing comment to its own line above the line it describes, and drop every backtick from any comment line. The squash note (PROTOCOL §9 `git commit` line) and the `fulfils` note (PROTOCOL §9 ff-only line) move into the prose after the snippet with their wording unchanged; the `.tasks/README.md` untracked-file note (`git commit -- <path>` rejects an untracked one) moves into the sentence after its block. The §6 step 1 worktree block and the §6 step 5 filing recipe get the same treatment.
4. **G3 statement.** The Decision sentence, placed in PROTOCOL §5 directly under the claim snippet, with a pointer ("see §5") added after the §9 merge snippet and in the `.tasks/README.md` paragraph above its claim block. Nothing else in §5 to §14 changes.

## Interface
Documentation only. The snippets' behaviour changes only on the two failure paths named above.

## Instructions
1. Re-read the snippets on `main` at claim time (T-TRK-10 and T-TRK-20 are not merged yet, so line numbers differ; locate by text).
2. Make the four edits. Keep every other sentence of §5 to §14 and every other README line byte-identical (`git diff main -- .plan/PROTOCOL.md .tasks/README.md` shows only these hunks).
3. Build the scratch harness under `mktemp -d` (delete it afterwards; do not commit it): a repo with `main`, a stub `scripts/check-plan.mjs` that appends its argument to `.calls` and exits 0, a task file `t.md` with `status: todo`, a branch `tsl/x-y` that is a descendant of `main`, and a second branch `other`. Extract each snippet from the PROTOCOL / README text with `awk` (the fenced block that contains `git merge --ff-only`, the one that contains `status: todo`), substitute the `<...>` placeholders with `sed`, and run it. Never retype a snippet by hand: the test must run the text that is in the file.
4. Run every case below in **bash** (`bash snippet.sh`), in **zsh script mode** (`zsh -f snippet.sh`), and, for the happy and comment cases, in the **zsh paste simulation** `zsh -f -i < snippet.sh` (stdin, no `interactive_comments`). Record each exit status and `ls .git/tsl-main.lock`.
5. Mutation check: for each guard, delete it (or its `rmdir`, or its `exit 1`) from the extracted copy and show the matching case fails (killed). The T-TRK-27 mutation list is the template.

## Tests replaced (deleted / moved)
- None. `tests/check-plan.test.ts` does not assert snippet text. Keep it passing.

## Acceptance criteria
- [x] G1 guard in all four snippets: `grep -c 'git switch main || { rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock;' .plan/PROTOCOL.md` prints 2, the same `grep -c` on `.tasks/README.md` prints 2, and `grep -n '^ *git switch main *$' .plan/PROTOCOL.md .tasks/README.md` prints nothing
- [x] G4 guard: `grep -n 'git merge --ff-only tsl/<id>-<slug> ||' .tasks/README.md` shows one line containing `rmdir .git/tsl-main.lock` and `exit 1`; `grep -c 'git merge --ff-only tsl/<task-id>-<slug> ||' .plan/PROTOCOL.md` prints 1
- [x] no trailing or backticked comment in any `sh` fence: `awk '/^ *```sh/{f=1;next} /^ *```/{f=0} f && (/[^ ].*[ \t]#/ || (/#/ && /`/)) {print FILENAME": "$0}' .plan/PROTOCOL.md .tasks/README.md` prints nothing (no line in a fence has code before a `#`, and no line with a `#` has a backtick)
- [x] the run-as-a-script statement is present: `grep -n 'never pasted into a long-lived interactive shell' .plan/PROTOCOL.md .tasks/README.md` shows the sentence once in PROTOCOL §5 and a "see §5" pointer line in `.tasks/README.md`; `grep -n 'see §5' .plan/PROTOCOL.md` shows the pointer after the §9 merge snippet
- [x] scratch test, G1 (bash, `zsh -f` script mode): primary on branch `other` with a dirty `t.md` that conflicts with `main`; the claim snippet and the merge snippet each exit 1, print the guard message, `.git/tsl-main.lock` is absent, `.calls` is empty (`--write` did not run), and `git rev-parse other` and `git log -1 other` are unchanged (no commit on the checked-out branch). The same cases WITHOUT the new guard (mutation) put the tracker commit on `other` (killed)
- [x] scratch test, G1 own-lock only: with a foreign `.git/tsl-main.lock` and `owner` file pre-created, the snippet (run under `timeout 5`) blocks in the `until mkdir` loop, prints nothing from a guard, and the foreign lock and its owner file are intact afterwards
- [x] scratch test, G4: the `.tasks/README.md` merge block on a diverged `main` (bash and `zsh -f`): exit 1, lock absent, `.calls` empty
- [x] scratch test, happy paths (bash, `zsh -f`, and `zsh -f -i < snippet.sh`): claim and merge each complete, `.calls` shows `--write` then `--check-trackers`, lock absent at the end, and in the paste simulation no output contains `parse error` and no marker command planted in a backticked comment of a probe copy runs
- [x] scratch test, paste simulation of a failure path: `zsh -f -i < snippet.sh` on the G1 and the ff-only failure cases closes the shell (that is the stated G3 behaviour), the lock is absent and `.calls` is empty; cite it as the reason for the statement
- [x] only those hunks changed: `git diff --stat main...HEAD` lists `.plan/PROTOCOL.md`, `.tasks/README.md` and this task file only; `git diff main -- .plan/PROTOCOL.md .tasks/README.md | grep '^[-+]' | grep -v '^[-+][-+]'` shows no changed line outside the snippets, the squash/`fulfils`/untracked-file prose and the statement
- [x] `pnpm vitest run tests/check-plan.test.ts` exit 0; `node scripts/check-plan.mjs` exit 0 (advisory stale-tracker warning on a branch is by design, §5)

## Pitfalls
- T-TRK-10 and T-TRK-20 also edit these files. T-TRK-10 depends on this task (the filing commit added the edge) and T-TRK-20 is after T-TRK-10. On a rebase conflict in §9 or in the README claim block, keep both sides' sentences.
- The guard must stay AFTER the `until mkdir` line: before it, a failed switch would `rmdir` a lock another agent holds. Do not move it, and do not add a second `rmdir` anywhere the snippet has not itself created the lock (§11 rule 8).
- A backtick in a comment is executed even on an own-line comment in an interactive zsh. The no-backtick rule covers own-line comments too; moving a comment to its own line is not enough if it keeps the backticks.
- Do not change the §9 squash note's wording or meaning when moving it out of the fence: it must still say that after `git merge --squash` the reviewer uses `git add .plan/TRACKER.md .tasks/TRACKER.md` and a plain `git commit -m "<task-id>: <summary> (CCR-EL-NNN)"`, because `-- <paths>` would commit only the two trackers and leave the squashed changes staged.
- `exit 1` remains in the guards: the fix for a pasted shell is the statement, not removing the exit (a snippet that cannot stop on failure is worse).

## Out of scope
- Any `scripts/` or `tests/` change, a `check-plan` snippet lint, and a committed snippet test file (the scratch harness is proof for the handoff, not a repo file; a permanent test is its own task).
- The `.plan/DISPATCH.md` and `.plan/RISKS.md` prose that mentions the lock (no runnable snippet there), and the two M0 handoff logs.
- Rewording any §11 rule or other §5 to §14 text.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-07T15:55Z · impl-T-TRK-28 · claimed → review
- Did: `.plan/PROTOCOL.md` and `.tasks/README.md` only (text). (1) G1: `git switch main` is `git switch main || { rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock; echo "git switch main failed: clean or stash the primary checkout, then redo from the top"; exit 1; }` in PROTOCOL §5 claim and §9 merge and in the README claim and merge blocks, always after the snippet's own `until mkdir` line. (2) G4: the README merge block's `git merge --ff-only tsl/<id>-<slug>` line carries the same ff-only guard text as PROTOCOL §9. (3) G2: in every fenced `sh` block of both files (PROTOCOL §5, §6 step 1, §6 step 5, §9; README claim, merge, filing) each trailing comment is now on its own line above the line it describes and no comment line has a backtick; the squash note and the `fulfils` note moved into one prose paragraph after the §9 snippet, the README untracked-file note into the sentence after the filing block, the PROTOCOL §6 step 5 untracked-file note into the sentence after its block. (4) G3: the Decision sentence sits directly under the §5 claim snippet; "(see §5)" at the end of the §9 paragraph after the merge snippet; a "see §5 of `.plan/PROTOCOL.md`" pointer sentence in the README paragraph above the claim block.
- Acceptance (run in the worktree on the commit below):
  - `grep -c 'git switch main || { rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock;' .plan/PROTOCOL.md` -> 2; same on `.tasks/README.md` -> 2; `grep -n '^ *git switch main *$' .plan/PROTOCOL.md .tasks/README.md` -> nothing
  - `grep -n 'git merge --ff-only tsl/<id>-<slug> ||' .tasks/README.md` -> one line (70), contains `rmdir .git/tsl-main.lock` and `exit 1`; `grep -c 'git merge --ff-only tsl/<task-id>-<slug> ||' .plan/PROTOCOL.md` -> 1
  - the task's awk (code before `#`, or `#` with a backtick, inside an sh fence) over both files -> nothing; a stricter probe (any apostrophe or double quote in an own-line comment of an sh fence) -> 0 lines
  - `grep -n 'never pasted into a long-lived interactive shell'` -> PROTOCOL line 106 (§5, once) and README line 42 (pointer); `grep -n 'see §5' .plan/PROTOCOL.md` -> line 224 (after the §9 merge snippet)
  - scratch harness (below), 42 cases, 0 FAIL: for each of the four snippets extracted from the files with awk and run (never retyped): happy in bash, `zsh -f` script and `zsh -f -i < snippet` (exit 0, `.calls` is `--write` then `--check-trackers`, lock absent, no `parse error`, main moved by one commit); G1 (primary on `other` + dirty conflicting `t.md`) in all three shells: exit 1, guard message, lock absent, `.calls` empty, `other` and `main` unchanged; foreign lock + owner pre-created, bash and `zsh -f` under `timeout 5`: exit 124, no output, lock and owner file intact, `.calls` empty; G4/ff-only (diverged `main`, PROTOCOL and README merge) in all three shells: exit 1, `ff-only failed` message, lock absent, `.calls` empty. In the paste simulation both the G1 and the ff-only failure close the shell (exit 1): the G3 behaviour, the reason for the statement.
  - paste probes: control probe copy with a backticked own-line and a trailing comment: `zsh -f -i` RUNS both markers, bash and `zsh -f` script mode run neither; the OLD merge snippet from `main` pasted into `zsh -f -i` prints `parse error near #`, the ff-only line never runs; backtick-in-comment lines in the new fences: 0.
  - `git diff --stat main...HEAD` -> `.plan/PROTOCOL.md`, `.tasks/README.md` and this task file only (plus no tracker); `git diff main -- .plan/PROTOCOL.md .tasks/README.md | grep '^[-+]' | grep -v '^[-+][-+]'` reviewed line by line: only snippet lines, the squash/`fulfils`/untracked-file prose, the statement and pointers; 5 hunks in `git diff main...HEAD` for the two files
  - `pnpm vitest run tests/check-plan.test.ts` -> exit 0 (97 passed); `node scripts/check-plan.mjs` -> exit 0 (459 tasks valid); `node scripts/check-front-hygiene.mjs` -> exit 0; `pnpm typecheck:packages` -> exit 0
  - `node scripts/check-plan.mjs --check-trackers` on the merge result -> NOT run here (trackers are stale on a branch by design, §5); at claim time it exited 0 on `23e9049a`
- Tree: `92ddac08323458de3add7f39b072866e1f0bdc3d` (implementation commit `59ee193a`, before this entry); base `23e9049a` (the claim commit; `main` has since moved to `97a1e739` without touching these two files, the reviewer rebases)
- Baseline-only: no full `pnpm check` (no scripts/**, vitest config, package.json, lockfile, lakefile or schema in the diff); cheap gate only, no generator input touched so no `--check` form is relevant
- Probes (mutations on the extracted copies, harness arg; every one killed, 0 survivors):
  - drop the whole switch guard: 12 FAIL (G1 cases in all three shells, all four snippets; the tracker commit lands on `other`, `.calls` shows `--write`)
  - drop `rmdir` from the switch guard: 12 FAIL (lock PRESENT after exit 1)
  - drop `exit 1` from the switch guard: 12 FAIL (snippet carries on, `--write` ran, commit on `other`)
  - drop the whole ff-only guard (PROTOCOL and README merge): 6 FAIL (diverged case: `--write` ran and the tracker commit landed)
  - drop `rmdir` from the ff-only guard: 6 FAIL (lock PRESENT)
  - drop `exit 1` from the ff-only guard: 6 FAIL (`--write` ran)
  - the foreign-lock case is intentionally not killed by these: the guards are unreachable until this snippet's own `mkdir` succeeded, and it stayed green in every mutation
  - a pre-fix run of the harness itself killed my first README claim text (see Deviations 1)
- Regenerated artifacts: unchanged (none touched; trackers untouched on the branch)
- Flakes: none; load average 10 at the cheap gate
- Evidence: commit `59ee193a` on tsl/T-TRK-28-protocol-snippets-guard-switch-main; harness and run logs are in the agent scratchpad (not committed)
- Deviations: (1) the README claim comment "never remove another agent's" became "never remove a lock another agent holds": the first paste run of the README claim (zsh -f -i) failed (exit 1, lock left PRESENT) because the apostrophe in an own-line comment opens a quote that swallows the following lines; the no-backtick rule is not enough in a pasted zsh, an unbalanced quote or `$(` in a comment is also unsafe. Accepted: wording only, no behaviour change. (2) the squash note says "in place of the commit line" instead of "here" (it is no longer on that line); meaning unchanged. (3) one added clause in the §9 paragraph: "Run the snippet as a script, never pasted (see §5)", and own-line comments "a new file must be added by path first (see the sentence after this block)" in both filing recipes (the original comment held the backticked part). (4) the README `fulfils` comment lost its backticks: "if the task has a fulfils list (fulfils: [T-…]), ...". (5) the stale zsh "claim and merge each complete" paste cases use a stub `check-plan.mjs`; the real `--write` was exercised by the real claim made from the primary checkout with the same text before this change.
- Open: (G5, for a filer, not blocking) own-line comments still run as commands in a pasted interactive zsh (`zsh: command not found: #`), and a comment with `<`, `(`, `*`, `[` or `^` prints a harmless glob or redirect error ("no such file or directory: next", "number expected", "no matches found", "unknown file attribute"); only a backtick, `$(` or an unbalanced quote does damage. The statement forbids pasting, so this is cosmetic; a snippet lint in `check-plan` (backtick, `$(` or quote inside an sh-fence comment, trailing comment) would be its own task. Also noted: the README claim block's `grep ... status: todo` guard prints no message (unchanged on purpose, out of scope).
- Next: reviewer: rebase onto `main`, re-run the acceptance above (the harness is reproducible from the two files; extract the four fenced blocks with awk as the task says), run the §9 merge snippet from the primary checkout (the new guarded form), `node scripts/check-plan.mjs --check-trackers` must exit 0 on the merge result. T-TRK-10 and T-TRK-20 edit the same files; on a conflict keep both sides' sentences.

### 2026-10-07T18:20Z · rev-T-TRK-28 · review → done
- Did: independent review by execution; no change to `.plan/PROTOCOL.md` or `.tasks/README.md` (this entry and `status: done` only). Rebased the branch onto `main` @ 9b132056 (clean, no conflicts), merged with the new guarded §9 snippet from the branch text itself as a script under `.git/tsl-main.lock` with an owner file.
- Acceptance (own harness, not the implementer's; the four snippets extracted from the branch files with awk, placeholders substituted with sed, run in scratch repos with a node stub `check-plan` that logs its args and touches both trackers):
  - 60 unmutated cases, 0 deviations, in bash, `zsh -f snippet` and `zsh -f -i < snippet` for PROTOCOL claim, PROTOCOL merge, README claim, README merge: happy (rc 0, calls `--write` then `--check-trackers`, lock absent, no `parse error`, main moved); G1 (primary on `other` with a dirty file that conflicts with `main`; for the merges also primary on the branch under merge, dirty): rc 1, guard message, lock absent, `.calls` empty, checked-out branch HEAD and `main` unchanged; ff-only failure on a diverged `main` (both merge snippets): rc 1, message, lock absent, calls empty; foreign lock plus owner pre-created (and the G1 setup together) under `timeout -s KILL 4`: blocks in `until mkdir`, no guard output, foreign lock and `owner` intact, calls empty (rc 137 is the timeout kill).
  - race: snippet A (stub sleeps 2.5 s per call) holds the lock, snippet B started 0.7 s later: the lock existed in every 0.15 s sample while A ran, B produced no output until A was done, A exit 0 with its merge and tracker commit intact; B then hit the ff-only guard (main had moved), exit 1, released only its own lock, lock absent at the end. Two claim snippets for two tasks run concurrently: both exit 0, two serial claim commits, lock absent.
  - 78 mutations of the extracted copies (per snippet: drop the whole switch guard, drop its `rmdir`, its `rm -f owner`, its `exit 1`; per merge snippet the same three plus the whole guard for ff-only; and the switch guard moved BEFORE `until mkdir` (the Pitfall), which makes a foreign lock be removed): 78 killed, 0 survivors (each shows the tracker commit on the checked-out branch, `--write` run, a lock left PRESENT, or the foreign lock destroyed).
  - real check-plan: in a scratch CLONE of `main` the README claim (bash) and the PROTOCOL claim (`zsh -f -i < snippet`) claimed two real tasks with the real `node scripts/check-plan.mjs --write`, then the rebased branch merged with the README merge snippet (`zsh -f` script) and a second branch with the PROTOCOL merge snippet (`zsh -f -i`); `--check-trackers` exit 0 after every step, lock absent, no `parse error`. A first PROTOCOL merge attempt on a branch that was no longer a descendant correctly hit the ff-only guard (rc 1, lock released).
  - grep for hazards in every fenced `sh` block of both files: 0 backticks, 0 apostrophes or double quotes in comments, 0 `$(` in comments, 0 trailing comments; the 24 own-line comments each pasted alone into `zsh -f -i`: none creates a file; 22 print only `command not found: #` or a glob/redirect/number error; one (README claim, "release only a lock you created; never remove a lock another agent holds") executes its tail after the `;` as a command (`command not found: never`), harmless today.
  - the acceptance greps of the task: all as stated (2 and 2 guard counts, 0 bare `git switch main`, ff-only guard in both files, awk comment rule prints nothing, statement once in §5 plus pointers at PROTOCOL line 224 and README line 42); `git diff --stat main...HEAD` is the two docs plus this task file, no tracker; hunks read line by line: only snippets, the moved squash/`fulfils`/untracked-file prose, the statement and pointers.
  - `pnpm vitest run tests/check-plan.test.ts` exit 0 (99 passed); `node scripts/check-plan.mjs` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `pnpm typecheck:packages` exit 0. No full `pnpm check` (no scripts/**, config, package.json, lockfile, lakefile or schema in the diff).
- Tree: docs only; implementation rebased to `6bc55645` (was `59ee193a`), base `9b132056`
- Baseline-only: no
- Probes: 78 mutations, 78 killed, 0 survivors (above)
- Regenerated artifacts: unchanged (both trackers regenerated on `main` by the merge snippet)
- Flakes: none (load average about 18 to 24 on a shared machine; the first timeout harness hung on `zsh -i`, which ignores SIGTERM, so the harness uses `timeout -s KILL`; a harness fix, not a snippet defect)
- Evidence: reviewer harness in the agent scratchpad (not committed)
- Deviations: judged and accepted: (1) README comment rewording (no apostrophe), (2) "in place of the commit line", (3) the extra clauses (pointer in the §9 paragraph, the "see the sentence after this block" comments), (4) the README `fulfils` comment without backticks, (5) the stub `check-plan` in the implementer's paste cases (covered here by one real `--write` run through the real claim and merge snippets in a scratch clone).
- Open: (G5, report-only, for a filer; not blocking) (a) own-line comments still execute in a pasted interactive zsh without `interactive_comments`: `command not found: #`, and a comment with `;`, `&`, `|`, `<`, `>`, `(`, `*`, `[`, `^` or `$` can run a tail, redirect or glob; today the only hazardous character left is the `;` in the README claim comment (it runs `never ...`, which is not a command). The statement forbids pasting, so this is cosmetic. (b) A snippet lint in `check-plan` IS warranted (cheap, same awk as the acceptance line): fail on a backtick, apostrophe, double quote, `$(`, `;`, `&`, `|`, `<` or `>` in a comment line, or a trailing comment, in any `sh` fence of PROTOCOL and `.tasks/README.md`, plus a fence containing `git switch main` without the guard text; an apostrophe already broke a pasted zsh once during this task. The `;` comment would need rewording in the same task (README claim, "release only a lock you created; never remove a lock another agent holds"). (c) The README claim `grep ... status: todo` guard prints no message (unchanged on purpose).
- Next: none for this task.
