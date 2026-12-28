---
id: T-P6-438
title: "An intersection that narrows a field of a record is refused TSL-E108: `Trace & { readonly allowed: true }`"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-27T21:49Z
size: M
priority: normal
depends_on: [T-P6-413]
human_gate: null
touches:
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/test/intersection-narrows-a-field.test.ts"
  - "packages/translate/test/intersection-narrows-a-field.test.ts"
  - "packages/translate/test/fixtures/intersection-narrows-a-field/**"
  - "packages/translate/test/recorded/requests/translate/intersection-narrows-a-field.json"
  - "spec/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "fixtures/README.md"
  - "vitest.config.ts"
  - "spec/components/016-construct-coverage.md"
  - ".reports/tsl/census/**"
  - "packages/translate/src/expr/tags.ts"
  - "packages/translate/src/expr/spread-merge.ts"
  - "packages/translate/src/expr/spread-update.ts"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/support/runs-as-node.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "spec/changes/CCR-EL-469.md"
  - "packages/translate/test/constants-of-a-type.test.ts"
  - "packages/translate/test/fixtures/constants-of-a-type/claims.ts"
kpis: [TSL-C3]
adrs: []
evidence: ["61c21138f"]
ccr: CCR-EL-469
---

# T-P6-438 — An intersection that narrows a field is a record with the narrower field

> **Filed 2026-12-27T21:49Z under PROTOCOL §16** by obj-O5, on the coordinator's order. Found by the census of T-P6-413.

## Goal
`A & B` of records is the record of all their fields, also where both have a field and its types differ: the field has the type that the checker gives it in the intersection.

## Why
```ts
export type AllowingTrace = Trace & { readonly allowed: true }   // TSL-E108: conflicting types for property allowed
```
In qadi 26 diagnostics follow from this and from `DenyingTrace`: `Decision`, `DecisionOutcome`, `SinkRecord` and `StoredRecord` hold them, so the refusal is named at each use of these types.

## Read first
- The refusal "conflicting types for property" in `packages/front/src/types`
- EL-COMP-018, and the widening of one record to another in `packages/translate/src/convert.ts`

