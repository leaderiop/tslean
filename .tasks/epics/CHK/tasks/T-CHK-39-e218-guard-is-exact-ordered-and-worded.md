---
id: T-CHK-39
title: "TSL-E218 refuses only a declaration the checker cannot answer for: not a literal key type it can read, and not in front of an older refusal cause"
phase: CHK
lane: front
status: done
owner: wf8-impl-T-CHK-39
claimed_at: "2026-11-30T03:24:53Z"
size: M
priority: normal
depends_on: [T-CHK-35, T-CHK-38, T-CHK-37, T-CHK-13, T-CHK-26, T-CHK-29, T-CHK-30, T-P5-05]
human_gate: null
touches:
  - "packages/front/src/literal-range.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/diagnostics.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "packages/front/test/numeric-literal-range.test.ts"
  - "packages/front/test/fixtures/numeric-literal-range/**"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-250
decision: [D-09]
findings: [C09.40, C09.41, C09.42]
fulfils: []
relates: [T-CHK-35, T-CHK-37, T-CHK-38]
---

# T-CHK-39 — The E218 guard is exact, ordered after the older causes, and worded right

> **Filed 2026-10-10 under PROTOCOL §6.5** ([claude-filer-flow17-chk35-gaps]) from the T-CHK-35 reviewer's report (gaps found and not filed). **Checked first:** `rg "firstNonFiniteLiteral|TSL-E218" .tasks` finds T-CHK-35 (done) and T-CHK-38/T-CHK-37 (neighbours); none covers the width of the guard. `depends_on` T-CHK-35 (the guard it narrows), T-CHK-38 and T-CHK-37 and T-CHK-13 (same files: `types.ts`, `lower/module.ts`, `adapters/effect.ts`; V8).

## Goal
`TSL-E218` is reported exactly when the checker cannot answer for the declaration, and under the right cause. (1) A literal as a key type in a position the checker reads without a panic does not refuse the alias. (2) A declaration that is refused for an older, syntactic cause keeps that cause. (3) The refusal wording names what it found, and spec 008 states the truth about its negative test.

