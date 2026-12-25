---
id: T-P6-161
title: "`xs.find(claims)` with a type predicate gives the claimed variant's tag, a wrong value; a data field of the result is rejected by Lean"
phase: P6
lane: translate
status: review
owner: wf153-impl-T-P6-161
claimed_at: 2026-12-25T00:31Z
size: S
priority: critical-path
depends_on: [T-P6-145]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/narrowing-find.test.ts"
  - "packages/translate/test/fixtures/narrowing-find/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-161 — the element a `find` narrowed

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf149-impl-T-P6-145`: finding F2 of `wf149-rev-T-P6-145`. Also on `main` before T-P6-145, with another cause: there the narrowed place is stored at the union, here the call's result is typed at the variant.

## Goal
The result of `find` whose type is narrower than the receiver's element is the narrowed element: a predicate that lies is a model failure, or the read is Node's; never the claimed variant's tag.

## Why
Extracted with no diagnostic and emitted with no refusal. The checker types `xs.find(claims)` at `A | undefined`, `TsLean.Array.findM` keeps the element type `Union_S`, and nothing converts the one to the other. Measured on T-P6-145's branch:

```ts
type S = { readonly _tag: "A"; readonly a: string } | { readonly _tag: "B"; readonly b: number }
type A = Extract<S, { readonly _tag: "A" }>
function claims(x: S): x is A { return x !== undefined }
// Wrong value: Lean accepts them, and the tag is the literal "A" (or `true`) for [B, A], where Node reads "B".
export function tag(xs: readonly S[]): string { const f = xs.find(claims); return f === undefined ? "none" : f._tag }
export function tested(xs: readonly S[]): boolean { const f = xs.find(claims); return f !== undefined && f._tag === "A" }
export function chained(xs: readonly S[]): string | undefined { return xs.find(claims)?._tag }
export function indexed(xs: readonly S[]): string { const f = xs.find((x, i): x is A => i >= 0); return f === undefined ? "none" : f._tag }
// Rejected by Lean, also with a predicate that tells the truth or one the checker inferred.
export function data(xs: readonly S[]): string { const f = xs.find((x) => x._tag === "A"); return f === undefined ? "none" : f.a }
export function kind(xs: readonly (string | number)[]): number { const f = xs.find((x) => typeof x === "string"); return f === undefined ? 0 : f.length }
```

`tag` was run in Lean by the reviewer (`"A"` for `[B, A]`); for `tested`, `chained` and `indexed` the emitted text was read (the constant is in it), not evaluated.

## Read first
- the `libCall` case of `emitExpr`, `predicatePayload`, `presentPayloads`, `presentNarrowing`, `emitOptionalChainCall` in `packages/translate/src/expr.ts`; `Array.find` and `Array.find:idx` in `packages/translate/src/facade.ts`
- T-P6-134: the same missing conversion for `filter`, whose failure is loud. Whichever task lands second reuses the narrowing of a kept element the first one wrote.

## Instructions
1. Record the wrong values and the rejected reads red through the real compiler.
2. Take the found element through the narrowing a read of it uses (`variantNarrowing`, `typeofNarrowing`), a wrong one a model failure; refuse what has no narrowing (an intersection, T-P6-42).
3. Cover the optional-chain receiver (`o?.xs.find(claims)`), elements that are options, and a `find` that narrows nothing (its text must not change).
4. Check `packages/translate/src/model-run.ts` (`findRow`) for the same case.
5. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/narrowing-find.test.ts` → exit 0: Node-vs-Lean rows for each function above, with a predicate that tells the truth and one that lies
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- `filter` (T-P6-134). `findLast`, which is an opaque external today.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T01:33Z · wf153-impl-T-P6-161 · in-progress → review
- Did:
  - The narrowing of the found element is T-P6-134's (`expr.ts#predicateNarrowing`, `predicateNarrows` on both `find` forms in `facade.ts`): that branch, in review when this task was claimed, already covered `find`. This branch was built against its source, then rebased onto its merge; it changes no line of `expr.ts` or `facade.ts`.
  - `packages/translate/src/model-run.ts` (instruction 4): the reference run answered `completes` for a constant whose `find` or `filter` predicate is false. With the narrowing in place Lean's `rfl` then fails and the whole module does not elaborate. The rows now check each kept element against the type of the call (`ReferenceCall.claimed`, `Run.holds`), so that constant is a located refusal (`TSL-E502`) and the others in the module stay.
  - `narrowing-find.test.ts` and its fixture: the six functions of the task, each with a true and a false claim; optional-chain receivers (plain, `:idx`, an optional field); elements that may be absent; the value returned, switched on, passed and reassigned; a boolean tag; a `find` that narrows nothing; module constants (19 false claims refused); refusals.
