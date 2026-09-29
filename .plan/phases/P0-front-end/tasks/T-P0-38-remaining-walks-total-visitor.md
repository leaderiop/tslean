---
id: T-P0-38
title: "Move the remaining TSIR walks onto the total visitor (ownership params/exact, module effect summary): they skip `{name,value}` field records and condition positions"
phase: P0
lane: front
status: done
owner: omp-front-38
claimed_at: 2026-09-29T13:36Z
size: M
priority: critical-path
depends_on: [T-P0-33]
human_gate: null
touches:
  - "packages/front/src/ownership/params.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "packages/front/test/tsir-walk.test.ts"
  - "packages/front/src/tsir-walk.ts"
  - "packages/front/test/support/tsir-positions.ts"
  - "packages/front/test/tsir-walk-guard.test.ts"
  - "packages/front/test/fixtures/ownership-exact/input.ts"
  - "fixtures/golden/tsir/*.tsir.json"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-38 — Move the remaining TSIR walks onto the total visitor

> **Status:** `done` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** T-P0-33 · **Blocks:** T-P3-08 (must not wire the ownership passes over these walks)

## Goal

Every analysis over a lowered body walks it with `walkStmts`/`walkExpr` (`packages/front/src/tsir-walk.ts`, T-P0-33), so no expression position (an object-literal field value, an `if`/loop condition, a `for...of` iterable, a `switch` discriminant) is invisible to it.

## Why (probed 2026-09-29 by the T-P0-33 reviewer)

T-P0-33 replaced the hand-rolled walks of `throws.ts` and `effects.ts`. Four more use the same defective idiom, `"k" in item` (skips every untagged `ExprField` record `{ name, value }`: object-literal fields, spreadUpdate fields, spreadMerge `props`) and/or visit only `expr`/`return`/`let`/`assign`/`throw` statements (never `if.cond`, `loop.cond`, `switch.scrutinee`, `forOf.iterable`):

- `ownership/exact.ts` (R-Exact, TSL-E305), `ownership/params.ts` (R-UniqueParam call sites, TSL-E301/E307), `ownership/local.ts`;
- `lower/module.ts` `effectSummary` (`libEffects`, `mutatesCaptures`): `translate/src/funs.ts:170` decides "pure function" from `effects.libEffects.length === 0`.

Probe (`analyzeExactness` over the extracted program, scratch fixture, deleted). All four take `x: Rec` (a non-exact parameter) and call `Object.keys(x)`:

```ts
export const plain = (x: Rec) => Object.keys(x)                                    // TSL-E305 reported
export const inField = (x: Rec) => ({ ks: Object.keys(x) })                        // NOT reported
export const inIf = (x: Rec): number => { if (Object.keys(x).length > 0) return 1; return 0 }   // NOT reported
export const inWhileCond = (x: Rec): number => { let n = 0; while (Object.keys(x).length > n) { n = n + 1 } return n }  // NOT reported
```

Not a silent wrong meaning in the shipped pipeline today only because these passes are not wired into extraction yet (`grep analyzeExactness packages/*/src` finds no caller; even `plain` is extracted): the moment T-P3-08 wires them, every miss above becomes a silently accepted ownership violation. Same for a call to a mutating same-module function in an `if` condition or object field (R-UniqueParam call-site collection misses it).

## Deliverables

- the four walks rewritten over `tsir-walk.ts` (no `"k" in` left: `grep -rn '"k" in' packages/*/src` is empty); a test per position (field value, `if`/`while`/`for` condition, iterable, discriminant, lambda body) per analysis, failing on the old walk;
- `lower/module.ts` `effectSummary`: `libEffects` and `mutatesCaptures` complete; census of `libEffects` changes across the corpus goldens (regenerate; list every declaration whose summary or emitted purity changes, and any merged proof affected);
- extend `tsir-walk.test.ts` if a helper (e.g. `collectExprs`) is added.

