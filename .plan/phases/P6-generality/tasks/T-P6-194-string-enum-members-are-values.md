---
id: T-P6-194
title: "The TSIR of a string enum holds its member names, not its values: the codec rejects every real value of `enum Color { Red = \"red\" }`"
phase: P6
lane: front
status: done
owner: wf168-impl-T-P6-194
claimed_at: 2026-12-25T06:58Z
size: S
priority: critical-path
depends_on: [T-P6-186]
human_gate: null
touches:
  - "packages/front/src/types/collect.ts"
  - "packages/front/test/string-enum-values.test.ts"
  - "packages/front/test/fixtures/string-enum-values/**"
  - "packages/front/test/types.test.ts"
  - "packages/translate/test/literal-node-text.test.ts"
  - "packages/translate/test/union-keyed-maps.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-392
---

# T-P6-194 — a string enum's declaration holds its values

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf165-impl-T-P6-186`.

## Goal
The `members` of an `enum` declaration are the strings its values are, for a TypeScript string enum as for a union of string literals.

## Why
Pass 3 of `collectTypeDecls` registers `{ k: "enum", members: memberNames }`: the names. Every reader takes `members` as values. At c64f22ee4:

```ts
export enum Color { Red = "red", Blue = "blue" }
export function isRed(c: Color, s: string): boolean { return c === s }
export function size(s: ReadonlySet<Color>): number { return s.size }
```

`members` is `["Red","Blue"]`; `valueCodec.encode("red", Color)` throws `expected a member of Color, got "red"`, `encode("Red", Color)` answers `{ k: "str", value: "Red" }`, and `encode(new Set(["red"]), ReadonlySet<Color>)` throws `key "red" is outside the key type`. So DRT draws strings the program never holds, and the oracle's decoder (`KeyKind.strIn`, `decEnum`) rejects those it does. An enum whose names equal its values hides it. Emitted functions are not affected: the carrier is `JsString`.

## Read first
- pass 3 in `packages/front/src/types/collect.ts`; `mapUnion` in `packages/front/src/types/map-type.ts` (a synthesized enum holds the values, sorted)
- the readers of `members`: `keyFormOf`, `build` and `check` in `packages/tsir/src/value.ts`, `slotEnum` in `packages/translate/src/convert.ts`, `packages/front/src/adapters/effect.ts`, `packages/drt/src/run.ts`, the doc comment in `packages/translate/src/type-decls.ts`

## Acceptance criteria
- [x] `npx vitest run packages/front/test/string-enum-values.test.ts` → exit 0: values that differ from their names round-trip through `valueCodec`, alone, in a set and as a map's key, and a name that is no value is rejected
- [x] the `--check` of the goldens, corpus and loop generators → exit 0 (a changed output is added to `touches` first)
- [x] Hand-applied mutants of the new branches are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- An enum member as an expression (`Color.Red`, `TSL-E213`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T07:40Z · wf168-impl-T-P6-194 · in-progress → review
- Did: pass 3 of `collectTypeDecls` (`packages/front/src/types/collect.ts`) declares the values of a string enum, in the order of its members, each once; the names still key the refused enums. New test and fixture `string-enum-values`. Three tests pinned the names and now pin the values: `types.test.ts`, `literal-node-text.test.ts`, `union-keyed-maps.test.ts`. EL-COMP-005 §3 says what `members` are (CCR-EL-392). The other readers of `members` took values already and are unchanged.
- Acceptance:
  - `npx vitest run packages/front/test/string-enum-values.test.ts` → exit 0, 4 passed (3 of the 4 fail without the fix)
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` → exit 0 each on the rebased tree, no output changed
  - mutants, by hand, all killed by `string-enum-values.test.ts` (below)
  - `pnpm check` → deferred to the sentinel (§9.2), unticked
