---
id: T-TRK-58
title: "The tables of built-in members kept in front lowering and in the translator's builders read catalogue facts, and the facts guard covers member names"
phase: TRK
lane: front
status: done
owner: wf157-impl-T-TRK-58
claimed_at: 2026-12-25T01:38:45Z
size: M
priority: normal
depends_on: [T-P6-152]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/translate/src/builders.ts"
  - "packages/translate/test/local-builder-rebinding.test.ts"
  - "packages/translate/test/unknown-holder-loop.test.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/test/member-facts.test.ts"
  - "tests/builtin-facts-guard.test.ts"
  - "packages/tsir/src/builtins/es/date-regexp.ts"
  - "packages/front/test/builtins-lib.test.ts"
  - "packages/front/test/member-facts-lowering.test.ts"
  - "packages/front/test/fixtures/member-facts-lowering/**"
  - "packages/translate/test/container-reads.test.ts"
  - "packages/translate/test/fixtures/container-reads/**"
  - "fixtures/README.md"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.1, C03.4]
fulfils: []
relates: [T-TRK-EXIT]
---

# T-TRK-58 — The tables of built-in members kept in front lowering and in the translator's builders read catalogue facts, and the facts guard covers member names

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by the T-TRK-EXIT implementer (wf154-impl-T-TRK-EXIT), T-TRK-EXIT §6(a). It is filed in TRK because BLT's epic exit is `done` (V3). T-TRK-EXIT depends on it. It waits for T-P6-152, which edits front `lower/expr.ts` (V10).

## Goal
No source outside `packages/tsir/src/builtins/` keeps a hand-written list of built-in members that states a fact about them. Each consumer reads the fact from the catalogue row, or the guard names the list as an exemption with its reason.

## Why
C03.1 says that facts about built-ins sit in many tables. C03.4 says that two of them match on the member name and ignore the owner. T-TRK-51 to T-TRK-54 moved the sets keyed by `FormId`, and one keyed by member name (`DATE_HOST_STATICS`). The lists keyed by member name below stayed, because the guard only knows `FormId`s. On `main` `025382c6a`:

| Site | Table | Same fact in the catalogue | Added by |
|---|---|---|---|
| `lower/expr.ts:1188-1189` | `KEY_PRESENCE_STATIC`, `KEY_PRESENCE_INSTANCE` | `facts.reflects` of the `Object` rows; it also has `getOwnPropertySymbols`, which the list lacks | T-P6-27 (6dd6cd41f) |
| `lower/module-init.ts:113`, `:118` | `ELEMENT_READS`, `CONTAINER_READS`, by name for every owner | `facts.writes === null` on the `Array`, `Map` and `Set` rows; it also covers `flat`, `toString`, `toLocaleString` and the 7 set-algebra members of `Set`, which the list lacks | T-P2-56 (b41c48eb7) |
| `lower/module-init.ts:125` | `STATIC_OWNERS` | the owners with a static row whose `facts.writes` is `arg0` | T-P2-56 |
| `lower/receiver-mutation.ts:339` | `REBINDABLE_MEMBERS` (26 members) | none yet; the translator repeats the list as `builders.ts:82` `REBINDINGS`, and a test pins that both agree | T-P2-31 (481ee6cb2), T-P6-53, T-P6-54 |
| `lower/receiver-mutation.ts:385` | `TAKING_MEMBERS` | none yet; repeated as `builders.ts:111` `TAKEN_ELEMENTS` | T-P0-79 (8eae46bbc) |
| `lower/unknown-uses.ts:53` | `HOLDER_LIST_MEMBERS` | none yet; a subset of the rebindable `Array` members | T-P0-79 (8eae46bbc) |
| `lower/expr.ts:1878` | `DATE_LOCAL_TIME_MEMBERS` | none yet; the member twin of the form fact `readsLocalTime` | T-P6-52 (d89349399) |

The lists have already drifted from the rows. Both differences found so far are on the safe side: a container read through `flat` counts as possibly written (`module-init.ts:655` answers `false`), which can only refuse more, and `getOwnPropertySymbols` is refused by another rule (`TSL-E102`). No wrong output is known.

