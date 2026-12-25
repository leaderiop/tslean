---
id: T-P6-154
title: "A union reached through a generic alias of a nil (`type M = Maybe<U>`) is a second declaration, and `v.n ?? d` at it is refused (TSL-E512)"
phase: P6
lane: front
status: in-progress
owner: wf171-impl-T-P6-154
claimed_at: 2026-12-25T10:10Z
size: S
priority: normal
depends_on: [T-P6-139]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/test/generic-nil-alias.test.ts"
  - "packages/front/test/fixtures/generic-nil-alias/**"
  - "packages/translate/test/generic-nil-alias.test.ts"
  - "packages/translate/test/fixtures/generic-nil-alias/**"
  - "fixtures/README.md"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/synthesized-names.test.ts"
  - "packages/front/test/fixtures/synthesized-names/schema.ts"
  - "packages/translate/test/schema-tagged-struct.test.ts"
  - "packages/translate/test/fixtures/schema-tagged-struct/input.ts"
  - "packages/translate/test/schema-nested-record.test.ts"
  - "packages/translate/test/fixtures/schema-nested-record/input.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "proof/TsLeanProofs/SchemaUnionWidening.lean"
  - "proof/TsLeanProofs/MatcherUnion.lean"
  - ".reports/tsl/drt/mutation.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/census/qadi.json"
  - "spec/README.md"
  - "spec/components/009-discriminated-unions.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-397                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-154 — a union through a generic alias of a nil

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf147-impl-T-P6-139`, which met it in a fixture. It is loud, never a wrong value, and older than T-P6-139.

## Goal
A value whose type is an alias of `Maybe<U>` (`type Maybe<T> = T | undefined`) is an option of `U`, as it is for an alias of `U | undefined`.

## Why
Type-valid and extracted, then refused by the translator:

```ts
export type Maybe<T> = T | undefined
export type A10 = { readonly k: "x"; readonly n?: A11 } | { readonly k: "y" }
export type A11 = Maybe<A10>
export const orElse = (v: A10, d: A10): A10 => (v.k === "x" ? v.n ?? d : d)
```

`TSL-E512`, "self at body[0].value.then.l: A11 | undefined → A10 | undefined has no conversion": the field is `Opt<A10>`, but the type of the expression `v.n` is mapped through the alias `A11`, which declares the members of `A10` a second time. T-P6-139 follows an alias whose target node is a union that adds a nil (`unionAliasBesideNils`); `Maybe<A10>` is a type reference, so it is not followed.

## Read first
- `unionAliasBesideNils`, `unionAliasOf` and `mapNamedUnion` in `packages/front/src/types/map-type.ts` (T-P6-139)

## Instructions
1. Record the failure red: the example, a parameter at `A11` passed (narrowed) to a function of `A10`, `NonNullable<A11>`, and an alias of a generic alias of the other nil.
2. Follow the alias when its target without the nils carries the name of a declared union. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/generic-nil-alias.test.ts packages/translate/test/generic-nil-alias.test.ts` → exit 0, red before the fix: the TSIR types, and Node-vs-Lean rows with the nil and a present value
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An optional field at such an alias (T-P6-139: it is at the union already).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
