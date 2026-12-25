---
id: T-P6-164
title: "A value narrowed to some of its union's variants is emitted at the whole union (`u.k !== \"b\"` read as the declared rest)"
phase: P6
lane: translate
status: done
owner: wf156-impl-T-P6-164
claimed_at: 2026-12-25T01:33Z
size: M
priority: normal
depends_on: [T-P6-134]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/narrowed-to-some-variants.test.ts"
  - "packages/translate/test/fixtures/narrowed-to-some-variants/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-164 — a value narrowed to some variants of its union

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf148-impl-T-P6-134`, which met it in a probe.

## Goal
A read of a tagged union the checker narrowed to several of its variants is a value of the union of those variants, and that value lands at the whole union.

## Why
Where the program also declares the rest (`NotB`), the two are two Lean inductives. `local` is extracted, emitted with no refusal and rejected by Lean (`some u` at `Union_Shape`); the other three are refused (`TSL-E512`, no conversion). Loud, never a wrong value:

```ts
export type Shape = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly s: string } | { readonly k: "c"; readonly n: number }
export type NotB = Extract<Shape, { k: "a" | "c" }>
export function tag(u: NotB): number { return u.k === "a" ? 1 : 2 }
export function local(u: Shape): NotB | null { if (u.k !== "b") return u; return null }
export function wide(u: Shape): Shape | null { if (u.k !== "b") return u; return null }
export function pass(u: Shape): number { return u.k !== "b" ? tag(u) : 0 }
export function wideList(us: readonly Shape[]): Shape[] { return us.filter((u) => u.k !== "b") }
```

T-P6-134 takes the elements of a `filter` and a `find` through `variantsNarrowing` (`expr.ts`); a local, a field and an index read do not use it.

## Read first
- `narrow`, `presentNarrowing`, `variantsNarrowing` in `packages/translate/src/expr.ts`; `plan` in `packages/translate/src/convert.ts`; T-P6-113, T-P6-134

## Instructions
1. Record the failures red through the real compiler: a local, a field, a tuple member, an array element, an option of the union.
2. Take the read through `variantsNarrowing`, a wrong narrowing a model failure.
3. Convert a union to one that holds all its variants, each of the same Lean record, constructor by constructor, as `plan` does for a union of primitive members.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/narrowed-to-some-variants.test.ts` → exit 0: Node against the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- A field common to the remaining variants (`u.n` after `u.k !== "b"`), refused `TSL-E500` today.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T01:57Z · wf156-impl-T-P6-164 · in-progress → review
- Did:
  - `packages/translate/src/expr.ts`: `someVariants` (new) takes a read narrowed to another tagged union through `variantsNarrowing`, a wrong narrowing a model failure; a narrowing the model does not have is `TSL-E500`. Used by a local and an option local (`narrow`), a field and an optional field, and every index, tuple and still-absent read (`presentNarrowing`). The tag of a value narrowed to some variants is the stored value's (`storedUnionTag` is now asked before the narrowed union's `tsTag`, in `x.k` and in `x._tag === "A"`), so it needs no narrowing and a false predicate reads Node's tag.
  - `packages/translate/src/convert.ts`: `unionIntoUnion` (new), a union into one that holds all its variants, each of one Lean record, constructor by constructor; under options, lists, fields and parameters by the existing rules.
- Acceptance, on the tree rebased onto e0315dfcc:
  - `npx vitest run packages/translate/test/narrowed-to-some-variants.test.ts` → exit 0, 3 passed. Every fixture function has rows, run in Node and `#guard`ed in the real Lean compiler; two controls; seven refusals.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical.
  - Mutants: below.
  - `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Red first, on `main`'s translator with the first draft of the fixture: 18 Lean errors (a local, a field, a tuple member, an element, an option), and 25 functions refused with TSL-E512, also the plain `(u: NotB): Shape => u`.
- Affected tests, before the rebase: 66 files, 959 passed, exit 0 (`mutation-expr-*`, `mutation-convert*`, `convert`, `conversion-point-guard`, the narrowing, union, tag, variant, nilable and optional-chain files, `tests/translate-form-guard`, `tests/vitest-projects`, `tests/check-fixture-types`). After it: ten files with the new tests of T-P6-152 and T-P6-163, 158 passed, exit 0.
- Cheap gates after the rebase, exit 0: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-164`, `gen-loop-examples.mjs --check`. Check-steps (exit 3, the partial pass): 10, 11, 12, 13, 60, 70, 74, 82, 83, 84, 85, 86, 89.
- Tree: b790d2b1e16ac26154bee2a436b74891f87d0c03 before this entry; base e0315dfcc.
- Baseline-only: no full check run.
- Probes: 16 hand-applied mutants, 16 killed by `narrowed-to-some-variants`, run before the rebase. "rows" is its first test, "refused" its third:
  - `someVariants` step removed from the local → rows; from the option local → rows, refused; from the field → rows; from `presentNarrowing` → rows, refused.
  - The option local's narrowing bindings dropped; the optional field narrowed without its unwrap → rows, each.
  - The same-union test removed → rows, refused; the refusal replaced by `undefined` → refused.
  - The narrowed union's tag read before the stored one, in the field and in the `_tag` test; the `_tag` test's option guard removed → rows, each.
  - `unionIntoUnion` not used → rows; a missing variant skipped, the record comparison weakened to "has a conversion", or removed → refused; the first constructor for every arm → rows.
  - Two of these (the `_tag` test) and the missing variant survived the first draft; the fixture gained `NotLeaf`, `tagOption` and `missingVariant`.
