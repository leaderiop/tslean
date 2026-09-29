---
id: T-P0-39
title: "Ownership passes still miss two silent-wrong-meaning shapes: escape into a primitive-typed call (`arr.push(item)`) and a throw before the first mutation inside a loop"
phase: P0
lane: front
status: done
owner: omp-front-39
claimed_at: 2026-09-29T14:52:00Z
size: S
priority: critical-path
depends_on: [T-P0-38]
human_gate: null
touches:
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/ownership/params.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/fixtures/ownership-local/input.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-39 — Close two ownership-pass holes before T-P3-08 wires them

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** critical-path
> **Depends on:** T-P0-38 · **Blocks:** T-P3-08 (added to its `depends_on`)

## Goal

Every shape below is refused by the ownership passes with the code named. Today each is silently accepted; the passes are not wired into extraction yet (`grep analyzeLocalMutation packages/*/src` has no caller), so nothing wrong is emitted today, but the moment T-P3-08 wires them each becomes a silently wrong meaning (JS keeps the alias / the partial mutation, the Lean value model does not).

## Why (probed 2026-09-29 by the T-P0-38 reviewer, `extractProgram` then the pass, scratch fixture deleted)

1. **`local.ts` escape analysis skips primitive-typed calls** (`scanExpr` returns at `isPrimitiveExpr(expr)` before it looks at the arguments of a call). `Array#push` / `unshift` return `number`, so the pushed local never escapes:

   ```ts
   export const e2d = (): Item[] => { const item: Item = { n: 0 }; const arr: Item[] = []; arr.push(item); item.n = 5; return arr }
   // JS: arr[0].n === 5 (same object). No TSL-E300 reported. Control: `bag.items.concat([item])` (array result) then `item.n = 5` DOES report TSL-E300.
   ```

   Expected: TSL-E300 (an argument that flows by reference into a receiver-mutating or unknown call escapes whatever the call returns); only reads of primitive-typed FIELD/INDEX chains and pure library calls are exempt.
2. **`params.ts` throw-path rule is span-ordered, blind to loop back-edges**: a throw positioned BEFORE the first parameter mutation, inside a loop that then mutates, runs after the mutation on the second iteration:

   ```ts
   const boom = (n: number): number => { if (n < 0) { throw { tag: "neg" } } return n }
   export const c6 = (b: Box): void => { for (let i = 0; i < 2; i = i + 1) { boom(b.n - 1); b.n = b.n - 1 } }
   // JS with b.n = 1: iteration 1 ok, b.n = 0; iteration 2 boom(-1) throws with b.n === 0 kept. Reported: TSL-E301 only, no TSL-E307.
   ```

   Expected: TSL-E307 when a throwing statement/call shares a loop body with a parameter mutation (in either order).

Accepted v0 limit (NOT part of this task): `params.ts` last-use ignores a write through a place root (`x.f = 1` after `f(x)`): any later READ of `x` is a `var` reference and IS counted, aliases are TSL-E300 (`const y = x` probe), and a write with no later read is a dead store, so no wrong meaning is reachable.

## Deliverables

- both fixed with tests failing first (fixture functions above + one per receiver-mutating method: push, unshift, splice, set, add);
- census: `pnpm check` green; no golden changes expected (passes are not wired).

## Acceptance criteria

- [x] `e2d` and `c6` probes report TSL-E300 / TSL-E307 (front-end tests, fail before)
- [x] `pnpm check` exit 0

## Out of scope

- Wiring the passes (T-P3-08).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29 · omp-reviewer · created (finding of the T-P0-38 review)
- Evidence: probes above (reviewer scratch fixture; `analyzeLocalMutation` -> e2d clean, `analyzeParamOwnership` -> c6 E301 only).

