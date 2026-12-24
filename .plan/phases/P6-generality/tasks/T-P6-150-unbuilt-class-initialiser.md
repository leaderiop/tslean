---
id: T-P6-150
title: "A field initialiser of a class without a constructor function is carried by no row, and the state it writes stands"
phase: P6
lane: front
status: done
owner: wf148-impl-T-P6-150
claimed_at: 2026-12-24T19:53Z
size: S
priority: critical-path
depends_on: [T-P6-130]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/unbuilt-class-initialiser.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-150 — the field initialisers of a class with no constructor function

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf145-rev-T-P6-130`, which met it in a probe of the module-state pass.

## Goal
Module state that a field initialiser can write is refused `TSL-E244` (its readers `TSL-E217`) when the class has no `Class.constructor` row to carry that initialiser.

## Why
Measured on `main` `da183844c`; both projects are type-valid:

```ts
export const K: number[] = [1]
export class C { readonly v!: number; readonly n: number = K.push(1) }
export const r = (): number => K.length
```

```ts
export const K: number[] = [1]
export class B { readonly v!: number }
export class C extends B { readonly n: number = K.push(1) }
export const r = (): number => K.length
```

Every row is `extracted` and there is no diagnostic. The model says `r()` is 1; after a client's `new C()`, `r()` is 2. The program's own `new C` is refused (`TSL-E205`, or construction through `super`), so no row speaks of the initialiser. `unmodelledCode` in `packages/front/src/lower/module-init.ts` takes a class whose rows are all `extracted` as modelled, although `lowerClassConstructor` returned `undefined` for it.

With a constructor function the same initialiser is judged: `C.constructor` is refused `TSL-E313` and `K` `TSL-E244`. A class whose record is refused and that has no member is judged too (T-P6-130); one with a refused record and an extracted static member is not.

## Read first
- `ModuleInit.unmodelledCode` in `packages/front/src/lower/module-init.ts`; `refuseUnmodelledModuleState`, `hasConstructorFunction` and `lowerClassConstructor` in `packages/front/src/lower/module.ts`

## Instructions
1. Read the initialisers of an admitted class without a constructor function as code the model does not run: the initialisers only, not the bodies of its extracted members (T-P6-130 shows what a scan of the whole class costs).
2. Check the constructor body and `super` arguments of a derived class the same way.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/unbuilt-class-initialiser.test.ts` → exit 0, red before the fix: both examples, and each with a static method that stays `extracted`
- [x] A class whose initialisers write nothing keeps its outcomes
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- Extracting the constructor of a derived class.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T20:15Z · wf148-impl-T-P6-150 · in-progress → review
- Did:
  - `packages/front/src/lower/module-init.ts`: a class whose rows are all `extracted` and that has no `Class.constructor` row is now "construction" code the model does not run. Only its field initialisers are scanned. State they write is refused `TSL-E244`, its readers `TSL-E217`.
  - A construction that uses the instance is read with the initialisers and constructors of its bases (`this.f(K)`, or a base that calls a member the class overrides); `super` reaches the base class whole. If it writes and also uses a member other than a field (`this.shared().push(1)`, `C.shared()`), it reaches what the whole class names.
  - The members of such a class are read without its initialisers, so a static method stays `extracted` when only an initialiser names the refused state.
  - `module.ts` is in `touches` but needed no change.
  - New test `packages/front/test/unbuilt-class-initialiser.test.ts` (26).