## Acceptance criteria

- [x] the four probes above each report TSL-E305 (front-end test, fails before)
- [x] `grep -rn '"k" in' packages/*/src` → no output
- [x] census recorded; `lake build TsLeanCorpus TsLeanProofs`, `node scripts/check-lean-axioms.mjs TsLeanProofs`, `pnpm check` exit 0

## Out of scope

- Wiring the ownership passes into extraction (T-P3-08).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · created (finding of the T-P0-33 review)
- Evidence: probes above; `packages/front/src/ownership/{params,exact}.ts`, `packages/front/src/lower/module.ts:944`.

### 2026-09-29 · omp-front-38 · claimed → review
- Did: `tsir-walk.ts` now exposes one-level `stmtParts`/`exprParts`/`placeExprs` (walker built on them) and compile-time field-role tables `STMT_FIELDS`/`EXPR_FIELDS`/`PLACE_FIELDS`/`SOURCE_FIELDS`/`ITEM_FIELDS` (mapped over `keyof` each node, optional fields included: a scratch optional `extra?` on `extCall` gives TS2741, reverted), so a new OPTIONAL child field is now a compile error too (only "classified child but not visited" is caught at runtime, by the position tables). Rewrote on it: `ownership/exact.ts` (walkStmts; referencedLocals), `ownership/params.ts` (call-site/use collection; `throwAfterMutation` now sees throwing calls in any position and applies a statement's own effect after its operands; spanless statements positioned at their earliest expression), `ownership/local.ts` (escape scan via `exprParts`; statement walk now enters if/switch/loop conditions, loop init/update, place indices, non-var for-of iterables; `hasMutatingExtCall`/`mutatesRootIn` via walkStmts), `lower/module.ts` `effectSummary` (now `export`ed for tests; lambda params are not captures). All `nestedBlocks`/`allStatements`/`"k" in` idioms deleted.
- Tests (failing-first: with the four old src files restored, 222 of 574 tests in the 5 touched test files fail; new code all pass): position tables (`support/tsir-positions.ts`, shared with T-P0-33's tables) x exactness E305 (statement, expression, block-taint, exact control, 11 source-level probes incl. the reviewer's four), params (call-site collection E301, later-use defeating last-use, throw-after-mutation E307 incl. before/own-value negatives), local (E306 by extCall and by structural write per block host, pending params per block host, E300 escape per position), effect summary (libEffects, mutatesParams, mutatesCaptures, throws), and `tsir-walk-guard.test.ts` (comment-stripped grep over packages/*/src for `"k" in`, `nestedBlocks`, `allStatements`, `Object.values(<node>)`, detector self-test, positive import check).
- Acceptance: `grep -rn '"k" in' packages/*/src` -> no output. `pnpm check` exit 0 (log /tmp/claude-502/check-38-a.log; load 35-99 from unrelated processes, no timeout failure). Generators `--check` twice byte-identical (48 goldens, 97 corpus files); `pnpm tsc -p packages/tsconfig.json` clean; per-module `lake build TsLeanCorpus.Apps.<M>` 47/47; `lake build TsLeanCorpus TsLeanProofs` ok; `check-lean-axioms` TsLean 1061 / TsLeanCorpus 1788 / TsLeanProofs 432 clean.
- Census (only `effects.libEffects` changes in 11 goldens, 19 functions; no throws/status/mutatesParams/mutatesCaptures change, no `throws` typed change, no manifest change, corpus Lean and source maps byte-identical, so NO merged proof affected, no theorem statement touched): decision-fold `evalNode` +Array#find (ReadonlyArray#prototype.find); field-path-project/group-by-head `groupByHead` +Map#constructor; field-path-shape `parseFieldPath` +String#split; matcher-eval `evaluateMExpr` +every,some; payment-port `findReceipt` +find; predicate-tree `evalTree` +map,every,some, `evalTreeDirect` +every,some, `explainTree` +flat,map; role-permissions `flattenPermissions`,`roleNames` +flat,map; security-label `covers` +Set#constructor, `join` +Math#max,Set#constructor, `meet` +Set#constructor,Math#min; simplify-policy `flattenAllOf`,`flattenAnyOf` +flat, `simplify` +map; visible-fields `unionFields` +Set#constructor. Reason: those libCalls sit in let/return/expression/condition/lambda positions; the old `effectSummary` only collected libCalls from `assign` values. Emission impact: `isPureBody` (translate/funs.ts:170) has no production caller (test only), so emitted purity is unchanged; 10 functions with throws null/false now evaluate `isPureBody` false (evalNode, parseFieldPath, evaluateMExpr, findReceipt, evalTree, evalTreeDirect, explainTree, flattenPermissions, roleNames, join).
- Deviations: touches extended (list above); `effectSummary` exported; new fixture functions appended to `fixtures/ownership-exact/input.ts`; no file of T-P0-37/T-P1-21 touched.
- Residuals: (1) `params.ts` last-use analysis does not count a write through a place root (`x.f = 1` after `f(x)`) as a later use (pre-existing, not a position miss). (2) `local.ts` `isPrimitiveExpr` skips primitive-typed calls, so an argument escaping into a call that returns a primitive is not an escape (v0 design). (3) `translate/src` generic `Object.values` walkers recurse over every child incl. `{name,value}` records, so they are not affected; not migrated.

### 2026-09-29T16:30Z · omp-reviewer · review → done (merged ff-only, f36f7ed)
- Re-run: `pnpm check` exit 0 (2m37s, load ~6, single attempt); generators `--check` x2 (tsir/corpus/grids) byte-identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests` ok; `check-lean-axioms` TsLean 1061 / TsLeanCorpus 1788 / TsLeanProofs 432 clean; check-registries/links/ccr/dod-table/check-plan exit 0; `pnpm tsc -p packages/tsconfig.json` clean; per-module `lake build TsLeanCorpus.Apps.<M>` 47/47; `grep -rn '"k" in' packages/*/src` empty.
- Verified: (a) a scratch optional `extra?: TsirExpr` on `extCall` -> TS2741 in tsir-walk.ts (reverted). (b) perturbing `stmtParts` (drop `forOf.iterable`) and `sourceParts` (drop `when.else`) -> 16 failures across tsir-walk/exact/params/local tests (reverted). (c) probes through `extractProgram` + `analyzeParamOwnership`: `b.n = boom(1)` (call before store) not E307; `b.n=1; if(..){ b.m = boom(2) }`, `b.n=1; return boom(b.m)`, `b.n=1; b.m = boom(b.n)`, `b.n=1; throw ..` all E307; `const r = boom(..); b.n = r`, and throw-before-mutation not E307: the new operand-then-effect ordering is right. (d) all 19 changed `libEffects` match the TS sources, and an independent deep JSON scan of the 92 golden functions finds `libEffects` == the set of `libCall` models in every one (0 mismatches); only `libEffects` lines changed in goldens; Lean + sourcemaps byte-identical.
- Residuals decided: (1) last-use ignoring `x.f = 1` after `f(x)`: accepted v0 limit (a later read is a `var` ref and counted, aliases are E300 via `const y = x` probe, a write without later read is a dead store). (2) local.ts primitive-typed-call skip: a SILENT wrong meaning once wired (`arr.push(item); item.n = 5` -> no E300; control with `concat` reports E300). Also found: E307 is span-ordered and blind to loop back-edges (throw before the mutation inside a loop). Both filed as [T-P0-39](T-P0-39-ownership-escape-and-throw-path-holes.md) (critical-path, front) and added to T-P3-08 `depends_on`.
- Open: T-P0-39. Note the effect summary marks assignment to any non-param root (including a lambda's or the function's own `let`) as `mutatesCaptures` (pre-existing over-approximation, no census change).
