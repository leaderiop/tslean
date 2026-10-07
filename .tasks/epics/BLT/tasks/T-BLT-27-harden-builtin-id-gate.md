---
id: T-BLT-27
title: "Harden the built-in id gate: regex literals after ) and }, split-string ids, and four named tests for the surviving mutants"
phase: BLT
lane: process
status: done
owner: impl-T-BLT-27
claimed_at: 2026-10-07T14:58Z
size: M
priority: normal
depends_on: [T-BLT-09]
human_gate: null
touches:
  - "scripts/check-builtin-ids.mjs"
  - "tests/check-builtin-ids.test.ts"
  - "scripts/check-steps/83-builtin-ids.mjs"
  - "tests/check-plan.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.28, C03.29]
fulfils: []
relates: [T-BLT-09]
---

# T-BLT-27 — Harden the built-in id gate: regex literals after ) and }, split-string ids, and four named tests for the surviving mutants

> **Filed 2026-10-07 under PROTOCOL §6.5** from the T-BLT-09 reviewers' gaps (handoff log, "Open" and the reviewer mutation survivors). **Checked first:** `rg -n "check-builtin-ids|83-builtin-ids|id-literal" .tasks .plan` finds only T-BLT-09 (done), T-BLT-EXIT (reads the gate's outcome) and `.plan/CONVENTIONS.md` (prose); no open task edits the gate, its test or its step module. V8 order: `tests/check-plan.test.ts` is also touched by open T-TRK-10, T-TRK-20 and T-TRK-21; each already depends (directly or through T-TRK-10) on T-BLT-EXIT, which depends on this task, so they run after it and no direct edge is added (an edge from this task to them would be a dependency cycle). `scripts/check-plan.mjs` is deliberately NOT in `touches`: the work needs no edit to it (see Decision 3); if the reverse check below finds a real discrepancy in the `APPEND_ONLY` list, fix the discrepancy in `scripts/check-plan.mjs`, add it to `touches` and the open editors of that file to `depends_on` in the same commit (check with `node scripts/check-plan.mjs`). Pre-existing on `main`; none of the gaps is present in the tree today.

## Goal
`scripts/check-builtin-ids.mjs` rule (a) can no longer be dodged by two spellings the T-BLT-09 lexer cannot see, and each of the four mutants of the gate and its wiring that survived review is killed by a named test.

## Why
- **The lexer misreads a regex literal after `)` or `}` as a division.** `lex` treats `/` after `)`, `]` or `}` as division (`check-builtin-ids.mjs`, the `divides` test in `code`). `if (ok) /^lib:es\//.test(id)` and `}\n/^x:es\//.test(id)` are regular-expression literals; read as divisions, the regex text is lexed as identifiers and punctuation and its id fragment is never a literal token, so rule (a) misses an id-shape regex, the exact idiom D-03 forbids. Also, the wrongly-lexed text can swallow a real string or comment after it. Not present in the tree.
- **A split string is invisible.** `"lib:" + "es/" + owner` never holds `lib:es/` inside one token. Not present in the tree; a refactor that "avoids the literal" would pass the gate while spelling ids outside `ref.ts`.
- **Four mutants survive** (T-BLT-09 reviewers, 30+ probes): (1) dropping the `@effect/` prefix check of rule (c): no sample or test imports `@effect/...`; (2) forcing `main(["--self-test"])` to exit 0: the failure path has no test because the samples cannot be made to fail from outside; (3) deleting the `packages/tsir/src/builtins/es/index.ts` entry of `APPEND_ONLY` in `scripts/check-plan.mjs`: `tests/check-plan.test.ts` only checks that every entry is named in PROTOCOL §8, not that §8's files are entries; (4) `scripts/check-steps/83-builtin-ids.mjs` returning 0 unconditionally: nothing runs the step module, so the wiring of check step 83 is untested. (The `":es/"` fragment survivor is equivalent and stays; the `dist` skip and `.d.ts` exclusion are benign.)

## Findings addressed
- C03.28 (lexer gaps of rule (a)): closed in full.
- C03.29 (four surviving mutants / test gaps): closed in full.

