---
id: T-TRK-32
title: "The snippet lint parses shell quoting and heredocs, matches git switch main in every spelling, lints every fence spelling, is total on any input and linear on a long guard line"
phase: TRK
lane: process
status: claimed
owner: impl-T-TRK-32
claimed_at: 2026-10-08T00:05Z
size: S
priority: normal
depends_on: [T-TRK-30]
human_gate: null
touches:
  - "scripts/lib/plan-lint-snippets.mjs"
  - "tests/check-plan.test.ts"
  - ".plan/PROTOCOL.md"
  - ".tasks/README.md"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T32]
fulfils: []
relates: [T-TRK-10, T-TRK-20, T-TRK-21, T-TRK-28, T-TRK-30]
---

# T-TRK-32 — Close the known limits of the snippet lint (T-TRK-30 reviewer)

> **Filed 2026-10-07 under PROTOCOL §6 step 5 / §10** from the T-TRK-30 reviewer handoff, "Known limits, not blocking" (`.tasks/epics/TRK/tasks/T-TRK-30-check-plan-lints-protocol-and-readme-sh-snippets.md`, merged on `main` @ 49c8648b) (`[claude-gapfiller]`). **Checked first:** `rg -n "plan-lint-snippets|snippet lint" .plan .tasks scripts tests` finds only T-TRK-28, T-TRK-30 and their reports; no open task covers these limits (T-TRK-30 Out of scope names "do not try to parse shell quoting" as a Pitfall, which this task lifts on purpose, because the reviewer found the false positive and the false negatives below). **V8 order:** this task touches `tests/check-plan.test.ts`, `.plan/PROTOCOL.md` and `.tasks/README.md`; the open tasks that also touch them are T-TRK-10 (all three), T-TRK-20 (`.plan/PROTOCOL.md`) and T-TRK-21 (`tests/check-plan.test.ts`). It depends only on the done T-TRK-30, so it lands FIRST: the filing commit adds `T-TRK-32` to the `depends_on` of T-TRK-10 and of `T-TRK-EXIT`; T-TRK-20 and T-TRK-21 depend on T-TRK-10 and are ordered after this task transitively. No cycle is possible.

## Goal
`lintSnippets` (`scripts/lib/plan-lint-snippets.mjs`) stops mis-reading shell it does not parse: no false positive on a `#` that is not a comment, no false negative on an unguarded `git switch main` or on a fence it does not recognise, no throw on a non-string, no quadratic time on one long line. Nothing in the real `.plan/PROTOCOL.md` and `.tasks/README.md` changes meaning (a comment or guard rewording only if a real line trips a new rule).

## Why
The T-TRK-30 reviewer found nine limits, all outside the real docs today, all reachable by the next snippet edit (T-TRK-10, T-TRK-20 and T-TRK-21 still edit these files):
1. Rule (b) is `/\s#/` on a non-comment line: `echo "a # b"`, `printf 'x # y'` and a `#` inside a heredoc body (`cat <<'EOF'` ... `EOF`) are flagged as trailing comments, and the message does not say a quote or heredoc may be the cause, so the author cannot tell a real trailing comment from a false positive.
2. Rule (c) is the literal text `git switch main`: `git  switch  main` (two spaces) and `git -C x switch main` are not matched (false negative: an unguarded switch passes), while a `git switch main` inside a comment line or an `echo "... git switch main ..."` string IS matched (false positive).
3. Only fences whose info string is exactly `sh|bash|zsh|shell` are linted: a `~~~` fence, an info string with attributes (`sh title=x`), an uppercase `SH` and a four-backtick outer fence (a fence holding an inner three-backtick example) are not linted at all.
4. `lintSnippets(null)` (a caller that passes `undefined` from a failed read) throws a `TypeError` instead of returning an error.
5. Rule (c)'s `GUARDED_SWITCH = /git switch main \|\| \{.*exit 1/` backtracks on a long line made of repeated `git switch main || {` with no `exit 1` (the `.*` is retried from every start): a pathological 200 KB line is slow; the lint must be total and linear on its input (T-TRK-30's review fixed the same defect in rule (b)).

## Findings addressed
- T32 (new): the T-TRK-30 reviewer's known limits, closed in full (items 1 to 5 above).

