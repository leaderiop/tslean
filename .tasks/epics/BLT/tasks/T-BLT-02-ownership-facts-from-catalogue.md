---
id: T-BLT-02
title: "Ownership facts from the catalogue: mutating-members.ts and the local fact tables are deleted"
phase: BLT
lane: front
status: done
owner: claude-impl-blt02
claimed_at: 2026-10-04T15:52Z
size: L
priority: normal
depends_on: [T-BLT-01, T-BLT-04, T-FLOW-10, T-SRC-03]
human_gate: null
touches:
  - "packages/front/src/effects.ts"
  - "packages/front/src/throws.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/ownership/params.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/integrate.ts"
  - "packages/front/src/mutating-members.ts"
  - "packages/front/src/value-sources.ts"
  - "packages/front/test/mutating-members.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "packages/front/test/throws.test.ts"
  - "packages/front/test/builtins-parity.test.ts"
  - "packages/front/test/library-callback-facts.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/support/writers.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/**"
  - "packages/tsir/test/builtins-catalogue.test.ts"
  - "packages/tsir/test/builtins-forms.test.ts"
  - "packages/front/test/builtins-lib.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03, D-09, D-10]
findings: [C03.1, C03.4]
fulfils: []
relates: []
---

# T-BLT-02 — Ownership facts from the catalogue: mutating-members.ts and the local fact tables are deleted

## Goal
Every ownership consumer, and the one built-in fact reader in `value-sources.ts`, reads `builtinRow(ref).facts` / `builtinCallOf(expr)` from `@ts-lean/tsir/builtins`. The consumers are `effects.ts`, `throws.ts`, `receiver-mutation.ts`, `local.ts`, `params.ts`, `exact.ts` and `integrate.ts`.

The following are deleted:
- `mutating-members.ts`;
- the local fact tables 8–14, 16 and 17;
- the owner-blind callback matching in `exact.ts`'s interim library provider.

TSIR goldens and the Lean corpus are byte-identical.

## Why
The ownership passes decide what is sound to translate. Today each pass carries its own copy of the built-in facts, and each keys them by a hand-parsed member name (C03.1, C03.2). `ELEMENT_CALLBACKS`/`FOLD_CALLBACKS` ignore the owner (C03.4), so a `Map#forEach` callback is related as if it were `Array#forEach`: element, index, array instead of value, key, map. T-BLT-01 made the catalogue exist and proved it agrees. This task makes it the only source for ownership, so a fact is fixed once for every pass.

## Findings addressed
- **C03.1 (part):**
  - tables 6–14, 16 and 17 are deleted:
    - `MUTATING_MEMBERS` and `FRESH_RESULTS`;
    - `SLOT_DUPLICATING`, `LIVE_VIEW_*`, `NON_RETAINING_*`;
    - `THROWING_READS`, `NEEDS_INITIAL`, `ELEMENT_TO_STRING`;
    - `ELEMENT_CALLBACKS`/`FOLD_CALLBACKS`, `MEMBERSHIP`.
  - The rest is closed elsewhere:
    - table 15 (`OWN_KEY_READERS`) and table 18: T-BLT-05;
    - tables 1 and 5 and the shape functions: T-BLT-03;
    - tables 20–26: T-BLT-07;
    - table 19: T-FLOW-11.
- **C03.4 (full):** the interim `LibraryFlowFacts` provider that T-FLOW-04 kept in `exact.ts` reads `facts.callbacks` per owner. The owner-blind name sets are deleted.

## Decision
- **D-03 §7:** "Every ownership consumer reads `builtinRow(ref).facts`: `effects.ts`, `throws.ts`, `receiver-mutation.ts`, `local.ts`, `params.ts`, `exact.ts` (`reflectiveReads` and the callback facts in `libraryFlows`) and `integrate.ts`. `mutating-members.ts` and the local tables 8–17 are deleted."
  - D-10 §12 splits D-03's BLT-02: this task covers the ownership facts; lowering is T-BLT-03.
  - `reflectiveReads` is T-BLT-05 (D-10 §3).
- **D-09 "D-03 handoff":** `value-sources.ts`'s single fact reader switches to rows. `FRESH_RESULTS` and the `LIVE_VIEW_*` sets are deleted. `value-sources.test.ts` stays green, **unchanged**.
- **D-10 §7:** the `exact.ts` order is BUG-05 → FLOW-01 → SRC-02 → FLOW-04 → FLOW-10 → **BLT-02** → BLT-05 → FLOW-06. The `local.ts`/`params.ts`/`effects.ts` orders put this task after SRC-02/SRC-03.
- **D-02:** the interim provider stays in `exact.ts` until T-FLOW-06 moves the reader to `packages/tsir/src/builtins/flow-facts.ts`. This task only changes where it reads its facts.

## Read first
- `.tasks/decisions/D-03-builtin-rows.md` §3 and §7; `.tasks/decisions/D-09-checker-adapter-and-value-sources.md` "SRC-02", "SRC-03" and "D-03 handoff".
- **The merged state of each touched file.** SRC-02/SRC-03, FLOW-01/FLOW-04/FLOW-10 and BUG-05 moved code after 87316129, so re-locate each table by name. On 87316129:
  - `packages/front/src/mutating-members.ts` (all; `mutatingCallOf` :197, `returnsFreshContainer` :228);
  - `packages/front/src/ownership/local.ts`: 142 `isAllocation`, 151 `SLOT_DUPLICATING`, 159–181 live views and `valueOf`, 183–229 retention, 305, 606, 658, 819, 841, 961, 1190;
  - `packages/front/src/ownership/params.ts`: 209–322, `externalMayThrow` 306, `THROWING_READS` 244;
  - `packages/front/src/ownership/exact.ts`: 367 `mutatingCallOf`; the interim provider T-FLOW-04 created from `libraryFlows` (:828-870);
  - `packages/front/src/ownership/integrate.ts:101` `MEMBERSHIP`;
  - `packages/front/src/effects.ts`: 143, 276, 311;
  - `packages/front/src/throws.ts:69-90` `collectDirect`;
  - `packages/front/src/lower/receiver-mutation.ts`: 48–70, 117, 145;
  - `packages/front/src/value-sources.ts`: the single fact reader (T-SRC-03).
