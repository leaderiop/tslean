---
id: T-P6-88
title: "With `noUncheckedIndexedAccess` off, an index read is lowered where its use takes `undefined`: `Number(matches[2])`"
phase: P6
lane: front
status: done
owner: wf132-impl-T-P6-88
claimed_at: 2026-12-22T23:24:45Z
size: S
priority: critical-path
depends_on: [T-P6-60]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/unchecked-index-uses.test.ts"
  - "packages/front/test/fixtures/unchecked-index-uses/**"
  - "packages/translate/test/unchecked-index-uses.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/006-jsnum-semantics.md"
  - "fixtures/README.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-364
---

# T-P6-88 — index reads at uses that take undefined

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by the orchestrator, from the open points of T-P6-60's review, measured on `main` `a373a39c8` with `pnpm -s ts-lean extract --project fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json --json` (220 declarations, 16 extracted, 113 refused).

## Goal
With the flag off, `xs[i]` at a use that JavaScript defines on `undefined` (`Number(x)`, a template literal, `typeof x`, truthiness, `=== undefined`) is lowered as a read of type `T | undefined`, as it would be with the flag on. A use that needs the element stays `TSL-E246`.

## Why
tempo's `iso8601` is refused `TSL-E246` at `Number(matches[2])` (`src/iso8601.ts:16`): "an index read whose use needs the element". `Number(undefined)` is `NaN`, so this use does not need it. `date()` calls `iso8601`.

## Read first
- `packages/front/src/lower/expr.ts` (the three `TSL-E246` sites; hub, keep the edit local), T-P6-27 and ADR-EL-006 clause (e), T-P6-44 (match results)

## Instructions
1. List the uses clause (e) already admits and state the general rule; do not add one call by name if the parameter's declared type already says that it takes `undefined`.
2. `typeof matches[3] !== undefined` (sic, tempo compares with the value `undefined`) is always true: keep JavaScript's meaning.


## Acceptance criteria
- [x] `npx vitest run packages/front/test/unchecked-index-uses.test.ts packages/translate/test/unchecked-index-uses.test.ts` → exit 0: the shape of `iso8601`, each admitted use with an out-of-range read and an unmatched group, one refused use of each kind, Node-vs-Lean rows
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census; the handoff lists tempo's outcomes before and after for the D-13 §6 core and names the next refusal of each
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Turning the flag on for a corpus library.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T01:14Z · wf132-impl-T-P6-88 · in-progress → review
- Note on the prompt: it called this a change-request fix with an existing worktree; there was none, the task was `todo`, and its own NEW CLAIM line applied. This is the first implementation. Claim `ba1208375` (CCR-EL-364; hub `packages/front/src/lower/expr.ts` shared 2/2 with T-P6-82; touches + spec 008, spec/README, generality census). Amendments on `main`: `03218e5ee` + spec 006, `9c1718773` + fixtures/README.
- Did:
  - Instruction 1, the uses clause (e) admitted: left of `??`, `===`/`!==`, `x!`, a returned value / argument / arrow body whose contextual type is `T | undefined`. The general rule now stated at `useTakesAbsent`: JavaScript defines the use on `undefined`, and the checker computes no type around the read from the (weakened) element. No function is named. Added: an argument whose parameter is declared `any`/`unknown`; `typeof`; a template literal typed `string`; a truthiness test (`if`, `while`, `do`, `for`, `?:`, through `!`, `&&`, `||`); `!xs[i]` as a `boolean`.
  - Two places where the flag-off checker type would have leaked, handled: `!xs[i]` of an object element is typed `false` (now `boolean`, and admitted only in a test, at its own type `boolean`, or at a returned value / argument declared `boolean`); a tested `xs[i] || c` is typed as the element alone, so a tested `&&`/`||` holding such a read is lowered over the truth of its operands, typed `boolean`. The VALUE of `xs[i] || d` / `xs[i] && e` stays `TSL-E246`.
  - `Number(v)` with `v: number | undefined` or `string | undefined` (`numberArgument`): `v ?? NaN` / `v ?? "NaN"`, then the one `Number` form. It was `TSL-E214` with the flag on too, so `iso8601` could not lower by admission alone. `Number` of a nullable or of an absent boolean, `String(v)` and `Boolean(v)` of an option stay `TSL-E214`.
  - Instruction 2: `typeof matches[3] !== undefined` compares a string with the value `undefined`: true for every input in the rows.
  - Spec: EL-COMP-008 1.99 (row `TSL-E246`), EL-COMP-006 1.10 (§5 row), spec/README 1.369. No new code.
