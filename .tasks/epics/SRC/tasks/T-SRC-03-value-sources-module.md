---
id: T-SRC-03
title: "value-sources.ts: one module decides which children become an expression's value"
phase: SRC
lane: front
status: done
owner: claude-impl-src03
claimed_at: 2026-10-04T06:32Z
size: M
priority: normal
depends_on: [T-SRC-02]
human_gate: null
touches:
  - "packages/front/src/value-sources.ts"
  - "packages/front/src/effects.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/test/value-sources.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09, D-10]
findings: [C11.1]
fulfils: []
relates: []
---

# T-SRC-03 — value-sources.ts: one module decides which children become an expression's value

## Goal
`packages/front/src/value-sources.ts` answers, for any TSIR expression, how its value relates to its operands' values. It gives the one-level `valueShape` (exhaustive over the 22 `TsirExpr["k"]`, so a new kind fails to compile) and four derived queries: `valueRoots`, `isFreshStorage`, `isUniquelyOwned`, `identitySources`. It is also the single reader of built-in result facts.

The two complete helpers move onto it, **behaviour-preserving**:
- `effects.ts#valueFlow` becomes the `valueRoots` projection;
- `local.ts#contentsOf`/`holdsSharedValue` become the `valueRoots` projection;
- `local.ts#resultSharesReceiverSlots`/`liveViewRoot` become `view` and `is` sources.

TSIR goldens, the Lean corpus and the census stay byte-identical. The freshness predicates (`isAllocation`, `isFreshTemporary`, `isFreshAllocation`) are **not** migrated here: that widens acceptance and is T-SRC-04.

## Why
- **C11.1:** seven places decide "which operand does this value come from", each differently:
  - `local.ts:142` `isAllocation`, `:285` `contentsOf`, `:563` `scanExpr`;
  - `receiver-mutation.ts:48` `isFreshTemporary`;
  - `params.ts:94` `isFreshAllocation`;
  - `exact.ts:291` `flowExact`;
  - `effects.ts:110` `valueFlow`.
  
  Reviewers kept finding positions one analysis missed and another saw; 55baac12 added live views and "a fresh literal holding a shared value" to `local.ts` and `params.ts` only.
- D-09 SRC Option X: one module owns the concept. Intentional differences become **named properties of a source** (`retyped`, `view`, `is`) instead of accidental `case` lists.
- T-FLOW-10 rewrites `flowExact` on `identitySources`, and T-BLT-02 swaps this module's single fact reader to the catalogue. Both depend on this task.

## Findings addressed
- **C11.1:** the shared module and the two migrations that preserve behaviour. The freshness predicates and `scanExpr`'s value cases are T-SRC-04, and `flowExact` is T-FLOW-10; together they close C11.1.

## Decision
- **D-09 "SRC: value sources":** the `ValueSource`/`ValueShape`/`ValueRoots` interface and the five functions. Built-in facts are read by exactly one internal function; D-03's rows replace it later (T-BLT-02).
- **D-09 "Consequences" SRC-02** (final id T-SRC-03, D-10 §12): the migrations and the table-driven tests. It is byte-identical.
- **D-10 §7:** on `ownership/local.ts` and `effects.ts` this task follows T-SRC-02 and precedes T-BLT-02.

## Read first
- `.tasks/decisions/D-09-checker-adapter-and-value-sources.md`, "SRC — Option X" and "SRC: value sources" in the Interface sketch.
- `packages/front/src/effects.ts:79-161`: the `Flow` lattice (`same`/`part`/`holds`), `valueFlow`, `join`, `operandFlows`. It is the most complete of the seven.
- `packages/front/src/ownership/local.ts`:
  - `159-181`: `LIVE_VIEW_OWNERS`, `LIVE_VIEW_MEMBERS`, `liveViewRoot`, `resultSharesReceiverSlots`;
  - `258-323`: `Contents`, `joinContents`, `contentsOf`, `holdsSharedValue`;
  - the callers at `611`, `715-737`, `767`, `778`, `829`, `840`, `856`.