## Decision
No new decision; D-03 "Consequences" and D-10 §2 (the gate) stand. Choices this filing makes so the implementer does not re-litigate them:
1. **Handle both lexer gaps; do not refuse concatenation.** Refusing `+` of literals would flag legitimate code (`"a" + "b"` messages) and still not catch `["lib:", "es/"].join("")`; the gate instead reads what the code assembles.
   - **Regex after `)` and `}`.** The lexer keeps a stack of open `(`, `[` and `{` with, for each, what it opened. A `)` that closes a parenthesis opened right after `if`, `while`, `for` or `with` ends a statement header, so a `/` after it starts a regular expression; any other `)` ends an expression, so `/` divides. A `}` that closes a block (a `{` opened after `)`, `=>`'s body, `else`, `try`, `finally`, `do`, a statement start or `;`, or a class or function body) ends a statement, so `/` after it starts a regular expression; a `}` that closes an object literal or a template `${` ends an expression. Where the heuristic still cannot decide (the documented, closed residue), the lexer reads the ambiguous `/ ... /` BOTH ways and rule (a) reports a fragment found in either reading (fail closed: a false red is fixed by rewording the code, a false green is the bug). The residue is stated in the file header and pinned by tests.
   - **Split strings.** Rule (a) additionally tests the assembled text of: a maximal `+` chain of string and template literals (identifiers and substitutions between them count as empty, so `"lib:" + kind + "es/"` is read as `lib:es/`); a template literal's chunks joined across its substitutions (`` `lib:${a}es/` ``); `<string literal>.concat(...)` and an array literal of string literals followed by `.join(...)`, with the same joining. Not covered, stated in the header as outside the gate's reach (it catches the idiom, not an adversary): `String.fromCharCode`, `.split().reverse()`, character arithmetic, `eval`-built text, values read from other modules.
   - A finding of the assembled text is reported as `id-literal` with the line of the first piece and the word "assembled".
2. **Self-test failure path.** `main` takes an optional third argument of injected dependencies (`{ selfTest }`, default the real one) so a test can run `main(["--self-test"], io, { selfTest: () => ["boom"] })` and see exit 1 with the failure on `io.err`, and the real one exit 0. No `process.exit`, no env switch.
3. **APPEND_ONLY reverse check in `tests/check-plan.test.ts` only.** The new test parses the "Append-only files" paragraph of PROTOCOL §8, collects the backticked tokens that name a file, and asserts each concrete path (no `<...>`, no `*`, no prose-only token) is an `APPEND_ONLY` entry, while the templated extension points (`packages/tsir/src/builtins/es/<area>.ts`, `packages/front/src/registry/<area>.ts`, `packages/cli/src/commands/<name>.ts`, `scripts/check-steps/NN-<slug>.mjs`, `scripts/grids/<area>.mjs`) are held in a small named allow-list in the test with one comment each stating why they are not entries (the file is new, so it overlaps nothing). The test also pins, by name, that `packages/tsir/src/builtins/es/index.ts` is an `APPEND_ONLY` entry.
4. **Step module testable in process.** `83-builtin-ids.mjs` exports `run(argv = [])`, calls `main(argv)` from `check-builtin-ids.mjs` in the same process (no child process, no cwd-relative script path) and returns its status. The runner calls `run()` with no argument, so behaviour is unchanged.

## Read first
- `scripts/check-builtin-ids.mjs` (`lex`, `idLiteralFindings`, `catalogueImportFindings`, `selfTest`, `main`) and `tests/check-builtin-ids.test.ts` (the `run`/`gate`/`sandbox` helpers; the lexer test near "every spelling of the idiom is caught").
- `scripts/check-steps/README.md` (module contract) and `scripts/check-steps/83-builtin-ids.mjs`.
- `tests/vitest-projects.test.ts` rule (d): a test file that spawns a process goes in the spawning project; the in-process step module keeps the new test in the unit project.
- T-BLT-09 handoff log (reviewer mutation lists).
- `.plan/PROTOCOL.md` §8 "Append-only files" paragraph and `APPEND_ONLY` in `scripts/check-plan.mjs`; `tests/check-plan.test.ts` "PROTOCOL §8 and the exported lists".

## Deliverables
- `scripts/check-builtin-ids.mjs`: Decision 1 (statement-header-aware lexer with the both-readings fallback; assembled-text check of `+` chains, template chunks, `.concat`, array `.join`), Decision 2 (`main` third argument). The header comment lists the covered spellings and the closed residue. `lex` and rules (b), (c) keep their exports.
- `scripts/check-steps/83-builtin-ids.mjs`: Decision 4.
- `tests/check-builtin-ids.test.ts`, with these NAMED tests (each is the kill for one mutant or gap):
  - `rule (a): a regular expression literal after ) or } is a literal, a division is not`: red for `if (ok) /^lib:es\//.test(id)`, `while (x) /#prototype\./.test(s)`, `for (;;) /x:es\//.test(s)`, a regex at the start of a statement after a block `}` and after a function-body `}`; green for `(a + b) / 2 / c`, `xs[i] / 2`, `({ a: 1 }).a / 2`, `` `${a}` / 2 `` and a division followed on the same line by a real string with an id (still one finding). Kills: restoring the `)`/`}` divides rule.
  - `rule (a): an id split across string pieces is read as assembled`: red for `"lib:" + "es/" + o`, `"x:" + kind + "es/"`, `` `lib:${p}es/` ``, `"lib:".concat("es/")`, `["x:", "es/"].join("")`; green for `"a" + "b"`, `"lib:" + name` (no fragment completes), a `+` chain in a comment, and an assembled text that holds a fragment in the catalogue directory (exempt). Kills: dropping the assembled-text check, checking only `+` and not template chunks, `.concat` or `.join`.
  - `rule (c): an @effect/ import inside the catalogue exits 1`: `import { Effect } from "@effect/platform"`, `export * from "@effect/vitest"`, a dynamic `import("@effect/cli")` are each one `catalogue-import` finding; `"@effect-ish/x"` and `"effects"` are green. Add the same plant to the sandbox-level gate run. Kills: dropping the `@effect/` prefix test.
  - `main --self-test: a failing self-test exits 1 and names the failure, a passing one exits 0 and says ok`: with the injected `selfTest`. Kills: forcing the `--self-test` exit to 0 (or to 1), printing the failure to stdout.
  - `check step 83: the module returns the gate's status`: imports `run` and `title` from `scripts/check-steps/83-builtin-ids.mjs`; `run([])` is 0 on the repository; `run(["--root", <sandbox with a planted id literal>])` is 1 (the sandbox helper of the file); `title` is non-empty. Kills: step 83 returning 0 unconditionally, returning 1 unconditionally, ignoring the status.
- `tests/check-plan.test.ts`, inside "PROTOCOL §8 and the exported lists":
  - `every concrete append-only path PROTOCOL §8 names is an APPEND_ONLY entry`: Decision 3. Kills: deleting any `APPEND_ONLY` entry that §8 names, `builtins/es/index.ts` included.
  - `the catalogue index is an APPEND_ONLY entry`: the explicit pin of Decision 3's last sentence.
- Mutation report in the handoff: re-run every mutant listed in "Why" (the five lexer/assembly mutants of the gate included), and a fresh probe set of at least 15 mutations of the final state of `check-builtin-ids.mjs` (stack push/pop dropped, the `if`/`while`/`for`/`with` header set shrunk, the both-readings fallback off, template chunks joined without substitutions, `.join` or `.concat` arm removed, the `+` chain broken at identifiers, line of the first piece changed, `main`'s dependency default swapped), each KILLED by a named test or justified as equivalent.

## Interface
```ts
// scripts/check-builtin-ids.mjs
export function main(argv: string[], io?: { out(l: string): void; err(l: string): void }, deps?: { selfTest(): string[] }): number
// scripts/check-steps/83-builtin-ids.mjs
export const title: string
export function run(argv?: string[]): number
// lex, idLiteralFindings, catalogueImportFindings, parseFormIds, specTokens, formSpecFindings, findAll, selfTest: unchanged signatures.
```

## Instructions
1. Write the five gate tests and the two `check-plan` tests first; confirm each is red against the T-BLT-09 file (the regex-after-`)` and split-string ones red because the gate misses them, the `main`/step ones red for the missing seams) and that the two `check-plan` tests are green today (they pin existing behaviour; their value is the mutants).
2. Implement Decision 4 and Decision 2 (small), then Decision 1.
3. Run the repository through the gate: it must stay green with no source change in `packages/*`. If the stronger lexer or the assembled-text rule flags real code in `packages/*/src`, that is a genuine id spelling or a false positive: fix the code by moving the spelling to `ref.ts` (never loosen the gate) and say so in the handoff.
4. Extend `selfTest` with one red and one green sample for each of the two new capabilities (the `--self-test` mode is what step 83 does not run, but `pnpm check` runs both through the vitest file).
5. Mutation-test the final state as listed above.

## Tests replaced (deleted / moved)
- **New:** the named tests above.
- **Kept unchanged:** every existing test of `tests/check-builtin-ids.test.ts` and `tests/check-plan.test.ts`; the lexer test "every spelling of the idiom is caught" stays (it is the baseline the new regex test extends).
- **Deleted:** none.

## Acceptance criteria
- [x] `npx vitest run tests/check-builtin-ids.test.ts tests/check-plan.test.ts` exit 0.
- [x] `node scripts/check-builtin-ids.mjs` exit 0 and `node scripts/check-builtin-ids.mjs --self-test` exit 0.
- [x] Each of the seven named tests is red against its mutant (list: each mutant, the test that killed it).
- [x] Mutation of the final state: at least 15 probes, every survivor justified as equivalent.
- [x] `node scripts/check-plan.mjs` exit 0; `node scripts/check-plan.mjs --check-trackers` exit 0.
- [x] `pnpm check` exits 0 (the diff touches a check step and a test under `tests/`).

## Pitfalls
- `/` after `)`: `if (x) /re/.test(y)` is a regex but `foo(x) / 2` is a division; only the opener of the paren tells them apart. `}` after a template `${ ... }` is not a block end.
- Keep `lex` linear and total on any input (an unterminated string or regex must not loop); the existing lexer test pins no hang, extend it.
- The assembled-text rule must skip comments and must not run inside `packages/tsir/src/builtins/**`.
- `main`'s third argument must default to the real `selfTest`; `node scripts/check-builtin-ids.mjs --self-test` stays the command the DoD row and PROTOCOL cite.
- Do not edit `scripts/run-check.mjs`; the step is discovered by name.

## Out of scope
- Rules (b) and (c) beyond the `@effect/` test; `pkg:` ids (Effect adapter rows spell them); scanning tests, goldens and scripts for ids.
- Switching the lexer to the `typescript` package: the repository pins `typescript` 7 and no script imports it; a gate that must run before `pnpm install` finishes its builds stays dependency-free.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-07T15:30Z · impl-T-BLT-27 · in-progress → review
- Did: `scripts/check-builtin-ids.mjs`: the lexer keeps a stack of open brackets and classifies each closing `)` / `}` (`header`/`block` end a statement, so a `/` after them is a regex; `expr`/`object` end an expression, so it divides; `{` after `:` or an unbalanced close is `unknown`); an undecidable slash is read both ways (`lexBoth` returns `{ tokens, alts, truncated, truncatedLine }`, at most 16 forks per file, the 17th is an `id-literal` finding saying "ambiguous", never a hang; `lex` keeps its signature and returns the primary reading); a regex at the start of a `${` substitution is now a regex (two real files in the tree, `ownership/exact.ts:171` and `translate/stmt.ts:620`, were read as divisions before; both still clean); template recursion capped at depth 64. Rule (a) also reads assembled text: `+` chains of literals (non-literal operands empty), template chunks across substitutions (through the chain reader: a lone template is a chain of its chunks), `.concat(...)` chains, `[...].join(sep)`, reported as "assembled" at the line of the first piece, once per distinct fragment, never for a fragment a single piece already holds. `main(argv, io, deps = { selfTest })`. Header documents covered spellings and the closed residue. selfTest gained 13 samples. `scripts/check-steps/83-builtin-ids.mjs` exports `run(argv = [])` which returns `main(argv)` in process, and cites `node scripts/check-builtin-ids.mjs` in a comment because `check-dod-table` (DoD 47) looks for that command in the module text. `tests/check-builtin-ids.test.ts`: the five named tests (plus the undecided-slash test, the lexer-totality test and a sandbox gate run of the assembled rule); `tests/check-plan.test.ts`: the two named §8 tests (allow-list of the five templated extension points, asserted equal to the templated tokens §8 names).
- Acceptance:
  - red-first: against the T-BLT-09 file the regex, split-string, undecided-slash, totality, `main` and step-83 tests were red (7 of 16), the `@effect/` test and both `check-plan` tests green (they pin existing behaviour; their value is the mutants)
  - `npx vitest run tests/check-builtin-ids.test.ts tests/check-plan.test.ts` -> exit 0, 2 files, 115 passed
  - `node scripts/check-builtin-ids.mjs` -> exit 0; `node scripts/check-builtin-ids.mjs --self-test` -> exit 0 (no source change in `packages/*`; the gate stays green on the repository)
  - `node spec/scripts/check-dod-table.mjs` -> exit 0 (first full-check run failed at step 11 here, fixed in 7e8c264f)
  - `node scripts/check-plan.mjs` -> exit 0 (457 tasks; the two tracker warnings are the branch status flip, PROTOCOL §5). `node scripts/check-plan.mjs --check-trackers` -> exit 0 on the claim commit on main (3873b58c); exit 1 on the branch (stale trackers, expected: the status flip is not written on a branch)
  - full `pnpm check` on 7e8c264f (the diff touches scripts/**), started at 1-minute load 23, exit 0, `run-check: all steps passed`, exactly 3 KNOWN-FAILURE lines (evaluate-decision differential), vitest 8488 passed / 3 failed (the baseline 3), step 83 ok in 200 ms, `check-builtin-ids.test.ts` 16 tests passed in the run
  - mutants of "Why": drop `@effect/` prefix -> killed by the @effect test (and the self-test sample); `--self-test` forced to exit 0 -> killed by the `main --self-test` test; delete `builtins/es/index.ts` from APPEND_ONLY -> killed by both new check-plan tests; step 83 returning 0 / returning 1 / ignoring argv -> killed by the step-83 test; restoring the `)`/`}` divides rule -> killed by the regex test; dropping the assembled-text check, the `.concat` arm, the `.join` arm, the `+` chain -> killed by the split-string test
- Tree: `19710f90797b4e5aea59ac7f4ccbf443accc4e7b` (7e8c264f; base 81903229, main after the T-OUT-10 claim)
- Baseline-only: yes (the 3 evaluate-decision differential tests; nothing else failed)
- Probes: 11 "Why" mutants (10 killed; the 11th, dropping the template-chunk record, survived and was an equivalent dead path: a lone template is already a one-element `+` chain, so the record was deleted) + 58 fresh probes of the near-final file (stack push dropped, header set minus each of if/while/for/with, `for await` header gone, both-readings off, primary read as division, alt reading regex, alt may fork, MAX_FORKS 15/17, truncation flag gone, chain broken at identifiers/groups/member/call suffix, first-piece line shifted, join line shifted, main default deps swapped / ignored, `:`-brace as object/block, id-before-brace as object, object-after-punct emptied, undefined-prev brace, each ENDS entry flipped, counts not popped, kind ignored on close, template non-last/last, `]` as regex, join default separator, separator ignored, trailing-comma pop gone, piece de-dup gone, chain start always / never after `+`, sort gone, report de-dup gone, alts not scanned, truncation not reported, string/template inner delimiters, `}` of `${` by stack length, depth guard gone, concat arg groups, dotted `if(`, `...{`, seed line, regex flags, regex after regex). First run: 44 killed, 14 survived. Each survivor got a test or a change: P02 (template `next`) -> `"x:" + `${a}` + "es/"` and `` `lib:${a}` + "es/" ``; P11 (alt reads second undecided slash as regex) -> the `[ ) / ``` plant; P21 -> multi-line `.join`; P28 -> `{` at file start; P38 -> `.join()` default separator; P42 -> one chain is one finding at its first line; P44 -> findings in line order; P50 -> `` `${(}lib:es/` ``; P51 -> 50000 nested `${` (stack overflow without the guard); P53 -> `o.if(x) / 2`; P54 -> `{ ...{ a: 1 } / 2`; P57 -> regex token text with flags; P58 -> `/a/ / 2`; P56 (seed line) was equivalent (never read) so the field was removed. All 13 retested: killed. Final state differs from the probed file by that one removed field and the new tests; every one of the 69 mutants is killed or removed as equivalent, no survivor.
- Regenerated artifacts: unchanged (no translator, tsir, schema or fixture change; the generators were not run, `pnpm check` step 72/74/77 and the DRT gates passed on the tree)
- Flakes: none seen (test-tree-purity passed in the full run)
- Evidence: commits 468e7b6e, 7e8c264f on `tsl/T-BLT-27-harden-builtin-id-gate`; log `.tmp/pnpm-check.log` in the worktree (untracked)
- Deviations: 1. `lexBoth` and `MAX_FORKS` are new exports (the interface block says existing signatures are unchanged; additions only). 2. Template literals as such have no separate rule: they are assembled through the chain reader (same behaviour, one path). 3. A file with more than 16 undecidable slashes yields a finding instead of an unread tail; the task text says "fail closed" and does not give the bound. 4. `pnpm check` ran the qadi census, which writes `../qadi/node_modules/.cache/tsl-census/**` (known T-TRK-16); nothing else under ../qadi. 5. Step 83 gained a comment citing the DoD 47 command (DoD table check reads module text); the spec row was not edited.
- Open: none filed. Residue (documented in the header, not in a task): `x++ / 2` is read as a regex; an undecided slash inside a `${}` substitution is read as a regex only; `s += "es/"` across statements, `String.fromCharCode`, `.split().reverse()` and other string methods are outside the gate. A reviewer may want a task for statement-level string accumulation if the idiom ever appears.
- Next: the reviewer re-runs the full `pnpm check` once; nothing is regenerated. Tracker regeneration and the status flip to done happen on main after merge.

### 2026-10-07T18:00Z · rev-T-BLT-27 · review → done
- Did: independent review of the branch (rebased onto main 37f0fe27, no conflicts, `tests/check-plan.test.ts` merged cleanly; code commits fe339ea1, d39236ce, handoff 062259a0). Diff read against Deliverables, Out of scope and Pitfalls: all deliverables present, no tracker edit on the branch (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing), `scripts/run-check.mjs` and `scripts/check-plan.mjs` untouched. One reviewer commit (68a8e1dd): a test (`lex: a stray } is undecided, a } inside a ${ ...`) that kills three gate mutants the implementer's tests let survive. Set `status: done`.
- Acceptance (re-run on the rebased tree): `npx vitest run tests/check-builtin-ids.test.ts tests/check-plan.test.ts` exit 0 (116 passed); `node scripts/check-builtin-ids.mjs` exit 0; `--self-test` exit 0; `node spec/scripts/check-dod-table.mjs` exit 0 (41 rows, 28 modules); `node scripts/check-plan.mjs` exit 0 (459 valid, the two stale-tracker warnings are the branch status flip by design); full `pnpm check` on the final tree (68a8e1dd), started at 1-minute load 19, exit 0, `run-check: all steps passed`, exactly 3 KNOWN-FAILURE lines (evaluate-decision differential), vitest 8495 passed / 3 failed (baseline), step 83 ok in 147 ms; no flake. The census wrote only `../qadi/node_modules/.cache/tsl-census/**` (62 files, known T-TRK-16).
- Tree: `1f963f4ffc251617c71a8efd92cd9be82141d469` (68a8e1dd, the tree the full check ran on); this entry changes only this task file.
- Baseline-only: yes
- Probes: (1) differential of main's gate against the branch's over all 835 `.ts` files of the repository: finding sets identical in every file (0 diffs); token level: exactly two files differ, `packages/front/src/ownership/exact.ts:171` and `packages/translate/src/stmt.ts:620`, both the known regex-at-start-of-`${` fix. (2) ~175 own plants of the lexer and the assembled-text rule with expected verdicts (regex vs division after `)` of if/while/for/with/call/cast, `}` of block/function/class/object/try/switch/label/interface/enum, `${/re/}`, nested templates, comments, strings with slashes, `[/]` in a class, `]` division, ASI lines, unterminated string/template/comment, `+`/`.concat`/`.join`/template chains, multi-line chains, `s += "es/"`): all as expected except the gaps below. (3) Oracle: string and regex tokens of `lex` against the TypeScript 5.9 parser (read from `~/.pi-lens`) over the repository (835 files) and other checkouts (effect 1648 files, foldkit 3779, better-auth 1641, opentui 865, hex-di 3622): only mismatches are JSX closing tags, shebang lines, U+2028 line counting, and a postfix `!` followed by `/` (below). (4) Totality and time: 100k slashes 2 ms, 100k `a / b` lines 164 ms, 100k `f(x) / 2` 391 ms, 100k undecided `: {}` + `/` lines 3.0 s (16 forks, then a finding), 100k `{/`, `}/`, `(`, `)`, `if(a)/`, `` `${ ``; 50000 nested `(`, `${`, `[...]`.join; 100k-term `+` chain, 20k `.concat`s: no throw, no hang, all under 3.2 s. (5) 46 mutations of the gate and its wiring plus 17 of `APPEND_ONLY` and PROTOCOL §8: 58 killed first run; survivors 5: unbalanced `)`/`}` read as expression, template chunk starting a chain, `}` of a `${` ignoring open `{`: all three KILLED by the new reviewer test (retested); `:es/` fragment dropped (pre-existing, the task keeps it); `main`'s default `deps` replaced by a stub returning no failures: unobservable from outside (the real self-test is green), not killable without a failing real sample. Final: 63 mutations, 0 unexplained survivors.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: commit 68a8e1dd; probe scripts in the reviewer's scratchpad (not committed)
- Deviations: (1) `lexBoth` and `MAX_FORKS` new exports: accepted (additions only; the tests use them). (2) templates through the chain reader: accepted (one path). (3) fork bound 16: accepted (a single large file costs 17 lexes; 100k hostile slashes 3 s). (4) step 83 cites the DoD 47 command in a comment so `check-dod-table` passes: accepted but brittle: the check is a substring search of the module text (direction A of `spec/scripts/check-dod-table.mjs`), the comment is the only thing tying row 47 to the step, and a comment satisfies it whether or not the step runs the command (it already accepted any mention). Better: `check-dod-table` resolves the step module's import specifiers against the step directory and adds the repo-relative paths to the executed surface (a real import edge). Reported as G3 below.
- Open: gaps for a filer, none blocking (none is in the task's Deliverables; every one is a false green of the gate, not a false red). G1 postfix `!`, `++`, `--` before `/` is read as a regex start: `b! / 2 + "x/y" + "lib:es/m"` is green (main's gate is green too); the repository has `packages/smt/src/reify.ts:441` and `:444` (`vals[0]! / vals[1]!`), benign today. The header names only `x++`. Fix: read `/` after a postfix `!`/`++`/`--` that follows an expression end as `either` (both ways; prefix `!/re/` stays valid). G2 the assembled-text rule treats a parenthesised or indexed operand as opaque: `("x:" + kind) + "es/"`, `"x:" + (kind + "es/")`, `"lib:" + ["es/"][0]`, `` `${"lib:"}${"es/"}` ``, `` `#${"constructor"}` `` (a literal inside a substitution) are green; the header lists only the string methods and `fromCharCode` as outside the reach, so either read literals in groups and substitutions or list them in the closed residue. G3 `check-dod-table` direction A is a substring search (see deviation 4): resolve step imports.
- Next: merge from the primary checkout under the §5 lock; trackers regenerated on main.
