---
id: T-BLT-04
title: "Exhaustive lib classification: every member of every catalogued owner is classified against the pinned .d.ts"
phase: BLT
lane: front
status: in-progress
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
