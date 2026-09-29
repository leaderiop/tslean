---
id: T-P0-40
title: "`EffectSummary.mutatesParams` misses receiver-mutating calls on a parameter and mutation through a callee, so E301/E307/backward never see them"
phase: P0
lane: front
status: done
owner: omp-front-own
claimed_at: 2026-09-29T17:37Z
size: S
priority: critical-path
depends_on: [T-P0-39]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/effects.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/ownership/params.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/effects-trust.test.ts"
  - "packages/front/test/fixtures/effects/**"
  - "fixtures/golden/tsir/*.tsir.json"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-40 — Complete `mutatesParams` (receiver-mutating calls, transitive callee mutation)

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** critical-path
> **Depends on:** T-P0-39 · **Blocks:** T-P3-08 (added to its `depends_on`)

## Goal

`effectSummary` (`packages/front/src/lower/module.ts`) derives `mutatesParams` only from `assign` places rooted at a parameter. Every param-ownership pass (`params.ts` E301/E307, backward functions, `local.ts` pending marks) starts from that list, so a parameter mutated any other way is treated as BORROWED: silently wrong once the passes are wired (JS: the caller's object changed; the value model: it did not).

## Probes (verified 2026-09-29 by T-P0-39, `extractProgram` on a scratch fixture, `effects.mutatesParams` printed)

```ts
type Bag = { items: number[]; n: number }
const inner = (b: Bag): void => { b.n = 1 }
export const pushParam = (b: Bag): void => { b.items.push(1) }   // mutatesParams: []   (expected ["l:b"])
export const viaInner = (b: Bag): void => { inner(b) }           // mutatesParams: []   (expected ["l:b"]: inner mutates its parameter)
```

## Deliverables

- receiver-mutating extCall/libCall (`push unshift splice set add fill pop shift sort reverse delete clear copyWithin`, the `MUTATING_METHODS` of `ownership/local.ts`) whose receiver root is a parameter marks it mutated (share one table, do not fork it);
- a same-program call passing a parameter (as the root of the argument) to a parameter of the callee that the callee mutates marks it mutated, to a fixpoint (mutual recursion terminates);
- tests failing first for both probes, every statement/expression position of the total visitor, a negative control (a callee that only reads its parameter), determinism twice; census of the corpus (goldens are expected byte-identical: `fixtures/golden/tsir` has 0 functions with a non-empty `mutatesParams` today, verify).

### 2026-09-29T19:05Z · omp-front-own · todo → review
- Branch: `tsl/T-P0-40-mutates-params`, STACKED on `tsl/T-P0-49-share-mutating-members` (T-P0-49 in review, not merged; `main` merged in for the claim commit). Merge T-P0-49 first; `check-plan` warns about the T-P0-40/T-P0-49 `touches` overlap (`lower/module.ts`, `effects-trust.test.ts`) because of the stacking only.
- Did: `effects.ts` gains `valueFlow` (a value IS a root's value / is a PART of it / fresh storage that HOLDS it), `paramMutationFacts(statements, paramIds)` (flow-insensitive alias closure over `let`, whole-local assignment, stores into containers, table calls storing their arguments, `for...of` bindings, `catch` bindings = any parameter, callback parameters = what the host call reaches / any parameter for a lambda not passed directly; then the mutation sites: interior assignments (depth 1 → what the root is, deeper → also what it holds), calls of the mutating-member table via `mutatingCallOf` (the ONE table, T-P0-49; a fresh-temporary operand is not the parameter; indirect invocations excluded, they are R-External/T-P3-10), and the same-program call edges) and `refineMutationEffects(program)` (program fixpoint over the edges, monotone, starts from the bodies' own writes so mutual read-only recursion stays read-only; `mutatesParams` in declaration order). `effectSummary` (lower/module.ts) unions the direct facts; `extract.ts` runs `refineMutationEffects` right after `refineThrowEffects`. The task title says E301/E307/backward never saw these mutations: E301 and the backward list read `mutatesParams` and now see them; E307 did NOT (its mutation positions were `assign` statements rooted at the parameter only), so `params.ts` now orders throws against every site the summary is built from (`mutationSites`: the facts' sites, the edges whose callee mutates the matching parameter, and the old assign rule), in sequence and across loop back-edges; a mutating call's own throw is ordered before its write.
- Probes (scratch fixture = the task's `Bag`/`inner`/`pushParam`/`viaInner`; `$S/probe.mjs`): main, extraction: `inner` refused TSL-E314, `pushParam` refused TSL-E313, `viaInner` refused TSL-E217 (already loud at lowering since T-P0-47). main, `keepReceiverMutation` (pass level): `pushParam` `mutatesParams []`, `viaInner` `[]`, `analyzeParamOwnership`: no violation for either. Branch, extraction: unchanged (same three refusals). Branch, pass level: `pushParam ["l:b"]`, `viaInner ["l:b"]`; `analyzeParamOwnership` → TSL-E301 for both (exported, unknown callers).
- Tests (failing first): `effects-trust.test.ts` "parameter mutation summary (T-P0-40)" over the new fixture `packages/front/test/fixtures/effects/mutation/` (both probes, transitive two deep, a part passed to a mutating callee, `Object.assign(b, …)`, local alias, alias of a part, a container holding a part, loop binding, callback parameter (a mutating call through it: a field write through a lambda's own parameter is refused at lowering, TSL-E230), mutual recursion; controls: read-only callee, read-only mutual recursion, sorted copy, builder filled from the parameter's elements, spread rebuild, `reader`; determinism twice) and "parameter mutation in every TSIR position" (every statement / expression position: a table call on a part of the parameter, a static on the parameter, a call to a mutating callee; catch binding; a lambda not passed to a call; controls). Before (source at HEAD, `refineMutationEffects` stubbed): 71 failed / 20 passed. `ownership-params.test.ts` "throw-path rule over every mutation site (T-P0-40)": table call / mutating callee / alias write then a throw → E307, throw first → accepted, loop back-edge, read-only callee controls, every statement / expression position. Before (params.ts at HEAD): 95 failed / 276 passed.
- Acceptance: `pnpm check` → exit 0 (vitest 125 files / 3063 tests; machine load ≈ 18, no timeouts). `pnpm tsc -p packages/tsconfig.json` → 0. `node scripts/check-plan.mjs` → 208 tasks valid (1 warning: the stacking overlap above). `gen-tsir-goldens.mjs --check` twice → 48 goldens byte-identical; `gen-corpus-lean.mjs --check` twice → 97 corpus files byte-identical. Census: `fixtures/golden/tsir` 90 functions, 0 with a non-empty `mutatesParams` (unchanged: every mutating shape is refused at lowering).
- Deviations: `touches` gained `packages/front/src/extract.ts` (the program-level fixpoint hook) and `ownership/params.ts` + `ownership-params.test.ts` (E307 mutation sites, required by the goal's "E307 never sees them"); neither is in flight elsewhere (T-P0-41/43 are todo and stacked after this). The alias closure goes beyond "receiver root is a parameter": a root-only rule leaves `const c = b; inner(c)`, `for (const r of b.rows) r.items.push(1)` and `const w = { items: b.items }; w.items.push(1)` silent. Over-approximations (loud only): the summary is flow-insensitive; a call result may be part of any operand; a lambda not passed directly to a call may receive any parameter; a `catch` binding may be any parameter.
- Open: none new. Out of scope, owned elsewhere: mutation by an uncontracted external or a function value the IR does not carry (R-External, TSL-E309, T-P3-10).
- Next: T-P0-41 (stacked on this branch) adds the external / library / unknown-function-value throw sites to the same `throwAfterMutation`.

### 2026-09-29T21:10Z · omp-reviewer · review → done
- Rebased onto `main` after the T-P0-49 merge (the stacked T-P0-49 commits and the `main` merge commit dropped as already applied; 3 commits replayed).
- Failing first: `effects.ts`, `extract.ts`, `lower/module.ts`, `ownership/params.ts` reverted to `main` → `effects-trust.test.ts` + `ownership-params.test.ts` 167 failed / 295 passed (0 timeouts); restored → pass.
- Probes (reviewer fixture, pass level, `effects.mutatesParams`): marked — `xs.forEach(x => x.items.push(1))` on a parameter array (`xs`, not `b`), `[b].forEach(x => x.items.push(1))`, `Object.assign(b, …)`, `const q = id(b); q.n = 1`, `const q = pickInner(b); q.n = 1`, `const c = { ...b }; c.inner.n = 1` and `c.items.push(1)` (the spread shares the nested storage), a mutating callee through mutual recursion (`rec`/`rec2`), `setN(b)`, a closure `() => b.items.push(1)` called later, `m.set("k", b); m.get("k").n = 1`, `[[b]]` element write, a local lambda `f(b)` that pushes, `t = k ? b : c` (both), `let t = o; t = b; t.n = 5` (both, flow-insensitive: loud). NOT marked (correct): spread copy then a slot write (`c.n = 1`), `[...b.items].sort()`, read-only mutual recursion (terminates), read-only callees. Destructuring (`const { inner } = b`) and a `catch` binding cast are refused at lowering (TSL-E230 / TSL-E215), so not reachable. Residual (owned elsewhere, recorded by the implementer): a call through a function-typed PARAMETER (`f(b)`, `f: (x: Bag) => void`) marks nothing: R-External, TSL-E309, T-P3-10.
- Termination: both fixpoints are monotone unions over finite sets (aliases per function, parameters per program); mutual recursion probed.
- Tests: `git diff main -- packages/front/test` removes one import line only (replaced by a wider import); no T-P0-33/38/39/47 test changed.
- Gates on the rebased branch: `pnpm check` → exit 0 (153 s, vitest 3063 passed; load 4–7); `pnpm tsc -p packages/tsconfig.json` → 0; `check-plan` → 210 valid (stacking overlap warnings only); `gen-tsir-goldens --check` ×2 → 48 byte-identical; `gen-corpus-lean --check` ×2 → 97 byte-identical; census → 90 functions, 0 violations, 0 backward (goldens: 0 functions with a non-empty `mutatesParams`, unchanged).
- Decision: approved, merged fast-forward.
