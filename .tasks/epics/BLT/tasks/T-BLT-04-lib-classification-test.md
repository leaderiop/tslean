---
id: T-BLT-04
title: "Exhaustive lib classification: every member of every catalogued owner is classified against the pinned .d.ts"
phase: BLT
lane: front
status: done
owner: claude-impl-blt04
claimed_at: 2026-10-04T03:46Z
size: M
priority: normal
depends_on: [T-BLT-01, T-FLOW-01]
human_gate: null
touches:
  - "packages/front/test/builtins-lib.test.ts"
  - "packages/front/test/support/lib-members.ts"
  - "packages/front/test/mutating-members.test.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/tsir/src/builtins/es/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03, D-10]
findings: [C03.1]
fulfils: []
relates: []
---

# T-BLT-04 — Exhaustive lib classification: every member of every catalogued owner is classified against the pinned .d.ts

## Goal
`packages/front/test/builtins-lib.test.ts` reads the pinned TypeScript lib `.d.ts` and checks every member of every catalogued owner, **per spelled owner** (`Array` and `ReadonlyArray` separately, `Object` and `ObjectConstructor` separately, …). The rules:
- every lib member has a catalogue row;
- every catalogued member exists in the lib;
- every fact kind is classified and internally consistent (writes, result, retention, throws, reflects, membership, callbacks, realm).

It replaces the lib part of `mutating-members.test.ts` and the throw-classification part of `ownership-params.test.ts`. Both parts are **deleted**, not kept alongside. Any misclassification it finds is fixed in `packages/tsir/src/builtins/es/*.ts`.

## Why
Today only two fact kinds are pinned against the lib:
- mutation, in `mutating-members.test.ts:92-145`;
- throwing reads, in `ownership-params.test.ts:684-720`, over a hand-picked owner list.

Everything else (results, retention, reflection, membership, callback parameters) can silently miss a member that a new lib version adds. D-03 "Soundness" names exhaustive classification as what surfaces gaps like the `hasOwn`/`Reflect.*` exactness hole. This test makes a new member a failing test until it is classified, before T-BLT-02 makes every ownership pass depend on the catalogue.

## Findings addressed
- **C03.1 (part):** the catalogue becomes the verified single source for every fact kind. The two partial lib tests, which lived next to two of the old tables, are replaced by one test at the catalogue's interface.

## Decision
- **D-03 "Consequences", BLT-03 → T-BLT-04 per D-10 §12:** "`packages/front/test/builtins-lib.test.ts` checks every member of every catalogued owner in the pinned lib `.d.ts` against each fact kind … It generalises the lib reader of `mutating-members.test.ts`. It replaces the lib part of `mutating-members.test.ts` and the classification part of `ownership-params.test.ts`. Both are deleted, not kept alongside."
- **D-03 "Open risks":** the lib test runs per **spelled** owner, so an alias whose facts differ from its canonical owner surfaces as a classification failure, never as a silent merge.
- **D-03 §3:** "Adding a lib member to a catalogued owner fails `builtins-lib.test.ts` until it is classified."

## Read first
- `packages/front/test/mutating-members.test.ts:1-91`: the lib `.d.ts` reader (`words`, lib file discovery, interface member extraction). This task moves it into `test/support/lib-members.ts`.
- `packages/front/test/mutating-members.test.ts:92-145`: the lib-classification section to delete. Keep `:147-190` (unit cases of `mutatingMemberOf`/`parseBuiltinMember`) until T-BLT-02 deletes the whole file.
- `packages/front/test/ownership-params.test.ts`:
  - `:8`, the import of `THROWING_READS`/`ELEMENT_TO_STRING`;
  - `:538-600`, the T-P0-41 section, whose `THROWING_READS` loop at `:567` must be re-expressed through the catalogue;
  - `:684-720`, the classification test to delete.
- `packages/tsir/src/builtins/catalogue.ts` (`catalogueOwners`, `catalogueRows`, `builtinRow`) and `es/*.ts` (T-BLT-01).
- `.tasks/decisions/D-03-builtin-rows.md` §2 (canonicalisation) and §3 (facts).