- `packages/front/src/mutating-members.ts`: `returnsFreshContainer`, `mutatingMemberOf` (`returnsOperand`, `operand`), `parseBuiltinMember`. Today these are the built-in facts.
- `packages/tsir/src/walk.ts` (T-FLOW-01): `exprParts`. `packages/tsir/test/support/positions.ts` (T-FLOW-01): the position tables `exprCases` etc.
- Commit 55baac12: the live-view and "fresh literal holding a shared value" review fixes.
- Line numbers are on `main` @ 87316129. T-FLOW-01 and T-SRC-02 edited these files first, so re-locate by name.

## Deliverables
- **`packages/front/src/value-sources.ts` (new):**
  - the Interface below;
  - one private fact reader, `resultRelation(model)`;
  - a `switch` over `expr.k` with a `never` default.
- **`packages/front/src/effects.ts`:**
  - `valueFlow` and its helpers (`EMPTY`, `NONE`, `join`, `rootsOf`, `operandFlows`) are deleted, along with the `Flow` type they compute;
  - `paramMutationFacts` reads `valueRoots` through a two-line projection (`same`, `part ∪ view`, `held`);
  - `PRIMITIVE_*` is already gone (T-SRC-02).
- **`packages/front/src/ownership/local.ts`:**
  - `contentsOf`, `joinContents`, `NO_CONTENTS`, `liveViewRoot`, `resultSharesReceiverSlots`, `LIVE_VIEW_OWNERS` and `LIVE_VIEW_MEMBERS` are deleted;
  - the `Contents` projection (`locals`, `unknown`) is computed from `valueRoots`;
  - `holdsSharedValue` stays exported with the same signature (`params.ts` imports it until T-SRC-04), implemented on `valueRoots`.
- **`packages/front/test/value-sources.test.ts` (new):** see "Tests replaced".

## Interface
```ts
// packages/front/src/value-sources.ts
import type { LocalId, TsirExpr } from "@ts-lean/tsir"

export type ValueSource =
  | { readonly k: "is"; readonly of: TsirExpr; readonly retyped: boolean } // cond arms, logic operands; assumeCast (retyped: true); valueOf / returns-operand mutators (retyped: false)
  | { readonly k: "part"; readonly of: TsirExpr }                         // field/index reads; a non-fresh library or user call result may be part of any operand
  | { readonly k: "view"; readonly of: TsirExpr }                         // live values/keys/entries iterator: shares the operand's storage
  | { readonly k: "held"; readonly of: TsirExpr }                         // fresh storage holding the operand's value
  | { readonly k: "local"; readonly local: LocalId }                      // leaf: a local's value
  | { readonly k: "captured"; readonly local: LocalId }                   // a lambda's capture
  | { readonly k: "opaque" }                                              // unknown origin

export interface ValueShape {
  readonly primitive: boolean   // static type is primitive (PRIMITIVE_KINDS): carries no reference, sources = []
  readonly allocates: boolean   // this node itself creates new top-level storage
  readonly sources: readonly ValueSource[]
}
export function valueShape(expr: TsirExpr): ValueShape            // one level, exhaustive over TsirExpr["k"]

export interface ValueRoots {                                     // transitive
  readonly same: ReadonlySet<LocalId>
  readonly part: ReadonlySet<LocalId>
  readonly view: ReadonlySet<LocalId>
  readonly held: ReadonlySet<LocalId>
  readonly opaque: boolean
}
export function valueRoots(expr: TsirExpr): ValueRoots
export function isFreshStorage(expr: TsirExpr): boolean           // allocates, or every "is" source (casts included) is fresh
export function isUniquelyOwned(expr: TsirExpr): boolean          // isFreshStorage && valueRoots(expr) has no held local and no opaque
export function identitySources(expr: TsirExpr, options: { readonly acrossRetyping: boolean }): readonly TsirExpr[]
//   the leaf expressions whose value `expr` evaluates to, following "is" sources; stops at a retyped one unless acrossRetyping
```

