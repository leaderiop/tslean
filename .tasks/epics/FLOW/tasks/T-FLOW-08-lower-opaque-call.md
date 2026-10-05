---
id: T-FLOW-08
title: "lowerOpaqueCall: the one constructor of opaque call nodes always runs the resolved-signature relation"
phase: FLOW
lane: front
status: claimed
owner: claude-impl-FLOW08
claimed_at: 2026-10-05T04:13:27Z
size: S
priority: normal
depends_on: [T-CHK-05]
human_gate: null
touches:
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/gen.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/test/opaque-call-guard.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02, D-10]
findings: [C01.8]
fulfils: []
relates: []
---

# T-FLOW-08 — lowerOpaqueCall: the one constructor of opaque call nodes always runs the resolved-signature relation

## Goal
Every library `libCall`, `extCall` and `new`, and every lowered Effect adapter call, is built by `lowerOpaqueCall`, which always runs the relation. The two hand-wired calls in `lower/expr.ts` go, and a source guard proves that no other file builds those node literals.

## Why
A library, external or adapter callee's parameters are not in TSIR. Only the checker's resolved signature knows them (ADR-EL-003), so the non-record relation for their arguments runs at lowering: `libraryCallFlowRefusal`, `lower/call-flows.ts:278`. But it is wired into `lowerCall` by hand, at two sites (C01.8):
- `lower/expr.ts:411`, after `lowerEffectCall`;
- `lower/expr.ts:439-442`, before the `new` / `lib` / `package` construction.

A new lowering path that builds a `libCall` or `extCall` can skip it, and T-P3-15's first review found exactly that class of miss (library, external and adapter arguments). There are eight other construction sites:
- `lower/expr.ts:449` (Map/Set constructors), `:497`, `:510`, `:514`;
- `lower/gen.ts:75`;
- `adapters/effect.ts:734, 822, 853, 942`.

D-02 Decision 7 makes one constructor the only way to build these nodes, so the relation cannot be bypassed.

## Findings addressed
- **C01.8**, fully. The relation runs by construction at every opaque call, and a source guard forbids building the node elsewhere.

## Decision
- **D-02 Decision 7:**
  - every `libCall`, `extCall` and `new` whose callee origin is `lib` or `package`, and every Effect adapter call that lowers, is built by a single function in `lower/call-flows.ts`, `lowerOpaqueCall(ctx, node, …)`;
  - it always runs the resolved-signature relation before it returns a node;
  - the two hand-wired calls in `lower/expr.ts` go;
  - the relation keeps its current coverage: unions, iterable-likes, strings, Maps, array-likes, tuple elements, call signatures, index signatures.
- **D-02 FLOW-08 row:** "a test that every construction path goes through it (source guard: `k: "libCall"` / `k: "extCall"` object literals appear only in `call-flows.ts`)".
- **D-10 §7:**
  - `lower/call-flows.ts` order: SRC-02 → CHK-02 → CHK-04 → **FLOW-08** → FLOW-11;
  - `lower/expr.ts`: BUG-05 → CHK-04 → **FLOW-08** → BLT-03 → BLT-05 → BLT-06 → BLT-08;
  - `adapters/effect.ts`: CHK-05 → **FLOW-08** → BLT-03.

  So this task builds on the adapter-migrated `call-flows.ts` (no raw checker, `mapTypeDetached` instead of `withScratch`).

## Read first
- `packages/front/src/lower/call-flows.ts`, as migrated by T-CHK-02 and T-CHK-04: `libraryCallFlowRefusal` and its relation helpers.
- `packages/front/src/lower/expr.ts`:
  - `lowerCall`, ~395–520 on `main` @ 87316129: the adapter branch at 411, the relation at 439–442, the Map/Set `new` at 444–456, the `libCall` at 497 and the `extCall`s at 510/514;
  - `lowerEffectCall`'s call site.
- `packages/front/src/lower/gen.ts:55-90`: the block-owner (`Effect.gen`) `libCall`. It has a source call node, and its argument is the program's own generator function.
- `packages/front/src/adapters/effect.ts`:
  - `portRead` (~725–740) is synthesized for `yield* Tag` and has **no source call arguments**;
  - 822, 853 and 942 are adapter calls with source arguments.
- `packages/front/src/lower/context.ts`: `refuseExpr`, `freshAssumption`, `LowerContext`.
- `packages/tsir/test/walk-guard.test.ts`: the source-scan helpers to copy for the guard.

## Deliverables
- **`packages/front/src/lower/call-flows.ts`:** `lowerOpaqueCall` (Interface).
  - `libraryCallFlowRefusal` becomes a private helper used only by it.
  - For a synthesized node (no source call, no source arguments: `portRead`), the constructor takes the explicit `{ synthesized: "<reason>" }` form. The relation is vacuous there, since there is no argument, and the reason is recorded in the call.
- **`packages/front/src/lower/expr.ts`:** every `libCall`/`extCall`/library-`new` literal is replaced by `lowerOpaqueCall`, and the hand-wired relation calls at 411 and 439–442 are removed.
- **`packages/front/src/lower/gen.ts`:** the block-owner `libCall` is built by `lowerOpaqueCall` with its source call node.
- **`packages/front/src/adapters/effect.ts`:**
  - the four literals are built by `lowerOpaqueCall`: `portRead` with `{ synthesized: "yield* Tag port read" }`, the others with their source call node;
  - `lowerEffectCall` returns what `lowerOpaqueCall` returns, and `expr.ts` stops wrapping it.
