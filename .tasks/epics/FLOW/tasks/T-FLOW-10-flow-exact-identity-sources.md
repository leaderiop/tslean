---
id: T-FLOW-10
title: "flowExact follows identity sources; the as-cast stop is a named rule"
phase: FLOW
lane: front
status: in-progress
owner: claude-impl-flow10
claimed_at: 2026-10-04T14:29:36Z
size: S
priority: normal
depends_on: [T-FLOW-04, T-SRC-03]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/ownership-exact.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09, D-02, D-10]
findings: [C11.1]
fulfils: []
relates: []
---

# T-FLOW-10 — flowExact follows identity sources; the as-cast stop is a named rule

## Goal
`flowExact`'s hand-listed `cond`/`logic` recursion becomes `identitySources(expr, { acrossRetyping: false })`. The named test "an as-cast literal is not exact at the cast type" pins the `assumeCast` stop, and outcomes are byte-identical.

## Why
Four ownership helpers each decide differently which subexpressions pass a value through (C11.1). `flowExact` (`exact.ts:291-330`) is one of them:
- it recurses into `cond` arms and `logic` operands;
- it does **not** look through `assumeCast`;
- it treats everything else as `default: false`.

T-SRC-03 builds one `value-sources.ts` module that answers "which leaf expressions can this expression evaluate to". D-09 hands `flowExact`'s pass-through part to it and keeps `flowExact`'s exactness policy (literals, spreads, `sameType`, field checks).

The one intentional difference is exactness stopping at an `as`-cast. It must become a named rule (`retyped` sources are not followed) instead of an implicit missing `case`. It is load-bearing: looking through `({ a: 1, b: 2 } as { a: number })` would call the literal exact at `{ a }` while it carries the excess key `b`. That is exactly the as-cast flow the T-P3-14 guard found (fix 1: `castWidened`).

## Findings addressed
- **C11.1** (the `flowExact` part): `flowExact` no longer carries its own list of value-passing positions. It asks the value-sources module, with the as-cast stop explicit. The other helpers (`isAllocation`, `isFreshTemporary`, `isFreshAllocation`, `contentsOf`, `scanExpr`, `valueFlow`) are T-SRC-03/T-SRC-04's.

## Decision
- **D-09 "D-02 gets":**
  - `identitySources(expr, { acrossRetyping: false })` replaces `flowExact`'s hand-listed `cond`/`logic` recursion;
  - `flowExact` keeps its exactness policy; only the "which operands is this value" part moves;
  - the `assumeCast` stop is preserved and becomes a named test.
- **D-10 §7:**
  - this task is D-09's handoff "D-02's `flowExact` rewrite depends on SRC-02", which becomes T-FLOW-10 depending on T-SRC-03 (where `identitySources` is delivered);
  - `exact.ts` order: … FLOW-04 → **FLOW-10** → BLT-02 ….

## Read first
- `packages/front/src/value-sources.ts` (T-SRC-03): `ValueSource` (`is` with `retyped`, `part`, `view`, `held`, `local`, `captured`, `opaque`), `valueShape`, `identitySources`.
- `packages/front/src/ownership/exact.ts`:
  - `flowExact` (as left by T-FLOW-04): the `object`, `array`, `spreadUpdate`, `spreadMerge`, `cond`, `logic`, `var`, `call` and `default` cases;
  - `nestedExact`;
  - `exactLocalsOf` (381–417), which classifies a local exact by its reaching definitions, using the same pass-through notion. Check whether it has its own `cond`/`logic` recursion; if so, it moves too, since it is the same concept.
- `packages/front/test/ownership-exact.test.ts`: `castWidened`, `castWidenedOption` and `castOfLiteral` (T-P3-14), and the `cond`/`logic` exact-origin tests (T-P3-08: "a conditional or logical choice between exact values").
- `.tasks/decisions/D-09-checker-adapter-and-value-sources.md` §"SRC: value sources" and the table of divergences (l. ~260–270).