- Acceptance:
  - `npx vitest run packages/front/test/unchecked-index-uses.test.ts packages/translate/test/unchecked-index-uses.test.ts` → exit 0, 75 passed (72 front, 3 translate: every row a `#guard` in real Lean against a Node run, with out-of-range reads and unmatched groups, and a control that must fail)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0; no file changed
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the regenerated census. TSL-C3 stays 13.71 % (72/525): `TSL-E246` 7 → 6 declarations, `TSL-E217` 63 → 64; only tempo's `iso8601` changes its code.
  - D-13 §6 core of tempo, before = after in every row (status and code), with the next refusal: `monthDays` E217 (`monthEnd`, E217), `yearDays` / `addDay` / `dayOfYear` E217 (`date`), `sameDay` / `diffDays` E230 (overloads, T-P6-85), `date` E217. What moved: `iso8601` E246 → E217 (its constant `iso8601Match`, E244, T-P6-87), and `date`'s named cause `iso8601` → `fromISO` (E230, T-P6-86). `wallClock` stays E246, now at its next read (`tzDate.ts:27`).
  - mutants: under Probes
  - `npx vitest run packages/front` → exit 0, 192 files, 9164 passed, on the final source before the last rebase
  - `pnpm check` → deferred to §9 step 5
- Pre-review gate: `npx vitest run packages/translate` → exit 0, 214 files, 3370 passed (before the NaN-id commit, whose TSIR is identical; the two task files and the goldens were re-run after it); `npx vitest run tests/vitest-projects.test.ts tests/check-plan.test.ts` → exit 0, 242 passed; check-steps 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 76, 79, 80-drt-pr, 80-lake-oracle, 83, 85, 87, 88, 89 each → exit 0 (83 failed once on a spelled `lib:es/` id, fixed in `dc3590dbd`); `gen-loop-examples.mjs --check` → exit 0; `node scripts/drt-mutation.mjs --check-fresh` → exit 0.
- After the last rebase (onto `42657e44c`, which brought T-P6-81 and T-P6-84; the spec/README history conflict kept both entries): typecheck, the three spec checks, `check-plan.mjs`, `--touches-diff T-P6-88`, the two task files with `thrown-type-long-chain` and `lower-panic` (432 passed), both generators' `--check` and the census `--check` → each exit 0. The whole front and translate suites were not repeated on it.
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-lean-axioms.mjs TsLeanCorpus` → exit 0
- hub packages/front/src/lower/expr.ts: clean (`git merge-tree --write-tree --name-only tsl/T-P6-82-flow-relation-depth HEAD` → exit 0)
- Tree: `1682045ea046b20e135911ce6785406eea175080` (before this entry), base `42657e44c`
- Baseline-only: n/a (no full check run)
- Probes: 54 hand-applied mutants, 52 killed (each by an assertion in `unchecked-index-uses.test.ts` or `flag-dependent-types.test.ts`), 2 survivors, both equivalent. By group, mutation → killing test:
  - `useTakesAbsent`: no `typeof` → iso8601; template always / never → literalTemplate / template; no test → ifTest; no `!` / always → negation / unaryPlus; `any`/`unknown` never, at a return, always, only `any`, only `unknown` → iso8601, unknownResult, numberParameter, unknownArgument, iso8601; parentheses not looked through → nullishParen
  - `isTested`: without `if`, `while`, `do`, `for`, `?:` → ifTest, whileTest, doTest, forTest, conditionalTest; any child of `?:` → conditionalBranch; `!` with any operator, without the outer test, dropped → minusTest, negationLocal, negationTest; logic without the outer test, any operator, no `&&`, no `||` → orValue, relationTest, andTest, orTestOfBox
  - `testsElementOption`: no `not`, no logic, left only, right only, no index / field / cond, no option → doubleNegationTest, nestedTest, innerRightTest, innerLeftTest, negationOfBox, recordNameTest, unionTest, tupleTest; `truthOf` identity / always wrapped → andTest / the boolean-operand test
  - `negationTakesAbsent`: no own type, no context, any position, any contextual type → negatedLocal, negationOfBox, negationAnnotated, unaryPlus
  - `Number`: not converted, any global, null as undefined, any kind, kinds swapped → iso8601, stringOf, numberOfNullable, numberOfBoolean, the NaN test
  - tested logic: always, never, untested, left only, right only, `??` too → andTest, andTest, optionalElementValue, andTestOfBox, orTestOfBox, nullishTest; the type of `!`: kept / always `boolean` → negationOfBox / negationOfRecord
  - Survivors: the callee guard of `isArgument` (moved unchanged; the checker gives a callee no contextual type, so the next test refuses it); the owner test of `Number` (no other catalogue row is named `Number`).
- Regenerated artifacts: the generality census (`census.json`, `report.md`); goldens, Lean corpus and digest unchanged
- Flakes: none
- Evidence: the committed census; scratch logs under the worktree's `.tmp/`
- Deviations:
  1. The new fixture is not in the `lower-panic.test.ts` sweep, because T-P6-85 holds that file (§6 step 3(c)). The new code therefore reads the checker only at lines the sweep already reaches, and the file passes unchanged. With the fixture added temporarily (`PANIC_STATIC=0 PANIC_BY_CALLER=1 PANIC_FIXTURES=unchecked-index-uses`, reverted) → 6 passed, 139 skipped.
  2. A tested `&&`/`||` with such a read is not byte-identical to the flag-on TSIR (above); its rows agree with Node.
  3. The load was above 24 during some vitest runs; no full check was started.
- Open:
  - `JSON.stringify(xs[i])` now extracts with the flag off, as it already did with it on: its parameter is `any` and the external is typed `string`, though JavaScript returns `undefined` for `undefined`. The typing of that external is older than this task; I found no open task for it.
  - `String(v)` / `Boolean(v)` of an option have no form; no tempo core declaration needs them.
- Next: when T-P6-87 lands, `iso8601` should lower on tempo itself; its shape already runs in the rows here with a shorter pattern.

### 2026-12-23T01:29Z · wf132-rev-T-P6-88 · review → in-progress (changes requested)
- Reviewed `240f6e47e` on base `42657e44c`.
- Findings:
  - [ ] **F1 (blocking, soundness): `switch (typeof xs[i])` without a `default` is miscompiled.** The checker decides that such a switch is exhaustive from the weakened element (`isExhaustiveSwitchStatement`), so with the flag off it takes the path that matches no clause as unreachable, and narrows every variable assigned in the clauses. This breaks the task's own rule ("the checker computes no type around the read from the element"). `main` refuses it `TSL-E246`; this branch extracts it, and the emitted Lean gives a wrong value:
    `export function q1(xs: number[], i: number): number { let k: "" | "b" = ""; switch (typeof xs[i]) { case "number": k = "b"; break } return k ? 1 : 2 }`
    `q1([4], 9)`: Node 2, Lean `.ok (int 1)`. Also wrong with `k: 0 | 1` and `k ? 1 : 2`, and with `k || "z"`, `k && "z"`, `!k`, `if (k)`. Related, but failing closed (`ModelError.unsupported` where Node has an answer): `let r: number | undefined = undefined; switch (typeof xs[i]) { case "number": r = 1; break } return r ?? 5`; and `switch (typeof xs[i]) { case "number": return 1 }` as a whole `number` body, which the flag-on checker rejects (TS2366).
    Required: refuse `TSL-E246` when the `typeof` is directly the scrutinee of a `switch` with no `default` clause (admitting it when the clauses also cover `"undefined"` is optional). Checked in a reverted trial edit of `useTakesAbsent`: every wrong case above is refused and the 72 front tests still pass. Agreeing with Node today, to be kept: a `switch` with a `default`, `if (typeof xs[i] === …)`, `const t = typeof xs[i]; switch (t)`, `switch ((typeof xs[i]))`.
  - [ ] **F2: tests.** No fixture function has a `switch (typeof xs[i])`. Add the refused shape (with `q1`'s narrowing), and an admitted one with a `default` that has out-of-range Node-vs-Lean rows; show that removing the new guard is killed.
  - [ ] **F3: text.** Name the exception in the `useTakesAbsent` comment and in the `TSL-E246` row of EL-COMP-008 (it now lists `typeof` without condition).
  - [ ] **F4 (follow-up, not a code change here): file a task (§6 step 5)** for `JSON.stringify(xs[i])`, typed `string` where JavaScript returns `undefined`. It is older than this task with the flag on, but this task makes it reachable with the flag off. I found no open task for it either.
- Deviations 1 to 4: accepted. For 2, my own rows over tested `&&` / `||`, nested and negated, agree with Node.
- Re-run, each exit 0: the two task test files (75 passed); `gen-tsir-goldens`, `gen-corpus-lean` and `gen-loop-examples` `--check`; the generality census `--check`; `npx vitest run packages/front` (193 files, 9170 passed); `pnpm typecheck:packages`; `check-front-hygiene`; `check-plan`; `--touches-diff T-P6-88`; the three spec checks. Tracker diff empty.
- Mutations: 7 independent, 6 killed (`"NaN"` → `""`; one negation in `truthOf`; tested logic with the flag on; option type kept by `numberArgument`; `negationTakesAbsent` without the position test; any mapped template type). 1 survivor, equivalent (`isTested` for `if`/`while`/`do` without the child test: an expression child is always the condition).
- Noted, not this task's: `if (typeof xs[i] === "number") return …; return Number(xs[i])` over `(number | string)[]` (also a template literal, `?:` or `!`) emits Lean that does not type-check, with the flag on as well.
- Not run: the whole translate suite, the pre-merge gate, the rebase and the full check (only when approving). Baseline-only: n/a.

### 2026-12-23T01:58Z · wf132-impl-T-P6-88 · in-progress → review (changes of the review above)
- Did (`1ae727779`):
  - **F1**, fixed: `useTakesAbsent` no longer admits a `typeof` that is directly the scrutinee of a `switch` with no `default` clause (new `isScrutineeWithoutDefault`), so `q1` is `TSL-E246` again. Still admitted: a `switch` with a `default` (in any position), `if (typeof xs[i] === …)`, a local holding the `typeof`, a parenthesized `typeof`. The optional admission of a `switch` whose clauses also cover `"undefined"` was not taken: it stays refused.
  - **F2**, added to the fixture: refused `switchKind` (= `q1`) and `switchKindInner` (`typeof (xs[i])`, `k: 0 | 1`, `k || 2`); admitted `switchKindDefault`, `switchKindDefaultFirst`, `switchKindLocal`, `switchKindParenthesized`, each the flag-on TSIR and each with the 18 Node-vs-Lean rows of `at(NUMBERS)`, out-of-range reads included.
  - **F3**, stated in the `useTakesAbsent` comment, in the `TSL-E246` row of EL-COMP-008 and in its 1.99 history entry.
  - **F4**, filed on `main` as T-P6-94 (`c618e4895`; T-P6-EXIT waits on it). Its measured cases are worse than the finding says: `JSON.stringify(v) === undefined` with `v?: number` is emitted as `return false`, and Node answers `true`.
- Mutations of the new guard: 8 hand-applied, 8 killed, each by `packages/front/test/unchecked-index-uses.test.ts`: guard removed → switchKind, switchKindInner; guard inverted → isNumber, iso8601 and others; `default` ignored → switchKindDefault, switchKindDefaultFirst; `default` inverted → switchKind, switchKindDefault; `some` → `every` → switchKindDefault, switchKindDefaultFirst; parentheses looked through → switchKindParenthesized; only a parenthesized one → switchKind, switchKindParenthesized; the `SwitchStatement` test dropped → isNumber and others.
- Acceptance and pre-review gate, before the rebase onto `a0533f674` (same source of this task):
  - `npx vitest run packages/front` → exit 0, 193 files, 9176 passed; `npx vitest run packages/translate` → exit 0, 214 files, 3370 passed
  - check-steps 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 79, 83, 85, 88 with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` → each exit 0
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0, census unchanged by this fix
- After the rebase onto `a0533f674` (it brought T-TRK-49; no conflict), each exit 0: the two task test files with `t-trk-49-map-read`, `flag-dependent-types`, `lower-panic`, `tests/check-builtin-ids.test.ts` and `tests/vitest-projects.test.ts` (7 files, 517 passed); check-steps 83 and 88; `gen-tsir-goldens`, `gen-corpus-lean` and `gen-loop-examples` `--check`; `pnpm typecheck:packages`; `check-front-hygiene`; `check-plan`; `--touches-diff T-P6-88`; the three spec checks; `drt-mutation.mjs --check-fresh`. The whole front and translate suites were not repeated on it.
- `pnpm check` → deferred to §9 step 5
- hub packages/front/src/lower/expr.ts: clean (`git merge-tree --write-tree --name-only tsl/T-P6-82-flow-relation-depth HEAD` → exit 0)
- Tree: `6f70b50c1323988ec2ec2141b0bfaafeef191684` (before this entry), base `a0533f674`
- Baseline-only: n/a (no full check run)
- Regenerated artifacts: none changed by this fix
- Flakes: none
- Deviations: `npx vitest run packages/front` ran twice at the same time by my mistake (a stale exit file of the first round read as a failure); both runs passed. The temporary `lower-panic` sweep over this fixture (deviation 1 above) was not repeated: the new code has no checker read of its own, only a call of `useOf`.
- Open: none new. / Next: review of the diff `1ae727779`.