- Instructions 2: a derived class with its own constructor is refused whole (`TSL-E121`, `recordClassShape`), so its body and `super` arguments were already scanned as part of the class. No code was needed and no row was added for it.
- Acceptance:
  - `npx vitest run packages/front/test/unbuilt-class-initialiser.test.ts` → exit 0, 26 passed. With `module-init.ts` of `main`: 21 failed, both examples and their static-method forms among them.
  - class whose initialisers write nothing: rows of the third `describe` in that file, same run. One outcome does change, see Deviations.
  - mutants: below
  - `npx vitest run packages/front`: not run, unticked, for the reviewer (§9.2 step 3)
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Affected tests: one `npx vitest run` of 24 files (the `packages/front` files that name `TSL-E244`, `module-init`, `class C` or are `class-*`; two of `packages/translate`; `tests/vitest-projects.test.ts`) → 508 passed.
- Cheap gates, exit 0 each: `pnpm typecheck:packages`; `check-front-hygiene.mjs`; `check-plan.mjs`; `check-plan.mjs --touches-diff T-P6-150`; `gen-tsir-goldens.mjs --check`; `gen-corpus-lean.mjs --check`; `gen-loop-examples.mjs --check`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 88-census-generality-fresh.
- Tree: 0bc6d57880e2f7bbb6ad93931f8cfd9e045a1ec4 (commit 5e8027449, before this entry); base 1b6d00133
- Baseline-only: no full check run
- Probes: 22 hand-applied mutants on the task's test file. First run 18 killed, 4 survived; 3 of the survivors got a row that now kills them, the fourth showed a redundant condition, which was removed. After those edits only the mutants of the constructor-row check, `super` and "whole class without a write" were run again.
  - rule off → 19 rows; constructor row ignored → "a class with a constructor function is judged by the row of that function" (row added)
  - readers read the whole class; initialisers kept in the member reading; the class itself in the reach → the static-method rows
  - base chain always → "only its base writes …"; base chain never, field use does not add bases → "a field of the base" (and of the base's base); nearest base only → "a field of the base of the base"
  - virtual call ignored → the two "calls and the class overrides" rows; base constructor not read → "a method the constructor of the base calls …"
  - member use never / `this` always a field → "a method"; always → the static-method rows; `this` always a member → "state that only an extracted member names …"; later field downgrades → "a method, and a field after it"; own name ignored → "a static method"
  - `super` heritage dropped → "a refused method of the base …" (row added); `super` no member use → "a method the overridden method of the base calls" (row added)
  - whole class read without a write → "it calls a method of its own"; message → the message row
  - `writes || universal` reduced to `writes` survived: a reach that builds code taints every stateful declaration anyway. The `universal` half was removed.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: 1. A member of a class without a constructor function is no longer refused `TSL-E217` because only an initialiser of its class names state that OTHER code writes; it is now `extracted` (row "it reads state that other code writes …"). No row runs that initialiser, and without this the new refusals would have spread to classes that only read the state.
- Open: EL-COMP-005 §2.1 lists the kinds of unmodelled code and does not name this one. Its general definition ("every part of the program whose effect the TSIR does not carry") covers it, so `spec/` was not changed (no CCR reserved); a sentence there would need one.
- Next: reviewer: rebase, `packages/front` suite.

### 2026-12-24T20:22Z · wf148-rev-T-P6-150 · review → in-progress (changes requested)
- [ ] **F1 (code defect, silent wrong value): a static method the class inherits.** When the construction uses the class by its own name, the base class is not reached. Type-valid project:

  ```ts
  export const K: number[] = [1]
  export class B { readonly v!: number
    static put(a: number[]): number { return a.push(1) }
  }
  export class C extends B { readonly n: number = C.put(K) }
  export const r = (): number => K.length
  ```

  Branch: `B` ok, `B.put` `TSL-E313`, `C`, `K`, `r` all `extracted` without a diagnostic. After a client's `new C()`, `r()` is 2 and the model says 1. The same with `B.put(K)` in the initialiser is refused as asked. Also missed: the method in the base of the base; a base that has a constructor function; the class handed over (`w(C)` with `w = (c: { put(a: number[]): number }) => c.put(K)`); `[C].map((c) => c.put(K))`.
  - Cause: `constructionReach` sets `members` when `out.refs.has(unit.key)`, but `summarise` then deletes that ref, and the whole class is read only when `reach.writes`. An inherited instance method has a row in the class (`C.put`), an inherited static has none (`types/classes.ts`: own only), so the comment "Every member of the class is extracted, so none of them writes" is false for it.
  - Fix that was tried and closes all five, task test 26 passed: at that line also scan `heritageOf(unit.node)` into `out`, as is done for `super`. Any fix that reaches the base is fine. Correct the comment.
  - Rows: `C.put(K)` with the static in the base and in the base of the base; the class handed to a function. Each red without the fix.
- [ ] **F2 (missing row): `declared.length > 0` in `instanceUse` has no killing test.** Without it the 26 tests pass, and `w(this)` (`function w(b: { shared(): number[] }): number { return b.shared().push(1) }`, `C.shared` returns `K`) and `this["shared"]().push(1)` are missed again. The branch code is right on both. Add both as rows.
- Checked and accepted:
  - Deviation 1 (a member is no reader of state that only an initialiser names): right. No row runs the initialiser (`new C` is refused `TSL-E205`, measured), so the old `TSL-E217` on `C.s` had no reason.
  - Deviation 2 (no `spec/` change): accepted, the general definition of EL-COMP-005 §2.1 covers it.
  - Instructions 2: a derived class with its own constructor is `TSL-E121` and its `super(K.push(1))` is refused, measured.
- Commands (branch tree 8f716c217, not rebased), exit 0 each: the task test, 26 passed; `pnpm typecheck:packages`; `check-front-hygiene.mjs`; `check-plan.mjs`; `check-plan.mjs --touches-diff T-P6-150`; `gen-tsir-goldens.mjs --check`. Tracker diff empty.
- Probes: 39 projects, extracted with the branch and with the `module-init.ts` of `main`. F1 is the only miss found. Two of them (cyclic `extends`, which TypeScript rejects) overflow the stack in `extractProgram` with either file, before this pass: not this task's.
- Mutants on the task test: killed: constructor dropped from `constructionCode`; field of an initialiser kept in the member reading; the class itself in the reach. Survived: `declared.length > 0` (F2); `every` → `some`, `access.kind` not asked, the heritage of the class instead of the base's for `super` in a base (no input found that tells them apart); `endsWith(".constructor")` → `endsWith("constructor")` (a static method named `xconstructor` tells them apart; a row is welcome, not required).
- Not run, because the outcome is not an approval: rebase, the `packages/front` suite, the pre-merge gate.

### 2026-12-24T20:38Z · wf148-impl-T-P6-150 · in-progress → review
- Did:
  - F1, `packages/front/src/lower/module-init.ts`, `constructionReach`: a construction that names its own class now also reads the `extends` clause of that class, so it reaches the base and the static methods the class inherits. The comment now says that only the members the class declares are extracted.
  - F1 rows: `C.put(K)` with the static in the base; in the base of the base; with a base that has a constructor function; the class handed to a function; the class handed to a callback. One row the other way: an inherited static that writes nothing leaves every outcome as it was.
  - F2 rows: `w(this)` and `this["shared"]().push(1)`.
  - The optional row: a static method named `xconstructor`.
- Acceptance:
  - `npx vitest run packages/front/test/unbuilt-class-initialiser.test.ts` → exit 0, 35 passed (26 before)
  - `npx vitest run packages/front`: not run, unticked, for the reviewer (§9.2 step 3)
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Affected tests: one `npx vitest run` of 25 files (the `packages/front` files that name `TSL-E244`, `module-init`, `class C` or are `class-*`; those of `packages/translate` that name `TSL-E244` or `module-init`; `tests/vitest-projects.test.ts`) → exit 0, 535 passed.
- Cheap gates, exit 0 each: `pnpm typecheck:packages`; `check-front-hygiene.mjs`; `check-plan.mjs`; `check-plan.mjs --touches-diff T-P6-150`; `gen-tsir-goldens.mjs --check`; `gen-corpus-lean.mjs --check`; `gen-loop-examples.mjs --check`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 88-census-generality-fresh.
- Tree: 03a08ea04f834a8118225f7ef1fad5a8662856a2 (commit 70db188ad, before this entry); base 1b6d00133, not rebased
- Baseline-only: no full check run
- Probes: 5 hand-applied mutants on the task test, 5 killed:
  - `extends` clause not read (the code before this fix) → the five inherited-static rows
  - own name no longer sets `members` → "a static method"
  - `extends` clause always read → "a derived class; the static method stands", "a derived class that reads a field of its base", "only its base writes …"
  - `declared.length > 0` removed → the two F2 rows
  - `endsWith(".constructor")` → `endsWith("constructor")` → the `xconstructor` row
  - 12 throwaway projects near F1 (the class reached through a function, an alias, a member that returns it or its base, an element access, the base naming the derived class, an inherited static that returns `K`, `this` in a base static): `K` is `TSL-E244` and `r` `TSL-E217` in all 12.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: none new
- Open: none
- Next: reviewer: rebase, `packages/front` suite.

### 2026-12-24T22:00Z · wf148-rev-T-P6-150 · review → done
- Did: approved, merged under §9.2. F1 and F2 of the previous review are closed in the code and by rows. One gap closed here instead of a bounce (§9.2 step 2):
  - `packages/front/test/support/lower-panic-sweep.ts`: `SWEEP` lists `resolveAll` for `class-member-kinds`, a read the new pass makes there. Without the row, "the sweep's list of (target, adapter query) pairs …" of `lower-panic.test.ts` fails; with `module-init.ts` of `main` it passes, so the pair comes from this task. With the row the sweep also faults that read, and nothing refused is accepted. `touches` amended on `main` first (213a10c9e).
- Acceptance:
  - `npx vitest run packages/front/test/unbuilt-class-initialiser.test.ts` → exit 0, 35 passed
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 220 files, 9985 passed (record b20d32771dc055af). The run before the `SWEEP` row: exit 1, that one test failed, 9939 passed.
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Pre-merge gate on the rebased tree, exit 0 each: `pnpm typecheck:packages`; `check-front-hygiene.mjs`; `check-plan.mjs`; `check-plan.mjs --touches-diff T-P6-150`; `gen-tsir-goldens.mjs --check`; `gen-corpus-lean.mjs --check`; `gen-loop-examples.mjs --check`; `run-check.mjs --step` for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 85-extract-callers, 88-census-generality-fresh; the task test with the eight test files the wave names, 347 passed.
- Tree: 804c28554d91a91f8cb64c63f3b7c122c5e01b52 (commit 67015bdb7, before this entry); base 213a10c9e. `main` moved after it by plan files only, so nothing was run again but `check-plan.mjs`.
- Baseline-only: no full check run
- Probes: 19 throwaway projects near F1 (`this.constructor` cast, called and handed over; the base imported under another name, through a namespace, in parentheses, generic; a sibling class that inherits the static; an overridden member handed to an inherited static; a getter; an arrow field; a destructured instance; an initialiser that only reads): `K` and `r` refused in the 18 that write, `extracted` in the one that does not.
- Mutants on the task test, 11 run before the rebase, 11 killed: `extends` clause not read (5 rows red); own name no longer sets `members` (1); `declared.length > 0` removed (2); `endsWith("constructor")` (1); whole class never read (8); read whenever a member is used (2); read whenever it writes (6); rule off (29); member reading off (7); base chain off (4); `super` heritage off (1).
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: none new; 1 and 2 were accepted in the previous review
- Open: none
