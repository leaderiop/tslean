---
id: T-TRK-31
title: "check-dod-table direction A counts what a step runs, not what its comments say: comments are dropped from the executed surface and each step's import closure is added to it"
phase: TRK
lane: process
status: in-progress
owner: impl-T-TRK-31
claimed_at: 2026-10-07T17:31Z
size: S
priority: normal
depends_on: [T-BLT-27]
human_gate: null
touches:
  - "spec/scripts/check-dod-table.mjs"
  - "spec/scripts/lib/executed-surface.mjs"
  - "scripts/check-steps/83-builtin-ids.mjs"
  - "tests/check-dod-table.test.ts"
  - "spec/README.md"
  - "spec/process/definitions-of-done.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-219
decision: [D-01]
findings: [T31]
fulfils: []
relates: [T-BLT-27, T-BLT-28, T-TRK-13, T-PIPE-07, T-TRK-09]
---

# T-TRK-31 — The DoD-table meta-gate (step 11) resolves each check step's imports and ignores comments, so a row is "executed" only when a step really reaches its command

> **Filed 2026-10-07 under PROTOCOL §6 step 5 / §10** from the T-BLT-27 reviewer handoff (gap G3 and deviation 4, `.tasks/epics/BLT/tasks/T-BLT-27-harden-builtin-id-gate.md`, merged on `main` @ 9b132056; `[claude-gapfiller]`). Epic TRK, not BLT: the file is the DoD meta-gate (`spec/scripts/check-dod-table.mjs`, step 11, DoD row 17, CCR-EL-114), a process tool shared by every epic. **Checked first (PROTOCOL §6.5):** `rg -n "check-dod-table" .tasks` lists done tasks and prose mentions only; no open task edits `spec/scripts/check-dod-table.mjs`, `scripts/check-steps/83-builtin-ids.mjs` or `scripts/check-steps/11-dod-table.mjs`, and no open task touches a `tests/check-dod-table*` file (none exists). **V8 order:** none needed beyond `depends_on: [T-BLT-27]` (the last editor of step 83, done). `spec/README.md` is append-only (exempt from the overlap rule; T-PIPE-07 and T-TRK-09 also touch it or the DoD file) and this task does not touch `spec/process/definitions-of-done.md`, so no edge to them. They do add check steps (85, 86, 87) whose DoD rows are judged by this gate: see "Interaction with the open step-adding tasks". T-TRK-EXIT depends on this task.

## Goal
`node spec/scripts/check-dod-table.mjs` says a DoD merge-gate row is executed only when the code of a check step, of a file it imports (transitively), of `scripts/run-check.mjs` or of `spec/scripts` names the row's command; a comment that cites the command satisfies nothing, and the compensating comment in `scripts/check-steps/83-builtin-ids.mjs` is gone.

## Why
- **Direction A is a substring search of text, comments included.** `run()` builds `executedSurface` by concatenating the whole text of `scripts/run-check.mjs`, every `scripts/check-steps/*.mjs` and every `spec/scripts/*.{mjs,ts}`, then a row that names no `check-steps/NN-*.mjs` passes when any of its command tokens (4 or more characters, not a generic word) is a substring of that text. So a comment satisfies a row whether or not the step runs the command. Reviewed on T-BLT-27: DoD row 47 is `node scripts/check-builtin-ids.mjs`; step 83 became an in-process `main(argv)` call after `import { main } from "../check-builtin-ids.mjs"`, the literal `scripts/check-builtin-ids.mjs` vanished from the module text, step 11 went red, and the fix was a comment citing the command (`// Check step 83 is DoD merge-gate 47: node scripts/check-builtin-ids.mjs ...`). The step does run the gate, but nothing ties row 47 to it except a sentence that would keep step 11 green if the import were deleted and the step returned 0.
- **It has happened before.** T-TRK-13 (deviation 1 of its handoff) fixed the same red by naming `scripts/check-plan.mjs` in the doc comment of `scripts/check-steps/10-plan-lint.mjs` after the child-process call moved into `scripts/lib/`. A move that really breaks the link (the step stops running the command) and a move that only changes how it is reached look the same to the gate: both are fixed by editing a comment.
- **The real edge exists and the gate can follow it.** Step 83 imports `../check-builtin-ids.mjs`; step 10 imports `../lib/plan-lint-run.mjs`, which imports the spawn adapter. Resolving import specifiers (static `import ... from`, `export ... from`, dynamic `import("...")` with a literal specifier) against the importing file, transitively, and counting the repository-relative path of each resolved file as executed, gives the row a real edge: the T-BLT-27 reviewer's proposal.
- **Measured at filing** (a prototype over the 41 merge-gate rows: comments dropped with `lex` from `scripts/check-builtin-ids.mjs`, the import closure of every step added with each resolved path): all 41 rows still pass, so the stricter rule needs no row edit on today's `main`; the prototype is not the deliverable.