## Findings addressed
- C03.1: the member-keyed part, closed again.
- C03.4: `ELEMENT_READS` and `CONTAINER_READS` are owner-blind. They judge syntax before a call has an origin, so they may stay keyed by name, but the names are derived from the rows, as `MUTATING_NAMES` and `FRESH_NAMES` in the same file already are.

## Decision
- D-03 §1 and Option A′, and its Verification: 1 catalogue, 1 `FACADE` and the adapter's `ROWS`.

## Read first
- `packages/tsir/src/builtins/catalogue.ts` (`BuiltinFacts`, `REFLECTS`); `lower/module-init.ts:90-125` (the two derived sets next to the two lists); `builders.ts:75-145`; `tests/builtin-facts-guard.test.ts`.
- T-TRK-51 and T-TRK-52, handoffs.

## Deliverables
- Each table above is derived from the catalogue, through an existing fact or a new one. The Lean terms of `REBINDINGS` and `TAKEN_ELEMENTS` stay in the translator, as `FACADE` does, but a rebindable member without a term, or a term without the fact, fails `tsc` or the guard.
- `tests/builtin-facts-guard.test.ts` gains a rule: a literal list outside the catalogue whose entries are all members of one catalogue owner is red, with exemptions keyed by file and matched text. The seven removed tables are its planted cases.
- `packages/tsir/test/member-facts.test.ts`: one assertion for each new fact.

## Instructions
1. One table at a time. After each, `gen-tsir-goldens --check` is byte-identical, or each change is a declaration that was refused and is now accepted.
2. For a derived set that is larger than the list, decide each new member on its own: accepting more needs a Node-vs-Lean row, or an explicit exclusion with its reason.
3. Lists that are no built-in fact stay, as named exemptions: the async adapter's rows (`adapters/async.ts:46-54`), `types/structural.ts:29`, `ownership/exact.ts:599`.

## Tests replaced (deleted / moved)
- **New at the interface:** `member-facts.test.ts`; the guard rule and its planted cases.
- **Deleted:** the assertions that pin the front and translator lists equal, once both read one fact (`local-builder-rebinding.test.ts:98`, `unknown-holder-loop.test.ts:129`); amend `touches` for them.
- **Kept unchanged (regression guards):** the receiver-mutation, holder-record, module-state and `TSL-E246` suites.

## Acceptance criteria
- [x] `rg -n 'KEY_PRESENCE_STATIC|KEY_PRESENCE_INSTANCE|HOLDER_LIST_MEMBERS|DATE_LOCAL_TIME_MEMBERS' packages/*/src` → no match
- [x] `ELEMENT_READS`, `CONTAINER_READS`, `STATIC_OWNERS`, `REBINDABLE_MEMBERS` and `TAKING_MEMBERS` are computed from catalogue rows (each definition cited in the handoff)
- [x] `npx vitest run tests/builtin-facts-guard.test.ts packages/tsir packages/front packages/translate` → exit 0; the guard is shown red on the planted cases (handoff)
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each change is justified per PROTOCOL §8 R3
- [x] `pnpm typecheck:packages` → exit 0
- [x] `TSL_CHECK_PROFILE=ci pnpm check` exits 0: deferred to the sentinel (§9.2)
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- `CONTAINER_READS` decides that a container stays fresh. A member that returns a view of its receiver, or hands it to a callback, needs more than `writes: null` (`forEach`, `valueOf`).
- `splice` is rebindable only for some argument shapes (`rebindableArgs`), and it is no taking member.