## Deliverables
- `packages/front/test/support/lib-members.ts`: `libMembers(spelledOwner): { instance: string[]; static: string[] }` from the pinned `typescript` lib files (the reader moved from `mutating-members.test.ts`).
- `packages/front/test/builtins-lib.test.ts`: the exhaustive test (see Instructions).
- `packages/front/test/mutating-members.test.ts`: lib section deleted.
- `packages/front/test/ownership-params.test.ts`: classification section deleted. The T-P0-41 `THROWING_READS` loop is rewritten over `catalogueRows()` with `facts.throws.k !== "never"`, and the import of the two tables is removed, so T-BLT-02 can delete them.
- `packages/tsir/src/builtins/es/*.ts`: data fixes for every classification failure found. Each is listed in the handoff with the ECMA-262 section that justifies it.

## Interface
```ts
// packages/front/test/support/lib-members.ts (test support only)
export function libOwners(): readonly string[]                                   // every interface the lib files declare
export function libMembers(spelledOwner: string): { readonly instance: readonly string[]; readonly static: readonly string[] }
```

## Instructions
1. **Claim.** Confirm T-BLT-01 and T-FLOW-01 are merged. FLOW-01 moved the imports in `ownership-params.test.ts`; re-locate the sections by their `describe` titles ("throw sites: externals, library models, function values (T-P0-41)", "throw classification vs the TypeScript lib (T-P0-41)").
2. **Extract the lib reader** into `test/support/lib-members.ts`, unchanged in behaviour. Point `mutating-members.test.ts`'s remaining sections at it, then delete its lib section (`describe("mutating-members table vs the TypeScript lib (T-P0-47)")`).
3. **Write `builtins-lib.test.ts`.** For each `{ owner, spelledOwners }` of `catalogueOwners()` and each spelled owner present in the lib:
   - **(a) Coverage.** Every lib member (instance and static) has a row: `builtinRow(builtinRef(id)).ref.member === member`, and it is not the conservative fallback. Report the missing ids.
   - **(b) No typos.** Every catalogued member exists in the lib for at least one spelled owner. A member declared on only one spelling, such as the mutators absent from `ReadonlyArray`, is recorded as "absent on `<spelled>`", never a failure.
   - **(c) Consistency.** Each rule below must hold (the offending rows are printed):

     | Condition | Required |
     |---|---|
     | `writes !== null` | `retainsArgs === true` (writers keep arguments; `local.ts:220-226`) |
     | `writes.returnsOperand` | `result.k === "operand"` with the same operand |
     | family `Iterator`, instance placement | `writes.operand === "receiver"` |
     | `reflects !== null` | owner ∈ {Object, Reflect, JSON, global `structuredClone`} |
     | `membership !== null` | owner ∈ {Array (includes, indexOf, lastIndexOf), TypedArray} |
     | `callbacks.length > 0` | each `arg` < the member's lib parameter count |
     | `valueArgs.length > 0` | each `arg` < the member's lib parameter count; a `rest` flow sits on the lib's rest parameter; no position is both a callback and a value flow; every writer that stores an argument (`push`, `unshift`, `splice`, `fill`, `set`, `add`, `getOrInsert*`) has one (T-FLOW-06 reads them through `LibraryFlowFacts.parameterTypes`) |
     | `realm === "refused"` | the member is one of D-03 §7's list (`Reflect.get/set/has/ownKeys`, `Object.defineProperty/setPrototypeOf`, `Proxy`) |
     | `throws` | classified for every member of the previously classified owners (the `classifiedOwners` list at `ownership-params.test.ts:700`) and every other catalogued owner |

   - **(d) Pins.** A pinned list of the facts the old tests guarded:
     - every member of the old `MUTATING_MEMBERS` still writes, with the same operand and `returnsOperand`;
     - every old `THROWING_READS` member still throws;
     - `reduce`/`reduceRight` are `unlessArgs(2)`;
     - `join`/`toString`/`toSorted` are `unlessElementsPrimitive`.
