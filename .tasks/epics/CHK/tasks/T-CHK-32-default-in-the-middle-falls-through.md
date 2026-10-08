---
id: T-CHK-32
title: "A `default` that is not the last clause and can fall through into the next case is refused (TSL-E235), never silently cut off"
phase: CHK
lane: front
status: review
owner: claude-chk32-implementer
claimed_at: 2026-10-08T11:06Z
size: S
priority: critical-path
depends_on: [T-CHK-22]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/switch-default-fallthrough.test.ts"
  - "packages/front/test/fixtures/switch-default-fallthrough/**"
  - "packages/translate/test/loops.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C09.32]
fulfils: []
relates: [T-CHK-22]
---

# T-CHK-32 — A `default` in the middle that falls through is refused

> **Filed 2026-10-08 under PROTOCOL §6.5** (`[claude-reviewer-T-CHK-22]`), found by the T-CHK-22 reviewer's probe of a `default:` in the middle of a case-ful switch. **Checked first:** `rg "falls through" packages/front` hits only the case and last-case refusals in `lowerSwitchCases`; no open task covers a non-last default. Pre-existing on `main`; T-CHK-22 did not touch this path (the front lowering is unchanged; the arm chain in the translator is byte-identical).

## Goal
`lowerSwitchCases` (`packages/front/src/lower/stmt.ts`) refuses with `TSL-E235` a `default` clause that is followed by another clause and whose body can complete normally (`completesNormally`, including an EMPTY body: `default:` directly above a `case`), exactly as it already refuses a non-empty `case` that falls through. A non-last default that ends in `break`/`return`/`continue`/`throw` is unchanged.

## Why
**Silent wrong value (Node and Lean disagree).** The clause loop checks `completesNormally` for every case but not for a default: the `DefaultClause` branch only refuses the `case …: default:` grouping (`pending`) and stores the lowered body as `defaults`, the TSIR `switch` having one `default` slot read last. So

```ts
export const defaultMiddleFall = (x: number, c: boolean): number => {
  let r = 0
  if (c) { r = 1000 }
  switch (x) {
    case 1: r += 1; break
    default: r += 9        // falls through into case 2 in JavaScript
    case 2: r += 2; break
  }
  return r
}
```

returns 1011 for `(−1, true)` in Node (and for every x other than 1 and 2 with `c`); the extracted TSIR and the Lean `if x == 1 … else if x == 2 … else r += 9` give 1009: the default never runs `case 2`'s body. 14 of 18 Node-vs-Lean rows disagree (reviewer's probe of 2026-10-08 through `translate()` and real Lean). The same holds for an empty `default:` above a case (`switch (x) { default: case 2: r = 2; break }`: Node sets `r = 2` for every x, the TSIR default is empty; by reading, confirm in step 1). A default that ends in `break` (the common shape) is correct and stays so.

## Findings addressed
- C09.32: closed.