## Out of scope
- The `lowerCall` ladder (`ref.owner === …` branches that select a lowering): programme 2, epic FORM.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T02:10Z · wf157-impl-T-TRK-58 · in-progress → review
- Did: two facts on `BuiltinFacts` (`packages/tsir/src/builtins/catalogue.ts`): `rebinds` (`update`, `take` or null, from the new table `LOCAL_BUILDER_MEMBERS`) and `readsLocalTime`. The tables now read rows:
  - `KEY_PRESENCE_*` → `keyPresenceRefusal` reads `reflects` of the `Object` rows
  - `DATE_LOCAL_TIME_MEMBERS` → `dateRefusal` reads `readsLocalTime` and "no form". `getYear` gets a row in `es/date-regexp.ts`, beside `setYear`
  - `HOLDER_LIST_MEMBERS` → `updatesElements` (`unknown-uses.ts`): `rebinds: take`, or `update` with argument 0 stored as an element
  - `ELEMENT_READS` (`module-init.ts:113`), `CONTAINER_READS` (`:125`), `STATIC_OWNERS` (`:130`); `REBINDABLE_MEMBERS` (`receiver-mutation.ts:345`), `TAKING_MEMBERS` (`:381`): computed from `catalogueRows()`
  - `REBINDINGS` and `TAKEN_ELEMENTS` (`builders.ts`) keep their Lean terms and are typed by `LOCAL_BUILDER_MEMBERS`: a missing or an extra member is a `tsc` error. The `Date` terms come from the setter forms, so a test in `local-builder-rebinding.test.ts` compares them; it replaces the two pins the task deletes
  - Guard: an array literal of two or more strings (or pairs) that are all built-in members, or all owners, is red
- Members the derived sets add, each decided:
  - `flat`, `toString`, `toLocaleString` (container reads): accepted, with a Node-vs-Lean row each (`container-reads.test.ts`)
  - the 7 `Set` operations: in the set, no effect; a `Set` has no member that reads one element, so nothing it holds is ever taken as fresh
  - `length`, `size`: in the set, no effect; the scan handles them before it asks
  - `getOwnPropertySymbols` (key presence): still refused, now `TSL-E246` instead of `TSL-E102`, only with `exactOptionalPropertyTypes` off and an optional property
- **Behaviour change to review:** `CONTAINER_READS` now applies to built-in callees only (`isBuiltin`, as `FRESH_NAMES` and `ELEMENT_READS` already did). A program class with its own `get()` was taken for a container, and a constant its code changes was extracted (Node 90, model 1; on `main` too). The derived names would have added `union()` and others to that. Both are refused now, with rows.
- Acceptance:
  - first `rg` → exit 1, no match
  - 101 directly affected files of tests/, tsir, front and translate (`--maxWorkers=4`) → 6249 passed, 3 failed: all in `mutation-catalogue.test.ts`, whose golden was not yet regenerated. After that only comments, tests and the golden changed. On the final tree, 16 files (every changed test, that one, and the module-state, `TSL-E246`, holder and rebinding files) → exit 0, 213 passed
  - the whole tsir, front and translate suites were not run (§9.2 and the wave's prompt, the reviewer's), so that box stays unticked
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` → exit 0, byte-identical, final tree
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-TRK-58` → exit 0, final tree
  - `run-check.mjs --step` 10, 11, 12, 13, 60, 70, 82, 83, 84, 85 → exit 0, final tree. Steps 71 (both), 72, 73, 74 → ok before the last edits (comments, tests, golden)
  - `pnpm check` → deferred to the sentinel (§9.2)
- Tree: adcb4ebdef7115e59035df2d609a24334e29e05b before this entry; code commit f0062c2b8, base 164b6bb4e
- Baseline-only: no full check run (§9.2)
- Probes: the guard on the old sources is red on all 12 lines of the seven tables. 44 mutations, 42 killed (5 survived at first and got rows), 2 equivalent:
  - `expr.ts`: `reflects` ignored, inverted, static arguments not read → `member-facts-lowering`; "no form" ignored → front `date-local-time`
  - `unknown-uses.ts`: `take` or `update` ignored → `unknown-holder-loop`; argument 0 ignored (admits `splice`) → `member-facts-lowering`
  - `module-init.ts`: each condition of the three sets dropped → `member-facts-lowering`; `isBuiltin` dropped, the read refused → `container-reads`
  - `receiver-mutation.ts`: taking = all, rebindable = `update` only → `member-facts-lowering`
  - `catalogue.ts`: placement or owner ignored, `Year` dropped, `pop` an `update` → `member-facts`, `mutation-catalogue`
  - `builders.ts`: fact without term, term without fact, wrong kind, taken term missing → `tsc`; a `Date` fact without term and the reverse, inherited names as rows → `local-builder-rebinding`
  - guard: members off, owners off, `some` for `every`, lists of one, pairs off, mixed list, other elements, pair head, pair value, unclosed list; a table planted in front and in smt → `builtin-facts-guard`
  - equivalent: the `getYear`/`setYear` arm of `dateRefusal` (no TypeScript lib declares either, so no call resolves to them; so on `main` too), and `result !== operand` in `CONTAINER_READS` (no container row returns its receiver without writing; it stays for a future `valueOf` row)