## Instructions
1. One rule for every such intersection, not for these two types: the type of a shared field is the one the checker gives the property of the intersection, when that maps and is one of the types written, or a literal of it. Measure first which other forms occur.
2. A field that no value can have (`string & number`) stays refused.
3. A value of the intersection lands at each of its members by the conversion of records. A value of a member lands at the intersection only where the program shows the narrower field (a predicate, a literal).
4. A recursive member keeps its own type below: the children of an `AllowingTrace` are `Trace`.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/intersection-narrows-a-field.test.ts packages/translate/test/intersection-narrows-a-field.test.ts` → exit 0, red before the change
- [x] Values built, narrowed by a predicate and passed at both types equal Node in real Lean: a literal, a variant of a union, an optional field made required, a recursive record, a type of another module
- [x] What no value can have, and a method or a function field whose types differ, stay refused with a clear message
- [x] The census of qadi before and after, with the reason for each code that rises
- [x] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An intersection with a member that is no object (`ZodIssueOptionalMessage & …` over a union).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T23:45Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the coverage row of an intersection, and the census of qadi, whose outcomes change.

### 2026-12-28T01:03Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the spread of a record that a type predicate claims, and the recordings. An intersection that narrows a field makes the claim of three functions of `text-cast-to-a-tag` a checked one, and they ended in a model failure.

### 2026-12-28T01:34Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the helper that runs functions as Node, which can now say where the model must fail.
- `depends_on`: T-P6-426 is out. It was there for the order of the work alone: the branch stands on T-P6-413 without it, and no source file is changed by both.

### 2026-12-28T02:30Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the panic sweep, whose list has the new read of the checker.

### 2026-12-28T02:30Z · obj-O5 · handoff (review)
- **Tree:** branch `tsl/O5-intersection-narrows-a-field`, worktree `../tsl-O5-intersection-narrows-a-field`, code 61c21138f, tree b99fca606b9ed739bc154b8b08a2617ff2c99d1c, on T-P6-413 at 9c0b1c4df. It lands after T-P6-413. Spec: CCR-EL-469, EL-COMP-016 1.33, `spec/README.md` 1.455 (to renumber at the landing).
- **Rule of the front end** (`narrowerField`, `packages/front/src/types/map-type.ts`): where members of an intersection have a field of different types, the record has the narrower one, the type that is assignable to the other and not the other way round. `TSL-E108` stays where neither holds the other, where each holds the other but they are not one type, and where the narrower field may be absent and the wider one may not.
- **A check that is loosened** (`spreadSource`, `packages/translate/src/expr/tags.ts`, used by `{ ...a, ...b }` and `{ ...a, f: v }`). Before: the spread of a record that a type predicate claims checked the whole claim, and a false one was a model failure. Now the source is read as the record that is stored, without that check, when EVERY field and tag that the claim changes is settled:
  - a later source always gives it: a property of the literal, a spread whose field is required, or a conditional spread that gives it in both branches. Nobody reads the earlier value. A later source that gives `undefined` in a required field replaces it too, as in Node; or
  - it is a tag of the record made, and the stored record has the field: `mergedTag` checks it once every source has given its own.

  One claim that is not settled, and the whole claim is checked as before. Why it was needed: with the rule of the front end three functions of `text-cast-to-a-tag` (`laterKinds`, `heldOptional`, `optionalKinds`), which equalled Node, are typed by an intersection and ended in a model failure.
- **Where the claim must still be checked** (`checked.ts`; the claim is false for 2 and 30, and Lean gives exactly `ModelError.unsupported` there, never a value; for 0 and 1 Node's value):
  - the field is read before the spread (`readBefore`), given to a function before it (`passedBefore`), or read in the later source itself (`readInLater`);
  - the claimed record is the LATER source (`replacedBefore`);
  - the later source has the field only optionally (`perhaps`, `perhapsAt`), or in one branch (`inOneBranch`).

  Not checked, and equal to Node also where the claim is false: the later source gives `undefined` or `string | undefined` in a required field (`byUndefined`, `byUndefinedField`, `byTextOrUndefined`), and the field is read after the spread, as it is stored (`readAfter`).
- **Acceptance:**
  - [x] Both test files: 14 passed with `text-cast-to-a-tag`. Without the rule of the front end (mutant `ruleOff`) they are red.
  - [x] 41 functions equal Node in real Lean, 7 of them with the model failures above, and a wrong answer is rejected: a literal, a variant, an optional field made required, a recursive record, a type of another module.
  - [x] Refused: `refused.ts` (4, `TSL-E108`), `lacking.ts` (6, `TSL-E500`: the stored record has no such field and no source gives it).
  - [x] Census of qadi: extracted 110 → 112 (`isAllowed`, `encodeDecision`), type-only 365 → 371, refused 511 → 503, `TSL-E108` 31 → 5. `TSL-E101` 65 → 82: an `unknown` in a field, hidden behind `TSL-E108` before. `TSL-E213` 88 → 89. No declaration is worse. Step 71 is fresh on this tree.
  - [x] Mutants: 8 of `narrowerField`, all killed. 15 of the spread on the final sources: 14 killed, one of them (`sameTag`) by a row added for it. `fieldHeld` survives and cannot be killed: a field that is a tag of the record made is also a claimed tag, and the next line checks it.
  - [ ] `pnpm check`: at the landing.
- **Programs that change** (compare-outputs against 9c0b1c4df, 652 programs): five, `array-claimed-nils`, `false-theorems`, `field-added-by-predicate`, `text-cast-to-a-tag`, `unsound-programs`; one is new. In each the only difference in Lean is an added record declaration, the named intersection, with its codec. No line of a function changed.
- **Checks on this tree:** `record-tsir --check` 433 clean; 430 tests in the files of spreads, claims, tags and predicates; steps 12, 60, 70, 71 (both), 72, 74, 82, 83, 84, 85 and the five spec checks: exit 0; the panic sweep has the new read of the checker: every position of `isAssignable` in `panic-survivors` faulted in turn (2 passed), and its three test files at the normal sampling (380 passed). After the runs above only the list of the sweep changed.
- **Found by the wider run and repaired:** a claimed tag that the stored record lacks threw in the translator, for one version of the rule; `field-added-by-predicate.test.ts` caught it.
- **Deviation:** a function-typed field follows the same rule as any other. A read of a field that an intersection types with two functions is refused `TSL-E230` (noted at O5).
- **Found, not repaired here (O5 list):** a claimed record that goes back to a place of its stored type is still checked.
- **Not run:** the gate, a whole package suite, the DRT mutation run, Stryker.

### 2026-12-28T02:43Z · obj-O5 · done
- **Review:** approved at 11b170c10 by agent a868d9042a7000864, who ran about 140 programs with predicates that lie; none gave a false result. The coordinator passed the approval on; the code is unchanged since 61c21138f.
- **Landing:** in one gate with the first train, after T-P6-453, led by a6d5d3ccf06a634c7. The box of `pnpm check` stays open until that gate.
- **Found by the review, older than this task:** the spread of a conditional over a record that a predicate claims to be a variant (`{ ...u, ...(n > 1 ? { x: 8 } : { k: "c" as const }) }`) throws in the translator (`spreadMerge needs a record type`). Repaired in a slice of its own.

### 2026-12-28T07:50Z · obj-O5 · repair after the approval
- `const w = { ...BB, ...t, z: 4 }`, where `BB` has the constant `k: "b"` and only a type predicate says that the optional `k` of `t` is `"a"`, was accepted before this task and refused `TSL-E500` with it (`a9` and `f5` of `constants-of-a-type/claims.ts`). The spread reads the stored record since then, so `mergedTag` asks each source for its tag, and it knew no record with another constant. Such a record never gives the tag: the model fails where no later source gives it.
- Found by `constants-of-a-type.test.ts` on the joint head. That file was red on 7578ae0fd too, and the handoff above did not run it.
- Two rows more, `a10` and `f6`: the same after a constant of another kind. Red before the change (`a9`, `f5`) and with the check left out (`f5`, `f6`).
- **Review of the repair:** approved at 42dfcdb6c by agent a868d9042a7000864 (obj-O1-rev-430): 308 functions at three values each, in Lean against Node, no false result; of 872 functions 80 go from `TSL-E500` to accepted and no other changes its status. It did not read the new recording; a6d5d3ccf06a634c7 ran `record-tsir.mjs --check` on the joint head.