- Red first, on `main`'s translator before T-P6-134 (13312eff3): 13 rows evaluated in Lean to a wrong value, in `tag`, `tested`, `chained`, `indexed`, `flag`, `chain`, `chainTag`, `chainIndexed`, `slot`; `data`, `kind` and others rejected by Lean.
- Acceptance, on the rebased tree:
  - `npx vitest run packages/translate/test/narrowing-find.test.ts` → exit 0, 6 passed (run with the affected set below).
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical.
  - Mutants: below.
  - `npx vitest run packages/translate`: NOT run, the reviewer's pre-merge gate (§9.2).
  - `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Affected tests: 36 files, 1142 passed, exit 0 (`narrowing-*`, `model-run*`, `mutation-model-run-*`, `mutation-expr-s*`, `constant-initialiser-17`, `conversion-point-guard`, `facade`, `recursive`, the constant and union files, `tests/vitest-projects`, `tests/translate-form-guard`).
- Cheap gates, exit 0: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-161`, `gen-loop-examples.mjs --check`, `drt-mutation.mjs --check-fresh`. Check-steps 10, 11, 12, 13, 60, 70, 74, 82, 83, 84, 85 → exit 3 (the partial pass).
- Tree: 4b7a77b3f8b0b8eda084aa63d0e83bfa968b3085 before this entry; base de7485d89
- Baseline-only: no full check run.
- Probes: 24 hand-applied mutants, 24 killed, each by `narrowing-find.test.ts`, from a run whose unmutated baseline was green. They ran before the rebase, over a copy of T-P6-134's source byte-identical to what merged; after them only a type annotation of the test changed.
  - `find` unchecked; `filter` unchecked, its chain option not followed → constants.
  - `holds`: `undefined` never / always at an option, `null` always / never, the payload unchecked, `undef`/`void`, `null`, `str`, `num`, `bool`, `array` each always true, the members of a `typeof` union, the tags of a union, another declaration (an enum), a record's kind, its tag, a record of no union, the default → constants; `opaque` judged as a value → the reference-run test.
  - `predicateNarrows` removed from `find`, from `find:idx` → rows.
  - An earlier run of this list was discarded: its baseline was red, so its kills meant nothing. The first valid run had 9 survivors; each got a row.
- Text of a `find` that narrows nothing: equal to `main`'s before T-P6-134 for `plain`, `plainOf`, `plainOption`, `literal`, `literalIs`, fresh-name numbers aside.
- Regenerated artifacts: unchanged.
- Hubs: none held. The share of `packages/translate/src/expr.ts` taken at the claim was released on `main`, unused.
- Flakes: none.
- Evidence: this branch.
- Deviations:
  1. The assignment names reviewer findings and an existing worktree; the task was `todo` with neither, so this was a new claim (13312eff3).
  2. `touches` amended on `main`: `+model-run.ts`, `-expr.ts`.
  3. The `filter` row of `model-run.ts` is checked too, though `filter` is out of scope here: T-P6-134 gave it the same narrowing and left the same gap.
  4. A false claim fails the model also where the element is only tested for `undefined` or returned at the whole union, where Node goes on. The goal allows a model failure.
  5. A false claim inside one Lean type (`x is "a"` of `"a" | "b"`) is not narrowed: the value read is Node's (`literal`, `literalIs`).
- Open: `find` over elements that may be `null` stays refused, as before (`nulls`, `boths`), also when the predicate removes the `null`. A local a false predicate narrowed to another variant is still not checked by the reference run (`Run.narrowed` knows only nils and `unknown`): read in the code, not measured; it can only make Lean reject the constant, never give a value.
- Next: the reviewer's gate: `packages/translate` whole, step 74, the static steps.