- **`packages/front/test/opaque-call-guard.test.ts`** (new):
  - **(a) Source guard.** Over `packages/front/src/**/*.ts` with comments blanked, the object-literal openings `k: "libCall"` and `k: "extCall"` occur only in `lower/call-flows.ts`. Type positions such as `Extract<TsirExpr, { k: "libCall" | "extCall" }>` are not constructions: the regex matches the value form `{ k: "libCall",`, not `{ k: "libCall" |`.
  - **(b) Behaviour.**
    - The T-P3-15 probes that go through each path are still refused with a located TSL-E305: the library method, the library `new` (`new Map<string, Len>(m)`), the external, and the adapter call (`fixtures/ownership-exact/effect/`).
    - A synthesized `portRead` node carries no relation finding.
  - **(c) Non-vacuity.** The detector flags a synthetic source with a second construction.

## Interface
```ts
// packages/front/src/lower/call-flows.ts
export type OpaqueCallSite =
  | { readonly call: Node }                         // a CallExpression / NewExpression / adapter call node with source arguments
  | { readonly synthesized: string }                // no source call (yield* Tag): the relation is vacuous; the reason is required
export type OpaqueCallNode =
  | Omit<Extract<TsirExpr, { k: "libCall" }>, "span">
  | Omit<Extract<TsirExpr, { k: "extCall" }>, "span">
/** The only constructor of `libCall` / `extCall` nodes. Runs the non-record relation between every source argument
 *  and the checker-resolved parameter type; returns the node (with its span) or a located TSL-E305 refusal. */
export function lowerOpaqueCall(ctx: LowerContext, site: OpaqueCallSite, node: OpaqueCallNode, at: Node, describe: string): Lowered
```
- **Invariant:** no `libCall`/`extCall` node is created anywhere else in `packages/front/src`.
- **Error mode:** the relation's finding is returned as the refusal. It is never thrown and never ignored.

## Instructions
1. **Check prerequisites.** Check that T-CHK-05 is `done`, and therefore T-CHK-04 and T-CHK-02: `call-flows.ts` is on the adapter and `withScratch` is gone. Re-read `lowerCall` as merged, since line numbers moved.
2. **Write `lowerOpaqueCall`** around the existing relation. Keep the relation's messages byte-identical (goldens and tests match them).
3. **Replace the constructions one path at a time.** Run `pnpm vitest run packages/front/test/ownership-exact.test.ts packages/front/test/adapter-effect.test.ts` after each. Order:
   1. `expr.ts:497`, `510`, `514`;
   2. the Map/Set `new` at `449`;
   3. `gen.ts:75`;
   4. `effect.ts`;
   5. last, remove the two hand-wired calls.
4. **Write `opaque-call-guard.test.ts`** (a)–(c), red first. Before step 3 completes, the guard must list the remaining literal sites; record that output in the handoff.
5. **Gates:**
   - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check`, expected byte-identical: the relation now also runs on `gen.ts`'s block owner and on adapter paths where it may not have run before. Any new refusal is either a real flow (justify it with a Node witness) or a relation bug (fix it).
   - `pnpm check`.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/front/test/opaque-call-guard.test.ts`.
- **Deleted:** none. The relation's behavioural tests (T-P3-15 probes in `ownership-exact.test.ts`, and `call-flows.test.ts` from T-CHK-04) stay.
- **Kept unchanged (regression guards):**
  - `packages/front/test/ownership-exact.test.ts` (the library, external and adapter probes);
  - `packages/front/test/call-flows.test.ts` (T-CHK-04);
  - `packages/front/test/adapter-effect.test.ts`.

## Acceptance criteria
- [ ] Single constructor — `pnpm vitest run packages/front/test/opaque-call-guard.test.ts` → all pass, and its non-vacuity case flags a synthetic second construction
- [ ] No hand wiring — `rg -n "libraryCallFlowRefusal" packages/front/src` → only its definition and its call inside `lowerOpaqueCall`
- [ ] Probes unchanged — `pnpm vitest run packages/front/test/ownership-exact.test.ts packages/front/test/adapter-effect.test.ts packages/front/test/call-flows.test.ts` → all pass
- [ ] Goldens — `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → byte-identical, or each change justified with a Node witness
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

## Pitfalls
- **Block owner (`Effect.gen`).** Its argument is a lowered generator of the program. The relation runs on it for uniformity, and must accept it: the generator function's type against `Effect.gen`'s parameter is not a non-record-into-record flow. If the relation reports something there, it is a relation bug; fix it, do not bypass.
- **`portRead` has no source arguments.** Use the `synthesized` form, never a dummy node.
- **Later tasks must keep using the constructor.**
  - T-BLT-03 (lowering from the catalogue) and T-BLT-06 (`libCall.form`, `tsir/0.3`) edit these same paths after this task. `lowerOpaqueCall`'s `node` parameter must accept the new `form` field when T-BLT-06 adds it: the `Omit<…, "span">` type follows the schema automatically.
  - The guard stops them from reintroducing a literal.
- **Messages are golden.** The relation's message text appears in goldens and tests. Moving code must not change it.

## Out of scope
- Making the relation total, so that no residual parameter goes unrelated: T-FLOW-11.
- Library argument sites in TSIR (exactness and translator): T-FLOW-04, T-FLOW-06.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
