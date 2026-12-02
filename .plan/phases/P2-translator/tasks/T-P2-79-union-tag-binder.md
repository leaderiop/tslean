---
id: T-P2-79
title: "A union variant whose tag is `v` makes the emitted narrowing `| .v v => some v` fail to elaborate: the pattern variable `v` resolves to the constructor `v` of the union's own namespace"
phase: P2
lane: translate
status: in-progress
owner: wf36-impl-T-P2-79
claimed_at: "2026-12-02T13:28:42Z"
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/unions.ts"
  - "packages/translate/test/union-tag-binder.test.ts"
  - "packages/translate/test/fixtures/union-tag-binder/**"
kpis: [TSL-S1]
adrs: []
evidence: []
---

# T-P2-79 — A variant tag that spells the narrowing's binder breaks the union's Lean

## Goal

Every string tag a discriminated union may carry emits a union whose `tsAs_<tag>` narrowings elaborate; the binder of the narrowing pattern never coincides with a constructor name.

## Why

Found by T-P2-51 (wf30-impl-T-P2-51, 2026-12-01) while writing its Lean test: `type Bad = { readonly kind: "UP"; readonly z: number } | { readonly kind: "v"; readonly w: number }` emits (`packages/translate/src/unions.ts` l.87, `` `  | .${mangleIdent(v.tag)} v => some v` ``)

```lean
def Union_Bad.tsAs_v : Union_Bad → Option Record_BadV
  | .v v => some v
```

and Lean rejects the module: `Invalid pattern: Not enough arguments to 'v'; expected 1 explicit argument` (inside `Union_Bad.…` the name `v` resolves to the constructor `Union_Bad.v`). LOUD (the module does not elaborate), never silent; but any source union with a `v` tag fails the whole module.

## Read first

- `packages/translate/src/unions.ts`: `tsAs_` and the other generated matchers (l.80-90); how other emitted binders are made fresh.

## Deliverables

- `packages/translate/src/unions.ts`: a binder that no constructor can spell (e.g. a `ᵤ`-escaped or reserved name), in every generated match.
- A test: unions with tags `v`, `_`, and a tag equal to each binder the emitter uses elaborate, and narrowing rows agree with Node in real Lean.

## Instructions

1. Test first (red on `main`): the `Bad` union above with a narrowing reader.
2. Fix the binder; `gen-corpus-lean --check` must stay byte-identical unless the binder changes the corpus text, in which case list the corpus files in `touches` (§8 R1) and regenerate.

## Acceptance criteria

- [ ] the union with a `v` tag elaborates and agrees with Node — `pnpm vitest run packages/translate/test/union-tag-binder.test.ts`
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 0, or the regenerated corpus is justified
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A binder change in `unions.ts` changes every emitted union in the corpus text unless only the colliding case changes.

## Out of scope

- Synthesized declaration names (T-P2-51).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · wf30-impl-T-P2-51 · created
- Probe: the T-P2-51 fixture `packages/front/test/fixtures/synthesized-names/schema.ts` with the tag `v` (the committed fixture uses `y` instead).