**The one-level table.** This is binding. `op*` means every direct non-primitive `TsirExpr` operand from `exprParts`; for `object`, `spreadUpdate`, `spreadMerge` and `array`, that is the field, source and item values.

| `k` | allocates | sources |
|---|---|---|
| any expression whose static type is primitive | false | `[]` (`primitive: true`) |
| `lit`, `num`, `strConcat`, `eq`, `not`, `typeTest` | false | `[]` |
| `libConst` | false | `opaque` |
| `var` with an `l:` ref | false | `local` |
| `var` with a `v:` ref, `fn`-typed | false | `[]` (a function is not storage) |
| `var` with a `v:` ref, otherwise | false | `opaque` |
| `field` | false | `part(obj)` |
| `index` | false | `part(arr)` |
| `call` (user) | false | `part(op*)`, `opaque` |
| `yieldStar` | false | `part(arg)`, `opaque` |
| `logic` | false | `is(l)`, `is(r)` |
| `cond` | false | `is(then)`, `is(else)` |
| `assumeCast` | false | `is(arg, retyped: true)` |
| `object`, `spreadUpdate`, `spreadMerge`, `array` | true | `held(op*)` |
| `lambda` | true | `captured(c)` for each capture |
| `libCall` / `extCall`, relation `fresh` (a constructor, or `returnsFreshContainer`) | true | `held(op*)` |
| `libCall` / `extCall`, relation `operand` (a `returnsOperand` mutator, or `valueOf` on the receiver) | false | `is(<operand>)`, `part(other op*)` |
| `libCall` / `extCall`, relation `view` (a live `values`/`keys`/`entries` on Array, Map, Set and their Readonly owners) | false | `view(receiver)`, `part(args*)` |
| `libCall` / `extCall`, otherwise | false | `part(op*)`, `opaque` |

`resultRelation(model)` is the **only** code in `value-sources.ts` that reads built-in facts. It uses `mutating-members.ts` (`returnsFreshContainer`, `mutatingMemberOf(id)?.returnsOperand`/`.operand`, `parseBuiltinMember`), the `#constructor` suffix, and the live-view owner/member sets moved here from `local.ts`. T-BLT-02 replaces its body with the catalogue row's `result` relation and must leave this task's tests green unchanged.

## Instructions
1. Write `value-sources.ts` with the table above.
   - `valueShape` is a `switch (expr.k)` with a final `default: { const unreachable: never = expr; … }`.
   - The primitive test uses `isPrimitiveType(expr.type)` from `@ts-lean/tsir`, without `throughOption`: the reading of the removed `PRIMITIVE_*` sets.
   - `valueRoots` folds `valueShape` transitively:
     - `local` → `same`;
     - `is` of a `same`-producing child keeps the child's roots in the same classes;
     - `part` moves every root of the child into `part`;
     - `view` moves the child's roots into `view`;
     - `held` moves them into `held`;
     - `captured` → `held`;
     - `opaque` sets `opaque`.
   - `isFreshStorage`: `allocates`, or `sources` is non-empty and every source is an `is` source (retyped or not) whose target `isFreshStorage`.
   - `identitySources` follows `is` sources: it stops at a `retyped` one unless `acrossRetyping`, and returns the leaves.
2. **Write a throwaway parity probe before deleting anything.** A script in `$TMPDIR` (never committed) runs the OLD helpers and the NEW projections over every expression of every golden (`fixtures/golden/tsir/*.tsir.json`) and over every probe placement of `packages/tsir/test/support/positions.ts`. It compares:
   - effects projection: `valueFlow(e)` vs `{ same, part: part ∪ view, holds: held }` of `valueRoots(e)`;
   - local projection: `contentsOf(e)` vs `{ locals: same ∪ part ∪ view ∪ held, unknown: opaque }`.
   
   Record every divergence in the handoff. Divergences the table predicts, all of which only *narrow* what the new relation includes:
   - `contentsOf` also counts a `cond` test and a `spreadMerge` `when` test as contents;
   - `contentsOf` marks a live-view result `unknown`.
   
   For each divergence, keep the OLD answer in the consumer's projection, as one explicitly named, commented conservative clause (`// kept conservative until T-SRC-04 (probe first)`), so behaviour stays byte-identical here. A divergence where the new projection is *wider* than the old one is a bug in `value-sources.ts`: fix it.
