---
id: T-P6-139
title: "An alias of a tagged union with a nil (`type M = U | undefined`) loses the nil: `m === undefined` is emitted as `false`"
phase: P6
lane: front
status: in-progress
owner: wf147-impl-T-P6-139
claimed_at: 2026-12-24T19:34Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/test/nilable-union-alias.test.ts"
  - "packages/front/test/fixtures/nilable-union-alias/**"
  - "packages/translate/test/nilable-union-alias.test.ts"
  - "packages/translate/test/fixtures/nilable-union-alias/**"
  - "fixtures/README.md"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/panic-survivors/input.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-139 — an alias of a tagged union with a nil

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf143-impl-T-P6-128`, which met it in a probe. It is a **silent wrong translation**, hence `critical-path`.

## Goal
A value declared at an alias whose target is a tagged union and `undefined`, `null` or both has the type the same union written in place has: an option of the union, with the right nil.

## Why
Extracted with no diagnostic, emitted with no refusal and accepted by Lean:

```ts
export type U = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: string }
export type OptU = U | undefined
export function undefOf(u: OptU): boolean { return u === undefined }          // Lean: `(u : Union_OptU)`, `return false`; Node: true for undefined
export function plain(u: U | undefined): boolean { return u === undefined }   // right: `(u : Option Union_…)`, `u.isNone`
```

The same for `U | null` (`u === null` is `false`), for `U | null | undefined`, and for an alias that spells the members itself (`{ k: "x" … } | { k: "y" … } | undefined`). `type R = { a: number } | undefined` is right. `u?._tag` at such an alias is rejected by Lean ("cannot resolve field `_tag`"), which is loud.

The TSIR has a `union` declaration under the alias's id and types every use as a plain `ref` to it. The likely place: the `union` case of `mapType` (`packages/front/src/types/map-type.ts`) returns `ref` to the alias's declaration for the whole alias type, and that declaration holds the members without the nils.

## Read first
- the `union` case of `mapType`, `mapUnion` and `mapDiscriminatedUnion` in `packages/front/src/types/map-type.ts` (T-P0-29, T-P1-15); `mapAlias` and `isUnionAliasTarget` in `packages/front/src/types/collect.ts`; T-P6-56 (the option of both nils)

## Instructions
1. Record the failure red: the TSIR type of the parameter, and Node against Lean for `=== undefined`, `=== null`, `?.` on the tag, a present value and a returned nil.
2. Keep the option around the alias's union, for a self-recursive alias and one mapped on demand too. If a shape cannot be mapped, refuse it with a located code.
3. T-P6-108 (active when this was filed) holds `map-type.ts`: claim after it merges, or fix it without that file. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/nilable-union-alias.test.ts packages/translate/test/nilable-union-alias.test.ts` → exit 0: Node-vs-Lean rows with each nil and a present value, for `| undefined`, `| null` and both
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or deferred to the sentinel, §9.2)

## Out of scope
- `u?._tag` on `U | null | undefined` written in place (T-P6-128).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