- Affected tests: 28 files (18 front, 8 translate, 2 cli drt: the files whose fixture has a string enum) → exit 0, 806 passed, on the rebased tree.
- Cheap gates: `pnpm typecheck:packages` 0, `check-front-hygiene` 0, `check-plan` 0, `check-plan --touches-diff T-P6-194` 0, `check-registries` / `check-links` / `check-ccr` 0. Check-steps 12, 60, 70, 71-census-freshness, 71-tsir-determinism, 72, 73 passed before the rebase onto T-P6-160; after it only the generators, typecheck and tests above were run again.
- Tree: a4210c9297ea8c91bdb290c63d964be9e02f4dad (without this entry); base 9e8c58af0
- Baseline-only: not measured (no whole suite, §9.2 rule 1)
- Probes: `members: [...values]` → `memberNames` → 3 tests; `values.add(value)` → `add(memberName)` → 3 tests; the `Set` → a list (a repeated value kept) → "declares the values"; `else stringOnly = false` removed → "still refuses an enum with a value that is no string"; the values sorted → "declares the values". 5 of 5 killed.
- Regenerated artifacts: unchanged
- Flakes: the first run in the new worktree failed 3 real-Lean tests (one in each of `literal-node-text`, `module-statements`, `union-keyed-maps`) at 1-minute load about 98; the one message read was a Lean deprecation warning (`TsLean/Fixpoint.lean:89`), most likely Lake rebuilding the copied `.lake`, not confirmed. The three files run again (load 46) failed only at the two pinned names, and pass in the final run.
- Deviations: 1. The claim left `spec/components/005-tsir-v0.md` out of `touches` because T-P6-160 held it, and was made on the rest; an amendment put it back after T-P6-160 merged, before the file was edited. 2. `touches` += `literal-node-text.test.ts` (in the claim) and `union-keyed-maps.test.ts` (amendment): both pinned names.
- Open: none
- Next: nothing depends on the order of `members`; a declared enum keeps the source order, a synthesized one is sorted.

### 2026-12-25T07:42Z · wf168-rev-T-P6-194 · review → in-progress
- Verdict: changes requested (reviewed at bd968de27, base 9e8c58af0). One defect in the code; the rest is accepted.
- [ ] **A string enum declared in two parts loses the values of all parts but the last.** Pass 3 of `collectTypeDecls` (`packages/front/src/types/collect.ts`) builds `values` for one declaration statement, and `declareType` of the second statement replaces the first under the same id. For `export enum Merge { A = "a1" }` and `export enum Merge { B = "b1" }` (one TypeScript enum, accepted by the checker) `members` is `["b1"]`: `valueCodec.encode("a1", Merge)` throws `expected a member of Merge, got "a1"`, and `encode(new Set(["a1"]), ReadonlySet<Merge>)` throws `key "a1" is outside the key type`. That is the symptom of this task, so the Goal and the new sentence of EL-COMP-005 §3 ("`members` are the strings a value of the type may be") do not hold. `main` loses the first part too (`["B"]`); it is no regression. Two parts of an interface already give one record of both.
  Wanted: the declaration holds the values of every part, in source order, each once.
- [ ] **Tests for it** in `string-enum-values`: both parts' values in `members`, their round trip alone and in a set, and a value that both parts hold kept once. An enum of which one part holds a number stays `TSL-E114` at its uses, whichever part comes first (it does today: keep it, and pin both orders). Mutant to kill: the values of one part alone.
- Acceptance re-run: `npx vitest run` of the four changed test files → exit 0, 56 passed; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check` → 0 each. Cheap gates: `typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-194`, `check-registries`, `check-links`, `check-ccr` → 0 each. Tracker diff empty.
- Mutations (reviewer): members reversed; first value dropped; names appended to the values; only a value written as a string literal taken; a number taken as its text → 5 of 5 killed by `string-enum-values.test.ts`.
- Probes that hold: a lone surrogate, the empty string, escapes, a value from a `const`, a parenthesised value, a one-member enum, an enum as the tag of a union, an enum beside a union of the same literals (each its own declaration). A template or `"x" + "y"` value is refused `TSL-E114`.
- Deviations 1 and 2 of the implementer: accepted (both amendments are on `main` before the edits they cover; the two tests pinned names).
- Not run: the pre-merge gate (§9.2 rule 3), which belongs to an approval.

### 2026-12-25T08:03Z · wf168-impl-T-P6-194 · in-progress → review
- Did: both findings of the review. Pass 3 of `collectTypeDecls` keeps the values by declaration id (`enumValues`), so each part of a merged enum adds its values to those of the parts before it and the declaration holds all of them, in source order, each once. `string-enum-values`: the enums `Merge` (two parts that share a value), `NumberLast` and `NumberFirst`; 4 new tests: the members, the round trip of both parts' values alone and in a set, and `TSL-E114` at the uses for either order. The row of the fixture in `fixtures/README.md` names them.
- Acceptance:
  - `npx vitest run packages/front/test/string-enum-values.test.ts` → exit 0, 8 passed
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` → exit 0 each, on the rebased tree
  - `pnpm check` → deferred to the sentinel (§9.2), unticked