- Regenerated artifacts: unchanged. `catalogue.golden.json` (tsir test golden) regenerated by its documented command; compared by script: no old fact, form or clause changed, one new row (`Date#getYear`), 43 rows with a new fact, no probe with one
- hub packages/front/src/lower/expr.ts: no co-holder at hand-off
- Flakes: none
- Deviations:
  1. The guard's member rule is wider than the task's "members of one catalogue owner": `ELEMENT_READS` and `CONTAINER_READS` mix `Map` and `Array`, and `STATIC_OWNERS` lists owners, so the narrow rule would miss three of the seven planted tables.
  2. `adapters/async.ts` and `types/structural.ts` need no exemption, the rule does not match them. `ownership/exact.ts` has one, and so do four term tables of `translate/src/facade.ts`, which the task does not name.
  3. The guard does not see a list of one, object keys, names in one string, or a list built from another; its header says so.
  4. The comparison of the terms is in the translate package, not in the guard: check-step 84 forbids that import from `tests/`.
  5. `touches` amended on `main` before each edit (3 times): the two pin tests, the `getYear` row with `builtins-lib.test.ts`, the two new tests with fixtures, the golden.
  6. A probe ran from gitignored scratch in the primary checkout's `.tmp`, removed after; no tracked file changed.
- Open: T-P6-170, filed critical-path: a write through a field of a new program object (`k["x"].A = 90`) changes a constant the model keeps. A wrong value on `main`, older than this task; it needs no member call, so it is not fixed here.
- Next: the reviewer runs the tsir, front and translate suites once.

### 2026-12-25T02:27Z · wf157-rev-T-TRK-58 · review → in-progress (changes requested)
- Verdict: changes requested. One defect in the code; the rest of the change holds.
- Findings:
  - [x] **F1 (code, a wrong value this branch adds).** The members that `CONTAINER_READS` gains are also inherited by a program class, where `isBuiltin` is true. `freshContainer` takes every `new C()` without arguments for an empty container, so a constant that `main` refuses (`TSL-E217`) is now extracted with its initializer. Each line below: Node 90, model 1; refused on `main` 164b6bb4e, extracted on f0062c2b8. `F` is `const F: { A: number } = { A: 1 }`, a constant of its own for each line.
    - `class K { x = F }` with `{ const k = new K(); void k.toString(); k["x"].A = 90 }`; the same with `k.toLocaleString()`, and with `const k: { x: O } = new K()`
    - `class K extends Array<O> { constructor() { super(); this.push(F) } }` with `{ const k = new K(); void k.toString(); k[0]!.A = 90 }`; the same with `k.flat()`
    - `class K extends Set<O> { x = F }` with `{ const k = new K(); void k.isSubsetOf(new Set()); k["x"].A = 90 }`. So "the 7 `Set` operations: no effect" (handoff, header of `container-reads.test.ts`) is wrong.
    - Fix: the rule of T-P6-170, step 2, in `freshContainer` (`module-init.ts`, in `touches`): a `new C()` is a fresh container only when `C` is a built-in constructor. Leaving out some of the ten names would not close the class of defect. Tried here with the condition `callee.kind === Identifier && classDeclarationOf(callee) === undefined && builtinAllocator(callee)`: the lines above, the witness of T-P6-170 and the two that are wrong on `main` as well (`get` on a class that extends `Map`, `at` on the `Array` one) are all refused; `container-reads`, `module-statements` and `member-facts-lowering` pass; the 53 goldens are byte-identical.
    - Rows: at least one for each family above, and the witness of T-P6-170, in `container-reads`; then the mutant `newAllocates` must die. Correct the test header and the comment of `CONTAINER_READS`. T-P6-170 is then delivered here: set it `dropped` with that reason, in a plan commit. If it stays open instead, make this task wait for it.
  - [x] **F2 (test).** `keyPresenceRefusal` with `ref.owner !== "Object"` removed survives the whole `packages/front/test`. Since the table is now `reflects`, that condition is all that keeps `JSON.stringify(p)`, `Reflect.ownKeys(p)` and `Reflect.getOwnPropertyDescriptor(p, "b")` out of `TSL-E246` (they are refused `TSL-E305`, `TSL-E310`, `TSL-E305`). Add one of them to `member-facts-lowering`.
