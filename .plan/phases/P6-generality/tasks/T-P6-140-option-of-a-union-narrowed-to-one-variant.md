---
id: T-P6-140
title: "An option of a tagged union narrowed to one variant (`if (u?._tag === \"B\") …; return u?._tag`) is read as that variant's record and emits ill-typed Lean"
phase: P6
lane: translate
status: review
owner: wf146-impl-T-P6-140
claimed_at: 2026-12-24T19:50Z
size: S
priority: normal
depends_on: [T-P6-128]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/narrowed-nilable-variant.test.ts"
  - "packages/translate/test/fixtures/narrowed-nilable-variant/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-140 — an absent union narrowed to one variant

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf143-rev-T-P6-128`, the reviewer of T-P6-128, who met it in a probe.

## Goal
A local declared `U | undefined`, `U | null` or `U | null | undefined`, for a tagged union `U`, read whole or for its tag after the checker has narrowed `U` to one variant while a nil is still possible, emits Lean that compiles and agrees with Node, or is refused.

## Why
Extracted with no diagnostic, emitted with no refusal and rejected by Lean ("Invalid field `_tag`: … of type `Union_U`", and "Invalid field `a`" for `value`):

```ts
export type U = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: string }
export function rest(u: U | undefined): string | undefined { if (u?._tag === "B") return "b"; return u?._tag }
export function restBoth(u: U | null | undefined): string | undefined { if (u?._tag === "B") return "b"; return u?._tag }
export function value(u: U | undefined): U | undefined { if (u?._tag === "B") return undefined; return u }
```

The checker types the second read `A | undefined`, so the receiver is an option of a record, and the Lean value is still the option of the declared union (`narrow` in `expr.ts` returns no narrowing when the use type is an option). T-P6-97 fixed the same cause for a union of primitive members. It is loud, never a wrong value, and `rest` and `value` fail without T-P6-128's rule. The same read after a write in the narrowed branch (`if (x?._tag === "B") { x = undefined } return x?._tag`) fails the same way.

## Read first
- `narrow`, `optionTagUnion` and `emitOptionTag` in `packages/translate/src/expr.ts`; T-P6-97 (its fix for primitive members), T-P6-128, T-P2-81

## Instructions
1. Record the failure red through the real compiler, for the three nil forms, the tag and the whole value.
2. Narrow the option of the declared union to the option of the variant at one place, so the tag read and the value read share it. Probe a field and a tuple member as the receiver too.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/narrowed-nilable-variant.test.ts` → exit 0: Node-vs-Lean rows with each nil and a present value of each variant
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or deferred to the sentinel, §9.2)

## Out of scope
- An alias of a tagged union with a nil (T-P6-139).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T20:09Z · wf146-impl-T-P6-140 · in-progress → review
- Did: `packages/translate/src/expr.ts`: `narrowedPayload` (the one place, T-P6-97) now takes the payload of any optional read through `presentNarrowing`, so a tagged union narrowed to one variant goes through `tsAs_<tag>` as a union of primitive members does, for a local, a field (through a chain too), a tuple member and an element; each nil stays its own and a wrong narrowing is a model failure. The tag of an option of one variant is the variant's literal under `Option.map` (`optionTagFn`, `optionTagOf`, replacing the private `optionTagUnion`); a `tagEq` test of an option of a class record projects its `_tag` (`optionRecordTag`). New test, fixture, `fixtures/README.md` row, one `SPAWNING_TESTS` entry.
- Red first: the fixture on the unchanged translator was rejected by Lean ("Invalid field `_tag`", "Invalid field `a`", "Application type mismatch … Nilable Union_U").
- Acceptance:
  - `npx vitest run packages/translate/test/narrowed-nilable-variant.test.ts` → exit 0, 6 tests (Node-vs-Lean rows, a lying predicate, a control, text, refusals)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `npx vitest run packages/translate` → not run by the implementer (§9.2 rule 1): the reviewer's pre-merge gate; unticked
  - `pnpm check` → deferred to the sentinel (§9.2); unticked
  - 17 related translate test files, `tests/vitest-projects.test.ts` and `tests/translate-form-guard.test.ts` → exit 0, 19 files, 93 tests
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-140`, `gen-loop-examples.mjs --check`, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 12-fixture-types` and `--step 74-corpus-lean` → exit 0 each
- Tree: 78a2244b2f94ee0d11ea1befa345e44e6f852375 (before this entry); base a312a5915
- Baseline-only: not measured (no suite, no full check run)
- Probes: 13 hand-applied mutants, 13 killed, all by `narrowed-nilable-variant.test.ts`:
  - rows test: payload narrowing never applied; both nils treated as one; no-place guard removed; non-option guard removed; variant tag branch removed; variant tag name test removed; option guard of the tag removed; class record tag removed; its `heldTag` test inverted
  - text test: the left, and the right, side of a compared tag ignored in `eq`
  - refusal test: union tag name test removed; intersection not refused
  - Three of them survived the first run (union tag name test, option guard of the tag, left side of `eq`); the rows `second`, `present` and `sameTagLeft` were added for them.
- Regenerated artifacts: unchanged
- Hub: `packages/translate/src/expr.ts`: clean (shared, no co-holder)
- Flakes: none
- Deviations: the two unticked lines above.
- Open: two forms are refused (TSL-E500), not emitted: `u || d` where `u` is narrowed to a variant and the result is the union (the existing "no single Lean carrier" rule; `u ?? d` emits), and a value a type predicate narrows to an intersection with a record the union does not hold, read whole or for a field of it (ill-typed before).
- Next: review.