- Affected tests: the 47 files that declare an enum, inline or in their fixture (30 front, 15 translate, 2 cli) → exit 0, 1142 passed, before the rebase onto T-P6-175. After it, `string-enum-values`, `types`, `merged-declaration-outcome`, `literal-node-text` and `union-keyed-maps` → exit 0, 71 passed.
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-registries`, `check-links`, `check-ccr` → 0 each on the rebased tree; `check-plan`, `check-plan --touches-diff T-P6-194` → 0 each. Check-steps 12, 60, 71-census-freshness, 71-tsir-determinism, 72, 73 → 0 each before the rebase, which brought only `packages/translate` and `fixtures/README.md`.
- Tree: e3097e90e0b292f5b80bd80a6efc7b36db4ad2ac (without this entry); base 979787435
- Baseline-only: not measured (no whole suite, §9.2 rule 1)
- Probes: the values of one part alone (`enumValues.get(entry.id) ??` removed) → both merged-enum tests; the set not stored → both; one set for all enums → "declares the values", "declares the values of both parts"; the order reversed → the same two; the refused enum's id kept in `ids` → the `TSL-E114` tests. 5 of 5 killed.
- Regenerated artifacts: unchanged
- Flakes: a first selection of the affected tests was too wide (519 files); I stopped it, and it is no evidence. Until then it had one failure, `packages/cli/test/drt-gate.test.ts` "a request that never answers is div?", which passed alone (1-minute load at the failure not recorded, between 34 and 54; 52 at the pass).
- Deviations: none
- Open: T-P6-200 (filed): a merged enum of which one part holds `1e999` is extracted at its uses with the values of the other part alone, on `main` too; and a merged enum refused `TSL-E114` leaves a declaration of its string part, which no use reaches.
- Next: none

### 2026-12-25T08:17Z · wf168-rev-T-P6-194 · review → done
- Verdict: approved (§9.2). Both findings are closed: `members` holds the values of every part of a merged enum, in source order, each once, and the 4 new tests pin it.
- Acceptance re-run: `npx vitest run` of the four changed test files → exit 0, 60 passed; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check` → 0 each; `pnpm check` → deferred to the sentinel (§9.2).
- Mutations (reviewer), run on `string-enum-values.test.ts`: the parts read under another key than they are stored; the values added after the first part not kept for the next; the first value of an earlier part dropped; only the last two values kept; a repeated value moved to its last place; an enum with at least one string declared in spite of a number → 6 of 6 killed. The values kept by name instead of by id: survives, equivalent, because `collectTypeDecls` runs once per file and gathers top-level statements only, where a name has one id.
- Probes that hold: three parts of a `const enum` with other declarations between them; an empty first part; a part whose value is a member of another enum; a namespace's merged enum (a synthesized enum of both values); two files with an enum of the same name.
- Found: an enum whose parts are in two files (scripts) holds the values of one file's part. `main` does the same, and it is outside this task's findings: added to T-P6-200, which already completes the merged enums (plan commit on `main`).
- Pre-merge gate, at base 979787435, load about 50: `heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0 and `packages/translate` → exit 0 (10215 passed (10215) and 4047 passed (4047)); the ten static steps → exit 3, their pass; check-steps 71-census-freshness, 71-tsir-determinism, 72, 73 → 0; every `*guard*` test file → 0; the eight extra test files of the wave's prompt → 0.
- Cheap gates: `typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-194`, `check-registries`, `check-links`, `check-ccr` → 0 each. Tracker diff empty.
- Rebase after the gate: only plan commits (task files and trackers); `check-plan` and the touches diff run again → 0.
- Regenerated artifacts (R4): none listed, none changed. Baseline-only: yes (no failure at all in the two suites).
