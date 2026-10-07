---
id: T-BLT-28
title: "Close two false greens of the built-in id gate: a slash after a postfix !, ++ or -- is read both ways, and literals inside groups, indexed arrays and template substitutions are assembled"
phase: BLT
lane: process
status: in-progress
owner: impl-T-BLT-28
claimed_at: 2026-10-07T17:31Z
size: M
priority: normal
depends_on: [T-BLT-27]
human_gate: null
touches:
  - "scripts/check-builtin-ids.mjs"
  - "tests/check-builtin-ids.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.30, C03.31]
fulfils: []
relates: [T-BLT-09, T-BLT-27]
---

# T-BLT-28 — Close two false greens of the built-in id gate: the slash after a postfix `!` / `++` / `--`, and grouped, indexed and substituted operands of an assembled id

> **Filed 2026-10-07 under PROTOCOL §6 step 5 / §10** from the T-BLT-27 reviewer handoff (gaps G1 and G2, `.tasks/epics/BLT/tasks/T-BLT-27-harden-builtin-id-gate.md`, "Open", merged on `main` @ 9b132056; `[claude-gapfiller]`). **Checked first (PROTOCOL §6.5):** `rg -n "check-builtin-ids|83-builtin-ids|id-literal" .tasks .plan` finds only T-BLT-09 and T-BLT-27 (done), T-BLT-EXIT (reads the gate's outcome) and `.plan/CONVENTIONS.md` (prose); no open task edits `scripts/check-builtin-ids.mjs` or `tests/check-builtin-ids.test.ts`. **V8 order:** none needed beyond `depends_on: [T-BLT-27]` (the file's last editor, done). `tests/check-plan.test.ts` and `scripts/check-plan.mjs` are not touched; `scripts/check-steps/83-builtin-ids.mjs` is not touched (the step calls `main`; G3, the comment in that file, is T-TRK-31, which edits the step module and does not edit the two files here). T-BLT-EXIT depends on this task. Both gaps are false greens (a missed id), not false reds; neither is present in the tree as a real id spelling (the one `!` before `/` in `packages/*/src` is `packages/smt/src/reify.ts:441` and `:444`, `vals[0]! / vals[1]!`, benign).

## Goal
Rule (a) of `scripts/check-builtin-ids.mjs` can no longer be dodged by (1) writing a slash right after a postfix `!`, `++` or `--` so the lexer swallows the rest of the line as a regular expression, or (2) assembling an id from literals that sit inside parentheses, an indexed array or a template substitution. Every spelling named below is either caught or listed in the header's closed residue with a test that pins the residue.