- Acceptance re-run on the branch (base 164b6bb4e):
  - the `rg` line → exit 1, no match; `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` → exit 0; `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-TRK-58` → exit 0; no tracker in the diff
  - 8 files (the task's tests, `mutation-catalogue`, `builtins-lib`, the guard) → exit 0, 122 passed; check-steps 13, 70, 71-census-freshness, 73, 83, 84 → ok
  - the whole suites and the pre-merge gate were not run: §9 step 5 is for an approval
- Tree: 150e01347d2d7603f0f3d985548f702a36e45aaf; reviewed commit 1c3be08ff
- Baseline-only: no full check run (§9.2)
- Probes: 27 throwaway programs for the module-state scan, on the branch and on a `main` worktree: F1; 1 newly accepted value is right (`toString` on an object literal). 18 mutants: 13 killed, 1 survivor to fix (F2), 4 equivalent (`into === "element"` dropped, since argument 0 of an `update` of `Array` is only ever stored as an element; the `Array` owner in `holderListUpdate`, since `isHolderList` asks for an array; `take` read as "not `update`", since null is filtered before; the placement of `readsLocalTime`, since no static row has such a name)
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: 1 to 6 accepted. The wider guard rule is needed for the planted tables, and the exemptions give their reason. The restriction of `CONTAINER_READS` to built-in callees is right and stays; F1 is what it does not cover.
- Open: T-P6-170, see F1.
- Next: F1 and F2, then the reviewer repeats steps 1 to 4 on the new diff and runs the pre-merge gate.

### 2026-12-25T02:39Z · wf157-impl-T-TRK-58 · in-progress → review (F1 and F2 fixed)
- Did:
  - **F1:** `freshContainer` (`module-init.ts`) takes an argument-less `new C()` for an empty container only when `C` is a built-in constructor and names no program class. `newAllocates` is unchanged for `freshOwned`. The `CONTAINER_READS` comment and the header of `container-reads.test.ts` no longer say that the `Set` operations have no effect.
  - Rows in `container-reads` (refused `TSL-E217`, Node 90): the T-P6-170 witness; `toString`, `toLocaleString` and the annotated binding on a plain class; `toString`, `flat` and `at` on a class that extends `Array`; `isSubsetOf` on one that extends `Set`; `get` on one that extends `Map`. All nine were extracted before the fix.
  - Three rows beyond the finding: a class expression, a constructor bound to a constant (`const Alias = K; new Alias()`), and `script.ts`, a script whose class merges with a lib interface. Without the program-class condition the last one is extracted with the wrong value.
  - Two extracted controls, `#guard`ed against Node: `new Map()`, and `k.x = {…}` on a new object.
  - **F2:** `member-facts-lowering` has `JSON.stringify(p)`, `Reflect.ownKeys(p)` and `Reflect.getOwnPropertyDescriptor(p, "b")`, with `TSL-E305`, `TSL-E310`, `TSL-E305`.
  - T-P6-170 is `dropped` as delivered here (plan commit ebd44cfe7). T-P6-174, filed meanwhile by another wave and dependent on it, now waits for this task; T-P6-EXIT waits for T-P6-174 in its place.
- Acceptance:
  - 70 test files of front, translate and tests/ that name `TSL-E217`, `E244`, `E246`, the module-state scan or receiver mutation, with `vitest-projects` (`npx vitest run --maxWorkers=4 …`) → exit 0, 2373 passed
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` → exit 0, byte-identical
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-TRK-58` → exit 0
  - `run-check.mjs --step` 10, 11, 12, 13, 60, 70, 71-census-freshness, 71-tsir-determinism, 73, 82, 83, 84, 85 → exit 0, all ok
  - the whole tsir, front and translate suites were not run (§9.2, the reviewer's): that box stays unticked
  - `pnpm check` → deferred to the sentinel (§9.2)
- Tree: 0f272e23c619e0a703bdd4abc53c085bcb4fd4d0 before this entry; code commit 615dc23b7, base 164b6bb4e (not rebased; `git merge-tree` with main 365c78e22 or later: one conflict, in the append-only `fixtures/README.md`, both rows are kept)
- Baseline-only: no full check run (§9.2)
- Probes: 7 mutants, 6 killed:
  - back to `newAllocates`; the program-class condition dropped; `builtinAllocator` dropped; every `new` refused → `container-reads`
  - the argument count dropped → `module-statements`
  - `ref.owner !== "Object"` dropped (F2) → `member-facts-lowering`
  - survivor, taken as equivalent: the identifier condition dropped. `builtinAllocator` accepted no other callee shape tried (a class expression, `new globalThis.Map()`); the condition stays because both helpers are written for an identifier.
- Regenerated artifacts: unchanged
- hub packages/front/src/lower/expr.ts: no conflict (this round does not edit it)
- Flakes: none
- Deviations: none; no `touches` amendment was needed
- Open: T-P6-174 (a destructuring or for-of target stores a constant into a fresh container unseen), not fixed here.
- Next: the reviewer repeats §9 steps 1 to 4 on the new diff and runs the pre-merge gate.

### 2026-12-25T02:46Z · wf157-rev-T-TRK-58 · review → in-progress (changes requested, one line of code)
- Verdict: changes requested. F1 (as written) and F2 are fixed; one form of F1 is left. Everything else is accepted.
- Findings:
  - [x] **F3 (code, the rest of F1: a value `main` refuses is extracted wrong).** `freshContainer` excludes a program *class* that merges with a lib interface (`script.ts`), not a program *variable* that does. `builtinAllocator` accepts a symbol as soon as one of its declarations is in the lib. In a script:

    ```ts
    const F: { A: number } = { A: 1 }
    const WeakKeyTypes = class { x = F }
    { const k = new WeakKeyTypes(); void k.toString(); k["x"].A = 90 }
    const r = (n: number): number => F.A + n
    ```

    Node 90. `main`'s `module-init.ts` refuses `r` (`TSL-E217`); this branch extracts it, because `toString` is now a container read. Two neighbours of the same cause are extracted wrong on `main` too: the witness without `void k.toString()`, and, through `newAllocates`, `const ArrayLike = class { constructor() { return F } } as unknown as { new (): { A: number } }` with `{ const k = new ArrayLike(); k["A"] = 90 }`.
    - Fix: in `builtinAllocator`, answer false when the symbol has a declaration in a program file (`declarationsOf(target, (path) => this.files.has(path.toLowerCase()))`) that is no `InterfaceDeclaration`. Do not ask that every path be a lib path: `@types/node` augments `Array` and others. Tried here: the first and the third program are refused, `new Map()` stays extracted, `container-reads`, `module-statements` and `member-facts-lowering` pass, the 53 goldens are byte-identical. The program-class condition in `freshContainer` is then probably redundant; drop it if no row needs it.
    - Rows: the three programs, in scripts of `container-reads` (names must differ between scripts, which share one scope); then the mutant that removes the new condition must die.
- Acceptance re-run on the rebased branch (b6f91b5e5, onto 023ef5d5f):
  - the `rg` line → exit 1, no match; `gen-tsir-goldens --check` (53), `gen-corpus-lean --check` (158), `gen-loop-examples --check`, `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-TRK-58` (23 paths) → exit 0; no tracker in the diff
  - 9 files (the task's tests, `mutation-catalogue`, `builtins-lib`, the guard, `module-statements`) → exit 0, 133 passed
  - the whole suites and the pre-merge gate were not run: §9 step 5 is for an approval
- Tree: 563fb1ec8097b490d227e03b9cbc627e72f731ae before this entry
- Rebase: done onto 023ef5d5f; the one conflict, `fixtures/README.md`, keeps both sides' rows; the patch of `packages/`, `tests/` and `vitest.config.ts` is unchanged (same patch id)
- Baseline-only: no full check run (§9.2)
- Probes: 42 throwaway programs for the module-state scan, each run in Node, most of them also with `main`'s `module-init.ts`: F3; nine that `main` extracts wrong are refused now (among them an imported class, a derived one, a parameter default, a getter, a conditional, a class that shadows `Map`); no new object in a literal, an array or a loop gets through. 14 mutants: 12 killed, 2 equivalent:
  - killed: back to `newAllocates`, the program-class condition dropped, every `new` refused, the argument count dropped, `STATIC_OWNERS` = every static, `ref.owner !== "Object"` dropped (F2), argument 0 ignored in `updatesElements`, taking inverted, `pop` an `update`, `sort` added to the table (`tsc`), `getTimezoneOffset` dropped, a list planted in front (guard)
  - equivalent: `isBuiltin` in `containerUse` dropped, since F1's fix leaves only literals and built-in containers there, and a literal's own `get()` that writes through `this` is refused elsewhere (5 probes); keep it. `result !== operand`, as the first handoff says
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: accepted, also the plan commit ebd44cfe7 (T-P6-170 dropped, T-P6-174 and T-P6-EXIT follow).
- Open: T-P6-174, unchanged.
- Next: F3, then the reviewer checks the new diff and runs the pre-merge gate.

### 2026-12-25T03:13Z · wf157-impl-T-TRK-58 · in-progress → review
- Did: F3 fixed. `builtinAllocator` (`module-init.ts`) answers false when a program file declares the symbol as anything but an interface, as the reviewer proposed. The program-class condition of `freshContainer` was redundant after that and is dropped.
  - The new read of the program's declarations and the one in `classDeclarationOf` are one helper, `programDeclarations`. With a second copy of the read, `lower-panic.test.ts` failed ("every contained read … is reached by the fixtures"): no fixture of that sweep constructs a built-in name that a program file also declares. In the helper, the fixtures reach the read through program classes.
  - Rows in `container-reads/script.ts`: the three programs, under other names (`PropertyDescriptorMap`, `ThisType`, `ArrayLike`), Node 90 each, refused. They are in the existing script, not in new ones. A fourth: a program `interface Map<K, V>` merges with the lib's, and the constant beside `new Map()` stays extracted (Node 26; no Lean run for this row).
  - `fixtures/README.md`: the row names the new cases.
- Acceptance (this round):
  - `npx vitest run --maxWorkers=4` on the 50 files of `packages/*/test` that name `module-init` or `TSL-E217`, every `lower-panic*` file and `tests/builtin-facts-guard.test.ts` → exit 0, 53 files, 1903 passed
  - `pnpm typecheck:packages`, `check-front-hygiene`, `gen-tsir-goldens --check` (53), `gen-corpus-lean --check` (158), `gen-loop-examples --check`, `check-plan`, `check-plan --touches-diff T-TRK-58`, and the static steps of §9.2 item 3 → results in the last line of this entry
  - the whole-package `vitest` line stays unticked: the pre-merge gate runs it. `TSL_CHECK_PROFILE=ci pnpm check` → deferred to the sentinel (§9.2)
- Mutations (each on the final code, `container-reads`, `module-statements`, `member-facts-lowering`):
  - the new condition removed → `container-reads` red: all four merged names (the class and the three variables) are extracted
  - the interface exemption removed (any program declaration refuses) → `container-reads` red, 2 tests
  - `builtinAllocator` dropped from `freshContainer` → `container-reads` red, 2 tests
  - **survivor:** `isEsDeclaration` dropped from `builtinAllocator`. The new condition now covers every program declaration, so only a class declared in a declaration file (a package) still needs it, and no test has one: the same 50 files without `lower-panic` pass (1454). The condition is older than this task and stays; not shown to be equivalent.
- Regenerated artifacts: unchanged
- hub packages/front/src/lower/expr.ts: not edited in this round
- Flakes: none
- Deviations: none; no `touches` amendment was needed. The branch is not rebased onto the newest `main`.
- Open: T-P6-174, unchanged.
- Next: the reviewer checks the new diff and runs the pre-merge gate.
- Cheap gates, on the final code: the six commands above → exit 0 each; `run-check --step` with the ten static steps → exit 3, its pass; `--touches-diff` → exit 0, 23 paths

### 2026-12-25T03:50Z · wf157-rev-T-TRK-58 · review → done (approved, merged alone under §9.2)
- Verdict: approved. F3 is fixed; F1 and F2 stay fixed.
- Acceptance re-run on the rebased branch:
  - the `rg` line → exit 1, no match; `gen-tsir-goldens --check` (53), `gen-corpus-lean --check` (158), `gen-loop-examples --check`, `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-TRK-58` (23 paths) → exit 0; no tracker in the diff
- Pre-merge gate, on 54ebe37bf (rebased onto 4b2c20e42), each suite through `scripts/heavy.mjs --kind suite`:
  - `npx vitest run packages/front` → exit 0, 227 files, 10155 passed; `packages/tsir` → exit 0, 44 files, 2184 passed; `packages/translate` → exit 0, 260 files, 3954 passed
  - `tests/builtin-facts-guard.test.ts` with the eight files the wave names → exit 0, 356 passed
  - `run-check.mjs --step` with the ten static steps → exit 3, its pass; with 71 (both), 72, 73, 74, 88 → exit 3, all ok
- `main` moved to 2d8da529d during the gate (T-P6-166 in `translate/src/convert.ts`, the heavy queue, plan commits). Rebased again; the patch of `packages/`, `tests/` and `vitest.config.ts` is unchanged (same patch id). Run again on e3369cc8d: the cheap gates, the three generators, the ten static steps → same results; the source guards of every package (§9.2 item 3 as amended by 481447e2e) → exit 0, 259 passed; 16 files (those of T-P6-166, of this task, and the wave's list) → exit 0, 485 passed. The whole suites were not repeated.
- Tree: cb1ef842396774a320181f8b6d95340abaa76cff before this entry
- `pnpm check`: deferred to the sentinel (§9.2)
- Baseline-only: no full check run (§9.2)
- Probes: 17 throwaway constants for the module-state scan. Refused: a class of another script that merges with a lib interface, a `let` that does, a function used as a constructor, a destructured local, a parameter and an imported class with a lib name, `Map` reassigned to a class. Extracted, rightly: a `declare global` interface that merges with `WeakSet`. Classes declared in a declaration file give the same results as on `main`.
- Mutations: 4 on the new condition, 4 killed by `container-reads` (condition removed, interface exemption removed, variables tolerated, classes tolerated). The implementer's survivor (`isEsDeclaration` dropped) gives the same results on the probes with ambient classes: to matter, such a class must hand back a program value it was given. An assignment to its static is refused at the constant (`TSL-E244`), and the external contract (header of `module-init.ts`) says a call keeps no value handed to it. Taken as equivalent under that contract; the condition stays.
- Rebase: `fixtures/README.md` keeps both sides' rows; the last commit removes the doubled row that the conflicts left.
- Regenerated artifacts: unchanged
- hub packages/front/src/lower/expr.ts: co-holder T-P6-160, which rebases onto this merge
- Flakes: none
- Deviations: accepted, none open. Rows added by the reviewer: none.
- Open: T-P6-174, unchanged.