### 2026-12-23T02:19Z · wf132-rev-T-P6-88 · review: approved (train)
- Reviewed `413734f5e` on base `a0533f674` (current `main`, no rebase needed). Tracker diff empty; diff inside `touches`.
- Findings of the first review: F1 fixed (`q1` and its variants are `TSL-E246`), F2 and F3 done, F4 filed as T-P6-94 (read; its cases and dependency are right).
- Re-run, each exit 0: the two task test files (81 passed); `npx vitest run packages/front` (194 files, 9177 passed), `packages/translate` (214 files, 3370 passed), `packages/tsir`; `pnpm typecheck:packages`; `check-front-hygiene`; `check-plan`; `--touches-diff T-P6-88`; the three spec checks; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check`; the generality census `--check`; `drt-mutation.mjs --check-fresh`; `check-lean-axioms.mjs TsLeanCorpus`; check-steps 71 (both), 72, 73, 74, 75, 76, 79, 80 (both), 83, 85, 87, 88, 89; the train-bounce guards with `tests/check-builtin-ids` and `tests/check-plan`.
- Mutations: 9 independent, 9 killed by `packages/front/test/unchecked-index-uses.test.ts`: only the last clause read for `default` → switchKindDefaultFirst; only the first → switchKindDefault; refused only with no clause → switchKind; every `switch` refused → switchKindDefault; the guard asked about the read instead of the `typeof` → switchKind; `typeof` always admitted → switchKind; `sameNode` dropped → switchKindParenthesized; one negation in `truthOf`; `"NaN"` → `""`.
- Probes (scratch, removed): six more refused shapes (`typeof m[s]`, `typeof m.key`, a capture group, a `switch` in a loop, a union element covered by its clauses, a `switch` that returns) are all `TSL-E246`. 13 extracted shapes, 18 rows each, Node against Lean (`if`/`while` over `typeof`, `switch` over `!xs[i]`, a template, `typeof xs[i] === "number"`, `typeof xs[i] as string`, nested `default`, `typeof xs[i]!`): no wrong value. The rows without an equal value fail closed: out-of-range reads under the assertion `xs[i]!` (a recorded assumption, as with the flag on), and one comparison with 1.5 (a fraction, outside the number model).
- Deviations: accepted. The front and translate suites, not repeated by the implementer after the rebase, ran here on the final tree.
- R4: census fresh; goldens, Lean corpus and digest unchanged, nothing to regenerate.
- hub packages/front/src/lower/expr.ts: clean (`git merge-tree --write-tree --name-only tsl/T-P6-82-flow-relation-depth HEAD` → exit 0)
- Full check: not run here; the "`pnpm check` exits 0" line stays for the train. Baseline-only: n/a. Flakes: none.

train: ready

### 2026-12-23T03:35Z · wf132-train-3 · review → done (merge train §9.1)
- full gate: train wf132-train-3, `TSL_CHECK_PROFILE=ci pnpm check` exit 0 on the stack top 627846ce6 ("run-check: all steps passed"; Test Files 1 failed | 635 passed, Tests 3 failed | 17780 passed: the 3 failures are the KNOWN-FAILURE baseline `tests/differential/evaluate-decision.differential.test.ts`; baseline-only: yes). 1-minute load at start 9.39.
- Stack: T-P6-88, T-P6-85. Position 1 of 2. Conflicts with T-P6-86 and T-P6-87 on `main`, resolved by the train (§9.1 step 2): `spec/README.md` and `spec/components/008-tsl-diagnostics.md` (append-only, Change History and Revision rows only: all entries kept; CCR-EL-364 is now `spec/README.md` revision 1.371 and EL-COMP-008 revision 1.100, and its citations in `spec/README.md` and EL-COMP-006 follow) and `.reports/tsl/census/generality/{census.json,report.md}` (regenerated with `node scripts/tsl-census.mjs --corpus generality`: tempo 17 → 18 extracted, TSL-C3 13.90 % → 14.10 %, 74/525). R4: TSIR goldens (53) and Lean corpus (158) byte-identical on the stack top; neither task lists the digest.
- `main` moved during the gate (446f4ae7c to 2e09c1a9a) by plan files only (`.plan/**`, `.tasks/**`). The stack was rebased onto it without conflict; outside those directories the tree equals the gated one. Re-run on it (§9.1 step 6): `check-plan`, `check-links`, `check-registries`, `check-ccr` → exit 0.
