---
id: T-P0-49
title: "One receiver-mutating member table: `ownership/local.ts` `MUTATING_METHODS` forks `mutating-members.ts`; T-P0-40's `mutatesParams` must read the shared table"
phase: P0
lane: front
status: done
owner: omp-front-own
claimed_at: 2026-09-29T17:17Z
size: S
priority: normal
depends_on: [T-P0-47]
human_gate: null
touches:
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/mutating-members.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "packages/front/test/effects-trust.test.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-49 — Share the mutating-member table

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** T-P0-47 · **Related:** T-P0-40 (`mutatesParams` blind spots), T-P0-44

## Goal

T-P0-47 added `packages/front/src/mutating-members.ts`, the ECMA-262 table of receiver-mutating members checked against the TypeScript lib (`mutating-members.test.ts`). `ownership/local.ts` still carries its own last-segment name set (`MUTATING_METHODS`: 13 names, owner-blind, missing `getOrInsert*`, typed arrays, `Date`, `Object.assign`-style statics whose mutated operand is the first argument), and T-P0-40's `effectSummary` fix would fork a third list.

## Deliverables

- `ownership/local.ts` (`isMutatingCall`, the E306 live-iteration attribution, `RETAINING_METHODS`) reads `mutatingMemberOf` / `MutatingMember.operand`, and a static's mutated operand is `args[0]`, not the receiver;
- T-P0-40's `mutatesParams` marks a parameter mutated from the same table (receiver root, or first-argument root for a static), instead of a new list;
- tests: every table member reaches the E306/E300 attribution; the existing ownership-local and effects tests unchanged.

## Acceptance criteria

- [x] `grep -n "MUTATING_METHODS" packages/front/src` finds no second table
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29T17:50Z · omp-front-own · todo → review
- Did: `mutating-members.ts` gains `mutatingCallOf(expr)` (table entry + written operand: the receiver, or a static's `args[0]`); `lower/receiver-mutation.ts` reads the operand from it (no behaviour change: goldens/corpus byte-identical). `ownership/local.ts` drops both private lists (`MUTATING_METHODS`, `RETAINING_METHODS`) and reads the table: (1) E306 live-iteration attribution for every member, ext AND library calls, operand-attributed (statics write `args[0]`; an indirect invocation or an operand with no local root is unattributable, refused); (2) a table call is a deep mutation of its operand's root, like `root.f = v`: a parameter / loop binding is marked pending, a local that escaped or is bound to another value is refused TSL-E300 (before: a receiver-mutating call was no mutation at all, so `const b = a; b.push(1)` and `keep(xs); xs.push(1)` were accepted); (3) retention: every table member keeps its arguments (the name list missed `Map#getOrInsert` / `getOrInsertComputed`: `m.getOrInsert("k", item); item.n = 5` was accepted, silent); (4) a member that returns its operand (`sort`, `reverse`, `fill`, `copyWithin`, `Map#set`, `Set#add`, …) aliases the operand into a KEPT result (`const y = xs.sort(); xs[0] = 9; return y[0]` was accepted: JS 9, model the old element; a discarded result in an expression statement aliases nothing); (5) identical violations (same decl, code, message) are reported once (a static writing `o` then `o.n = 5` would otherwise report the same E300 twice, and the T-P0-39 tests assert exact lists).
- Tests (failing first, `packages/front/test/ownership-local.test.ts`): new block "every mutating-table member is attributed to its operand (T-P0-49)": every table member (instance and static; ext and lib call) on the iterated array is E306; control on another local is not; indirect always E306; every direct member writing an escaped local / an alias is E300; control: every receiver member on an owned unescaped builder is accepted; every member writing a parameter marks it pending; returns-operand alias per member + discarded-result control + `push` (returns a length) control; dedupe; every statement / expression position of the shared tables. Plus `Map#getOrInsert*` in the T-P0-39 RETAINING list. Before the fix: 708 failed / 576 passed; the returns-operand check alone (fix disabled): 61 failed.
- Acceptance: `grep -rn "MUTATING_METHODS\|RETAINING_METHODS" packages/front/src` → no match (exit 1). `pnpm check` → exit 0 (vitest 125 files / 2886 tests; load average ≈ 18 from unrelated processes, no timeouts). `pnpm tsc -p packages/tsconfig.json` → exit 0. `node scripts/check-plan.mjs` → 207 tasks valid. `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` twice → 48 goldens byte-identical both runs; `scripts/gen-corpus-lean.mjs --check` twice → 97 corpus files byte-identical both runs. `git diff --stat main...HEAD` → only files in `touches`.
- Deviations: `touches` gained `packages/front/src/mutating-members.ts` (the shared `mutatingCallOf` helper, so no analysis re-derives the operand) and `packages/front/src/lower/receiver-mutation.ts` (uses it; output identical); no in-flight task touches either. The deliverable "T-P0-40's `mutatesParams` marks a parameter mutated from the same table" is delivered by T-P0-40 (next, stacked on this branch), which is where the `effectSummary` change belongs. Retention (3) is conservative: the table does not record WHICH arguments a writer stores, so `sort`'s comparator and `delete`'s key count as kept (over-refusal only, loud). Items (2), (4), (5) go beyond the literal deliverable list; (2) is what "every table member reaches the E306/E300 attribution" requires, (4) is a silent gap found while doing it, same file, same table field (`returnsOperand`).
- Probes: none listed in the task. Extraction level: unchanged (every shape above is refused at lowering since T-P0-47 by TSL-E313/E314; the pass fix is what T-P3-08 needs when it drops those blanket refusals).
- Open: none new. Residual (existing, owned elsewhere): a mutating call through a call result that returns an alias (`pick(b).push(1)`) cannot be attributed to a local: E306 in a loop (conservative), otherwise not a deep mutation of `b` (T-P0-40 covers the `mutatesParams` side conservatively; the escape side is T-P0-42/T-P0-43's alias-through-calls work); uncontracted externals mutating arguments are T-P3-10 (E309).
- Next: T-P0-40 reads `mutatingCallOf` for `mutatesParams`.

### 2026-09-29T21:05Z · omp-reviewer · review → done
- Rebased onto `main` (5ca893d) as the first of the five stacked branches (T-P0-49 → T-P0-40 → T-P0-41 → T-P0-42 → T-P0-43).
- Failing first: `ownership/local.ts`, `mutating-members.ts`, `lower/receiver-mutation.ts` reverted to `main` → `ownership-local.test.ts` 769 failed / 578 passed (0 timeouts); restored → passes.
- Probes (reviewer, pass level with `keepReceiverMutation`, `main` vs branch): `const y = xs.sort(); xs[0] = 9; return y[0]` accepted → TSL-E300; discarded `xs.sort();` stays accepted (control); `const m2 = m.set(…)` then `m.set(…)` → TSL-E300; `const b = a; b.push(1)` → TSL-E300; `const w = { ys }; ys.push(1)` → TSL-E300; `const p = o; Object.assign(p, …)` → TSL-E300 (all accepted on `main`).
- Tests: `git diff main -- packages/front/test` removes no line (additions only; T-P0-33/38/39/47 tests untouched).
- Gates on the rebased branch: `pnpm check` → exit 0 (151 s, vitest 2886 passed; load 3.5–8.9); `pnpm tsc -p packages/tsconfig.json` → 0; `check-plan` → 210 valid (overlap warnings: the stacked tasks only); `gen-tsir-goldens --check` ×2 → 48 byte-identical; `gen-corpus-lean --check` ×2 → 97 byte-identical; census (both passes over every golden module) → 90 functions, 0 violations, 0 backward.
- Decision: approved, merged fast-forward.
