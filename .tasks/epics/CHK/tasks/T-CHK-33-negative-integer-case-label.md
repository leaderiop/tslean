---
id: T-CHK-33
title: "A negative integer `case` label (`case -1:`) is accepted as the label -1, not refused as a non-literal"
phase: CHK
lane: front
status: review
owner: claude-chk33-implementer
claimed_at: 2026-10-08T12:25:11Z
size: S
priority: normal
depends_on: [T-CHK-32]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/switch-negative-label.test.ts"
  - "packages/front/test/fixtures/switch-negative-label/**"
  - "packages/translate/test/loops.test.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/fixtures/switch-default-only/input.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C09.33]
fulfils: []
relates: [T-CHK-31, T-CHK-32]
---

# T-CHK-33 — A negative integer `case` label is a label

> **Filed 2026-10-08 under PROTOCOL §6.5** (`[claude-chk31-implementer]`), found while probing which case labels the front end admits for T-CHK-31. **Checked first:** `rg "negative.*label|case -1" .tasks .plan` finds no task; `depends_on` T-CHK-32 orders the two edits of `lowerSwitchCases` (V8).

## Goal
`lowerSwitchCases` (`packages/front/src/lower/stmt.ts`) accepts `case -n:` for a non-negative integer literal `n` as the integer label `-n` (`JsNum.int (-n)` in the translator), so a `switch` over a signed integer (an error code, a sign, a delta) is translated instead of refused.

## Why
`literalValue` returns a label only when `lowerExpr` yields a `lit`. `case -1:` lowers to a unary minus over `1`, so it is refused `TSL-E235` with the message "switch cases must be string/number/boolean literals", which `-1` is. Probed on `main` at 3059461d: `case NaN`, `case Infinity`, `case -0`, `case undefined` and a `bigint` label are refused (correct: they have no exact integer label), `case 1e21` and `case 9007199254740993` are accepted, `case -1` is refused. The refusal is sound (no wrong value), so the priority is `normal`; the cost is a missing, common JavaScript shape and a misleading message.

## Findings addressed
- C09.33: closed.

## Decision
- D-05. A negative INTEGER label compares like any other integer label: `JsNum` `==` against `JsNum.int (-n)` is JavaScript's `===` (T-CHK-31 settled that `==` is exact for integer labels: `nan`, `frac` and the infinities equal no `int`). `-0` stays refused (or folds to the label `0`: decide and test, `-0 === 0`); `NaN`, `Infinity`, `-Infinity` and `undefined` stay refused. A fractional negative label stays refused (the existing fractional rule).

## Deliverables
- `literalValue`: fold a prefix minus over a numeric literal (after the existing `Number.isInteger` rule) into the negative label; the message of the remaining refusal names what is actually unsupported.
- `packages/front/test/switch-negative-label.test.ts` + fixture: `case -1`, `case -1: case 0:`, a negative label next to positive ones, `-0`, `-0.5`, `-Infinity` (refused), a double negation `- -1` (refused), and Node-vs-Lean rows (spawning test: add it to SPAWNING_TESTS and order against open tasks that list `vitest.config.ts`) for scrutinees `-2`, `-1`, `0`, `1`, `NaN`, `±Infinity`, `-0`.

## Instructions
1. Reproduce the refusal for `case -1:`; record the message.
2. Change the label fold only; leave the case, default and fall-through checks alone.
3. Front and translate suites, the five generators `--check`, census `cmp` (report `../qadi` writes, T-TRK-16).

## Acceptance criteria
- [x] `case -1:` extracts and agrees with Node in real Lean; the refused shapes stay refused with a message that names them.
- [x] Mutation: drop the fold, fold a double negation, fold a fractional label, fold `-Infinity`: each fails a named test; report killed/survivors.
- [x] Corpus, goldens and census unchanged, or each change justified (R3); generators `--check` exit 0.
- [x] `node scripts/check-plan.mjs` exits 0.