- Regenerated artifacts: unchanged.
- Hubs: hub `packages/translate/src/expr.ts`: clean with T-P6-155 (`git merge-tree`; only `fixtures/README.md` conflicts, append-only).
- Flakes: none.
- Evidence: this branch.
- Deviations:
  1. The assignment names reviewer findings and an existing worktree; the task was `todo` with neither, so it was a new claim (b2c6867e6).
  2. The claim commit says the hub is shared 2/2; T-P6-161 had released its share just before (de7485d89), so it was 1/2 then, and is 2/2 now with T-P6-155.
  3. The rebase conflicted in `fixtures/README.md` only; both rows kept.
  4. `main`'s T-P6-155 amendment names a defect of the `find` narrowing of T-P6-134; it is that task's and not touched here.
- Open: a variant that holds its own union (`Tree`) has no canonical shape, so a read narrowed to several such variants (TSL-E500; ill-typed Lean before) and the landing at the whole (TSL-E512) stay refused when the rest is declared. No task filed. Its tag tests are emitted.
- Next: the reviewer's gate: `packages/translate` whole, steps 74 and 89, the static steps.

### 2026-12-25T02:09Z · wf156-rev-T-P6-164 · review → done (approved, §9.2)
- Did: review; one test row added (`fieldBehind`: a field narrowed behind an option receiver), which kills the one survivor of the review's mutants in the new code.
- Acceptance:
  - `npx vitest run packages/translate/test/narrowed-to-some-variants.test.ts` → exit 0, 3 passed, also with the added row
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Pre-merge gate, on the tree rebased onto f42345fd3:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 255 files, 3818 passed, record 732a9dacfc9eaccd. It ran before the added row; the changed test file, `tests/check-fixture-types`, `tests/translate-form-guard` and the eight files the wave names ran after it: 11 files, 337 passed, exit 0.
  - Check-steps 53, 74, 77, 79, 86, 88, 89 → exit 3 (the partial pass); static steps 10, 11, 12, 13, 60, 70, 82, 83, 84, 85 → exit 3.
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-164`, `gen-loop-examples.mjs --check` → exit 0.
- `main` moved to 733466dd0 (T-P6-161: `model-run.ts`) after that gate. Rebased again (`fixtures/README.md` only, both rows kept) and re-run what it can affect: the `constant*`, `narrow*`, `model-run*`, `filter*` and `convert*` files of `packages/translate`, `tests/vitest-projects`, `tests/check-fixture-types`, `tests/translate-form-guard` → 19 files, 409 passed, exit 0; typecheck and `gen-corpus-lean.mjs --check` → exit 0; the static steps → exit 3.
- Tree: 2567862156c848d2b139c11789efd5ec4968a97e before this entry; base f42345fd3 (the first gate).
- Baseline-only: no full check run.
- Probes:
  - 35 new functions, mostly over a four-variant union (a nested and an optional path, `switch` cases, narrowing twice, a reassigned local, a `Map` value, lists of lists, function parameters, a boolean tag, two literal fields, false predicates): 111 `#guard`s against Node in the real Lean compiler, all true. The rest were refused, by the front or with TSL-E512; none was emitted wrong.
  - 12 hand-applied mutants, 10 killed. Killed by the task's test: the field tag's option guard or its stored tag removed; the `_tag` test's stored tag removed; `every` → `some`; the shape test removed; the optional field read as a plain one; the target variant or its constructor taken by position; a missing variant tolerated; the receiver's bindings dropped (survived until `fieldBehind`).
  - Not killed here, both in T-P6-134's `variantsNarrowing`, not changed by this diff: the tag comparison removed (no typed narrowing reaches a tag the union lacks), the wildcard arm always written.
- Regenerated artifacts: unchanged.
- Hubs: hub `packages/translate/src/expr.ts`: clean with T-P6-155.
- Flakes: none.
- Evidence: this branch.
- Deviations: the implementer's 1 to 5 accepted; `vitest.config.ts` changes only `SPAWNING_TESTS` (§8).
- Open:
  - A tuple whose member is a union narrowed to some variants (`[u, 1]` at `[NotB, number]`) and a tuple of such unions landing at a tuple of the whole stay refused (TSL-E512): tuples convert only into `unknown` members (T-P6-74). Loud, out of this task.
  - The recursive union, as the implementer says: refused, no task filed.
  - A constant whose initialiser narrows by a false predicate is emitted and Lean rejects it, for one variant as before this task and now for some: T-P6-172 filed.
- Next: none.