3. Migrate `effects.ts`:
   - `paramMutationFacts` (the `bind(statement.id, valueFlow(statement.init))` site and every other `valueFlow` use) reads the `valueRoots` projection;
   - delete `valueFlow` and its helpers;
   - `isFreshTemporary` stays imported (T-SRC-04 replaces it).
4. Migrate `local.ts`:
   - `contentsOf` → projection;
   - `holdsSharedValue` on the projection (same export);
   - `liveViewRoot` → the root of the `view` source whose `of` is place-shaped (`field`/`index`/`var` chain);
   - `resultSharesReceiverSlots` → the shape has a `view` source, or an `is` source whose `of` is the receiver and which is not a `returnsOperand` mutator (the `valueOf` case).
   
   Delete the old functions and `LIVE_VIEW_*`.
5. Write `packages/front/test/value-sources.test.ts` (next section). Run the byte-identity checks and `pnpm check`. Delete the throwaway probe and hand off.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/front/test/value-sources.test.ts`.
  - **Exhaustiveness:** a table typed `{ readonly [K in TsirExpr["k"]]: readonly Case[] }`, so a new kind fails to compile. Each kind has at least one case asserting `valueShape` (allocates, sources) and `valueRoots`, with synthetic TSIR built from `packages/tsir/test/support/positions.ts` helpers (`meta`, `lit`, `local`).
  - **Library relations:** `libCall` and `extCall` cases for each relation: `new Map()` (fresh), `xs.slice()` (fresh container), `arr.sort()` (operand, receiver), `xs.values()` and `m.entries()` (view), `o.valueOf()` (operand, receiver), `xs.find(p)` (part and opaque).
  - **The 55baac12 cases, named:**
    - "a kept live view shares its receiver's storage" (`xs.values()` → `view` rooted at `xs`);
    - "a fresh literal holding a shared value is not uniquely owned" (`{ inner: a }` → `allocates`, `held` has `a`, `isUniquelyOwned` false).
  - **`identitySources`:** through `cond`/`logic`; stopping at `assumeCast` unless `acrossRetyping`.
  - **`isFreshStorage`:** `c ? [] : []` true; `c ? [] : xs` false; `([1] as number[])` true.
- **Deleted:** none. No unit test targeted `valueFlow`, `contentsOf` or `liveViewRoot` directly. Their behaviour is pinned by the analysis-outcome tests below, which stay.
- **Kept unchanged (regression guards), green with no edit:**
  - `packages/front/test/effects-trust.test.ts`, `ownership-local.test.ts`, `ownership-params.test.ts`, `receiver-mutation.test.ts`;
  - `packages/tsir/test/walk-guard.test.ts`;
  - the goldens, the corpus and the census.

## Acceptance criteria
- [ ] The module is exhaustive: `pnpm typecheck:packages` → exit 0, and adding a dummy kind to a local copy of the `TsirExpr` union fails to compile in `value-sources.ts` (checked by the `never` default; state the check in the handoff).
- [ ] `pnpm vitest run packages/front/test/value-sources.test.ts` → all pass; the table has an entry for each of the 22 kinds, and both named 55baac12 cases are present.
- [ ] Deleted: `rg -n "function (valueFlow|contentsOf|liveViewRoot|resultSharesReceiverSlots)\b|LIVE_VIEW_(OWNERS|MEMBERS)" packages/front/src` → no match.
- [ ] One built-in fact reader: `rg -n "returnsFreshContainer|mutatingMemberOf|parseBuiltinMember" packages/front/src/value-sources.ts` matches only inside `resultRelation`.
- [ ] Behaviour-preserving:
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → "goldens byte-identical";
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → "corpus files byte-identical";
  - a census run `cmp`-equal to the claim-point baseline (recipe as in T-SRC-02, Instruction 1/5; restore the tracked file afterwards).
- [ ] The parity divergences are recorded in the handoff: each is either one of the named conservative clauses or fixed.
- [ ] `pnpm vitest run packages/front/test/effects-trust.test.ts packages/front/test/ownership-local.test.ts packages/front/test/ownership-params.test.ts packages/front/test/receiver-mutation.test.ts` → all pass, with no test file edited.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **Exactness stops at a cast; aliasing and freshness look through it.** That is why `assumeCast` is `is(arg, retyped: true)`, not a missing case (D-09 Rationale; the T-P3-14 as-cast flow). `identitySources` must honour `acrossRetyping: false`.
- **A module-level `fn` value is not storage.** `contentsOf` returned `NO_CONTENTS` for it; do not make it `opaque`.
- **`valueFlow` ignores module constants** (`EMPTY`), while `contentsOf` treats them as unknown. Both readings come from one `opaque` source; the *projections* differ, not the shape.
- **Do not widen acceptance here.** Anything that would flip an outcome belongs to T-SRC-04, with probes (D-09 Open risks: "SRC-03 widening is unsound somewhere").
- T-BLT-02 will swap `resultRelation`'s body for catalogue facts. Keep every built-in lookup inside that one function, or T-BLT-02 must hunt for it.

## Out of scope
- `isAllocation`/`isFreshTemporary`/`isFreshAllocation` and `scanExpr`'s value cases: T-SRC-04.
- `flowExact` on `identitySources`: T-FLOW-10.
- The catalogue-backed fact reader: T-BLT-02.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T06:50Z · claude-impl-src03 · claimed → review
- Did:
  - `packages/front/src/value-sources.ts` (new): `valueShape` (exhaustive `switch` over the 22 kinds, `never` default), `valueRoots`, `isFreshStorage`, `isUniquelyOwned`, `identitySources`, and the one private fact reader `resultRelation` (`fresh | operand | view | other`). `mutating-members.ts` is imported as the namespace `builtins`, so the three fact names appear only inside `resultRelation`.
  - `effects.ts`: `valueFlow`, `Flow`, `EMPTY`, `join`, `operandFlows` deleted. `flowOf` projects `valueRoots` onto `{ same, part ∪ view, holds = held }` (see the conservative clause below).
  - `ownership/local.ts`: `contentsOf` (now `valueContents`), `liveViewRoot` (now `liveViewedLocal`, the root of the `view` source), `resultSharesReceiverSlots` (now `sharesReceiverSlots`: a `view` source, or an `is` source that is the receiver and not a returns-operand mutator), `LIVE_VIEW_*` (moved to `value-sources.ts` as `VIEW_OWNERS`/`VIEW_MEMBERS`) deleted. `holdsSharedValue` keeps its export and signature.
  - `packages/front/test/value-sources.test.ts` (new, 75 tests): a table typed `{ [K in TsirExpr["k"]]: readonly Case[] }` (all 22 kinds, 41 cases), every library relation, the two named 55baac12 cases, transitive-fold checks, `isFreshStorage`/`isUniquelyOwned`, `identitySources`.
- Parity probe (throwaway, deleted; copy of the OLD `valueFlow`/`contentsOf` vs the NEW code): all 1439 expressions of the 48 TSIR goldens plus 20 537 synthetic expressions (the `positions.ts` `exprCases` and `moreExprPositions` wrappers, two levels deep, over local/module/lambda/library-call leaves, plus explicit non-primitive `cond` test, `index` key and `when` test cases). Result: the consumer projections (WITH the clauses below) equal the old answers on every one: 0 divergences. The RAW projections (no clauses) diverge only where the table predicts, and only by narrowing:
  1. `contentsOf` counted a non-primitive `cond` test and `index` key as contents; the relation does not make them sources.
  2. `contentsOf` marked a returned-operand result (`xs.sort()`, `o.valueOf()`, `Object.assign(a, b)`) and a live view (`xs.values()`, `m.entries()`) `unknown`; the relation does not set `opaque`. One golden expression hits this: `[...new Set([...a, ...b])].sort()` in `apps/visible-fields`.
  3. `valueFlow` read a returned-operand result as `part` of every operand; the relation keeps the operand's class (`same`, or `held` for a fresh operand). Same golden expression.
  No divergence was WIDER than the old answer.
- Conservative clauses kept, each named and commented `kept conservative until T-SRC-04 (probe first)` (T-SRC-04's goal already removes them):
  - `local.ts#keptConservativeContents`: clause 1 (operand children that are not sources of the value) and clause 2 (`unknown` for a returned-operand or live-view call).
  - `effects.ts#flowOf`: clause 3 (an `is`-chain terminal that is a returned-operand call is read as `part` of the roots of every operand).
