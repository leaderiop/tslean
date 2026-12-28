---
id: T-P6-457
title: '`Object`, `Reflect` and the global object are harmless only in a form the scan knows in full; `const { keys } = Object` is accepted again'
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-28T02:25Z
size: S
priority: critical-path
depends_on: [T-P6-321, T-P6-441, T-P6-449]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/members-handed-on.test.ts"
  - "packages/front/test/support/members-handed-on.ts"
  - "packages/front/test/fixtures/members-handed-on/**"
  - "packages/front/test/refused-writers.test.ts"
  - "packages/front/test/fixtures/refused-writer-forms/**"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/test/chosen-this.test.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/translate/test/recorded/**"
  - ".reports/tsl/census/qadi.json"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-483
---

# T-P6-457 — a list of what is harmless, not of what is dangerous

> **Filed 2026-12-28T02:25Z under PROTOCOL §16** by obj-O1. Asked for by the coordinator after the third review of T-P6-449 found new spellings again. An edge of T-P6-316.

## Goal
The scan of code that is not modelled names the forms in which `Object`, `Reflect` and the global object do nothing, and takes every other appearance of them for code that can write anything. A function taken out of them by a known name is that built-in, so right programs come back.

## Why
T-P6-449 lists dangerous forms, and three reviews each found another: `globalThis["Reflect"].get(Object, "assign")`, `globalThis.globalThis.Reflect`, `Object[g]` with `g = "getOwnPropertyDescriptor" as const`. T-P6-321 refuses the constants of the forms found, by its rule for state that is handed on; the scan itself still judges a name in three places.
T-P6-321 also gives up right programs: a constant handed to `keys` after `const { keys } = Object`.

## Read first
- `packages/front/src/lower/module-init.ts`: `scan`, `reference`, `knownFunction`, `choosesThisAt`
- EL-COMP-005 §2.1

## Instructions
1. One function says what a member name hands on, for `o.m`, `o["m"]` and `o[k]` with known names.
2. One function says whether an appearance of a root is recognised.
3. A local name whose one value is a member of a root counts as that member.
4. Rows: the eight forms of the third review; forms given up on purpose; the right programs that come back; a neighbour of each that must stay refused.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/members-handed-on.test.ts packages/front/test/module-init-names.test.ts packages/front/test/refused-writers.test.ts packages/translate/test/unsound-programs.test.ts` → exit 0
- [x] Hand-applied mutants are killed
- [x] `node scripts/compare-outputs.mjs --base <base>`: each difference explained, each lost program named
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T02:25Z · obj-O1 · claim
- Branch `tsl/O1-roots`, worktree `../tsl-O1-roots`, on `tsl/O6-O5-O1-landing` at d498e36e6. `module-init.ts` is shared with T-P6-455 (`stringKeys`), which this task does not change.

### 2026-12-28T04:58Z · obj-O1 · claimed → review
- Did, in `packages/front/src/lower/module-init.ts`: `memberNamed` is the one place that says what a member name hands on, for `o.m`, `o["m"]` and `o[k]` with known names. `isRecognised` lists the forms in which `Object`, `Reflect` and the global object do nothing; in every other form they are any code and can write anything (`rootNamed`). A local name whose one value is a member of a root is that built-in (`takenBuiltin`). `catalogue.ts` has the new fact `handsOnNothing` for 16 static members of `Object` and `Reflect`. EL-COMP-005 §2.1, *The roots*.
- Joined with T-P6-455 on `tsl/O1-roots-and-keys`, so the measurements below are of both. How each conflict was solved; where both rules speak, the stricter one holds:
  - `["m"]` and `[k]`: `keyedRead` and `stringKeys` of T-P6-455 decide which names a key can be, `memberNamed` judges each of them. The literal types that this task read are gone. An unknown key is the branch of T-P6-455; `Object[k]` is any code at the name `Object` already.
  - `memberByName`: `__lookupGetter__` and `prototypes` for an unknown key from T-P6-455; "is this `Reflect`" is what either rule accepted.
  - A pattern that takes a member which reads others by name is any code. The test moved into `takes`, so it holds also where `Reflect.get` or a descriptor reads such a member. Neither task had that.
  - Found while joining: a method named `getOwnPropertyDescriptor` of any object counted as the built-in when it was given `Object`. It has to be a member of a root now; one row.
- Acceptance:
  - `members-handed-on`, `computed-key-of-a-class`, `dictionary-prototype`, `refused-writers` → 477 passed. `unsound-programs`, `module-init-names`, `module-state-chosen-this`, `module-state-doubt`, `chosen-this`, `mutation-catalogue`, `builtin-facts-guard` → 1,304 passed. `lower-panic-fixtures` → 146 passed.
  - `record-tsir.mjs --check` → 435 recordings are what the front end gives. Steps 12, 60, 70, 82, 83, 84 → ok.
- Tree: efe411f5d on 9e55bd50a, and one commit with four rows. The runs were on 9ea3b8a59 (477 tests, compare-outputs, the census) and 1b0003038 (the rest). Those differ in one comment, the list of the panic sweep and four recordings; efe411f5d has the source and tests of 1b0003038. The head after it adds four rows: two of the review, two for survivors of the join.
- Outputs: `compare-outputs: 15 of 663 programs changed (outcome 4, TSIR 15, Lean 3); 1 new, 0 gone; 7a7e28d00 → 9ea3b8a59`.
  - Lost, all of them: `byPort`, `byPortYield`, `byPortValue` of `dictionary-prototype/effect.ts` (TSL-E217), for the rule of T-P6-455. Gained: none in a program that is on main.
  - The other three programs with another outcome are fixtures of this task. `keys` left `given-up` and is a row that is accepted. The writers of `members-handed-on` and `takenValues` are programs of their own, because one that is any code hid the rest.
  - No declaration of zod, tempo, luxon, std-semver or compare-versions changes, so the 44 that T-P6-321 gained all stay. In zod and tempo the text of entries of module constants names other writers.
- qadi: the census equals the committed `qadi.json`. The package core as one program: 995 declarations, 115 extracted, none differs.
- What the rule costs: refused code that hands `Object` or `Reflect` itself on (`[Object]`, `{ ...p } = Object`, `Object[k]`, `const p = Object.prototype`, `Object.values({ a: Object })`) gives up the constants of the program. No real project here has that.
- Of the three programs that T-P6-321 wanted back, one is: a constant handed to `keys` after `const { keys } = Object`. `FAIL_CLOSED` and `UNTRUSTED_DECODE_OPTIONS` of qadi stay refused, as on main. They are T-P6-467.
- Probes: 27 mutants of this task (roots, forms, patterns, the names of `memberNamed`), all killed; one of them after a row for a `let` with a first value was added. 4 of the join: 2 killed, 2 survived for want of a row (a reader taken out of an object that a client gives, and `h.Reflect.get`), killed since.
- Review: a868d9042a7000864 approved the code of this task at 9f8a0175d and of the join at 1b0003038, with about 150 programs of its own and 1,200 of `module-state`. a7fb9eca0ca867727 read the join. Two rows of a6d5d3ccf06a634c7, a member that a library calls by a constant key and by a claimed one, are refused TSL-E244 on this head and accepted on 7a7e28d00. They are members that the scan has to doubt, no false results: in Node the constant keeps its value, because the function never runs.
- Baseline-only: no full run (§9.2).
- Regenerated artifacts: the catalogue golden (the new fact only); four recordings of T-P6-455.
- Flakes: none.
- Evidence: this entry.
- Deviations: the seven commits of `tsl/O1-roots` are one commit on the landing.
- Open: T-P6-461, T-P6-466, T-P6-467.
- Next: `done` by the reviewer, then `gate.mjs --task T-P6-455 --task T-P6-457`, after the landing of T-P6-454, T-P6-429 and T-P6-439.

### 2026-12-28T05:02Z · obj-O1-rev-430 · review → done
- Did: independent review of this task at 9f8a0175d, of the join with T-P6-455 at 1b0003038, and of its rebase efe411f5d. This head adds four test rows to efe411f5d and changes no other line of `packages`, `scripts`, `spec`, `lean` or `tests`; the list of changed recordings is the same. The four rows were read: each asks for a refusal, and each is right, for the code hands on a member that can write.
- Acceptance, run by the reviewer on this head: `computed-key-of-a-class`, `members-handed-on`, `module-state-chosen-this` → 1,261 passed. The other runs are the author's. `pnpm check`: deferred to the sentinel (§9.2).
- Tree: 3d3d01bd22d2f154a37209aeb8af5bc8e97b2f81, head 6536cdc16 of `tsl/O1-roots-and-keys`; base 937e1ae23.
- Baseline-only: no
- Probes: see the entry of T-P6-455 of the same time. The census of qadi and its package core as one program were compared by the reviewer on 9ea3b8a59: no declaration differs. The author's mutants were not repeated.
- Regenerated artifacts: the catalogue golden and four recordings.
- Flakes: none
- Deviations: `FAIL_CLOSED` and `UNTRUSTED_DECODE_OPTIONS` of qadi stay refused, as on main; accepted by the coordinator, a slice under O1 after the landing.
- Open: T-P6-461, T-P6-466.