## Decision
- D-05 (a shape the model cannot represent is refused with a located code, not translated to different semantics) and the existing `TSL-E235` rows for case fall-through. No new code, no CCR (read spec 008's `TSL-E235` text first; if it names only case clauses, widen the wording in the same change and say so in the handoff). Real default fall-through support (reordering the chain) is out of scope.

## Deliverables
- `lowerSwitchCases`: in the `DefaultClause` branch, when the clause is not the last of `clauses` and `completesNormally(lowered)` (an empty list completes), return `refuseStmt(ctx, "TSL-E235", clause, "this default falls through into the next case — end it with break, continue, return or throw, or move it last")`. Keep the existing `pending` refusal.
- `packages/front/test/switch-default-fallthrough.test.ts` + fixture `switch-default-fallthrough/input.ts`: refused: a non-terminating default above a case, an empty default above a case, a default whose last statement is an `if` with a completing branch; extracted (controls): the default last with and without `break`; the default in the middle ending in `break`, `return`, `continue` in a loop, `throw`, an `if/else` whose branches all jump; several empty-case groups around a terminating middle default.
- Node-vs-Lean rows for the extracted middle-default controls, in an existing spawning translate test or a new one added to SPAWNING_TESTS (if `vitest.config.ts` is edited, add the order edge to the open tasks that list it: check `rg vitest.config.ts .tasks/epics` first).

## Instructions
1. Reproduce `defaultMiddleFall` (Node 1011 vs Lean 1009) and the empty-default shape; record the baseline on `main`.
2. Add the check in the default branch only; do not change the case branch or `completesNormally`.
3. Front and translate suites, the front sweep/lower-panic tests, five generators `--check`, census `cmp` (report `../qadi` writes, T-TRK-16): a corpus or example default-in-the-middle that flips is an acceptance change to report.

## Acceptance criteria
- [x] The fall-through shapes are refused `TSL-E235`, located; controls extract and agree with Node in real Lean — `npx vitest run packages/front/test/switch-default-fallthrough.test.ts` exit 0.
- [x] Mutation: drop the check, check only non-empty defaults, check also the LAST default, use `pending` instead of `completesNormally`, skip the `if`-branch case: each fails a named test; report killed/survivors.
- [x] Corpus, goldens and census unchanged, or each change justified (R3); generators `--check` exit 0.
- [x] `node scripts/check-plan.mjs` exits 0.

## Out of scope
- Real default fall-through (reordering). A case label that is not a literal. The arm chain's scrutinee evaluation (T-CHK-31).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-08T11:55Z · claude-chk32-implementer · in-progress → review
- Did: `packages/front/src/lower/stmt.ts#lowerSwitchCases`: in the `DefaultClause` branch (after the existing `pending` refusal and the lowering), a default that is not the last clause (`index < clauses.length - 1`) and whose lowered body `completesNormally` (an EMPTY body completes) returns `refuseStmt(ctx, "TSL-E235", clause, "this default falls through into the next case — end it with break, continue, return or throw, or move it last")`. The case branch and `completesNormally` are untouched. New `packages/front/test/switch-default-fallthrough.test.ts` (6 tests) + fixture `fixtures/switch-default-fallthrough/{input.ts,tsconfig.json}`: 7 refused (`refusedMiddleFall` = the task repro, `refusedEmptyDefaultAbove`, `refusedIfCompletes`, `refusedIfNoElse`, `refusedBeforeGroup`, `refusedBlock`, `refusedAfterTerminatingCase`), each located on its `default:` line (one diagnostic per refused function, message pinned) and 13 extracted controls (default last with/without `break`, last empty; middle default ending in `break`, `return`, `continue` in a loop, `throw`, an `if/else` of jumps, nested `if`s, between empty-case groups, first clause, braced, around a nested switch). Node-vs-Lean: 3 tests appended to the already-spawning `packages/translate/test/loops.test.ts` (no `vitest.config.ts` edit): Node facts the refusal protects (1011, 1001, 1002, `refusedEmptyDefaultAbove` = 2, `refusedIfCompletes` 11/9), 119 `#guard` rows for the 13 controls (9 x values incl. NaN/±Infinity x both flags where a flag exists; the throwing default is a row) in real Lean against fresh Node runs, and a control that the same probe rejects 1011 for `middleBreak(-1, true)`. Baseline on `main` recorded before the change: the same fixture extracted every shape; through `translate()` and real Lean 17 of 29 `#guard` rows of the three repro functions disagreed with Node (`refusedMiddleFall(-1,true)` Node 1011 / Lean 1009; `refusedEmptyDefaultAbove`: Node 2 for every x, Lean default empty).
- Acceptance:
  - `npx vitest run packages/front/test/switch-default-fallthrough.test.ts` exit 0, 6 passed
  - `npx vitest run packages/translate/test/loops.test.ts -t T-CHK-32` exit 0, 3 passed (the Lean rows)
  - `npx vitest run packages/front packages/translate` exit 0, 135 files, 5339 tests (before the braced-default controls); after them, `npx vitest run` of the new front test, `lower-stmt`, `switch-labels`, `loops`, `tests/vitest-projects.test.ts` exit 0, 50 to 51 passed (rerun on the final rebased tree: 4 files, 50 passed)
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0
  - five generators `--check` (`gen-corpus-lean` 129 files, `gen-tsir-goldens` 48, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens`) all exit 0, nothing moved (also rerun on the final rebased tree)
  - census: `node --experimental-strip-types scripts/tsl-census.mjs` on the branch (47/972 declarations, 675 refused, qadi @ a607c405) vs the same run in a clean detached worktree of `main` (0559fc97): `cmp` of `.reports/tsl/census/qadi.json` exit 0 (identical). The committed `.reports/tsl/census/qadi.json` on `main` differs from a fresh run on BOTH trees (stale on main at char 114; unrelated to this task, reported not regenerated; I restored the file in the worktree). It wrote under `../qadi/node_modules/.cache/tsl-census/` (the per-file tsconfigs the script always writes; directory pre-existing, T-TRK-16 owns the fix); nothing else under `../qadi`. The temporary main worktree was removed.
  - `node scripts/check-plan.mjs` exit 0 (trackers stale on the branch, by design)
  - `pnpm check` exit 0 (`run-check: all steps passed`; "8949 tests, 0 unexpected failure(s), 3 known failure(s) still failing", exactly 3 KNOWN-FAILURE lines = the evaluate-decision differential). Run on the tree before the last commit (which only adds the braced-default fixture functions and rows to the same two tests, no `src`, `scripts` or config change); load 7 to 28 during the run, no timeout of any kind (no §11.10 load-only timeout occurred).
- Tree: `70ebf455779cd9ade1c9869cbf7a752bc486aac2` at d62b9d8d (code); base: claim 823b601d, then the plan edge 6f4d796c, rebased onto main 66dddfa7.
- Baseline-only: yes (3 KNOWN-FAILURE, nothing else).
- Probes: 10 mutations of the new code (`lowerSwitchCases` default branch and `completesNormally`), 10 killed, 0 survivors, each by a named test of `switch-default-fallthrough.test.ts`: M1 drop the check (3 tests), M2 check only non-empty defaults (2: the empty-default refusal and the location test), M3 check the LAST default too (2: the controls and the location test), M4 `pending` instead of `completesNormally` (3), M5 refuse every non-last default regardless of jumps (3: controls, shape test), M6 `if` branch needs both to complete, `&&` (3), M7 `if` branch treated as a jump (3), M8 off by one (`length - 2`) (3), M9 wrong code E234 (3), M10 refusal located on the switch node instead of the clause (1: location). Reruns after the braced-default additions: all 10 killed again. Lean side: the control test shows the probe rejects the wrong (falling-through) answer; with M1 the Lean test's fixture guard (the 7 `refused*` must be refused) also fails.
- Regenerated artifacts: unchanged (no corpus, golden, digest or DRT report moved; no corpus/example/census default-in-the-middle).
- Flakes: none.
- Evidence: commits d42b261e and d62b9d8d.
- Deviations: (1) `touches` gained `packages/translate/test/loops.test.ts` (the Node-vs-Lean rows, in an existing spawning test per the task text, so `vitest.config.ts` stays untouched); V8 made T-PIPE-07 (todo, lists `loops.test.ts`) unordered, so a plan commit 6f4d796c on `main` added T-CHK-32 to T-PIPE-07's `depends_on` (same precedent as T-CHK-22 for `vitest.config.ts`); the other open tasks that list `vitest.config.ts` needed no edge because it is not edited. (2) Spec 008's `TSL-E235` row reads "Switch fall-through with a non-empty case body ... empty cases may group": it names a case BODY, which a default clause is, so I did not widen it and made no CCR (the task says "no CCR"); the empty-default-above-a-case refusal, like the existing `case 1: default:` and last-empty-case refusals, is not spelled in the row. The wording widening is assigned to T-CHK-34 (with a CCR reserved at its claim). (3) The refusal message is the task's text verbatim; `diagnostics.ts` title/hint (T-BUG-05 owns the file) is unchanged.
- Open: GAP filed on main by plan commit 66dddfa7 (T-CHK-34, finding C09.34, depends on T-CHK-33, T-CHK-EXIT depends on it): `completesNormally` is too coarse. A clause (case, or since this task a middle default) ending in `try { return } catch { return }`, a nested `switch` whose clauses all return, or `while (true) { return }` cannot reach its end but is refused `TSL-E235` with the message "falls through"; probed on this tree (a braced clause `{ return 1 }` is fine). Sound, a false positive. No other new gap: a middle default ending in a plain nested `switch` statement is the same over-refusal.
- Next: T-CHK-33 (depends on this) edits `lowerSwitchCases` next; T-PIPE-07 now waits for this task. The reviewer rebases (main moves), reruns the generators' `--check` and `pnpm check`.