4. **Fix the data** under `packages/tsir/src/builtins/es/` until (a)–(d) pass. Every fix goes in the handoff, with its ECMA-262 section, whether the classification became *stricter* (sound; T-BLT-02's goldens may then change, so name the fix there) or *looser* (needs a spec citation proving the old table over-approximated), and the reviewer's confirmation.
5. **Rewrite the `ownership-params.test.ts` T-P0-41 loop.** It iterates the members the catalogue says throw, with the same assertions. Delete the classification `describe` and the `THROWING_READS`/`ELEMENT_TO_STRING` import.
6. Run `pnpm vitest run packages/front packages/tsir`, then `pnpm check`, then `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/front/test/builtins-lib.test.ts`, exhaustive over the catalogue × the pinned lib (the catalogue is the interface; the lib is ground truth).
- **Moved:** the lib reader goes to `packages/front/test/support/lib-members.ts`.
- **Deleted (waste once `builtins-lib.test.ts` exists):**
  - `mutating-members.test.ts`, section "mutating-members table vs the TypeScript lib (T-P0-47)";
  - `ownership-params.test.ts`, section "throw classification vs the TypeScript lib (T-P0-41)".
- **Rewritten:** `ownership-params.test.ts` "throw sites: externals, library models, function values (T-P0-41)", which reads the catalogue instead of `THROWING_READS`.
- **Kept unchanged:** `mutating-members.test.ts`'s unit sections (deleted with the file in T-BLT-02), `builtins-parity.test.ts`, and all ownership analysis tests.

## Acceptance criteria
- [ ] `pnpm vitest run packages/front/test/builtins-lib.test.ts` → pass, and it reports **0** unclassified lib members across all catalogued owners (print the owner/member count in the handoff).
- [ ] Red-green: removing any one member from `es/array.ts` makes `builtins-lib.test.ts` fail naming it (demonstrated once, recorded in the handoff).
- [ ] Deleted sections: `rg -n "mutating-members table vs the TypeScript lib|throw classification vs the TypeScript lib" packages/front/test` → no match.
- [ ] No front test imports the old tables: `rg -n "THROWING_READS|ELEMENT_TO_STRING" packages/front/test` → no match.
- [ ] `pnpm vitest run packages/front/test/ownership-params.test.ts packages/front/test/mutating-members.test.ts packages/front/test/builtins-parity.test.ts` → pass. The parity test's allowed-difference list grows only by the data fixes of step 4, each with a reason.
- [ ] Goldens untouched: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exits 0 (no consumer reads the catalogue yet).
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **Per spelled owner.** `ReadonlyArray` lacks the mutators, and `ObjectConstructor` holds `Object`'s statics while `Object` holds the `Object.prototype` members. Canonical rows merge them; the test must iterate spellings, or the "no silent merge" guarantee (D-03 "Open risks") is lost.
- **Iterator interfaces.** They multiply across lib versions (`ArrayIterator`, `MapIterator`, `IteratorObject`, `Generator`, …). Classify by family through `ref.ts`'s regex, never by listing names, or the test churns with every TypeScript pin.
- **The unsuffixed ArrayBuffer hand-over member.** It is spelled by concatenation in `mutating-members.ts:131` because `check-front-hygiene` bans the bare word as a corpus name. The test and the data must spell it the same way.
- **Loosening a fact is a soundness change.** It needs a spec citation and the reviewer's explicit confirmation; tightening is always allowed.
- **Lib pin.** The lib is the lockfile's `typescript` (7.0.2). A TypeScript upgrade that adds members fails this test on purpose (D-03 §3).

## Out of scope
- Switching consumers to the catalogue: T-BLT-02 and T-BLT-03.
- Deleting `mutating-members.test.ts` entirely: T-BLT-02, together with `mutating-members.ts`.
- Reflective and realm enforcement: T-BUG-05 and T-BLT-05. This task only classifies the facts.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T04:30Z · claude-impl-blt04 · in-progress → review
- Did:
  - `packages/front/test/support/lib-members.ts` (new): the lib `.d.ts` reader moved out of `mutating-members.test.ts`, unchanged in extraction rules, plus `libOwners()` / `libMembers(spelled)` per the Interface and `libSignatures()` (overloads: positional count, rest index, inline callback arity; a `this:` parameter is skipped). It also holds `NON_THROWING`, the T-P0-41 table of members that cannot throw, moved from `ownership-params.test.ts` so both tests read it.
  - `packages/front/test/builtins-lib.test.ts` (new, 35 tests): per SPELLED owner (73 spelled owners, 39 canonical, 964 lib members, 892 catalogue rows). (a) every member has a real row (spec is not "(unmodelled)", or it is a `constants.ts` constant; iterator-family members are classified by `ref.ts`'s family regex, never by name), `prototype` is the one exempt static; (b) every row and constant exists in the lib for at least one spelling, with `absent on <spelled>` recorded (ReadonlyArray lacks the mutators; ReadonlySet lacks `add`); (c) the consistency table of the task plus: every callback parameter of a lib member is a `callbacks` fact or an explained exception (5, listed in both directions), `callbacksRunSynchronously` is false only for `Array.fromAsync` and the `FinalizationRegistry` constructor, `throws` rules are named and only on their members; (d) pins: the old `MUTATING_MEMBERS` as data (operand, returnsOperand, indirect, Annex B members the lib omits), the old `READ_ONLY` lists (each lib member of a table owner is exactly one of writer / read-only), the full old `THROWING_READS` (including the `*Constructor` entries) with `NON_THROWING` as the complete throw classification of the non-retaining owners, `reduce`/`reduceRight` `unlessArgs(2)`, `join`/`toString`/`toSorted` `unlessElementsPrimitive`, membership, the 16 reflective reads (set equality), the 12 realm-refused operations (set equality), callbacks owner-aware.
  - Deleted: `mutating-members.test.ts` section "mutating-members table vs the TypeScript lib (T-P0-47)" (its unit sections stay); `ownership-params.test.ts` section "throw classification vs the TypeScript lib (T-P0-41)". The T-P0-41 throw loop and the element-stringification loop now iterate `catalogueRows()`; the import of `THROWING_READS` / `ELEMENT_TO_STRING` is gone from that file.
  - `packages/tsir/src/builtins/es/*.ts`: every lib member of every catalogued owner is now a listed row (new `es/members.ts` helper `classified()`, ECMA-262 clause or TC39 proposal per group; it adds no row twice). Facts stay the conservative decision tree unless listed below.
- Data fixes the test found (each: ECMA-262 basis; direction; reviewer confirmation requested):
  1. `Array#reduce` / `reduceRight` callback at argument 0, not 1 (the catalogue had put the callback on the seed's position; the lib test's "no position is both a callback and a value flow"; `exact.ts#libraryFlows` reads `fnArg(0)`; §23.1.3.24/25). Stricter/correct data (T-FLOW-06 reads it). A shadowing row override in `es/array.ts`; the wrong entries still sit in `catalogue.ts`'s `CALLBACKS` table (outside this task's touches): T-BLT-02 should delete them.
  2. `valueOf` of Object, the typed arrays, String, Number, BigInt, Boolean, Date: `result: view(receiver)` (was `operand` with `writes: null`, contradicting the catalogue invariant "operand only with writes"). Faithful to `local.ts#resultSharesReceiverSlots` (valueOf is treated exactly like a live view). Neither stricter nor looser than the old tables. Could be narrowed to `value` for the primitive owners (§21.1.3.7 etc.); not done: that would be a loosening.
  3. `*Constructor` members the old `THROWING_READS` lists but the catalogue port dropped (`canonicalOwner` merges `ArrayConstructor` into `Array`, so they inherited the instance classification "never throws"): `Array.from`, `Array.fromAsync`, `new Array/String/Number/Boolean/Map/Set`, `String.fromCodePoint`, `BigInt.asIntN/asUintN` now `throws: always`. STRICTER (restores the old table). The Map/Set constructor rows are judged per FORM by `libCallThrows`, which does not read `facts.throws`: the modelled forms (`new Map()`, `new Set()`, `new Set(array)`) still do not throw.
  4. `Object.keys/values/entries/hasOwn/getOwnPropertyNames/isFrozen/isSealed/isExtensible`: `throws: never`. The catalogue had them `always` (only the retention half of `NON_RETAINING_OBJECT_STATICS` was ported). The old `externalMayThrow` classifies them as non-throwing reads (ToObject §7.1.18 throws only for null/undefined, which a well-typed object operand is not). LOOSER than the catalogue, EQUAL to the old tables: needs the reviewer's explicit confirmation.
  5. Value flows missing for the storing writers the task names: `WeakSet.add`, `WeakMap.getOrInsert`, `Map/WeakMap.getOrInsertComputed` (key flow plus a callback `(key) -> result`; the "stored as the entry's value" edge has no `FlowTarget` for a callback result), typed-array `fill`, `Reflect.set`, `Atomics.add/and/exchange/or/store/sub/xor/compareExchange`. Stricter.
  6. Callbacks the old tables did not know, classified now (stricter, more flows tracked): typed-array `every/filter/find*/forEach/some/map/reduce*/sort/toSorted/from`, `Array.from/fromAsync` mapfn, `Map.groupBy` / `Object.groupBy`, the `FinalizationRegistry` cleanup callback (asynchronous: `callbacksRunSynchronously: false`, also `Array.fromAsync`). Typed arrays also get `membership` (`includes` SameValueZero, `indexOf`/`lastIndexOf` strict, §23.2.3).
- Acceptance: see the commands below (all in /Users/mohammadalmechkor/Projects/Perso/tsl-T-BLT-04).
  - `pnpm vitest run packages/front/test/builtins-lib.test.ts` → 35 passed; 0 unclassified: 964 lib members of 73 spelled owners (39 canonical owners, 892 catalogue rows), 964 classified.
  - Red-green: removing `toSpliced` from the `es/array.ts` name list → the test fails naming `Array#prototype.toSpliced` and `ReadonlyArray#prototype.toSpliced`; restored → passes.
  - `rg -n "mutating-members table vs the TypeScript lib|throw classification vs the TypeScript lib" packages/front/test` → no match (exit 1).
  - `rg -n "THROWING_READS|ELEMENT_TO_STRING" packages/front/test` → matches ONLY `builtins-parity.test.ts:14,143,146,151` (it imports the old tables as ground truth; the task says to keep that file unchanged and BLT-09 deletes it). `ownership-params.test.ts`, `mutating-members.test.ts` and `builtins-lib.test.ts` no longer name them. See Deviations.
  - `pnpm vitest run packages/front/test/ownership-params.test.ts packages/front/test/mutating-members.test.ts packages/front/test/builtins-parity.test.ts` plus `packages/tsir` → 15 files, 982 passed. The parity test's allowed-difference list did not grow.
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 48 goldens byte-identical (exit 0).
  - `pnpm typecheck:packages` → exit 0.
  - `pnpm check` in the worktree: the static band (10-19), the spec scripts, all fixture checks, `lake build` and the early chain passed; `pnpm vitest run` → 4638 passed, 6 failed: the 3 known baseline failures of `tests/differential/evaluate-decision.differential.test.ts` (fiber.succeedWith, ../qadi effect@4.0.0) and 3 load flakes (`packages/cli/test/cross-module-ref.test.ts` x2, `packages/translate/test/null-undef.test.ts` x1) that pass alone (11 passed). A first attempt of the whole chain was SIGTERM'd during vitest (machine load, exit 143, not a test failure) and re-run as above. Because the chain aborts at vitest, every `scripts/check-steps/*` module outside 10-19 was run individually (49-53, 60, 70-79, 80 x2, 82): all 19 green (including `72-tsir-goldens`, `74-corpus-lean`, `75-lake-corpus`, `76-lake-proofs`, `77-regeneration`).
  - `node .tasks/tracker.mjs` → exit 0 once TRACKER.md is regenerated on main (the branch does not edit TRACKER.md, PROTOCOL §5): 79 tasks valid, 1 pre-existing warning (T-REF-01 / T-P2-34 overlap).
  - Regenerated artifacts: none touched (goldens, Lean corpus and digest unchanged: no consumer reads the catalogue yet).
- Evidence: branch `tsl/T-BLT-04-lib-classification-test`; logs under the session scratchpad (check-blt04.log, vitest-blt04.log, late-blt04.log).
- Deviations:
  - The acceptance line `rg -n "THROWING_READS|ELEMENT_TO_STRING" packages/front/test` → no match is unsatisfiable together with "builtins-parity.test.ts kept unchanged": that file imports both tables (they are its ground truth). Left it unchanged; it is the only remaining match and goes with T-BLT-09.
  - `realm: "refused"` is pinned to `realm.ts`'s twelve operations, not to D-03 §7's shorter prose list (Reflect.get/set/has/ownKeys, Object.defineProperty/setPrototypeOf, Proxy): the table also refuses `Reflect.defineProperty/setPrototypeOf/deleteProperty` and `Object.defineProperties`. Shrinking it to the prose list would loosen a refusal.
  - `catalogueOwners()` reports `spelledOwners: [owner]` only; the test derives the spellings from the lib through `ref.ts` (canonical owner of each lib interface), so it does not depend on that field. `structuredClone` (a global function declaration, not an owner) is not a row; the `reflects` rule can only be checked over owners.
  - Static `prototype` properties are exempt from coverage (not callable); a constructor signature `new` is the `#constructor` row.
  - Added `NON_THROWING` to `support/lib-members.ts` (in `touches`) rather than keeping it private to `ownership-params.test.ts`, because both tests need the same table.
  - The first claim attempt waited on an orphaned `.git/tsl-main.lock` for ~12 minutes; I did not remove it (denied), it was released by its holder.
- Open: for T-BLT-02: delete the wrong `reduce`/`reduceRight` `callbacks` arg 1 and the `valueOf` rule from `catalogue.ts`'s cross-cutting tables (now shadowed by the row overrides here); `libCallThrows` must keep reading `form.throws`, never `facts.throws`, for the Map/Set constructors. For T-FLOW-06: the five callback parameters without a `callbacks` fact (JSON reviver/replacer, String.replace/replaceAll replacer, Reflect.apply) are listed with reasons in `builtins-lib.test.ts` (`UNMODELLED_CALLBACKS`, checked both ways); `getOrInsertComputed`'s stored-callback-result edge has no `FlowTarget`. None needs a new task.
- Next: a new lib member (a TypeScript upgrade) now fails `builtins-lib.test.ts` (a) until it is added to the matching `es/<area>.ts` group; `es/members.ts#classified()` is the helper. Reviewer: confirm fix 4 (looser than the catalogue, equal to the old tables) and the realm-list decision above; then regenerate TRACKER on main.

### 2026-10-04T07:50Z · reviewer · review → done
- Verdict: APPROVED.
- Fix 4 (Object.keys/values/entries/hasOwn/getOwnPropertyNames/isFrozen/isSealed/isExtensible `throws: never`): CONFIRMED, on the merits.
  - ECMA-262 ToObject (§7.1.18) throws for null/undefined, so `Object.keys(null)` and `Object.hasOwn(null, k)` do throw; but the lib signatures take `object`/`{}`, which excludes null/undefined under the strict mode the front requires. The remaining throw paths are a Proxy trap (`ownKeys`/`getOwnPropertyDescriptor`) and a throwing own getter run by `values`/`entries` [[Get]]; both are refused by the front (TSL-E310: Proxy, `accessorRefusal` in `types.ts`), so no admitted program can reach them.
  - It equals the OLD behaviour: `externalMayThrow` (`params.ts`) returns false for any member of a non-retaining owner not in `THROWING_READS`; `Object` is not in `THROWING_READS`, and these eight statics are in `NON_RETAINING_OBJECT_STATICS`. The catalogue's earlier `always` was a porting accident (only the retention half was ported), and the old `ownership-params` classification never listed `Object`. So no consumer sees a loosening when T-BLT-02 switches over.
  - Semantics of `throws` (D-03, T-P0-41): "can this call throw for an operand the front admits", the same reading under which `Array#at` or `String#slice` are `never` although `.call(null)` would throw. Condition for T-BLT-02/T-BLT-05: if the front ever admits accessors or Proxy (T-BUG-05/T-BLT-05 realm work), `Object.values/entries` must go back to `always`; the row comment says so implicitly (ToObject of a well-typed operand), keep the realm refusal as the guard.
- Other data fixes: reduce/reduceRight callback arg 0 (correct, overrides the wrong `CALLBACKS` arg 1 left in `catalogue.ts`; T-BLT-02 must delete it, noted in Open); valueOf `view(receiver)` (matches `resultSharesReceiverSlots`, avoids `operand` without `writes`); `*Constructor` `throws: always` (stricter, restores `THROWING_READS`); missing value flows and typed-array callbacks/membership (stricter). All accepted. `UNMODELLED_CALLBACKS` (Reflect.apply, String.replace/replaceAll replacer, JSON.parse reviver, JSON.stringify replacer) is sound: each receives only primitives/fresh data or is reflective/indirect, and the list is checked both ways.
- Deviation `rg THROWING_READS|ELEMENT_TO_STRING packages/front/test`: accepted. The only match is `builtins-parity.test.ts` (its ground truth, "kept unchanged" per the task text; deleted by T-BLT-09). The acceptance line was unsatisfiable as worded. The parity allowed-difference list did not grow (file untouched).
- Realm decision (twelve operations pinned, superset of D-03 §7's prose list): accepted, shrinking would loosen a refusal.
- Commands (worktree, rebased onto main f577afca after the lock): `pnpm vitest run` of builtins-lib + ownership-params + mutating-members + builtins-parity → 4 files, 804 passed; red-green (removing `toSpliced` from `es/array.ts`) → fails naming `Array#prototype.toSpliced` and `ReadonlyArray#prototype.toSpliced`, restored; `rg` deleted-section titles → no match; `gen-tsir-goldens.mjs --check` → 48 byte-identical; `pnpm check` after the final rebase → only the 3 known baseline failures (`evaluate-decision.differential`, fiber.succeedWith), 4739 passed, no flakes this time (an earlier run on the first rebase: same 3, 4695 passed); every `scripts/check-steps/*` outside 10-19 run individually after vitest → all OK; `node .tasks/tracker.mjs` → exit 0 after regeneration.