## Why
Three defects of one guard (`firstNonFiniteLiteral`, `literal-range.ts`, applied syntactically to the whole declaration subtree before any checker query). All reproduced 2026-10-10 with `extractProgram` (throwaway scripts in the scratchpad); "before" is the tree at `89e69aa7~1` (T-CHK-35's parent, in a detached worktree), "now" is main at 54e86f71.

(1) **Spurious refusal (A2, C09.40).** `interface I { a: number; b: string }` plus:

| alias | before T-CHK-35 | now | wanted |
|---|---|---|---|
| `type T4 = Omit<I, 1e999>` | `typeOnly` (extracted) | refused `TSL-E218` | extracted as before |
| `type T5 = { [k in 1e999]: number }` | `typeOnly` | refused `TSL-E218` | extracted as before |
| `type T2 = Record<1e999, number>` | whole-project THROW (checker panic) | refused `TSL-E218` | refused `TSL-E218` (correct) |
| `type T1 = I[1e999]` | refused `TSL-E100` | refused `TSL-E218` | decided by the query (see 2) |
| `type T3 = Pick<I, 1e999>` | refused `TSL-E101` | refused `TSL-E218` | decided by the query (see 2) |

The guard is wider than the failure: it refuses every declaration that spells a non-finite literal anywhere, including positions (an `IndexedAccess` index, a mapped-type constraint, the key argument of `Omit`) whose answer the checker gave on main. Decide in step 1 between (a) a query-driven guard (ask first, refuse `TSL-E218` only on the infinite-literal panic, which `tsapi.ts#certain` already classifies), keeping the syntactic walk only as the pre-filter for positions known to panic, and (b) exempting the key positions by kind. Prefer (a): the walk is a hypothesis about the checker and (b) re-introduces it per position.

(2) **Masked older cause (A3, C09.41).** Declarations refused before the checker is asked now report `TSL-E218` first. Before, now: `export class C { x = 1e999 }` `TSL-E121` to `TSL-E218`; `export function* g() { yield 1e999 }` `TSL-E238` to `TSL-E218`; `export async function af() { return 1e999 }` `TSL-E241` to `TSL-E218`; `export const o = Option.some(1e999)` `TSL-E401` to `TSL-E218`; `I[1e999]` `TSL-E100`, `Pick<I, 1e999>` `TSL-E101` likewise (a `declare function` is `TSL-E243` and is unchanged: the guard does not reach it). The new code is true (the literal is there) but it hides the cause that decides what the user must do (a class is not extractable whichever literal it holds). The verdict is the same (refused), the diagnostic is not. Wanted: the older, deterministic cause wins; `TSL-E218` is reported when it is the reason, or in addition (decide and document in spec 008).

(3) **Wording (A4, C09.42).** (a) `export const o = { 1e999: 1 }; export type K = keyof typeof o` is refused `TSL-E218` with the fixed text "a constant, type alias, parameter, member or call result typed by `1e999`" at a use site that spells no literal at all, so the message cannot be matched to the source; the dependent refusal should name the declaration that carries the literal (`o`). (b) Spec 008, under the expression table: "each row has a negative test in `packages/front/test/lower-expr.test.ts`" (`spec/components/008-tsl-diagnostics.md` about line 163) is false for `TSL-E218`, whose negative tests are in `packages/front/test/numeric-literal-range.test.ts`.

## Findings addressed
- C09.40, C09.41, C09.42: closed.

## Decision
- D-09 (the front refuses what it cannot do, by the cause that decides it, and no wider). T-CHK-35 stays correct where it is correct: `Record<1e999, X>`, a literal as a value, a literal as a type of a parameter, member, return, `case` label.

## Read first
- `packages/front/src/literal-range.ts` (`firstNonFiniteLiteral`, `isPropertyName`), `types.ts` `collectTypeDeclsOnce` and the retry loop, `lower/module.ts` `nonFiniteDeclaration` and `containFailure`, `tsapi.ts` `InfiniteLiteralTypeError`/`certain`, `diagnostics.ts` `TSL-E218`.
- T-CHK-35 handoff; `numeric-literal-range.test.ts` and its fixture.

## Deliverables
- The guard changed as decided in step 1; for each row of the tables, the wanted outcome, pinned in `numeric-literal-range.test.ts` (new rows in the fixture; the T-CHK-35 rows stay).
- The older cause reported for the five masked shapes; spec 008 says how `TSL-E218` composes with them.
- The message of a dependent refusal names the declaration that holds the literal (`o`).
- Spec 008: the sentence fixed (`TSL-E218` -> `numeric-literal-range.test.ts`), the new composition rule, change history (CCR reserved at claim); `spec/README.md` change history.

## Instructions
1. Reproduce both tables on main and on the parent of T-CHK-35 (record both); decide (a) or (b).
2. Red first on `Omit<I, 1e999>` and the mapped alias; then the five masked shapes; then the wording.
3. Mutation: guard widened back, key exemption dropped, E218 emitted before the class/generator/async refusals, message back to the fixed text: each fails a named test; report killed/survivors.
4. Front suite, five generators `--check`, census `cmp`; every changed golden or corpus byte justified.

## Tests replaced (deleted / moved)
- **New at the interface:** rows in `numeric-literal-range.test.ts` + fixture.
- **Deleted (waste):** none expected; a T-CHK-35 row that pinned `TSL-E218` for a shape that now keeps its older code is rewritten, not layered.
- **Kept unchanged (regression guards):** the T-CHK-35 refused/dependent/extracted lists for the shapes that are still `TSL-E218`.

## Acceptance criteria
- [x] `Omit<I, 1e999>` and `{ [k in 1e999]: number }` are extracted as on `89e69aa7~1`; `Record<1e999, number>` is refused `TSL-E218` and never throws.
- [x] The five masked shapes report their older code (or both, as the spec says).
- [x] The dependent message names the declaration holding the literal; spec 008 sentence is true.
- [x] Mutations as in step 3 each fail a named test.
- [x] Goldens, corpus and census unchanged or justified; generators `--check` exit 0; `node scripts/check-plan.mjs` exits 0.

## Out of scope
- Service-port types (T-CHK-38); sibling declarators (T-CHK-37); lowering `1e999` as `Infinity`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T04:05Z · wf8-impl-T-CHK-39 · in-progress → review
- Step 1, reproduced (throwaway `extractProgram` probe in the worktree's `.tmp`, one project): **before** (detached worktree of `89e69aa7~1`, one declaration per project because `Record<1e999, number>` and `keyof typeof o` each end the whole extraction there): `Omit<I, 1e999>` typeOnly, `{ [k in 1e999]: number }` typeOnly, `I[1e999]` E100, `Pick<I, 1e999>` E101, `class C { x = 1e999 }` E121, `function* g() { yield 1e999 }` E238, `async function af() { return 1e999 }` E241 ("the checker panicked on a query whose answer the lowering needs"), `Option.some(1e999)` E401, `export declare function df(x: 1e999)` E243, `Record<1e999, number>` THROW, `keyof typeof o` THROW. **main f88075df**: every one of them E218 (the `declare function` too: the statement guard ran before `isAmbientStatement`), K's message the fixed text.
- Decision: **(a), query-driven.** An interface, alias or enum is asked like any other declaration (the syntactic skip in `collectTypeDeclsOnce` is gone); a query the checker cannot answer is an `InfiniteLiteralTypeError` out of `certain`, the retry loop sets the declaration aside and `refuseUnreadableDeclaration` refuses it `TSL-E218` at the literal it spells (`lowerTypeOnly` returns that refusal for the statement), or at the statement naming the carrier for a dependent. A constant, function or class that spells the literal is lowered **on trial** (`olderCauseOrNonFinite`, `lower/module.ts`): an all-refused outcome is the older cause, reported alone; a lowering that accepts, or the `InfiniteLiteralTypeError` that ends the trial, rolls everything back (`checkpointLowering`, factored out of `contained`) and refuses `TSL-E218` at the literal. Composition rule (spec 008): the older cause alone, never both. No panic-count watch: a probe over the fixture shows all 3429 native reads of an extraction go through `certain` (the `lower-panic.test.ts` source scan pins it), and an instrumented run shows every trial of the fixture ends in the panic, so a count check was unreachable code (commit cfafd56e had one; removed in 80721cd0).
- Wording: `nonFiniteCarrier` (`literal-range.ts`) walks the refused statement's identifiers, resolves each (through `certain`; a panic gives up the search and keeps the old text), and names the first declaration that spells a non-finite literal in any position, keys included, recursively (depth 8). Used by the collection and by `contained`: `K: it depends on \`o\`, which spells \`1e999\`, a numeric literal that is not a finite double, and the checker cannot answer a query about it; ...`.
- Acceptance:
  - [x] `Omit`/mapped extracted, `Record` E218, no throw: `pnpm vitest run packages/front/test/numeric-literal-range.test.ts` -> 14 passed (test "T-CHK-39: a literal in a key position ..."; fixture rows `KeyedOmit`, `KeyedMapped`, `keyedObject`, `RefusedRecord`).
  - [x] masked shapes: same file, test "T-CHK-39: a declaration refused for an older cause reports that cause alone" (`OlderIndexed` E100, `OlderPick` E101, `OlderClass` E121, `olderGenerator` E238, `olderEffect` E401, `olderAmbient` E243, plus the rewritten T-CHK-35 rows `olderPlus` E214, `olderDefault` E230, `olderGeneric` E122); `refusedAsync` stays E218 (deviation 1).
  - [x] dependent message names `keyedObject` / `RefusedAlias` / `refusedModuleConst`: test "T-CHK-39: a dependent refusal names ..."; spec 008 sentence now excepts `TSL-E218` -> `numeric-literal-range.test.ts`; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` -> exit 0 (CCR-EL-250 registered in spec/README rev 1.249, cited in spec 008 rev 1.51).
  - [x] mutations (script in my scratch dir, each applied, the file run, restored): M1 guard widened back (collection skip + pre-guard for every kind) KILLED (4 tests); M2 key exemption dropped KILLED (2); M3 E218 before the older refusals (no trial) KILLED; M4 message back to the fixed text KILLED; M5 trial does not catch the panic KILLED (located-at-literal test); M7 `lowerTypeOnly` lookup removed KILLED (2); M8 collection refuses at the statement KILLED; M9 trial rollback dropped KILLED (fixture row `RefusedSecondMethod`: its first method stayed in the program); M10 carrier search ignores keys KILLED. **9 killed, 1 survivor:** M6 (an extracted trial outcome kept as "older"): equivalent today, every trial of the fixture ends in the panic (instrumented run), so no trial returns an extracted outcome; the check stays as the T-CHK-35 guarantee that a literal as a value is never lowered. Red first: the new test file on the main `src/` -> 4 failed / 10 passed.
  - [x] generators: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exit 0 (50 byte-identical); `gen-corpus-lean --check` exit 0 (135); `gen-lean-grids --check` exit 0; `gen-lean-tokens --check` exit 0; `gen-loop-examples --check` exit 0. Census: `node scripts/tsl-census.mjs` on a clean detached worktree of main f88075df and on this branch, `cmp .reports/tsl/census/qadi.json` -> identical (the qadi core spells no non-finite literal); the tracked census file restored in both. `node scripts/check-plan.mjs` exit 0 (529 valid; only the two branch-stale tracker warnings, §5).
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` -> "front hygiene: ok"; `pnpm vitest run packages/front` -> 91 files, 5993 passed (load ~21). Full `pnpm check` not run (§7: no scripts/vitest/package/lake/schema path in the diff). `git diff --stat main...HEAD`: the task file, `literal-range.ts`, `lower/module.ts`, `types.ts`, the fixture `input.ts`, the test, spec 008, spec/README: all in `touches`; no tracker change.
- Tree: 414a9419 + this entry; base main f88075df.
- Deviations: (1) `async function af() { return 1e999 }` stays `TSL-E218`: the task lists its pre-T-CHK-35 code `TSL-E241` as an older cause, but that `TSL-E241` was "the checker panicked on a query", i.e. the infinite literal itself (an async function without the literal is `TSL-E123`, a deterministic cause the trial would keep). (2) Three T-CHK-35 rows rewritten, not layered: `refusedPlus`, `refusedDefault`, `refusedGeneric` are now `olderPlus` E214, `olderDefault` E230, `olderGeneric` E122 (unary `+`, a parameter default, a generic without call site refuse whatever literal they hold); their Node facts are kept. (3) The `declare function` row: the task says main already gives E243; with `export declare function f(x: 1e999)` main gave E218 (statement guard ahead of the ambient branch); now E243, pinned as `olderAmbient`. (4) `dependentRecordUse` now carries its own located E218 (the record is set aside by the collection instead of skipped), so the T-CHK-35 test's skip of it was removed (it now asserts one diagnostic at it, like the other dependents). (5) `tsapi.ts` and `diagnostics.ts` are in `touches` but end unchanged (the code's title and hint stay true). (6) The `RefusedClass`/`OlderClass`/`RefusedSecondMethod` lines also carry the collection's `TSL-E107` class note (every class gets it, as before T-CHK-35); the "one code" test is now "E218, the older row's own code on its line, or E107 on a class line".
- Overlaps: spec 008 (T-P5-06, in flight) and spec/README (T-P4-13, in flight) are touched only in append-only cells (Change History, Revision) plus the E218 row and the expression-block sentence, which neither task's touches edit; on a rebase conflict keep both entries.
- Open: none filed. Next: reviewer rebases, re-runs the generators and the census `cmp`, and the full gate once.


### 2026-11-30T05:45Z · wf8-rev-T-CHK-39 · review → done
- Diff vs Deliverables / Out of scope / Pitfalls / D-09: matches option (a), query-driven; all 8 changed paths are in `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty. Out of scope respected (no service-port, sibling-declarator or `Infinity`-lowering change).
- Acceptance re-run (rebased tree, base main b7575aec):
  - `pnpm vitest run packages/front/test/numeric-literal-range.test.ts` -> 14 passed. Red first reproduced: the test file over main's `literal-range.ts`, `lower/module.ts`, `types.ts` -> 4 failed / 10 passed.
  - spec: `check-registries && check-links && check-ccr` -> exit 0 (CCR-EL-250, spec/README rev 1.249, spec 008 rev 1.51).
  - generators `--check`: gen-tsir-goldens, gen-corpus-lean, gen-lean-grids, gen-lean-tokens, gen-loop-examples -> all exit 0. The task lists no regenerated artifact (R4: nothing to regenerate; the generator checks above and in the full run are byte-identical).
- Independent probes (throwaway `extractProgram` project, deleted): `interface J { a: 1e999 }`, `[1e999]`, `Exclude<1e999 | 2, 2>` -> E218 at the literal; `Omit<I, 1e999>` and `{ [k in 1e999 | "z"]: number }` typeOnly and their users extracted; `keyof typeof objKey` -> E218 "it depends on `objKey`, which spells `1e999`"; `const a = 1, b = 1e999, c = 4` -> only `b` refused; `class { static s = 1e999; m() }` E121; `(x = 1e999, y: 1e999 = 1e999)` E218 (a query panics before the default is refused: consistent with the spec's "the checker answered every query of that lowering"); `type L = 1e999` / `interface Q` inside a function body -> E230 (older cause); `as unknown as number` and a dead `else` branch -> E218.
  - Deviation 1 re-judged: accepted, but its reason is out of date. On this tree `async function () { return 1 }` is **extracted** (the T-P5-05 async adapter is in the base), not E123; so `refusedAsync` has no older cause at all and E218 is right a fortiori. Deviations 2-8 checked against the diff and the probes: accepted (3: the ambient row is pinned E243 by `olderAmbient`; 5: `tsapi.ts`/`diagnostics.ts` unchanged; 7: spec edits are the append-only cells plus the E218 row and the expression-block sentence).
- Mutations (reviewer's own script, each applied, the test file run, restored; tree clean after): R2 trial rollback dropped KILLED (2); R3 carrier recursion off KILLED (1); R5 `lowerTypeOnly` matches any E218 KILLED (3); R6 constants bypass the trial KILLED (1); R9 carrier ignores keys KILLED (1); R11 collection refuses at the statement KILLED (1); R12 classes bypass the trial KILLED (3); test mutation T1 (`OlderPick` expected E100) KILLED (2). Survivors: R1 (`every` refused -> `some`), R13 (= implementer's M6: an accepted trial outcome kept) - equivalent on every shape I could build (probed with R13 applied: local alias/interface, cast, dead branch, all unchanged); R7 (the trial catches every error, not only `InfiniteLiteralTypeError`) - not pinned: a lowering defect inside a trial would read as E218 instead of E241; needs fault injection, nit, not filed; T2 (dropping the KeyedOmit/KeyedMapped assertion) - redundant: the EXTRACTED list and the "project survives" test pin the same rows.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (530 valid, 2 branch-stale tracker warnings, §5).
- Full run: rebased onto main b7575aec (main had moved by T-OUT-14, translate + vitest.config.ts only; clean rebase), `pnpm check` once, detached -> exit 1: 90 steps, every step ok except vitest, whose ratchet reports 3 KNOWN-FAILURE `evaluate-decision.differential` + 1 unexpected: `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored ...)" with the fake lake's empty `--version` stdout (the known load flake). Re-run alone: `pnpm vitest run packages/cli/test/oracle-build.test.ts` -> 22 passed, loadavg 17.14 17.12 19.32 (§11.10). 10960 passed of 10964. **baseline-only: yes.**
- Main moved before the merge (`--ff-only` refused): T-P0-50 (`packages/front/src/effects.ts`, `throws.ts` + tests, same package) and plan-only commits for T-P5-03c/T-P5-11. Rebased onto main 544d89ff (clean); `pnpm typecheck:packages` exit 0, front hygiene ok, `check-plan` exit 0 (531 valid), `pnpm vitest run` numeric-literal-range + throws + effects-trust -> 868 passed; then the full `pnpm check` again (same package, §9): every step ok except vitest, ratchet 3 KNOWN-FAILURE + the same `oracle-build.test.ts` "SIGTERM ignored" fake-lake flake (empty `--version` stdout); alone -> 22 passed, loadavg 11.06 16.40 19.51. 11668 passed of 11672. **baseline-only: yes.**
- Main moved again (T-P5-06, the JSON adapter: `packages/front/test/adapter-json.test.ts`, `packages/tsir`, translate, goldens/corpus/digest, `scripts/run-check.mjs`, spec/README). Rebased onto main df441474: one conflict, the spec/README Change History cell; both entries kept, ours renumbered on top as 1.250 (CCR-EL-250) above T-P5-06's 1.249 (CCR-EL-248), Revision 1.250. Spec checks exit 0, typecheck exit 0, check-plan exit 0 (531), numeric-literal-range + adapter-json -> 34 passed. Full `pnpm check` a third time: every step ok except vitest, ratchet 3 KNOWN-FAILURE + 3 load flakes outside the diff: `oracle-build.test.ts` "SIGTERM ignored" (empty fake-lake stdout) and `packages/translate/test/scale-translate.test.ts` "5,000 methods of one class" (ratio 3.11 vs < 3) and "5,000 top-level functions"; alone: scale-translate 5 passed (loadavg 13.84 20.48 21.01), oracle-build 22 passed (loadavg 12.12 19.55 20.69). 11703 passed of 11709. **baseline-only: yes.**
- Main moved a third time (T-P4-13: `packages/cli` drt command + drt-gate test, `packages/drt`, `scripts/check-steps/80-drt-pr.mjs`, `scripts/drt-mutation.mjs`, spec 009, spec/README; not `packages/front`). Rebased onto main f6e18fd7: the spec/README Change History cell conflicted again; both entries kept, ours on top as 1.251 (CCR-EL-250) above T-P4-13's 1.250 (CCR-EL-249), Revision 1.251; the entry's text is byte-identical to the pre-rebase branch. Re-ran what those commits can affect (§9): spec checks exit 0, `pnpm typecheck:packages` exit 0, `check-plan` exit 0 (531), gen-tsir-goldens / gen-corpus-lean `--check` exit 0, `pnpm vitest run packages/cli/test/drt-gate.test.ts packages/drt/test packages/front/test/numeric-literal-range.test.ts` -> 11 files, 367 passed (loadavg 11.32), check-step 80 run individually -> exit 0 (`drt: PASS`, 20003 cases). No full re-run: the new commits do not touch `packages/front`.