## Out of scope
- A non-literal label (a `const`, an enum member): refused `TSL-E235`. Fall-through (T-CHK-32). The scrutinee evaluation (T-CHK-31).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-08T12:55Z · claude-chk33-implementer · in-progress → review
- Did: `lowerSwitchCases` reads each label through the new `caseLabel` (packages/front/src/lower/stmt.ts, replaces `literalValue` and the inline fractional check). `lowerExpr` lowers `case -1` to `num neg [lit 1]`; a `neg` over an INTEGER numeric literal folds into the label -n, `-0` into the label +0 (decision: `-0 === 0`, so folding is exact; the value is normalised to +0 so no `-0` reaches the TSIR). Parentheses are erased by `lowerExpr`, so `(-1)`, `-(2)`, `- 4` and a newline after the minus fold too. Everything else stays refused TSL-E235, now with a message that names the cause: a non-literal (`NaN`, `Infinity`, `undefined`, a constant, a parameter, a cast, `+1`, `~1`, `- -1`, `-(1 + 1)`, `-"1"`, `-true`, `Math.floor(2)`, a bigint) says "a switch case label must be a string, boolean, null or integer literal (an integer may be written with a leading `-`) ...; use an `if`/`else if` chain"; a finite non-integer keeps the fractional message. `case +1` is deliberately NOT folded (the task is the negative integer; `+` is refused TSL-E214 by `lowerPrefixUnary`, plus the E235; pinned refused). Reproduction on main before the change: `case -1:` refused TSL-E235 "switch cases must be string/number/boolean literals" (all 15 negative-label fixture functions refused).
- T-CHK-31 interplay (rebased onto main with T-CHK-31 merged): the arm tests compare the bound scrutinee with `==` against `JsNum.int (-1)`; `negScrutinee` (`switch (-x)`) and `shifted` (`switch (x - 1)`) have negative labels over a scrutinee that is bound once, and agree with Node in real Lean. The T-CHK-31 comment in packages/translate/src/stmt.ts ("every label ... is a non-negative integer literal") and the fixture comment in switch-default-only/input.ts ("a negative label is not a literal") were stale after this change; comment-only edits (both added to `touches`).
- Tests: packages/front/test/switch-negative-label.test.ts (8 tests, non-spawning: fixture guard, 16 extracted functions, exact TSIR labels incl. `Object.is(label, +0)` for `-0`, 18 refusals each located on the `case` clause with the new message) + fixture packages/front/test/fixtures/switch-negative-label/; Node-vs-real-Lean rows in packages/translate/test/loops.test.ts (existing SPAWNING_TESTS entry, so vitest.config.ts is untouched; T-PIPE-07 now depends on T-CHK-33, plan commit 7b962400, the T-CHK-32 precedent): 192 `#guard`s over scrutinees -5..3, -0, NaN, +-Infinity, +-0.5, +-1.5 (signCode, groups, mixed, onlyNegative, negZero, zeroThenNegZero, negZeroThenZero, defaultFirst, negScrutinee, shifted), spelled (parens/space/newline), radix (-1e3, -0x10, -0b101, -1_000_000, -9007199254740993, -1e21), an optional number (`undefined`, NaN, -Infinity, +-0.5), `xs.length`, a loop with `continue` on a negative label; the Node facts the refusals protect (`-K`, `- -1`, `-(1+1)`, `~1`, `-"1"`, `-true` are all labels in JavaScript); and a control: the answers a dropped/flipped label gives (`signCode(-1) = 300`, `signCode(1) = 100`, `signCode(-1) = 0`) are rejected by the same probe. `field` (`switch (r.n)`) is extracted and pinned at the TSIR level but has no Lean row (a record argument has no `term` in this harness); the Lean module that contains it type-checks.
- Acceptance:
  - `pnpm exec vitest run packages/front/test/switch-negative-label.test.ts packages/translate/test/loops.test.ts -t "T-CHK-33"` -> exit 0, 11 passed (load 14-18)
  - `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> exit 0; `node scripts/check-plan.mjs` -> exit 0 (480 tasks valid; the two tracker warnings are the expected branch-stale ones)
  - five generators `--check` (gen-tsir-goldens, gen-corpus-lean, gen-loop-examples, gen-lean-grids, gen-lean-tokens) -> exit 0 each; corpus, goldens, digest unchanged (no `case -n` anywhere in fixtures/corpus: `rg 'case +-[ 0-9(]'` hits only the new fixture)
  - one full `pnpm check` on the final code tree (HEAD before this handoff commit, load 14-18, ~16 min) -> exit 0, "run-check: all steps passed", exactly 3 KNOWN-FAILURE lines (the evaluate-decision differential), no timeout, no flake
  - census: `node --experimental-strip-types scripts/tsl-census.mjs` on the branch vs the same run in a clean detached worktree of main (fcd33bfd): `cmp` of `.reports/tsl/census/qadi.json` exit 0 (identical). The committed qadi.json differs from both fresh runs (stale on main, as T-CHK-32 reported; I restored it, not regenerated). It wrote under `../qadi/node_modules/.cache/tsl-census/` only (T-TRK-16); nothing else under `../qadi`. The temporary main worktree was removed.
- Mutations (front tests unless noted; each applied to stmt.ts, tests re-run, file restored): M1 drop the fold, M2 fold a double negation, M3 drop the isInteger refusal (fold a fractional label), M4 fold only a negated fractional (-0.5), M5 drop the sign (`-1` is label 1), M6 `-0` kept as label -0, M7 refuse `-0`, M8 fold only |n| > 1, M9 fold a negated string/boolean literal (`-"1"`, `-true`; first run SURVIVED, killed by the new refusedNegString/refusedNegBoolean rows), M10 fractional message replaced by the generic one, M11 the old message text restored, M13 sign only on odd n, M14 a `var` operand read as 1: all KILLED by named tests in switch-negative-label.test.ts (M3 also by switch-labels.test.ts). Lean rows (loops.test.ts, real Lean): L1 sign dropped, L2 |n| > 1, L3 odd n only, L4 sign applied to positive labels too: all KILLED by the 192-row probe (L1, L2, L4 also by the control). Survivor: M12 (fold any one-argument `num` node, not only `neg`): equivalent, `neg` is the only unary `NumOp` (`add|sub|mul|div|mod|neg|lt|le|gt|ge|eq|ne|floorDiv`), and `Math.floor(2)` lowers to a call, not a `num` node (refusedMathCall pins it). "Fold -Infinity" cannot be written from source: `Infinity`/`NaN` are identifiers (not `lit`), refused as names (refusedNegInfinity, refusedInfinity, refusedNaN, refusedNegNaN), and `1e999` panics the checker before the label is read (gap below), so the non-finite branch I first wrote was dead and was removed.
- Deviations: (1) `touches` gained `packages/translate/test/loops.test.ts` (Node-vs-Lean rows, in an existing spawning test so `vitest.config.ts` stays untouched; adding it to `vitest.config.ts` is a V8 conflict with five open tasks), `packages/translate/src/stmt.ts` and `packages/translate/test/fixtures/switch-default-only/input.ts` (stale comments only). A plan commit on main (7b962400) added T-CHK-33 to T-PIPE-07's `depends_on` (V8 for loops.test.ts, same as T-CHK-32). (2) Instead of a single spawning front test, the front assertions are non-spawning and the Lean rows live in loops.test.ts (T-CHK-32's layout). (3) `term()` in loops.test.ts now prints integers with `BigInt` (the old template printed `-1e+21` for 1e21); `guardFor` takes an optional per-function argument renderer (optional numbers). Neither changes an existing row. (4) No spec/CCR change (the task has none): the `TSL-E235` title in `diagnostics.ts` still reads "Switch fall-through with a non-empty case body" and prefixes every label refusal; the wording belongs to T-CHK-34 (spec 008 row + CCR) and T-BUG-05 (diagnostics.ts).
- Gaps: filed T-CHK-35 / C09.35 (plan commit 011174df on main): a numeric literal past the double range (`1e999`, `2e308`, `-1e999`) fails its whole declaration with `TSL-E241` "the checker panicked on a query whose answer the lowering needs" (tsapi.ts panic counter) instead of being lowered as Infinity or refused by name; `1e308` extracts; sound. Observed, not filed: (a) `extract` does not reject a program with a TypeScript type error: `switch (s: string) { case 1: ... }` (TS2678, positive or negative label) is extracted and the emitted `x == JsNum.int 1` over a `JsString` is rejected by Lean, so it is sound but the refusal is late and unlocated; the negative label adds no new case. (b) `case +1` is refused with two diagnostics (TSL-E214 from `lowerPrefixUnary` plus the E235); a decision to fold `+n` like `-n` is a one-line extension of `caseLabel` if wanted. (c) For T-CHK-34: it edits `lowerSwitchCases` too; this change moved the label check into `caseLabel(ctx, node)` returning `{ value } | { refusal }` and left the case, default and fall-through checks byte-identical.
- Next: reviewer. Rebased onto main (011174df); `git diff --name-only main...tsl/T-CHK-33-negative-case-label -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing.

