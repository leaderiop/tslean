---
id: T-P6-194
title: "The TSIR of a string enum holds its member names, not its values: the codec rejects every real value of `enum Color { Red = \"red\" }`"
phase: P6
lane: front
status: review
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
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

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
