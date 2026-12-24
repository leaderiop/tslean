---
id: T-P6-113
title: "An array element or tuple member narrowed to a variant of a tagged union: `t[1]._tag === \"A\" ? t[1].a : …` emits ill-typed Lean"
phase: P6
lane: translate
status: review
owner: wf143-impl-T-P6-113
claimed_at: 2026-12-24T18:32Z
size: S
priority: normal
depends_on: [T-P6-104]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/index-variant-narrowing.test.ts"
  - "packages/translate/test/fixtures/index-variant-narrowing/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-113 — an index read narrowed to a variant

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf137-impl-T-P6-104`, which met it in a probe. T-P6-104 narrows index reads of unions of primitive members only.

## Goal
A read of an array element or a tuple member whose type is a tagged union, after the checker has narrowed it to one variant, emits Lean that compiles and agrees with Node, as the same read of a local or a record field does, or is refused.

## Why
Measured on T-P6-104's branch, extracted with no diagnostic, emitted with no refusal and rejected by Lean ("Invalid field `a`: … of type `Union_S`"):

```ts
type S = { readonly _tag: "A"; readonly a: string } | { readonly _tag: "B"; readonly b: number }
export function member(t: readonly [number, S]): string { return t[1]._tag === "A" ? t[1].a : "b" }
export function whole(t: readonly [number, S]): string { if (t[1]._tag === "A") { const s = t[1]; return s.a } return "b" }
export function elem(xs: readonly S[]): string { return xs[0] !== undefined && xs[0]._tag === "A" ? xs[0].a : "b" }
```

`narrow` (locals) and the `field` case extract the variant record through `variantNarrowing` and `narrowedVariant`; `emitIndex` and `emitTupleRead` do not. The failure is loud (the module does not build), never a wrong value.

## Read first
- `narrow`, `variantNarrowing`, `narrowedVariant`, `memberNarrowing`, `presentKind`, `indexNarrowing`, `emitIndex`, `emitTupleRead` of `packages/translate/src/expr.ts` (hub), T-P2-80, T-P6-41, T-P6-104

## Instructions
1. Record the three failures red through the real compiler.
2. Narrow the present value through the declared union's own variant, a wrong narrowing a model failure, never a wrong value; include the option an index binding keeps (`const s = xs[0]`) and an optional tuple member.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/index-variant-narrowing.test.ts` → exit 0: Node-vs-Lean rows for an element, a plain and an optional tuple member, read whole, bound and through a field
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Unions of primitive members (T-P6-104).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T18:48Z · wf143-impl-T-P6-113 · in-progress → review
- Did: `packages/translate/src/expr.ts`: `indexNarrowing` / `presentKind` became `presentNarrowing` / `presentNarrowed`, which take the present value of an element or tuple member either to the kinds of a union of primitive members (T-P6-104, text unchanged) or, new, to the variant of a tagged union (`variantNarrowing` + `narrowedVariant`, a wrong narrowing a model failure). `optionOfKind` became `optionOfNarrowed`, so the option a binding keeps (`const s = xs[0]`) holds the variant too. A value narrowed by a type predicate to an intersection (T-P6-42) is refused whole (TSL-E500), and `memberFieldReceiver` reads the member's own fields of it through an index. The renamed functions are private to the module. New test and fixture; one `SPAWNING_TESTS` entry in `vitest.config.ts` (§8).
- Acceptance:
  - `npx vitest run packages/translate/test/index-variant-narrowing.test.ts` exit 0, 3 tests (red on `main`'s `expr.ts`: exit 1)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0, 158 files byte-identical
  - mutants: see Probes
  - `npx vitest run packages/translate` not run: reviewer (§9.2)
  - `pnpm check` deferred to the sentinel (§9.2)
- Gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-113` exit 0; `gen-loop-examples.mjs --check` exit 0; check-steps `74-corpus-lean`, `84-translate-imports`, `88-census-generality-fresh`, `89-generality-proofs` (82 theorems PROVEN) exit 0; `npx vitest run` of the 14 translate files on index reads and narrowed unions plus `tests/vitest-projects.test.ts` exit 0, 15 files, 67 tests.
- Tree: bd6d4c79c1bb6ccfc60c69b3724dbccf6f2e9eb2 (before this entry); base 7962c632d
- Baseline-only: no full check run (§9.2)
- Hub: `hub packages/translate/src/expr.ts: clean` (merge-tree with `tsl/T-P6-108-unions-of-primitives-and-one-record`)
- Probes: 15 hand-applied mutants, 15 killed. By `index-variant-narrowing.test.ts`: variant rule off; intersection not refused; index receiver of a merged record off; its receiver line removed; its read not at the variant; nil not stripped; kept option not narrowed; its narrowing bindings dropped; its payload un-narrowed; receiver bindings dropped; narrowing bindings dropped; both no-declared-element guards off (survived first; the `textAt` row was added and kills them); no-union guard off. By `present-index-narrowing.test.ts`: kinds rule off.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: none under `.reports/`
- Deviations: 1. the package suite box is unticked, left to the reviewer (§9.2).
- Open: a read that may still be absent (`xs[0]` typed `A | undefined` after `if (xs[0] !== undefined && xs[0]._tag === "B") return …`), of an element, a tuple member, a field or a local, still emits Lean that does not compile. It is not this rule (the value is not present) and is T-P6-140's cause; its Instructions name a field and a tuple member, and an array element, read whole, bound, and through `?.a`, fails too.
- Next: review; `narrowedPayload` is where T-P6-140 can reuse `optionOfNarrowed`.