- One deviation from the table, to keep `holdsSharedValue`/`valueFlow` parity: a `spreadMerge` `when` test is a `held` operand (the table says "field, source and item values"; the first sentence, "every direct non-primitive operand from `exprParts`", includes it, and both OLD helpers counted it). `value-sources.test.ts` pins it (`held(l:t)`); T-SRC-04 may narrow it with probes.
- Acceptance:
  - exhaustive: `pnpm typecheck:packages` → exit 0. Added `| ({ readonly k: "dummyKind" } & ExprMeta)` to the `TsirExpr` union in `schema.ts` (reverted): `value-sources.ts(175)` fails with "not assignable to parameter of type 'never'" (the `default: assertNever(expr)`), and the test's `table` fails with "Property 'dummyKind' is missing".
  - `pnpm vitest run packages/front/test/value-sources.test.ts` → 75 passed; 22 kinds present, both 55baac12 cases ("a kept live view shares its receiver's storage", "a fresh literal holding a shared value is not uniquely owned") present.
  - deleted: `rg -n "function (valueFlow|contentsOf|liveViewRoot|resultSharesReceiverSlots)\b|LIVE_VIEW_(OWNERS|MEMBERS)" packages/front/src` → no match (exit 1). The sets in `value-sources.ts` are named `VIEW_OWNERS`/`VIEW_MEMBERS` for this reason.
  - one reader: `rg -n "returnsFreshContainer|mutatingMemberOf|parseBuiltinMember" packages/front/src/value-sources.ts` → lines 57 and 58, both inside `resultRelation`.
  - `gen-tsir-goldens.mjs --check` → "48 goldens byte-identical"; `gen-corpus-lean.mjs --check` → "129 corpus files byte-identical"; census: baseline from this branch before any edit vs after, qadi at `../qadi` → `cmp` exit 0; `.reports/tsl/census/qadi.json` restored with `git checkout --`.
  - the regression files `effects-trust`, `ownership-local`, `ownership-params`, `receiver-mutation`, `walk-guard` (+ the new file) → 6 files, 2469 passed, none edited.
  - `pnpm check` in the worktree: only failure is the known baseline `tests/differential/evaluate-decision.differential.test.ts` (3 tests, `../qadi` has effect@4.0.0): 188 files passed, 4814 tests passed, 3 failed. The chain stops at vitest, so the later `scripts/check-steps/49-82` ran individually: all OK after fixing one gate failure `pnpm check` would have hit later: `70-front-hygiene` rejected the helper name `allOf` ("corpus-specific function name"), renamed `everyRoot`; re-run `check-front-hygiene.mjs` → "front hygiene: ok".
  - `node .tasks/tracker.mjs` → valid (82 tasks); TRACKER is regenerated on `main` at merge.