## Findings addressed
- T31 (direction A of `check-dod-table` accepts a comment as evidence that a step runs a row's command): closed in full.

## Decision
No new decision; D-01 and CCR-EL-114 (the meta-gate keeps its two directions) stand. Choices this filing makes so the implementer does not re-litigate them:
1. **What counts as executed.** The surface of direction A is, for each of `scripts/run-check.mjs`, every `scripts/check-steps/*.mjs` and every `spec/scripts/*.{mjs,ts}` file, plus every file in the transitive closure of the relative import specifiers of the check steps (a specifier is relative when it starts with `.`; bare and `node:` specifiers are not followed; a specifier that does not resolve to an existing file under the repository is ignored, not an error, and the closure is cycle-safe): (a) the text of the file with comments removed, and (b) its repository-relative path as a string of the surface. `run-check.mjs`'s own imports are followed too (it is a step of the chain). The closure is built once per run.
2. **Comments are removed with a real lexer, not a regex.** Reuse `lex` exported by `scripts/check-builtin-ids.mjs` (it drops line and block comments and keeps string, template and regular-expression literals and identifiers; its exports are stable, and T-BLT-28 only adds readings) and join the token texts, or write a small comment scrubber in `spec/scripts/lib/`. Whichever is chosen, a string literal that holds the command (`spawnSync(process.execPath, ["spec/scripts/check-dod-table.mjs"])`, step 11) must stay on the surface, and a `//` inside a string or a URL, a `/* */` inside a template and a regex containing `//` must not hide code. Record the choice and why in the handoff; add the scrubber's file to `touches` if one is written (a new file under `spec/scripts/lib/` overlaps nothing).
3. **Direction A keeps its token rule.** A row that names `check-steps/NN-*.mjs` is still judged by the existence of that module; every other row still passes when some command token is on the surface. The change is the surface (comments out, import closure in), not the token matching (see Out of scope for the weakness of "some token").
4. **The gate is a function with a root.** `spec/scripts/check-dod-table.mjs` exports `checkDodTable({ root })` (returns `{ failures, rows, steps, reserved }`, no I/O besides reading under `root`, no `console`, no `process.exitCode`), `run()` calls it with the working directory and prints exactly what it prints today (messages, exit status unchanged on a green tree), so a test drives it on a scratch tree without spawning.
5. **Step 83 loses its compensating comment.** `scripts/check-steps/83-builtin-ids.mjs` keeps `title`, `run` and the import of `main`; the first comment (the sentence citing `node scripts/check-builtin-ids.mjs`) is removed, so row 47 is satisfied by the import edge alone. The JSDoc of `run` stays. Step 10's explanatory comment (T-TRK-13) is not required to go; the handoff states whether row 18 (`node scripts/check-plan.mjs`) passes with that comment removed in a scratch copy (it is expected to, through the import closure) and leaves the file untouched.
6. **No spec text change beyond the register.** The behaviour of row 17 ("every merge-gate row is executed by the chain and every check-step module has a row") is unchanged in words, so `spec/process/definitions-of-done.md` is not edited here (it is touched by open T-PIPE-07 and T-TRK-09). `spec/scripts/check-dod-table.mjs` is under `spec/`, so the claim commit reserves the next free `CCR-EL-NNN` and the task prepends its Change History entry to `spec/README.md` with a revision bump (PROTOCOL §8); `spec/README.md` is the only spec file written.

## Read first
- `spec/scripts/check-dod-table.mjs` (`run`, `parseMergeGateRows`, `commandTokens`, the direction A loop) and `scripts/check-steps/11-dod-table.mjs`.
- `scripts/check-steps/83-builtin-ids.mjs`, `scripts/check-steps/10-plan-lint.mjs` and `scripts/lib/plan-lint-run.mjs` (the two import chains), `scripts/check-steps/README.md` (module contract).
- `spec/process/definitions-of-done.md` rows 17, 18 and 47; `scripts/check-builtin-ids.mjs` `lex`.
- `tests/check-step-10-plan-lint.test.ts` (a step test with an injected adapter) and `tests/vitest-projects.test.ts` rule (d): a test that spawns goes in `SPAWNING_TESTS` (`vitest.config.ts`); this one calls `checkDodTable` in process on a tmpdir tree, so it stays in the `unit` project and `vitest.config.ts` is not touched.
- T-BLT-27 handoff log (deviation 4 and gap G3), T-TRK-13 handoff (deviation 1).

## Deliverables
- `spec/scripts/check-dod-table.mjs`: Decisions 1 to 4 (import closure, comment-free surface plus resolved paths, `checkDodTable({ root })`, `run()` as a wrapper). The header comment states what counts as executed.
- `scripts/check-steps/83-builtin-ids.mjs`: Decision 5.
- `spec/README.md`: the CCR Change History entry and revision bump (Decision 6).
- `tests/check-dod-table.test.ts`, with these NAMED tests, each on a scratch tree (a DoD file with a merge-gate table, a `scripts/run-check.mjs`, step modules, `spec/scripts`) built in a tmpdir:
  - `direction A: a comment that cites a row's command does not execute it`: row `node scripts/foo.mjs`, a step whose only mention of `scripts/foo.mjs` is a `//` comment, then a `/* */` comment, then a JSDoc: each fails with the "not executed by the chain" message. Kills: restoring comment text in the surface.
  - `direction A: a string literal that holds the command executes it`: the same row, the step spawns `["scripts/foo.mjs"]`: passes; a `//` inside that string, a URL string with `//` and a template literal with `/*` do not hide the code after them. Kills: a regex comment stripper.
  - `direction A: an imported file's path and code execute a row`: step `import { main } from "../foo.mjs"` passes for row `node scripts/foo.mjs` with no comment; the same with the import deleted fails; an import through a second file (`step -> scripts/lib/a.mjs -> scripts/foo.mjs`, two hops) passes; an `export { x } from "../foo.mjs"` and a dynamic `await import("../foo.mjs")` pass; a cycle between two imported files terminates; a bare specifier (`node:fs`, `effect`), a specifier that resolves to nothing and an import of a file outside the root are ignored without throwing. Kills: not following imports, following one hop only, following bare specifiers, throwing on a missing file, an infinite loop on a cycle.
  - `direction A: an imported file that only mentions the command in a comment does not execute it`: `step -> ../lib.mjs` where `lib.mjs` has `// scripts/foo.mjs` and imports nothing else: fails (the resolved path of `lib.mjs` is on the surface, the comment text of `lib.mjs` is not). Kills: scrubbing comments only in the step and not in imported files.
  - `direction A and B keep their other rules`: a row naming a missing `check-steps/NN-x.mjs` fails; a step with no row fails (direction B); duplicate and colliding planned-gate numbers fail; a green scratch tree returns `failures: []`. Kills: breaking the pre-existing rules while editing the loop.
  - `the repository's table agrees with its chain, and row 47 is carried by the import edge alone`: `checkDodTable({ root: <repo> })` returns `failures: []`; the same call on a scratch copy of the repository files it reads, with step 83's `import { main } from "../check-builtin-ids.mjs"` line removed, reports DoD 47 as not executed. Kills: the compensating comment returning as the only evidence, a step 83 with its import removed.
- Mutation report in the handoff: at least 10 mutations of the final `check-dod-table.mjs` (comments left in the surface for step modules, for imported files, for `run-check.mjs`; resolved path not added; one hop only; bare specifier followed; the root ignored (`process.cwd()` read inside the function); dynamic import not followed; `export ... from` not followed; cycle guard removed; the 83 comment restored while the import is removed; direction B loop emptied), each KILLED by a named test or justified as equivalent. Record which rows each mutation turns red on the real repository.

## Interface
```js
// spec/scripts/check-dod-table.mjs
export function checkDodTable(options?: { root?: string }): { failures: string[]; rows: number; steps: number; reserved: number }
export function run(): number   // unchanged contract: 0 green, 1 on failures; prints the same lines as before
```

## Instructions
1. Write the named tests first against a `checkDodTable` extracted from `run` unchanged (the extraction alone must leave `node spec/scripts/check-dod-table.mjs` byte-identical in output on `main`); confirm the comment-citation, import-closure and imported-comment tests are red for the right reason.
2. Add the import closure and the comment-free surface (Decisions 1 and 2). Run `node spec/scripts/check-dod-table.mjs` on the repository: it must exit 0. If a row turns red, do not edit a comment: find out whether the row is satisfied by a real edge the resolution misses (fix the resolution, add a test) or is a described-but-unexecuted row (a real finding: stop, report it in the handoff, and fix the row or the step through a PROTOCOL §6.3 `touches` amendment ordered against the open editors of that file, never by a comment).
3. Remove the step 83 comment (Decision 5); confirm `node scripts/check-steps/11-dod-table.mjs` and `node spec/scripts/check-dod-table.mjs` exit 0.
4. Add the CCR reservation in the claim commit and the `spec/README.md` entry and revision bump (Decision 6); run `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`.
5. Mutation-test the final state as listed.

## Interaction with the open step-adding tasks
T-PIPE-07 (step 85), T-RUN-07 (step 86) and T-TRK-09 (step 87) each add a check step and a DoD row. They touch no file of this task and need no edge, but the gate they run against changes: a step of theirs that names its row's command only in a comment goes red at step 11 once this task has landed. That is the intended effect. If one of them has landed first, step 2 above covers it (a red row is a finding, never a new comment). If this task lands first, their reviewers see step 11 red and make the step reach the command by an import or a string.

## Tests replaced (deleted / moved)
- **New:** `tests/check-dod-table.test.ts` (no test of the gate exists today; step 11 only spawns it).
- **Kept unchanged:** `tests/check-builtin-ids.test.ts` ("check step 83: the module returns the gate's status" keeps passing: the step's behaviour is unchanged), `tests/check-step-10-plan-lint.test.ts`, `tests/vitest-projects.test.ts`.
- **Deleted:** none.

## Acceptance criteria
- [ ] `npx vitest run tests/check-dod-table.test.ts tests/check-builtin-ids.test.ts tests/vitest-projects.test.ts` exit 0.
- [ ] `node spec/scripts/check-dod-table.mjs` exit 0 with the same row and module counts as before (41 rows, 28 modules at filing; cite the real ones), and `node scripts/check-steps/11-dod-table.mjs` exit 0.
- [ ] Mutation proof: with the step 83 import line removed in a scratch copy, step 11's gate fails naming DoD 47; with only the old comment restored (import still removed) it still fails; with the import present and no comment it passes (cite the three runs).
- [ ] `rg -n "check-builtin-ids.mjs" scripts/check-steps/83-builtin-ids.mjs` shows the import line and no comment citing `node scripts/check-builtin-ids.mjs`.
- [ ] Mutation of the final state: at least 10 probes, every survivor justified as equivalent.
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0; `node scripts/check-plan.mjs` exit 0; `node scripts/check-plan.mjs --check-trackers` exit 0 on `main` after the merge.
- [ ] `pnpm check` exits 0 (the diff touches `scripts/**` and `spec/scripts`).

## Pitfalls
- Resolve a specifier against the directory of the file that holds it, not against the step directory and not against the working directory; try the exact path, then `.mjs`, `.js`, `.ts`, `/index.mjs`; a `.json` or other non-code import adds nothing to follow (its path may still be added).
- A step that spawns a process through a string path (step 11: `"spec/scripts/check-dod-table.mjs"`) has no import edge; the string literal is on the surface, so it passes. Do not turn the string into an error.
- The scrubber must be total: an unterminated string or comment in a step file must not hang or throw (the T-BLT-27 reviewer measured `lex` on hostile input; keep the same guarantee for whatever is used).
- Keep `run()`'s output lines and exit status byte-identical on a green tree; `scripts/check-steps/11-dod-table.mjs` spawns it and inherits stdio.
- Direction A must keep reading `scripts/run-check.mjs` and `spec/scripts` as before (comments out, imports followed for the steps and `run-check.mjs`); rows 1 to 16 and others are satisfied by those files today, and the prototype found none that depended on a comment.
- Do not edit `scripts/run-check.mjs` or add a step module: the change is to the meta-gate itself.

## Out of scope
- The weakness of the token rule: a row passes when ANY of its command tokens is on the surface, so `node scripts/foo.mjs --self-test` passes on a step that merely spells `--self-test` (4 or more characters, hyphens allowed in a token). Requiring the command's script path or every non-generic token is a stricter, separate change; it is recorded here, not made (it may turn rows red that are satisfied by a flag token today, and each would need its own row or step edit).
- Following imports from `spec/scripts` files (they are scanned whole, as before) and non-relative imports.
- Editing the DoD table, row 47 or row 17's text, and the check steps other than 83.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
