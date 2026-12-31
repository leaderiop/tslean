---
id: T-P6-338
title: "A record made with a union of literals as its tag (`{ _tag: k, v: 1 }` with `k: \"A\" | \"B\"`) is refused TSL-E512 at the union it is a value of"
phase: P6
lane: translate
status: claimed
owner: obj-O5
claimed_at: 2026-12-31T20:27Z
size: M
priority: normal
depends_on: [T-P6-243, T-P6-360]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/unions.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/translate/src/expr/landing.ts"
  - "packages/translate/test/tag-of-a-union-of-literals.test.ts"
  - "packages/translate/test/fixtures/tag-of-a-union-of-literals/**"
  - "packages/translate/test/text-cast-to-a-tag.test.ts"
  - "packages/translate/test/fixtures/text-cast-to-a-tag/refused.ts"
  - "packages/translate/test/fixtures/text-cast-to-a-tag/tsconfig.json"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "vitest.config.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-796.md"
  - "packages/translate/test/every-test-is-a-boolean.test.ts"
  - "packages/translate/test/field-added-by-predicate.test.ts"
  - "packages/translate/test/contradicting-constants.test.ts"
  - "packages/translate/test/refused-owner.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-796                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-338 — a tag that is one of several literals

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf189-impl-T-P6-243, from its probes. Loud: a refusal, no wrong value.

## Goal
A record whose tag is typed as a union of literals is emitted at the tagged union TypeScript lets it be a value of: the constructor is chosen by the value of the tag.

## Why
```ts
type U = { readonly _tag: "A"; readonly v: number } | { readonly _tag: "B"; readonly v: number }
export function castUnion(k: "A" | "B"): string { const u: U = { _tag: k, v: 1 }; return u._tag }
```
Refused on `main`: `TSL-E512`, "`Record_tagV-…` → `U` has no conversion".

## Read first
- `packages/translate/src/convert.ts`: `tagOfRecord` and the conversion of a record into a union
- `packages/translate/src/expr.ts`: `givenTags`, `recordTags` (T-P6-243: the tag is checked by its value, whatever its type says)

## Instructions
1. Red first: the function above, a boolean tag (`ok: b` with `b: boolean`), variants with other fields of one name, a tag that is a cast and is neither literal, in Node and in real Lean.
2. Branch on the value of the tag, one constructor for each literal; any other value is a model failure. The reference run judges by the same rule.
3. A record with more than one such tag, or whose fields fit only some variants, stays refused.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/tag-of-a-union-of-literals.test.ts packages/translate/test/text-cast-to-a-tag.test.ts` → exit 0, red before the change
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A union whose member has several tags itself (`{ k: "A" | "B" } | { k: "C" }`), refused TSL-E103 by the front.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/tags.ts`, `expr/type-relations.ts`, `expr/object.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-31T20:27Z · obj-O5 · claimed
- The conversion is in `convert.ts`; `expr/tags.ts` and `expr/object.ts` need no change. `expr/landing.ts` tells the reference run, and `expr/type-relations.ts` that such a tag is no claim.
- A text may be neither tag, so it is bound as a value that can fail. That has a place where the value lands itself or in an option, and none inside a list or a record: there a text stays refused, and a boolean tag is converted.

### 2026-12-31T21:24Z · obj-O5 · touches: two tests that were red after the review
- `every-test-is-a-boolean` names the files that say of a term that it decides; `convert.ts` is one now, with its reason.
- `field-added-by-predicate`: the row `booleanTag` expected a model failure for a false claim about a boolean tag. The value of the tag decides now, and the answer is Node's.

### 2026-12-31T21:33Z · obj-O5 · touches: two more rows that were refused
- `contradicting-constants`, row `apartE`: a true claim about a record whose tag decides has Node's value now.
- `refused-owner`, row `build`: a literal tagged by a union value is what this task serves; it is emitted.