- Evidence: commits on `tsl/T-SRC-03-value-sources-module`; logs under the session scratchpad (`src03-*.log`, `zz-probe-src03.test.ts.txt` is the probe).
- Deviations: (1) the `when`-test `held` operand above. (2) `isFreshStorage` uses only the `is` sources ("every `is` source is fresh", the Interface comment), not "every source is `is`" (Instruction 1): a returned-operand call keeps `part` sources for its other operands (`[…].sort(cmp)`), which must not make the operand less fresh, and `isFreshTemporary`/`chainsFresh` already ignores the arguments. (3) `identitySources` returns the cast node itself as the leaf when it stops at a retyped source. (4) Renamed functions: `valueContents`, `liveViewedLocal`, `sharesReceiverSlots` (the deleted names are acceptance-checked). (5) The claim waited ~25 min behind a lock held since 08:08:59 by another agent's command; I never removed any lock.
- Open: none new. T-SRC-04 (already planned) removes the three conservative clauses and the `when` held operand, each with a probe; T-FLOW-10 uses `identitySources`; T-BLT-02 replaces the body of `resultRelation`.
- Next: reviewer: regenerate `.tasks/TRACKER.md` on `main` at merge; re-run goldens → corpus → digest generators after rebasing (expected no change).

### 2026-10-04T09:40Z · claude-reviewer-src03 · review → done
- Verdict: APPROVED, merged ff-only (rebased three times onto moving main; last base bffc633b).
- Parity probe (independent, throwaway, deleted): OLD `valueFlow` and `contentsOf` copied from `main` vs the branch's consumer functions (`flowOf`, `valueContents`) over every expression of the 48 goldens plus 24k synthetic ones (`positions.ts` wrappers two levels deep, library calls for sort/values/entries/keys/valueOf/slice/constructor/push/assign/set/find/concat/reverse/fill/copyWithin as both libCall and extCall, non-primitive `cond` test, `index` key, `when` test, casts). Effective divergences: 0 of 24 638. Raw projections (no clauses) differ on 3 814 (flow) / 4 867 (contents) expressions, and for every one the new locals are a subset of the old ones and `opaque` is never set where the old `unknown` was false (wider count 0 for both): narrowing only, hidden behind `keptConservativeContents` / `flowOf`. First probe run showed 2 112 flow divergences that were my synthetic error (a `num`/`strConcat`/`eq`/`not`/`typeTest` node typed non-primitive, which lowering never produces; the table gives them `[]` by design); retyping them removed all.
- Exhaustiveness: added `{ k: "dummyKind" }` to the `TsirExpr` union (reverted): `value-sources.ts(175)` "not assignable to never", `value-sources.test.ts` table "Property 'dummyKind' is missing" (plus walk.ts, positions.ts, translate).
- Deviations judged: (1) `when` test as `held`: acceptable, parity with both OLD helpers, pinned by a test, T-SRC-04 narrows with probes. (2) `isFreshStorage` over `is` sources only: matches the Interface comment, and `isFreshTemporary` already ignored arguments; acceptable. (3) `identitySources` returns the cast node as the leaf when it stops: acceptable and what exactness needs. (4) renames: acceptable, acceptance-checked names are gone (`rg` exit 1); built-in fact names appear only at value-sources.ts:57-58 inside `resultRelation`. Regression-guard test files: `git diff main...HEAD -- packages/front/test` is only the new file.
- Finding for T-SRC-04 (not a T-SRC-03 defect; no consumer of `isUniquelyOwned` exists yet, and the Interface text is followed literally): `isUniquelyOwned(new Map().set(k, a))` and `[].fill(a)` are true although the container holds `a`, because the other operands of a returns-operand call are `part` sources and `isUniquelyOwned` only checks `held`/`opaque`. Added to T-SRC-04 Pitfalls with negative controls.
- Commands (worktree, final base): `pnpm typecheck:packages` ok; `gen-tsir-goldens --check` 48 byte-identical; `gen-corpus-lean --check` 129 byte-identical; census vs clean main worktree @3f2a1403 `cmp` exit 0 (qadi.json restored); six regression/new files 2567 passed; full `pnpm vitest run` (pre-final-rebase): 191 files passed, only the known 3 `evaluate-decision.differential` failures; after the last rebases front+tsir+cli 4274 passed, translate+tests 941 passed; `scripts/check-steps/49-82` individually all rc=0 (incl. 70-front-hygiene); `node scripts/check-plan.mjs` valid. `pnpm check` itself times out at 590 s on this machine in vitest, so the stages were run separately.