- `packages/tsir/src/builtins/catalogue.ts` and `forms.ts` (T-BLT-01, and T-BLT-04's fixes): `builtinCallOf`, `libCallThrows`.
- `packages/front/test/builtins-parity.test.ts`: the sections for the tables deleted here.

## Deliverables
- **Deleted:** `packages/front/src/mutating-members.ts`.
- **`value-sources.ts`:** its built-in fact reader returns the relation from `row.facts.result`: `fresh`, `operand` (incl. `valueOf`), `view` (`values`/`keys`/`entries`), `part` or `opaque`.
- **`local.ts`:**
  - `isAllocation`'s `#constructor` test becomes `ref.placement === "constructor"`;
  - writes come from `builtinCallOf(expr)` (`row.facts.writes`, operand from `written`);
  - the slot duplication is `writes.duplicatesSlots`;
  - retention is `row.facts.retainsArgs` (`externalRetainsArgs` is deleted and its callers read the fact; a non-ES id still retains).
- **`params.ts`:** `externalMayThrow` reads:
  - `row.facts.throws` (`unlessArgs`, `unlessElementsPrimitive`) for `extCall`;
  - `libCallThrows(expr, types)` for an ES `libCall`;
  - the registry entry's `throws` for a `pkg:` `libCall` (adapter rows).

  `THROWING_READS`, `NEEDS_INITIAL` and `ELEMENT_TO_STRING` are deleted.
- **`throws.ts`:** `collectDirect` takes an ES `libCall`'s named error from `libCallThrows`, and a `pkg:` model's from the registry entry. `"unknown"` merges the unknown thrown type.
- **`effects.ts`, `receiver-mutation.ts`, `exact.ts`, `integrate.ts`:** every `mutatingCallOf`/`mutatingMemberOf`/`parseBuiltinMember`/`returnsFreshContainer`/`MEMBERSHIP` use reads `builtinCallOf(expr)`, and membership reads `row.facts.membership`.
- **`exact.ts`:** the interim provider reads `row.facts.callbacks` (`FlowSource` → the type the member passes) and `row.facts.valueArgs` (the `reduce` seed and the `concat` arguments; `FlowTarget` → the declared type), both keyed by the canonical owner.
- **Tests:** see "Tests replaced".

## Interface
No new exported interface. The consumers use T-BLT-01's:
```ts
import { builtinCallOf, builtinRow, builtinRef, libCallThrows, type BuiltinFacts } from "@ts-lean/tsir/builtins"
// builtinCallOf(expr) → { ref, row, written } | undefined   (written: receiver, or args[0] of a static; null when not kept)
```
Invariant preserved: a member of an owner the catalogue does not know is judged by name: `builtinRow`'s conservative row keeps today's `ALL_NAMES` rule (`mutating-members.ts:160-165`). Over-refusal stays loud and never becomes silence.

## Instructions
1. **Claim.** Confirm T-FLOW-10, T-SRC-03 and T-BLT-04 are merged. Re-locate each table by name (see "Read first").

   Run `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` on the base to have a green baseline.
2. **One consumer per commit**, each commit green and golden-identical:
   - (a) `value-sources.ts`;
   - (b) `effects.ts`;
   - (c) `receiver-mutation.ts`;
   - (d) `local.ts`;
   - (e) `params.ts`;
   - (f) `throws.ts`;
   - (g) `exact.ts` (the write read at old :367 and the interim provider);
   - (h) `integrate.ts`.

   After each one, run `pnpm vitest run packages/front` and the golden check.
3. **The interim provider (C03.4).** Map each `CallbackFlow.params[i]`:
   - `element` → the receiver's element type (array element, tuple elements, Set element, Map value);
   - `key` → the Map key or the Set element;
   - `index` → `{ k: "num" }`;
   - `receiver` → the receiver type;
   - `accumulator` → the call's result type.

   Map `result` as follows:
   - `resultElement` → the element of `expr.type`;
   - `accumulator` → `expr.type`.

   The seed and `concat` flows T-FLOW-04 moved verbatim now read `row.facts.valueArgs` (`accumulator` → the call's type; `resultElement` with `spread: "arrayOrElement"` → an array argument by its elements, any other value as one element). They give exactly today's flows for Array receivers; the other value-argument facts (`push`, `Map#set`, …) are data the interim provider does not yet read, and T-FLOW-06 consumes them. The only intended behaviour change: a callback of a non-array owner (Map/Set/TypedArray `forEach`) gets its owner's parameters. Add `packages/front/test/library-callback-facts.test.ts`: `new Map<string, Rec>().forEach((v: Rec, k: string) => …)` relates `v` to the map's value type and `k` to its key type, not to `[element, number, map]`; a `Set<Rec>#forEach` passes `(value, value, set)`; an `Array#map` keeps `(element, number, array)`.

   If the fixtures show any golden change, it is only this; list it in the handoff.
4. **`throws.test.ts`.** Its probe at old :42-46 builds a registry entry `lib:es/Probe#throwsTypeError` with `throws: "TypeError"`, a model the catalogue cannot know. Re-key the probe to a package id (`pkg:probe/mod#throwsTypeError`), so it keeps testing "a library model's named error propagates" through the adapter-row path. Add a case showing that an ES `libCall` with a modelled form never throws (`libCallThrows` → `null`).
5. **Tests.** Rewrite:
   - `receiver-mutation.test.ts` and `ownership-local.test.ts`: both import `MUTATING_MEMBERS`, so iterate `catalogueRows().filter(r => r.facts.writes)` instead. Also rewrite `ownership-local.test.ts`'s source guard at old :378, which requires `local.ts` to import `../mutating-members.ts`, to require `@ts-lean/tsir/builtins`.
   - `mutating-members.test.ts`: delete the file. Its lib-classification part moved to `builtins-lib.test.ts` in T-BLT-04, and its `mutatingMemberOf`/`parseBuiltinMember` unit cases are covered by `packages/tsir/test/builtins-ref.test.ts` and `builtins-catalogue.test.ts`.

   In `builtins-parity.test.ts`, delete the sections for tables 6–14, 16 and 17 (their comparisons ran green on the commit before each deletion).
6. **Deletion check** (acceptance), then `pnpm check`, then `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **New at the interface:**
  - `packages/front/test/library-callback-facts.test.ts` (C03.4): owner-aware callback parameters for Array, Map, Set and TypedArray `forEach` and the array callback methods, extracted from a small fixture written inline to a temp project, the way `ownership-exact.test.ts` does;
  - one `throws.test.ts` case for a modelled ES `libCall` never throwing.
- **Deleted:**
  - `packages/front/test/mutating-members.test.ts`: its lib part was replaced by `builtins-lib.test.ts` (T-BLT-04), and its unit parts by the tsir builtins tests;
  - the parity sections for tables 6–14, 16 and 17.
- **Rewritten (same assertions, catalogue source):** `receiver-mutation.test.ts` (the `MUTATING_MEMBERS` loops), `ownership-local.test.ts` (the `MUTATING_MEMBERS` loop and the source guard), and `throws.test.ts` (probe re-key).
- **Kept unchanged (regression guards):**
  - `packages/front/test/value-sources.test.ts` (D-09 requires it unchanged);
  - `ownership-params.test.ts` (already catalogue-based after T-BLT-04);
  - `ownership-exact.test.ts`, `effects-trust.test.ts`, `ownership-integration.test.ts`, `builtins-lib.test.ts`;
  - every translate e2e suite.

## Acceptance criteria
- [ ] Goldens byte-identical: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exits 0. If step 3 changed a golden, the handoff lists each diff as a C03.4 correction, and the reviewer confirms each by hand.
- [ ] Corpus byte-identical: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exits 0.
- [ ] Deletion check: `test ! -e packages/front/src/mutating-members.ts && test ! -e packages/front/test/mutating-members.test.ts` exits 0.
- [ ] Deletion check: `rg -n "mutating-members|MUTATING_MEMBERS|FRESH_RESULTS|SLOT_DUPLICATING|LIVE_VIEW_OWNERS|LIVE_VIEW_MEMBERS|NON_RETAINING_OWNERS|NON_RETAINING_OBJECT_STATICS|THROWING_READS|NEEDS_INITIAL|ELEMENT_TO_STRING|ELEMENT_CALLBACKS|FOLD_CALLBACKS|MEMBERSHIP|parseBuiltinMember|externalRetainsArgs|returnsFreshContainer|mutatingCallOf|mutatingMemberOf" packages/front/src packages/front/test` → no match.
- [ ] Deletion check: `rg -n 'endsWith\("#constructor"\)|#prototype\\\.' packages/front/src/ownership packages/front/src/effects.ts packages/front/src/throws.ts packages/front/src/lower/receiver-mutation.ts packages/front/src/value-sources.ts` → no match.
- [ ] D-09 guard: `git diff main...HEAD -- packages/front/test/value-sources.test.ts` → empty, and `pnpm vitest run packages/front/test/value-sources.test.ts` passes.
- [ ] C03.4: the new owner-aware `forEach` test passes, and fails when `row.facts.callbacks` is replaced by the old owner-blind sets (record the red run in the handoff).
- [ ] `pnpm vitest run packages/front packages/tsir` → all pass.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **The name rule for unknown owners.** A member of an owner the catalogue does not list (an alias, an unclassified lib type) keeps today's rule (`mutating-members.ts:160-165`): writes by member name, never assumed harmless. `builtinRow` implements it; don't "simplify" it away, because the refusal is the safety.
- **`toSorted(cmp)`.** The comparator path does not stringify (`params.ts:315-316`). `unlessElementsPrimitive` holds only when there are no arguments; keep the argument-count test.
- **`reduce` with an initial value** never throws the empty-array TypeError (`registry/es.ts:40-45`, T-P0-30). `unlessArgs(2)` encodes it, and `libCallThrows` of `Array.reduce` is `null`.
- **Non-ES externals** (`x:effect/…`, `x:@scope/pkg/…`) have no row: `builtinCallOf` is `undefined`, and every consumer must keep the conservative answer (retains, may throw, spec 007 §9).
- **In-flight files.** `effects.ts`, `local.ts` and `params.ts` were reshaped by SRC-02/03. Don't reintroduce a table SRC moved into `value-sources.ts`; that module keeps the one reader.
- **Leftovers from T-BUG-05.** Leave `reflectiveReads`, `OWN_KEY_READERS` and anything T-BUG-05 added for reflective reads alone; T-BLT-05 owns them.

## Out of scope
- Lowering (`lower/expr.ts`, the registry, constants, shape functions): T-BLT-03.
- Reflective reads and realm refusals: T-BLT-05.
- Moving the library flow reader into `@ts-lean/tsir` and wiring the translator: T-FLOW-06.
- Admitting shapes the catalogue would now allow: T-SRC-04 (acceptance widening). This task is behaviour-preserving except the C03.4 correction.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T18:40Z · claude-impl-blt02 · claimed → review
- Did:
  - Consumers re-keyed on `@ts-lean/tsir/builtins`: `value-sources.ts` (`resultRelation` = the row's `result`; new `writeCallOf`/`WriteCall` = the row's `writes` + operand, the one write reader of the front), `effects.ts`, `lower/receiver-mutation.ts` (message label from `ref.spelledOwner`, byte-identical), `ownership/local.ts` (`isAllocation` = `placement === "constructor"`, `duplicatesSlots`, `retainsArgs`; `externalRetainsArgs`, `SLOT_DUPLICATING`, `NON_RETAINING_*`, `LIVE_VIEW_*` deleted), `ownership/params.ts` (`externalMayThrow` exported as the test seam: row `throws` rule for `extCall`, `libCallThrows` for an ES `libCall`, registry `throws` for `pkg:`; `THROWING_READS`/`NEEDS_INITIAL`/`ELEMENT_TO_STRING` deleted, their rationale moved to the ELEMENT_TO_STRING doc), `throws.ts` (`libCallThrows`; `"unknown"` merges the unknown thrown type; `programTypeResolver`), `ownership/exact.ts` (write read; the interim provider reads `callbacks`/`valueArgs` per canonical OWNER), `ownership/integrate.ts` (`membership`), `lower/module-init.ts` (not in `touches`: it imported `MUTATING_MEMBERS` and kept a `FRESH_RESULTS` copy; both name sets are now derived from `catalogueRows()`, set-equal to the old ones).
  - Deleted: `mutating-members.ts`, `mutating-members.test.ts`, the parity sections for the deleted tables.
  - Catalogue fixes (all found by my differential, see below): reduce/reduceRight arg-1 `callbacks` deleted (rows carry arg 0); `valueOf` is `result: operand` (D-09 "valueOf is its operand"; BLT-04 had `view`, which value-sources cannot tell from a live iterator: the invariant test of `builtins-catalogue.test.ts` now allows exactly `valueOf`); constructors are `result: fresh`; `flatMap`'s callback carries `spread: "arrayOrElement"` (optional field on `CallbackFlow`: its result is flattened, not an element, as today); the by-name fallback of an unrecognised owner keeps the OLD order (`set` of an unknown owner returns nothing, `apply` is the `Function` receiver form) and the `indirect` flag of the entry; `Date#setYear`, `Object#__defineGetter__/__defineSetter__` (Annex B, absent from the TS lib) are rows again (module-init matches them by name; `builtins-lib.test.ts` (b) lists them as the only rows the lib does not declare); forms: `Array.includes/indexOf:num` accept a numeric literal argument (the front's check does; `xs.indexOf(3)` made `libCallThrows` say `"unknown"`), `TypeResolver.declares?` so a record element is not "may hold undefined" (`Array.sort(cmp)` over records).
  - Tests: new `library-callback-facts.test.ts` (5), `support/writers.ts` (catalogue writers replace `MUTATING_MEMBERS` in `receiver-mutation.test.ts`/`ownership-local.test.ts`, source guard now requires `@ts-lean/tsir/builtins`), `throws.test.ts` (probe re-keyed to `pkg:probe/mod#throwsTypeError`; ES `libCall` with a form never throws, no form -> unknown, stale registry `throws` on an ES model not consulted), `ownership-params.test.ts` (constructor ids spelled `#constructor`, the real id; the old `new` spelling was a table key), `ownership-exact.test.ts` (the Map/Set `forEach` cases name their owner: they passed `ReadOnlyArray` ids, i.e. encoded C03.4), `builtins-forms.test.ts`, `builtins-lib.test.ts`, `builtins-catalogue.test.ts`.
- Differential (own, throwaway, removed; kept in the session scratchpad): OLD `mutating-members.ts`/`local.ts`/`params.ts`/`exact.ts`/`value-sources.ts`/`receiver-mutation.ts` copied as an oracle vs the new consumers over 81 377 ids (every lib interface x member, both placements, `x:`/`lib:` prefixes, goldens, unknown owners x every member name, pkg ids) x call shapes: writes (operand, returnsOperand, indirect, duplicatesSlots) 325 508 calls, 0 diffs; retention 162 754, 0; result relation + `valueShape` + `isFreshTemporary` 0 (ES ids); `externalMayThrow` 2 604 064 extCalls, 0 except the `#constructor` rows (old false, new true: stricter, BLT-04 fix 3; the front never emits an extCall constructor, only `new Map/Set` libCalls) and the `#new`/`#prototype` pseudo-members of the old table (not ids the resolver produces); 71 real golden calls, 0; library flow parameters 18.4M comparisons: 0 diffs on matching owner/receiver pairs, all 28 800 others are Array ids on Map/Set receivers (the C03.4 correction), typed arrays (now opaque, as `self.k` is never array), unknown/DOM owners; membership: only typed arrays gain it (the front refuses typed arrays: E104); module-init name sets equal. A sweep of every `libCall` of 74 fixture projects (285 calls): `libCallThrows` is null for all but one `new Map(map)` (genuinely unmodelled).
- Acceptance:
  - goldens `gen-tsir-goldens.mjs --check` -> 48 byte-identical; `gen-corpus-lean.mjs --check` -> 129 byte-identical; digest: `packages/cli/test/verify.test.ts` passes (with `pnpm vitest run packages/cli/test/verify.test.ts packages/translate` -> 50 files, 433 tests). No regenerated artifact changed.
  - deletion checks: `test ! -e` both files -> ok; the big `rg -n -e ... packages/front/src packages/front/test` -> no match (exit 1); `rg -n -e 'endsWith\("#constructor"\)' -e '#prototype\\.' ...` -> no match.
  - `git diff main...HEAD -- packages/front/test/value-sources.test.ts` -> empty; it passes.
  - `pnpm vitest run packages/front packages/tsir` -> 69 files, 5378 passed (before the last comment-only test edit; `builtins-lib.test.ts` re-run: 36 passed). `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok. Full `pnpm check` not run (owner's cheap-gate process change).
  - C03.4 red run: making the Map branch of the provider inert (`owner === "Map" && ... && false`) fails `library-callback-facts.test.ts` (1 failed). Mutants of the other new consumers all killed: value-sources `view` -> other (5 failed), `retainsArgs` -> false (168 failed), throw rule `always` -> false (131 failed), membership off (3 failed), `returnsOperand` chain off (2 failed).
  - Census cmp vs a clean main worktree: not run (the task does not ask; no front output changes in goldens/corpus).
- Deviations:
  - Files outside `touches` changed (added to `touches`): `lower/module-init.ts`, `tsir/src/builtins/{catalogue,forms}.ts` + `es/*`, `ownership-exact/params` tests, `builtins-*` tests. No in-flight task overlaps them (V8 clean).
  - `valueOf` row is `operand` (reviewer: confirm; it reverts BLT-04 fix 2 on D-09's authority). `CallbackFlow.spread` is a new optional field.
  - Conservative on purpose (behaviour-preserving): an ES `libCall` unknown to the registry (`new Map()`, `new Set(xs)`) stays a throw site in `externalMayThrow`, and an `extCall` constructor is not a fresh temporary: both would be loosenings; filed as T-BLT-11.
  - Behaviour changes, all stricter or unreachable: `throws.ts` merges the unknown thrown type for an ES `libCall` with no selected form (`new Map(map)`: a fixture-only case); a real `x:es/<Owner>#constructor` extCall (never emitted) now throws.
  - `ownership-exact.test.ts` was to stay unchanged; two tests encoded C03.4 (Array ids over Map/Set receivers) and were re-keyed to their owners.
  - Stray unterminated doc comment in `builtins-lib.test.ts` (BLT-04) was swallowing three dead `READ_ONLY[...]` lines; removed it with them.
- Open: T-BLT-11 filed (admit modelled-form constructors). `spec/components/007-ownership-tier1.md:148` still names `mutating-members.ts` (T-BLT-05 owns the spec edit/CCR). T-BLT-05 must keep Object.values/entries `throws: never` conditional on the realm refusal of accessors/Proxy.
- Next: reviewer: rebase (branch is on the claim commit), re-run goldens -> corpus -> digest; confirm the `valueOf` and by-name-fallback decisions.

### 2026-10-04T19:55Z · claude-rev-blt02 · review → in-progress (changes requested)
- Did: reviewed 44a06ab9 (rebased onto main 8aa40d7d; branch rebased in place, no conflicts). Verdict: CHANGES REQUESTED. The substance is sound; two process/test findings block the merge. Checklist:
  - [ ] F1 (blocking, hygiene): commit `e7e0ad9a` (originally `21c64408`) adds 930 files under `.lake/.lake/build/**` (about 104 000 lines: `.c`, `.olean`, `.ilean`, `.trace`, `.setup.json`; the leftovers of `cp -Rc .lake` into the worktree plus `git add -A`). `.gitignore` covers only `.lake/build/`, and main tracks 2 files under `.lake`. Rewrite that commit (or the whole branch) so none of them is in history: a follow-up delete commit is NOT enough, ff-merge would put 104k lines into main for good. Check with `git diff --stat main...HEAD | tail -1` (about 30 files, not 962) and `git ls-files .lake | wc -l` (2).
  - [ ] F2 (soundness-bearing behaviour restored with no test that fails if it regresses; PROTOCOL §7, the Pitfall "the name rule for unknown owners"): mutants M20, M24 survive. Add tests at the catalogue/consumer interface:
    - M24: remove `|| mutating?.indirect === true` from `conservativeFacts` (`catalogue.ts`): the by-name entry of an unrecognised owner loses `indirect`. Pin: `x:es/Foo#prototype.call` / `.apply` (unknown owner, instance) has `writes` and `indirect === true`, and in `ownership-local.test.ts` style it is TSL-E306 whatever it is called on.
    - M20: delete the `{ owner: "Reflect", members: (member) => member === "apply" }` line of `NAME_FALLBACK_ORDER`: no test notices. Pin the ORDER decision: unknown owner `Foo#prototype.apply` writes the RECEIVER (`Function`'s entry), `Foo#set` returns nothing (typed arrays before Map). Both cases in `builtins-catalogue.test.ts`.
  - [ ] F3 (test gaps on new code, small): mutants M13, M15, M18 survive.
    - M13: `flow.spread !== undefined ||` removed in `exact.ts` (flatMap callback result type): add a `flatMap` case to `library-callback-facts.test.ts` whose callback returns `Rec[]` over a `Rec[]` result: the calling type's result is `Rec[]`, not `Rec`.
    - M15: `(expr.k === "libCall" || call.ref.placement !== "constructor")` replaced by `true` in `isFreshTemporary`: pin that an `extCall` `x:es/Map#constructor` is NOT a fresh temporary (T-BLT-11 will replace that assertion), and that the `libCall` one is.
    - M18: `module-init.ts` name sets: export them (or test through a module-init fixture) and pin `MUTATING_NAMES` / `FRESH_NAMES` equal to the 21-name list and the old `MUTATING_MEMBERS` names (I verified set-equality both ways; nothing in the suite does). Dropping all `Date` writers (M18) is not caught.
  - [ ] F4 (nit): `.tasks/TRACKER.md` is stale on the branch (`node .tasks/tracker.mjs` exit 1): run `node .tasks/tracker.mjs --write` in the next commit.
- Verified (no action):
  - Own differential (scratchpad, throwaway) OLD (clean main worktree: `mutating-members.ts`, `externalRetainsArgs`, `externalMayThrow` exported by a local patch, old `valueShape`, `isFreshTemporary`, `interimLibraryFlowFacts`) vs NEW over 27 393 canonical-spelling ids (every TS lib interface x member, instance `X#prototype.m` / static `XConstructor#m` / `lib:es/Owner#m`, constructors, 7 unknown owners x every catalogue and old-table member name, pkg/effect/scoped ids) x 9 receivers x 7 argument lists x 2 results = 3.45 M calls, plus the 71 golden calls with their real types, plus a 207 k known-owner x every-member-name cross sweep. writes (operand identity, returnsOperand, indirect, target, duplicatesSlots), retention, `valueShape`, `isFreshTemporary`: 0 diffs on any id the resolver can produce. Flows: 0 diffs for every matching owner/receiver pair; all diffs are (a) Array ids over Map/Set receivers (the C03.4 correction), (b) Map/Set/String owners over an array receiver, unknown owners and typed arrays over array/tuple receivers (name-keyed before; opaque now, the lowering relates them against the signature; no front path produces such a pair). Throws: extCall differences are only the `#constructor` rows (old false, new true: stricter, no front path emits them) and the old table's pseudo-members `#new` / `#prototype` (not ids the resolver produces, `rg '#new' packages/front/src` empty); libCall differences are only call shapes no form accepts (stricter: unknown -> throw site). Static `lib:es/Array#from|of`, `Object#entries|fromEntries` libCall spellings (never emitted: no registry entry) are now `fresh` (old: opaque); semantically right and pre-existing for the extCall spellings.
  - Every registry `lib:es/*` entry with `status: modelled` has forms; the entries without forms (`Array#join`, `String#slice|indexOf|startsWith|endsWith|includes|trim`, `Number#isInteger|isFinite|isNaN`, `Object#keys|entries|hasOwn`) are `opaque`, i.e. extCalls, so `libCallThrows` -> `unknown` is unreachable for them. No registry ES entry records `throws`, so form-based `null` equals the old answer for every modelled libCall.
  - Deviation `valueOf` -> `result: operand`: ACCEPTED, and it is the sound choice. Old `value-sources.ts` already treated `valueOf` as `operand: receiver` (an `is` source, which `local.ts#sharesReceiverSlots` ORs with `view`), so `operand` reproduces the old behaviour exactly (my differential: 0 `valueShape` diffs for valueOf). `view` was strictly weaker: a live iterator sees slots but is not the object, so a write through the result would not be attributed to the receiver. Real JS: `Object.prototype.valueOf` returns the object itself (records, arrays, Map, Set, typed arrays, `Date.prototype` inherits nothing here but returns a number); `Number/String/Boolean/BigInt/Date#valueOf` return primitives whose static type carries no reference, so `operand` is conservative-only there. The invariant test pins exactly `valueOf/instance/receiver`: legitimate and narrow (mutant M19 `valueOf` -> `view` is killed by `builtins-lib.test.ts`).
  - Test edits: `ownership-exact.test.ts` (two Map/Set `forEach` cases re-keyed to owner `Map` / `Set`, same expectations, plus two NEW assertions that the Array ids over those receivers relate nothing) and `ownership-params.test.ts` (constructor id spelled `#constructor`, the id the catalogue and resolver use; the `new` spelling was a table key; `Constructor#...` statics unchanged) : no assertion weakened. `value-sources.test.ts` unchanged (empty diff).
  - `module-init.ts` name sets: `MUTATING_NAMES` and `FRESH_NAMES` equal the old sets (both directions empty).
  - T-BLT-11: well formed (template, `depends_on: [T-BLT-02, T-SRC-04]`, V1-V10 via `node .tasks/tracker.mjs` exit 0 on main with it); the loosening needs an acceptance widening (T-SRC-04 owns "admitting shapes the catalogue would now allow"). Spec 007 `:148` naming `mutating-members.ts`: T-BLT-05 owns it (its text lines 74 and 147: `rg -n "mutating-members" spec/` -> no match is its acceptance).
  - The sort/`toSorted(cmp)` argument-count test, `reduce` seed (`unlessArgs(2)`), non-ES externals (retain, may throw) are preserved and killed by mutants M06-M09.
- Acceptance (re-run from the rebased branch, all cwd the worktree):
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exit 0, 48 byte-identical; `scripts/gen-corpus-lean.mjs --check` exit 0, 129 byte-identical.
  - `test ! -e` both deleted files: ok. Big `rg -e ...` over `packages/front/src packages/front/test`: exit 1 (no match). `endsWith("#constructor")` / `#prototype\.` rg: exit 1. `git diff main...HEAD -- packages/front/test/value-sources.test.ts`: empty.
  - `pnpm vitest run packages/front packages/tsir`: 69 files, 5378 passed (load average 27 to 32, no timeouts). `pnpm typecheck:packages` exit 0. `node scripts/check-front-hygiene.mjs` exit 0. `node scripts/check-plan.mjs` exit 0 (280 tasks). `node scripts/check-assumptions.mjs` exit 0. `node .tasks/tracker.mjs` exit 1 (stale TRACKER.md, F4).
  - Census cmp vs a clean main worktree (`node scripts/tsl-census.mjs` in both, `.reports/tsl/census/qadi.json` restored in both): `cmp` IDENTICAL.
- Tree: not recorded (not approved). Base: main 8aa40d7d; reviewed branch tip 44a06ab9 after rebase.
- Baseline-only: not run (bounced; no full gate on a tree that is being bounced, PROTOCOL §9.2.5).
- Probes: 24 mutants of the new consumers/catalogue (value-sources x4, local x2, params x3, throws x2, integrate, exact x2, receiver-mutation x2, module-init x2, catalogue x4, forms x2) against 14 test files. Killed 19: M01-M12, M14, M16, M17, M19, M21, M22, M23. Survivors 5: M13 (flatMap spread), M15 (extCall constructor fresh), M18 (module-init mutating names without Date), M20 (by-name `apply` order), M24 (by-name `indirect`). Implementer's claimed mutants (Map branch inert, view->other, retainsArgs false, throws always, membership, returnsOperand) reproduce as killed.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Deviations: (1) `valueOf` operand: accepted. (2) `CallbackFlow.spread` optional field: accepted (tsir-internal, pinned by `builtins-parity`/exact tests once F3-M13 lands). (3) files outside `touches`: accepted, no in-flight overlap seen. (4) `ownership-exact.test.ts` / `ownership-params.test.ts` edits: accepted, see Verified. (5) `.lake` artifacts: rejected (F1).
- Open: none new (T-BLT-11 stays filed).
- Next: implementer fixes F1-F4 (F1 needs a history rewrite of that one commit or a fresh squash onto main; do not delete anything outside the worktree), adds the tests of F2/F3, re-runs the cheap gate set, sets status review. The re-review repeats the diff read, the finding tests and mutants M13, M15, M18, M20, M24, then one full gate on the rebased tree. The old-vs-new differential harness is in the reviewer session scratchpad and need not be re-run unless `catalogue.ts` changes again.

### 2026-10-04T21:10Z · claude-impl-blt02 · in-progress → review
- Did: fixed review round 1 (F1-F4). F1: rewrote the UNMERGED branch (`git filter-branch --index-filter 'git rm -r --cached --ignore-unmatch .lake/.lake'` over `8aa40d7d..HEAD`, then `git rebase 00af75db`); the 930 `.lake/.lake/**` files are in no commit; no `.gitignore` change needed (nothing re-adds them; I staged by path). A backup ref `backup-blt02-pre-rewrite` (local, outside the merge) holds the old history. F2: `builtins-catalogue.test.ts` pins the by-name fallback of an unknown owner: `Foo#prototype.call|apply` write and stay `indirect`; instance `apply` writes the receiver (Function before Reflect), static `Foo#apply` writes nothing; instance `Foo#set` returns nothing while `Map#set` returns the map. F3: `library-callback-facts.test.ts` (flatMap calling type result is the callback's `Rec[]`, not `Rec`), `receiver-mutation.test.ts` (`libCall` constructor fresh, `extCall` constructor not), new `module-init-names.test.ts` (`MUTATING_NAMES`/`FRESH_NAMES`, now exported from `module-init.ts`, equal the literal old lists: 83 and 21 names, dumped from the old `mutating-members.ts` of main). F4: `node .tasks/tracker.mjs --write`; task status review; `touches` gains the new test file.
- Acceptance:
  - `git ls-tree -r HEAD --name-only | grep -c '^\.lake/\.lake'` -> 0; `git diff --stat main...HEAD` -> about 35 files.
  - cheap gate set: see the report of the commit (typecheck:packages, check-front-hygiene, tracker.mjs, check-plan, gen-tsir-goldens --check, gen-corpus-lean --check, vitest of the affected files) all exit 0.
- Tree: see `git rev-parse HEAD^{tree}` of the commit after this one; base: main 00af75db.
- Baseline-only: no
- Probes: 5 mutants run: M13 (drop `flow.spread !== undefined ||`) killed by the new flatMap test; M15 (`isFreshTemporary` condition -> `true`) killed; M18 (drop `Date` writers from `MUTATING_NAMES`) killed (2 tests); M24 (drop `|| mutating?.indirect === true`) killed; M20 variants: moving `Reflect.apply` ahead of `Function` (Reflect entry unfiltered) killed, `Map` ahead of `Array` (set order) killed. Survivor: M20 as literally stated (delete the `Reflect` `member === "apply"` line of `NAME_FALLBACK_ORDER`) is an EQUIVALENT mutant: `Function` (earlier in the order) already supplies `apply` as an instance receiver entry, and the `Reflect.apply` entry (a static, `arg0`) can never pass the placement guard of an unknown owner; I left the line (it documents the old table order) rather than change catalogue.ts.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: commit SHA of this branch's HEAD
- Deviations: (1) `MUTATING_NAMES`/`FRESH_NAMES` exported from `module-init.ts` (test seam; reviewer suggested it). (2) M20 literal deletion is equivalent, see Probes.
- Open: none new
- Next: reviewer: re-run the finding tests and mutants M13, M15, M18, M20, M24, then one full gate on the rebased tree.

### 2026-10-04T20:00Z · claude-rev2-blt02 · review → in-progress (changes requested, one trivial finding)
- Did: round-2 review of 52913b45 (base main 00af75db, no rebase needed). Verdict: CHANGES REQUESTED for one acceptance-literal failure; everything else passes.
  - [ ] G1 (blocking, acceptance): the deletion check `rg -n "mutating-members|MUTATING_MEMBERS|FRESH_RESULTS|… |MEMBERSHIP|…" packages/front/src packages/front/test` must find no match; it exits 0 with two hits, both in the doc comment of the NEW `packages/front/test/module-init-names.test.ts` (lines 5-6: `MUTATING_MEMBERS`, `FRESH_RESULTS`). Reword the comment (e.g. "the old mutating-member table", "the old fresh-result table") so the `rg` exits 1. Nothing else changes; the reviewer will then only re-run the `rg`, the cheap gates, rebase, and the one full gate.
- Verified (all pass, cwd worktree):
  - F1: `git diff --stat main...HEAD` 34 files; `git ls-files .lake | wc -l` 2; `git log --stat main..HEAD | grep -c '\.lake/'` 0. `git merge-base main HEAD` = main = 00af75db (already based on current main).
  - `gen-tsir-goldens --check` exit 0 (48); `gen-corpus-lean --check` exit 0 (129); `test ! -e` both files exit 0; `rg … '#constructor'/'#prototype\.'` exit 1; `git diff main...HEAD -- packages/front/test/value-sources.test.ts` empty; `pnpm vitest run packages/front packages/tsir` 70 files, 5384 passed (load avg 41-45, no timeouts); `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `.tasks/tracker.mjs` 0 (before this entry); `check-plan` 0.
  - Name-set literals: dumped main's `mutating-members.ts` via a throwaway vitest (`MUTATING_MEMBERS` members + next/return/throw): 76 distinct names, set-equal to `OLD_MUTATING` in `module-init-names.test.ts` both ways; the old `FRESH_RESULTS` union (Array/ReadonlyArray 10, split, from/of, 4 Object statics, 4 Set ops) = 21 names = `OLD_FRESH`. Note: the handoff's "83" is the row count, not the name count; the test pins 76 + 21, which is right.
- Probes (against library-callback-facts, receiver-mutation, module-init-names, builtins-catalogue, ownership-local): M13 (drop `flow.spread !== undefined ||`) killed; M15 (`isFreshTemporary` condition -> true) killed; M18 (drop owner `Date` from MUTATING_NAMES) killed (2 tests); M24 (drop `|| mutating?.indirect === true`) killed; M20c (Reflect entry unfiltered) killed; M20d (Reflect.apply ahead of the function owners) killed. M20a (delete the `Reflect` `member === "apply"` line) and M20b (swap it with `Function`) SURVIVE and are EQUIVALENT: `CallableFunction`, `NewableFunction` and `Function` all list `apply` (catalogue.ts :120-122) and precede it, `names.has` is first-wins, and the `Reflect.apply` entry is a static that an unknown owner's instance fallback never uses. Implementer's claim confirmed. (An earlier try of M18 on `row.ref.family` was a no-op, family is never "Date"; redone on `owner`.) 6 effective mutants, 6 killed (+2 equivalent).
- Baseline-only: not run (bounced on G1; no full gate on a tree being bounced, §9.2.5).
- Regenerated artifacts: unchanged. Flakes: none.
- Next: implementer rewords the comment (G1), re-runs the `rg`, sets status review. Backup ref `backup-blt02-pre-rewrite` is deleted at merge.

### 2026-10-04T20:40Z · claude-rev3-blt02 · review → done (approved)
- Did: round-3 review of 7f19bb7e (base main 00af75db, unchanged, no rebase needed). `git show 7f19bb7e`: one file, comment-only (2 lines of a doc comment in `packages/front/test/module-init-names.test.ts`). G1 closed.
- Acceptance (cwd worktree, TMPDIR=$PWD/.tmp):
  - G1 deletion `rg -n "mutating-members|MUTATING_MEMBERS|...|mutatingMemberOf" packages/front/src packages/front/test` -> exit 1 (no match); `rg 'endsWith\("#constructor"\)|#prototype\\.' ...` -> exit 1.
  - `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0; `.tasks/tracker.mjs` 0; `gen-tsir-goldens --check` 0; `gen-corpus-lean --check` 0.
  - `pnpm vitest run packages/front packages/tsir`: 70 files, 5384 passed (load avg 42-45).
  - Full `pnpm check` once on the final tree: 2 files failed / 4 tests: the 3 known `evaluate-decision.differential` tests, plus `packages/cli/test/extract.test.ts` "extracts a trivial project" (5000 ms timeout at load average ~45); re-run alone: 9 passed (8.6 s, load 30). Then check steps 49-82 run individually (20 modules): all exit 0.
- Tree: d8818806fbe3bd0bc11f0637357a8709c9b4359d. Base: main 00af75db.
- Baseline-only: yes (the one extra failure is a load timeout that passes alone, PROTOCOL §11 rule 10).
- Probes: round 2's 6 effective mutants killed + 2 equivalent (M20a/b); no code change since (comment only).
- Regenerated artifacts: unchanged. Flakes: extract.test.ts timeout under load.
- Open: none. Next: T-BLT-03 and T-BLT-11 follow per the epic graph; backup ref `backup-blt02-pre-rewrite` deleted at merge.