## Decision
- D-01 and PROTOCOL §5 as written; this task changes the lint, not the protocol. Stricter stays the safe side: where the lint cannot tell (an unbalanced quote at end of line, an unknown fence), it keeps the T-TRK-30 behaviour (flag, or lint).
- **Quoting.** Rule (b) scans each non-comment line left to right with a small state machine over `'...'` (no escapes inside), `"..."` (backslash escapes the next character), and an unquoted backslash escape; a `#` is a trailing comment only when it is outside every quote, at the start of a word (start of line or preceded by whitespace), and follows non-space text. `${#x}`, `$#` and `a#b` remain unflagged. A `#` inside a quote is not flagged.
- **Heredocs.** A line holding `<<WORD`, `<<-WORD`, `<<'WORD'` or `<<"WORD"` (outside quotes) opens a heredoc whose body is every following line up to the line that is exactly `WORD` (after trimming leading tabs for `<<-`); no rule applies to a body line (a heredoc body is data, not a snippet line), the terminator line is not linted either. An unterminated heredoc at the closing fence is an error of its own ("unterminated heredoc WORD opened at line N"), like an unclosed fence.
- **Message when a quote or heredoc is in play.** When rule (b) flags a line that contains a quote character or a `<<`, the message says so: `a trailing comment (this line also holds a quote or a heredoc marker: if the # is inside it, the lint could not tell; put the comment on its own line above)`. A line with no quote and no `<<` keeps the T-TRK-30 message verbatim.
- **Rule (c).** The matcher is `git` then optional global options (`-C <path>`, `-c <k=v>`, `--git-dir=...`, `--work-tree=...`, `--no-pager`) then `switch` then `main`, each separated by one or more spaces or tabs, with the T-TRK-30 word boundary after `main` (`git switch mainline` is not matched). Rule (c) applies to the code part of a line only: the text of a comment line and the text inside quotes are skipped (a `git switch main` inside `echo "..."` or `# ...` is not matched). The guard is matched with the same whitespace tolerance and stays "on the same line, `|| {` ... `exit 1`".
- **Fences.** A fence opens at `^\s*(```+|~~~+)\s*(sh|bash|zsh|shell)\b[^`]*$` case-insensitively (an info string with attributes, an uppercase name) and closes at a line holding only the SAME fence character repeated at least as many times as the opener (a four-backtick fence is closed by four or more backticks, so an inner three-backtick example does not close it); its body is linted as before. A four-backtick or tilde fence of another language (a `markdown` outer fence that holds an `sh` example) is not entered, so an inner `sh` example inside a non-shell outer fence is not linted: state this in the module comment.
- **Totality.** `lintSnippets(text, file)` with a non-string `text` returns `[<file>: lintSnippets needs a string, got <typeof>]` (one error, no throw); a non-string `file` is rendered with `String(file)`. No rule uses an unbounded backtracking pattern: the guard check is a linear scan (`indexOf` steps), and a 200 KB line of repeated `git switch main || {` finishes under 1 s on any host (the test measures a RATIO of the doubled input, see Tests, never an absolute time).

## Read first
- `scripts/lib/plan-lint-snippets.mjs` (all of it; 90 lines) and the T-TRK-30 handoff "Known limits", "Probes" and the quadratic-backtracking review finding.
- `tests/check-plan.test.ts` `describe("snippet lint (T-TRK-30)")` and the review `describe` (133 cases): the helper names, the `fence(...)` builders, the real-docs test.
- `.plan/PROTOCOL.md` §5 and §6 step 5 and `.tasks/README.md` "Working a task": every `sh` fence must stay clean under the stricter rules (grep for `<<`, quotes holding a `#` and `git -C`).

## Deliverables
1. `scripts/lib/plan-lint-snippets.mjs`: the quote-aware rule (b), the heredoc skip and its unterminated error, the message that names quoting, the tolerant and comment/quote-aware rule (c), the extended fence recogniser with matching close, and the total, linear entry point. Module comment updated (the "A `#` inside quotes is a rule (b) false positive by design" sentence is deleted; the new limits are stated: heredoc delimiters computed by expansion, a quote spanning lines, `eval` and `$(...)` strings are not parsed).
2. `tests/check-plan.test.ts`: a new `describe("snippet lint, quoting and spellings (T-TRK-32)")`, see Tests. Every T-TRK-30 case stays unchanged.
3. `.plan/PROTOCOL.md`, `.tasks/README.md`: only if a real line trips a new rule (it should not): then reword that line, nothing else, and say which in the handoff.

## Interface
```ts
// scripts/lib/plan-lint-snippets.mjs  (signature unchanged)
export function lintSnippets(text: string, file: string): string[]   // never throws; non-string text -> one error string
```

## Instructions
1. Write the named tests first against inline strings (the known-limit cases below must fail on the T-TRK-30 module, each for the stated reason).
2. Implement quote scanning, heredocs, rule (c) tolerance, fences, totality; keep every T-TRK-30 case green.
3. Run `node scripts/check-plan.mjs` (exit 0, no new snippet error on the real docs).
4. Mutation probes (below), each on a scratch copy of the module; each must fail a named test.

## Tests replaced (deleted / moved)
- **New** (`describe("snippet lint, quoting and spellings (T-TRK-32)")`, each case named after its limit):
  - `echo "a # b"`, `echo 'a # b'`, `printf "%s" "x # y"` and an escaped `\#`: not flagged; `echo ok # note`, `echo "q" # note` (a comment after a closed quote) and `echo 'a' "b" # c` ARE flagged; an unbalanced quote at end of line (`echo "a # b`) is flagged (stricter side); `${#x}`, `$#`, `a#b` not flagged;
  - heredoc: a body line holding `#`, a quote, a backtick or `git switch main` is not linted; `<<-EOF` with tab-indented terminator, `<<'EOF'` and `<<"EOF"` all end at the terminator; the line after the terminator is linted again (a bad line there errors); an unterminated heredoc at the fence close errors naming the delimiter and the opening line; `<<` inside quotes does not open one;
  - message: a flagged `#` on a line holding a quote or `<<` carries the "inside it, the lint could not tell" text; a plain trailing comment keeps the T-TRK-30 message exactly;
  - rule (c): `git  switch  main` (two spaces, tab), `git -C x switch main`, `git -c a=b switch main`, `git --no-pager switch main` are errors when unguarded and pass when guarded with the same spacing; `git switch mainline` and `git switch main-x` still pass; `# git switch main` and `echo "run git switch main by hand"` and `echo 'git switch main'` are not matched; an unquoted `git switch main` after `&&` on the same line IS matched;
  - fences: a `~~~sh` fence, `` ```sh title=x ``, `` ```SH ``, `` ```Bash ``, and a four-backtick outer `sh` fence holding an inner three-backtick line (the inner line does not close it, a bad line after it still errors) are linted; a `~~~` fence is not closed by a backtick line and vice versa; a three-backtick `ts` fence and a four-backtick `markdown` fence holding an `sh` example are not linted; an unclosed tilde fence errors;
  - totality: `lintSnippets(null, "f")`, `(undefined, "f")`, `(42, "f")` each return exactly one error naming `f` and the type and do not throw; a non-string `file` does not throw;
  - linear time: one line `git switch main || {` repeated N times (no `exit 1`) is an error, and the time for 4N is below 8 times the time for N plus a 50 ms floor, measured with `performance.now()` over three alternating runs and the minimum taken (a ratio, not an absolute bound; N chosen so N takes at least 5 ms); the same for a long line of `echo "` repeats and of 200 KB with no `#`;
  - the real-docs test (T-TRK-30) stays and still asserts both files non-empty.
- **Deleted:** none. **Kept unchanged:** every case of `tests/check-plan.test.ts` and `tests/check-step-10-plan-lint.test.ts` (one T-TRK-30 assertion is REPLACED, not kept: `tests/check-plan.test.ts:1048`, in the case "accepts ${var#prefix}, $# and ${#arr} in code, and a # inside quotes is a documented rule (b) false positive", pins `echo "a # b"` as flagged; it becomes the not-flagged case above, the case is renamed, and the handoff says so).

## Acceptance criteria
- [ ] every named case above exists and passes: `pnpm vitest run tests/check-plan.test.ts tests/check-step-10-plan-lint.test.ts` exit 0
- [ ] each case of the limits list fails on the T-TRK-30 module: run the new `describe` against `git show 49c8648b:scripts/lib/plan-lint-snippets.mjs` in a scratch copy and record which cases fail (every case that names a known limit must; the others are regressions guards and pass)
- [ ] `node scripts/check-plan.mjs; echo $?` ends `0` and prints no `check-plan: error:` line on the real docs; `git diff main...HEAD --stat` lists the module, the test file and this task file only (plus a doc line if a real line tripped a rule, stated in the handoff)
- [ ] mutation probes, every one killed by a named test, 0 survivors: quote state machine ignores single quotes; ignores double quotes; ignores the backslash escape; `#` at a non-word start accepted; heredoc body linted; `<<-` terminator not tab-trimmed; heredoc terminator by prefix; unterminated heredoc reported clean; `<<` inside quotes opens a heredoc; rule (c) requires single spaces; global options not accepted (each of `-C`, `-c`, `--no-pager`); rule (c) applied to comment lines; applied inside quotes; word boundary dropped; tilde fences not opened; info string attributes refused; case-sensitive language; a four-backtick fence closed by three; a tilde fence closed by backticks; non-string text throws; non-string text returns `[]`; the guard check reverted to a backtracking `.*` pattern (the ratio test kills it)
- [ ] `node scripts/check-plan.mjs --check-trackers` exits 0 on the merge result

## Pitfalls
- Do not add a shell parser. The scanner is one pass over characters with three states (plain, single, double) and the heredoc line state; anything it cannot decide (an unbalanced quote, a quote spanning lines, a `$(...)` string) errs to the T-TRK-30 behaviour (flag).
- A guard whose body holds `exit 1` after a quoted `echo` containing `;` must still pass: rule (c) looks for `|| {` and `exit 1` in the code part with quotes masked, not in the raw text.
- The comment-character rule (a) is unchanged (a comment line may not hold a quote, whatever the quote state: a comment is not parsed).
- T-TRK-10, T-TRK-20 and T-TRK-21 edit the same docs and test file after this task; on a rebase conflict keep both sides.
- Timing in a test is a ratio plus a hang-bound floor, never an absolute budget (T-TRK-22 to T-TRK-26): this host runs at a load of 100 or more.

## Out of scope
- Linting `sh` fences of other files; a committed shell-behaviour harness; a guard wrapped over two lines (stays refused); a rule that the switch guard follows `until mkdir` (T-TRK-30 Out of scope).
- Any change to the meaning of a PROTOCOL or README snippet.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