### 2026-09-29T17:15Z · omp-front-39 · claimed → review
- Did: (1) `local.ts`: a call's result type no longer decides escape. Primitive-typed calls (and calls nested in primitive-typed expressions or in the object of a field/index read) are examined per callee: an external escapes its arguments unless it is a known non-retaining ES built-in (`externalRetainsArgs`: String/Number/Boolean/BigInt/Math/JSON/Array/Map/Set members and the read-only `Object` statics, never `push/unshift/splice/set/add/fill`); a user function escapes exactly the parameters its own body lets escape (`retentionFixpoint`, monotone, transitive, recursion-safe); a local function value or a callee outside the program is unknown. A mutated PARAMETER that also escapes is now TSL-E300 (spec 007 section 3 counterexample `result.push(o); o.timeout = 0`), and an escaping parameter is no longer listed as borrowed (`ownedLocals`/`borrowedLocals`/`escapingLocals` stay disjoint). (2) `params.ts`: loop back-edge for TSL-E307 (a throw statement or throwing call anywhere in the repeated region condition/update/body of a `loop`/`forOf`, together with a parameter mutation in the same region, in either order, nested loops and never-reached guards included; `init` and the for-of iterable run once and are outside), through the total visitor; throwing callees are now identified by declaration id instead of by name.
- Acceptance: `pnpm vitest run packages/front/test/ownership-local.test.ts packages/front/test/ownership-params.test.ts` -> 560 passed (285 + 275); against the untouched src the same tests give 168 failed, 388 passed (failing first, log kept in the session scratchpad). `pnpm tsc -p packages/tsconfig.json` -> clean. `pnpm check` -> exit 0 (121 test files, 1781 tests; machine load average about 5-7 from unrelated processes, no timeout failures, about 3 min). `node scripts/gen-tsir-goldens.mjs --check` and `node scripts/gen-corpus-lean.mjs --check`, each run twice -> 48 goldens / 97 corpus files byte-identical, so the per-module `lake build` is not needed (no generated output changed). `node scripts/check-plan.mjs` -> 192 tasks valid.
- Census (no production caller, verified): `grep -rnE "analyzeLocalMutation|analyzeParamOwnership" packages scripts src proof lean` outside `packages/front/test` -> only the two definitions and a comment in `packages/translate/src/backward.ts`; neither is exported from `packages/front/src/index.ts`. Running both passes over the 47 golden modules (92 functions) before and after: identical, 0 violations, 0 pending, 0 backward functions (no corpus function mutates a parameter: `mutatesParams` is empty everywhere). The 2 `push` and 2 `Map#set` extCalls of the corpus store no local that is mutated.
- Probes before -> after (fixture `ownership-local/input.ts`): e2d, unshiftEscape, pushInArithmetic, pushInComparison, viaKeep, viaKeepTransitive, paramStoredThenMutated: clean -> TSL-E300; spliceEscape/setEscape/addEscape/fillEscape: TSL-E300 before and after (result type was not primitive; kept as regressions); c6, c6ForOf, c6While: TSL-E301 only -> TSL-E307; controls viaPeek, pureReads (Math.max, includes, length, string methods), guardBeforeLoop, loopNoThrow stay accepted. Position tables (`stmtPositions`, `exprPositions`, `blockHosts`) cover a retaining call, a non-retaining call and a throwing call in every position for both passes.
- Accepted v0 residual re-checked: `x.f = 1` after `f(x)` stays accepted (the callee returns the rebound value, no alias observes it). The probes did show a sibling hole (an argument aliased or stored BEFORE the call), filed as T-P0-43.
- Follow-ups filed (all `lane: front`, added to T-P3-08 `depends_on` when silent-wrong): T-P0-40 `mutatesParams` blind to `b.items.push(1)` on a parameter and to mutation through a callee; T-P0-41 E307 does not treat opaque externals as throw sites (`b.n = 1; s.indexOf(x)`); T-P0-42 mutation through a container that holds an escaped local (`w.inner.n = 5` then read `item`); T-P0-43 R-UniqueParam accepts a last-use argument aliased earlier (`const y = x; touch(x); return y.n`); T-P0-44 (normal, loud over-refusal only, not a T-P3-08 dependency) order-insensitive escape refuses `it.n = 1; out.push(it)` and `for (const it of xs) it.n++`.
- Deviation: a mutated parameter that escapes is now refused (TSL-E300) although the task text named only locals; it is the same R-Escape rule and the spec's own counterexample. E307 also compares callees by id (a same-name function of another module was matched by name before).
- Open: flow-insensitivity of escape is unchanged (T-P0-44).

### 2026-09-29 · omp-reviewer · review → done
- Reviewed and merged ff-only (rebased on main f7dced9). Failing-first re-run: `git checkout main -- packages/front/src/ownership` gives 168 failed / 392 passed; restored src gives 560 passed. Whitelist audit (probed through `extractProgram` + `analyzeLocalMutation`): Object.assign / Object.freeze / Array.of / `[...xs]` / `arr.concat(item)` kept in a binding / `find` alias / callbacks storing into outer arrays are TSL-E300; `arr.concat(item).length`, `Array.from([item]).length`, `JSON.stringify(item)` are accepted and sound (the retaining value is a discarded temporary). No whitelist entry retains into a reachable place. Fixpoint is monotone, starts from "nothing retained", unknown/out-of-program callee retains everything, so mutual recursion and cycles terminate and cannot invent retention. Follow-up probes re-run: T-P0-40 (`pushParam`/`viaInner` mutatesParams `[]`), T-P0-42 (`viaWrap` accepted), T-P0-43 (`uniq` accepted): all three reproduce. T-P3-08 depends_on lists T-P0-40..43 (T-P0-44 loud-only, correctly absent). No production caller (grep: only definitions plus a comment in translate/src/backward.ts).
- Commands: `pnpm check` exit 0 (3m01s, load avg 6-11 from unrelated processes, no timeouts, attempt 1); `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-lean-grids --check` twice: 48 goldens / 97 corpus files / grid byte-identical; `check-lean-axioms` TsLean 1076, TsLeanCorpus 1788, TsLeanProofs 432 clean; check-registries/links/ccr/dod-table exit 0; `check-plan` 192 tasks valid; `pnpm tsc -p packages/tsconfig.json` 0; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests` run by check steps 50-51,75-76 (no generated file changed).