## Deliverables
- **`packages/front/src/ownership/exact.ts`:**
  - In `flowExact`, the `cond` and `logic` cases are replaced by one step before the kind switch. `const leaves = identitySources(expr, { acrossRetyping: false })`: if it returns anything other than `[expr]` itself, the value is exact iff **every** leaf is `flowExact` at the same target. Otherwise the kind switch runs on `expr` for the policy cases (`object`, `array`, `spreadUpdate`, `spreadMerge`, `var`, `call`).
  - A comment names the rule: "R-Exact stops at a retyped source (`assumeCast`): the value is judged at its own static type, never through the cast (T-P3-14 fix 1)".
  - The same replacement applies in `exactLocalsOf` if it has its own pass-through recursion.
- **`packages/front/test/ownership-exact.test.ts`:**
  - the named test `it("an as-cast literal is not exact at the cast type")`: `({ condition: "c", effect: "e", note: "x" } as Rule)` widened to `NotedRule` is refused TSL-E305, and a control without the cast is accepted;
  - a test that `cond`/`logic` choices between exact values stay exact (they were implicit before; now through `identitySources`);
  - a test that a `logic` `and` operand is not a pass-through source, if `identitySources` models that; pin whatever T-SRC-03 defines, and cite its test.

## Interface
No new interface. `analyzeExactness`'s results are byte-identical.

## Instructions
1. Check that T-FLOW-04 and T-SRC-03 are `done`. Read `identitySources`' tests in `packages/front/test/value-sources.test.ts` and note its exact semantics for `logic` (`and`/`or`/`nullish`) and `cond`.
2. Write the named test and the `cond`/`logic` tests first. They must pass on the current code (a pure refactor guard).
3. Replace the recursion (Deliverables), then run `pnpm vitest run packages/front/test/ownership-exact.test.ts`.
4. Check byte-identity:
   - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` must be byte-identical;
   - run the fixture sweep of `ownership-exact.test.ts`; its outcomes must be identical.

   If `identitySources` follows a source `flowExact` did not (for example a `valueOf`/returns-operand mutator with `retyped: false`, per D-09), a value can become exact that was not. D-09 lists which kinds the module follows. Decide per kind:
   - a strictly more precise, still sound acceptance is allowed only with a Node witness and a line in the handoff;
   - anything else is kept out by an explicit exclusion in `flowExact`, commented and tested.
5. Run `pnpm check`.

## Tests replaced (deleted / moved)
- **New at the interface:** the named as-cast test, and the `cond`/`logic` exact-choice tests.
- **Deleted:** none.
- **Kept unchanged (regression guards):**
  - all of `ownership-exact.test.ts`: `castWidened`, `castWidenedOption`, `castOfLiteral`, the spread-narrowing tests of the T-P3-14 review, and the T-P3-15 probes.

## Acceptance criteria
- [ ] Recursion gone — `rg -n 'case "cond":|case "logic":' packages/front/src/ownership/exact.ts` → no match inside `flowExact` (other functions may keep theirs if they are not pass-through logic; justify any remaining match)
- [ ] Named rule — `pnpm vitest run packages/front/test/ownership-exact.test.ts -t "an as-cast literal is not exact at the cast type"` → 1 passed
- [ ] Byte-identical outcomes — `pnpm vitest run packages/front/test/ownership-exact.test.ts` → all pass; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → byte-identical
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

## Pitfalls
- **The as-cast stop is soundness-bearing** (T-P3-14 fix 1). `acrossRetyping: true` would re-open the `castWidened` hole: Lean `"none"`, Node `"excess"`. The named test is the guard.
- **Precision drift.** `identitySources` may follow more sources than `flowExact` did. Any acceptance change must be deliberate and witnessed (Instruction 4).
- **Shared-state ordering.** T-BLT-02 edits `exact.ts` right after this task (D-10 §7). Keep this change small and local to `flowExact` (and `exactLocalsOf`), so the rebase is trivial.

## Out of scope
- Freshness and unique-ownership helpers (`isAllocation`, `isFreshTemporary`, `isFreshAllocation`): T-SRC-04.
- The flow-site enumeration itself: T-FLOW-03, T-FLOW-04.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