## Why
- **G1 (finding C03.30). A postfix `!`, `++` or `--` before `/` reads as a regular expression.** In `lexBoth`, `slashReading(prev)` returns `re` when `prev` is any punctuation but `]`, `)` or `}`; `!`, `+` and `-` are punctuation, so after `b!`, `x++` or `x--` the `/` of `b! / 2` starts a regex literal that runs to the next `/` of the line. Everything between the two slashes is then regex text, not code: `b! / 2 + "x/y" + "lib:es/m"` lexes as `b`, `!`, a regex `/ 2 + "x/`, `y`, then the string `" + "` and the tail; no token holds `lib:es/`, the line is green (main's gate is green too). The header names only `x++ / 2`. Real code has the shape (`vals[0]! / vals[1]!`, `reify.ts:441,444`), so the fix must keep the repository green. A prefix `!` is still a regex position (`!/^lib:es\//.test(s)`, `if (ok) !/x:es\//.test(s)`), so the lexer must tell postfix from prefix: the token before the `!` / `++` / `--` ends an expression (the same test `slashReading` applies to a `/`: a non-keyword identifier, number, literal, `]`, an expression-ending `)` or `}`) and, for `++` / `--`, sits on the same line (`a\n++b` is a prefix `++`).
- **G2 (finding C03.31). The assembled-text rule treats a parenthesised or indexed operand as opaque.** `assembledTexts` (`skipOperand`, `literalsIn`) skips a group `( ... )` or `[ ... ]` as an operand that contributes nothing, and a template substitution `${ ... }` contributes nothing either. Green today, each holding `lib:es/`, `x:es/`, `#constructor` or `#prototype` once assembled: `("x:" + kind) + "es/"`, `"x:" + (kind + "es/")`, `"lib:" + ["es/"][0]`, `` `${"lib:"}${"es/"}` `` and `` `#${"constructor"}` `` (a literal inside a substitution). The header lists only the string methods and `fromCharCode` as outside the gate's reach, so these five are neither covered nor stated.

## Findings addressed
- C03.30 (the slash after a postfix `!`, `++`, `--` is read as a regex): closed in full.
- C03.31 (grouped, indexed and substituted operands of an assembled id are opaque): closed in full (the residue that stays opaque is stated in the header and pinned by tests, below).

## Decision
No new decision; D-03 "Consequences", D-10 §2 and T-BLT-27's decisions (read what the code assembles; fail closed: a false red is fixed by rewording the code, a false green is the bug) stand. Choices this filing makes so the implementer does not re-litigate them:
1. **G1: read the slash both ways when a postfix `!`, `++` or `--` follows an expression end.** The `!` / `++` / `--` is postfix when the previous token ends an expression (reuse the `slashReading(prev) !== "re"` test on the token before it, so `if (ok) !/re/.test(s)`, `x = !/re/.test(s)` and `a, !/re/` stay prefix and keep reading a regex) and, for `++` / `--`, is on the same line as that token. After a postfix operator the slash reads `either`, like the other undecided closers: the primary reading stays a regex, the second reading from that slash on is a division, and a fragment found in either reading is reported. A `!` that is part of `!=` / `!==` is not a postfix `!`; check how the lexer tokenizes `!==`, `++` and `--` (one token or several) and write the test accordingly.
2. **G1 must not turn real code red.** `MAX_FORKS` (16 per file; the 17th undecided slash is an `id-literal` "ambiguous" finding) counts every `either` slash today. A numeric file with more than 16 `a! / b!` or `i++ / n` divisions must stay green, so the new reading must not spend that budget on a slash that cannot be ambiguous in valid TypeScript. The implementer picks one of two designs and records why in the handoff, and the test below pins whichever is chosen: (i) postfix on the same line is a division in every valid parse (an expression followed by a same-line postfix operator cannot be followed by a regex), so read it as a division only and fork only across a line break (`x\n++ / 2`, `x\n!/re/`, where ASI makes both readings real); or (ii) read it both ways as the reviewer asked, with the postfix forks counted against a separate bound large enough that a real numeric file is green, and linear cost (a fork re-lexes only from the slash on, or the alt reading is built incrementally). Whichever is chosen: lines `reify.ts:441,444` stay green and `findAll(REPO)` stays `[]`, and `b! / 2 + "x/y" + "lib:es/m"` is red.
3. **G2: read literals inside groups, indexed arrays and template substitutions; list the rest as residue.** The assembled-text reader descends into: a parenthesised group used as an operand of a `+` chain (the group's own chain is assembled, `("x:" + kind) + "es/"` is `x:es/` and `"x:" + (kind + "es/")` is `x:es/`; a group whose content is a single literal contributes it); an array literal followed by an index `[ ... ]` (`["es/"][0]`: the literal elements of the array contribute, in order, because the index is not evaluated; every element when the index is not a literal number, the indexed one when it is); and a template substitution `${ ... }` whose content is a literal or a chain (`` `${"lib:"}${"es/"}` `` and `` `#${"constructor"}` `` assemble `lib:es/` and `#constructor`; a substitution holding an identifier or call still reads as empty). Reading goes through the same chain reader, so nesting works to any depth (the existing depth cap of 64 and the 50000-nested-`${` stack test stay green).
4. **Residue stays opaque, stated, and pinned.** The header's closed residue gains exactly the operands this task does not read, each with one test that asserts the verdict (green) so a future reader cannot mistake a pinned gap for an oversight: a call's arguments and a method's result (`"lib:" + f("es/")`, `"lib:" + g("es/").trim()`), a conditional or logical operand (`c ? "x:" : "y:"` followed by `+ "es/"` is the one the implementer must decide: reading every branch is the fail-closed choice and is preferred; if chosen, it is covered and tested red; if not, it is residue and pinned green), a spread (`[..."es/"]`), an object property read (`{ k: "es/" }.k`), a destructured or aliased literal (`const a = "es/"; "lib:" + a`, already stated as "values read from other modules" and "`s += ...` across statements"). Nothing in the residue may be a spelling the Goal or the Why lists.

## Read first
- `scripts/check-builtin-ids.mjs`: `slashReading`, `lexBoth` (`code`, the `either` branch, `MAX_FORKS`), `assembledTexts` (`literalAt`, `literalsIn`, `skipOperand`, `match`), `idLiteralFindings`, `selfTest`, and the header.
- `tests/check-builtin-ids.test.ts`: the tests "rule (a): a regular expression literal after ) or } is a literal, a division is not", "rule (a): a slash the lexer cannot decide is read both ways, and the gate reports either reading", "lex: stays total on unterminated and hostile input, and never forks more than the bound" and "rule (a): an id split across string pieces is read as assembled" (the baselines these extend).
- The T-BLT-27 handoff log (reviewer probes of the lexer and the assembly, residue list, the 63 mutation probes) and `packages/smt/src/reify.ts:441,444`.

## Deliverables
- `scripts/check-builtin-ids.mjs`: Decision 1 and 2 (postfix `!` / `++` / `--` before `/`), Decision 3 (groups, indexed arrays, template substitutions assembled), Decision 4 (header: covered spellings, closed residue). `lex`, `lexBoth`, `MAX_FORKS` and every other export keep their signatures (additions only). `selfTest` gains one red and one green sample per new capability.
- `tests/check-builtin-ids.test.ts`, with these NAMED tests:
  - `rule (a): a slash after a postfix !, ++ or -- is read as a division or both ways, a prefix operator before a regex is not`: red for `b! / 2 + "x/y" + "lib:es/m"`, `` x++ / 2 + "a/b" + "x:es/c" ``, `x-- / 2 + "a/b" + "#prototype."`, `` vals[0]! / vals[1]! + "x/y" + "lib:es/m" `` and `f()! / 2 + "x/y" + "lib:es/m"`; red (still a regex, the prefix case must not regress) for `!/^lib:es\//.test(s)`, `if (ok) !/x:es\//.test(s)` and `x = !/#prototype\./.test(s)`; green for `a! / b!` and `i++ / n` with no fragment, `a !== b / 2`, and a file of 40 lines `const r = a! / b!` (no "ambiguous" finding: Decision 2); a `++` / `--` across a line break (`x\n++/re/.test(y)`: a prefix operator, a regex) is red when the regex holds a fragment. Kills: restoring `re` after `!`, `+`, `-`; treating every `!` as postfix; treating `!=` / `!==` as postfix; dropping the same-line test for `++` / `--`.
  - `rule (a): the repository's own non-null divisions stay green`: `idLiteralFindings` over `packages/smt/src/reify.ts` is `[]` and the lexed tokens of its line 441 hold `/` as punctuation (the regression guard for Decision 2).
  - `rule (a): a literal inside a group, an indexed array or a template substitution is read as assembled`: red for the five of the Why (`("x:" + kind) + "es/"`, `"x:" + (kind + "es/")`, `"lib:" + ["es/"][0]`, `` `${"lib:"}${"es/"}` ``, `` `#${"constructor"}` ``) and for `("lib:") + ("es/")`, `["lib:", ("es/")].join("")`, `` `lib:${"es/"}` ``, ``` `${`lib:${"es/"}`}` ``` (nested substitution) and a 30-deep nested group `(((... "lib:" ...) + "es/"`; green for `"a" + (b + "c")`, `` `${"a"}${"b"}` ``, `` `${name}es/` `` (no fragment completes), a group in a comment, and an assembled text whose fragment is in the catalogue directory (exempt). Kills: `skipOperand` treating a group as opaque again, `literalsIn` skipping substitutions, the index suffix dropped, the recursion depth cut to one level.
  - `rule (a): the residue is pinned`: one assertion per residue entry of Decision 4, each green and each named in the header (a test fails if the header's residue list and the test's list differ: read the header with `readFileSync` and assert it names each pinned spelling).
  - `rule (a): the new readings run in a planted file of the sandbox gate`: one plant per gap through `gate(sandbox())` exits 1 naming file and line (the pattern of the existing assembled-text sandbox test).
- Mutation report in the handoff: at least 15 fresh mutations of the final state of `scripts/check-builtin-ids.mjs`, each KILLED by a named test or justified as equivalent. Cover at least: the postfix test dropped (every `!` postfix) and inverted (no `!` postfix); the expression-end test for the previous token dropped; `++` / `--` same-line test dropped; the alt reading of the postfix slash switched off; the postfix forks counted against the old `MAX_FORKS` (Decision 2's test); `!=` / `!==` read as postfix; the group recursion off; the group operand read only when it is the first operand; the array-index suffix dropped; the index-literal selection (indexed element only) swapped for all elements; the substitution content dropped; the substitution read only at depth 1; a ternary branch dropped (per Decision 4's choice); the header's residue list emptied (the residue test); the line of the first piece taken from the group instead of the chain; the depth cap removed; the `selfTest` samples for the new capabilities removed.

## Interface
```ts
// scripts/check-builtin-ids.mjs: no signature changes.
// lex(text): Token[]                       (unchanged)
// lexBoth(text): { tokens, alts, truncated, truncatedLine }   (unchanged shape; a postfix-operator slash may add an alt)
// idLiteralFindings(file, text): string[]  (unchanged)
// selfTest(): string[]                     (more samples)
```

## Instructions
1. Write the named tests first and confirm each is red against `main` for the right reason (G1 and G2 spellings green today; the prefix-operator, `!==`, 40-line numeric file and residue cases green today, they pin behaviour the fix must keep).
2. G1: classify `!`, `++`, `--` as postfix or prefix when pushed (or when the next `/` is read), and give the slash the reading of Decision 1 under the bound of Decision 2. Re-run the repository through the gate: it must stay green with no change under `packages/*`; `reify.ts:441,444` are the check.
3. G2: extend `assembledTexts` per Decision 3 (a recursive chain read of group operands, indexed array literals and substitution contents); keep it linear on hostile input (a 100k-term chain, 20k `.concat`s, 50000 nested `(`, `${`, `[...].join` all return in seconds, as the T-BLT-27 reviewer measured) and extend the existing totality test with one nested-group case.
4. Update the header (covered spellings, residue); extend `selfTest`; run `node scripts/check-builtin-ids.mjs` and `--self-test` (exit 0).
5. If the stronger reader flags real code in `packages/*/src`, it is either a genuine id spelling (move it to `ref.ts`, never loosen the gate) or a false positive of Decision 3 (narrow the reader and pin the residue); say which in the handoff.
6. Mutation-test the final state as listed.

## Tests replaced (deleted / moved)
- **New:** the named tests above.
- **Kept unchanged:** every existing test of `tests/check-builtin-ids.test.ts` (the T-BLT-27 tests are the baseline; none is weakened).
- **Deleted:** none.

## Acceptance criteria
- [ ] `npx vitest run tests/check-builtin-ids.test.ts` exit 0, the five named tests among them.
- [ ] `node scripts/check-builtin-ids.mjs` exit 0 and `node scripts/check-builtin-ids.mjs --self-test` exit 0 (no source change in `packages/*`).
- [ ] Each spelling of G1 and G2 listed in the Why, run through the gate as a planted file of a sandbox, exits 1 naming its line (list each in the handoff with the exit code).
- [ ] Mutation of the final state: at least 15 probes, every survivor justified as equivalent.
- [ ] Differential over every `.ts` file of the repository between main's gate and the branch's: the finding sets are identical (0 diffs), and the token-level differences are listed and explained (the T-BLT-27 reviewer's probe 1).
- [ ] `node scripts/check-plan.mjs` exit 0; `node scripts/check-plan.mjs --check-trackers` exit 0 on `main` after the merge.
- [ ] `pnpm check` exits 0 (the diff touches `scripts/**` and `tests/`).

## Pitfalls
- A prefix `!` before a regex is valid and common (`!/re/.test(s)`); only the token before it tells prefix from postfix. `x\n!/re/.test(s)` (a newline before `!`) is a statement end then a prefix `!`, in TypeScript as in JavaScript.
- `!=` and `!==` may be lexed as `!` plus `=`: a slash after `a != /re/.test(s)` is a regex; make sure the postfix test is not fooled by the `!` of `!=`.
- `MAX_FORKS` exists so a hostile file is a finding, not a hang. Do not raise it for every file; give the new readings their own bound or no fork (Decision 2) and keep the 100k-slash timings the T-BLT-27 reviewer recorded (under 3.2 s).
- Do not make the group reader read a call's arguments: `"lib:" + f("es/")` passes `"es/"` to `f`, which is not the assembled text; that is residue (Decision 4), pinned, not a bug.
- The assembled-text check must keep skipping comments and must not run inside `packages/tsir/src/builtins/**`.

## Out of scope
- `String.fromCharCode`, `.split().reverse()`, character arithmetic, `eval`, statement-level accumulation (`s += "es/"`), and values read from other modules (already in the header's residue; the T-BLT-27 reviewer suggested a task for statement-level accumulation "if the idiom ever appears").
- Rules (b) and (c); `pkg:` ids; scanning tests, goldens and scripts for ids.
- The check-step 83 comment that cites DoD row 47 (`scripts/check-steps/83-builtin-ids.mjs`): T-TRK-31.
- Switching the lexer to the `typescript` package (the repository pins `typescript` 7; the gate stays dependency-free).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
